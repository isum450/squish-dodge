import { phaseAt } from './constants';

export const BGM_STEPS = 64;
export const BGM_MIX = 0.6;
export const BGM_LOOKAHEAD = 0.1;
export const BGM_INTERVAL_MS = 25;
export interface MusicPhase { phase: number; bpm: number; hats: boolean; arp: boolean }
export function musicPhase(time: number): MusicPhase {
  const phase = phaseAt(time);
  return { phase, bpm: [128, 136, 144, 152][phase - 1], hats: phase >= 2, arp: phase >= 3 };
}
export const midiToHz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
// Eight compact 2/4 bars: 8 sixteenth-note cells each, A(32) + B(32).
// C - G - Am - F / C - G - F - G. Rests sustain the preceding note;
// syncopation and the final G4-B4 -> C5 pickup give the loop a melody.
export const BGM_CHORDS = [
  { name: 'C', root: 36, tones: [60, 64, 67] }, { name: 'G', root: 43, tones: [59, 62, 67] },
  { name: 'Am', root: 45, tones: [60, 64, 69] }, { name: 'F', root: 41, tones: [60, 65, 69] },
  { name: 'C', root: 36, tones: [60, 64, 67] }, { name: 'G', root: 43, tones: [59, 62, 67] },
  { name: 'F', root: 41, tones: [60, 65, 69] }, { name: 'G', root: 43, tones: [59, 62, 67] },
] as const;
export const BGM_MELODY = [
  [72, 0, 76, 79, 76, 0, 74, 76], [79, 0, 74, 71, 74, 0, 79, 81],
  [81, 0, 79, 76, 72, 0, 76, 79], [77, 0, 81, 79, 76, 0, 74, 72],
  [76, 79, 84, 0, 83, 81, 79, 0], [79, 0, 74, 76, 79, 83, 81, 0],
  [81, 0, 79, 77, 76, 77, 81, 0], [79, 81, 83, 0, 74, 76, 67, 71],
].flat();
export interface MusicEvent { channel: 'lead' | 'bass' | 'kick' | 'hat' | 'arp'; frequency: number; length: number; level: number }
export function musicEvents(step: number, phase: MusicPhase): MusicEvent[] {
  const s = ((step % BGM_STEPS) + BGM_STEPS) % BGM_STEPS, beat = s % 8;
  const chord = BGM_CHORDS[Math.floor(s / 8)], result: MusicEvent[] = [];
  const note = BGM_MELODY[s];
  if (note) result.push({ channel: 'lead', frequency: midiToHz(note), length: BGM_MELODY[(s + 1) % BGM_STEPS] === 0 ? 1.65 : 0.78, level: beat === 0 ? 0.025 : 0.022 });
  if (s % 2 === 0) result.push({ channel: 'bass', frequency: midiToHz(chord.root + (s % 4 === 2 ? 12 : 0)), length: 1.45, level: 0.019 });
  if (s % 8 === 0) result.push({ channel: 'kick', frequency: 125, length: 0.7, level: 0.026 });
  if (phase.hats && (s % 4 === 2 || phase.phase === 4 && s % 4 === 0)) result.push({ channel: 'hat', frequency: 4800, length: 0.28, level: s % 4 === 2 ? 0.007 : 0.0045 });
  if (phase.arp && beat % 2 === 1 && s % 16 >= 8) result.push({ channel: 'arp', frequency: midiToHz(chord.tones[Math.floor(beat / 2) % 3] + 12), length: 0.45, level: 0.006 });
  return result;
}
export interface MusicTimer { start(callback: () => void, ms: number): unknown; stop(handle: unknown): void }
const timer: MusicTimer = { start: (callback, ms) => setInterval(callback, ms), stop: handle => clearInterval(handle as ReturnType<typeof setInterval>) };
interface Voice { source: AudioScheduledSourceNode; gain: GainNode; end: number }
interface ScheduledStep { step: number; time: number }

/** Audio-clock scheduling is independent of requestAnimationFrame. Pausing
 * rewinds cancelled lookahead steps, preserving the next beat's remainder. */
export class Bgm {
  readonly gain: GainNode;
  private lead: BiquadFilterNode;
  private bass: BiquadFilterNode;
  private hats: BiquadFilterNode;
  private noise: AudioBuffer;
  private handle: unknown;
  private voices = new Set<Voice>();
  private timeline: ScheduledStep[] = [];
  private nextStep = 0;
  private nextTime = 0;
  private remainder = 0.015;
  private phase = musicPhase(0);
  private previewRemaining = 0;
  private finishAt = Infinity;
  running = false;
  constructor(private ctx: AudioContext, master: GainNode, private clock = timer, private canPlay = () => true, private onPreviewEnd = () => {}) {
    this.gain = ctx.createGain(); this.gain.gain.value = 0; this.gain.connect(master);
    const filter = (type: BiquadFilterType, frequency: number): BiquadFilterNode => {
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.Q.value = 0.55; f.connect(this.gain); return f;
    };
    this.lead = filter('lowpass', 2200); this.bass = filter('lowpass', 850); this.hats = filter('highpass', 4800);
    this.noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.08), ctx.sampleRate);
    const samples = this.noise.getChannelData(0);
    let seed = 71423; // Local noise PRNG never consumes the gameplay random stream.
    for (let i = 0; i < samples.length; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; samples[i] = seed / 2147483648 - 1; }
  }
  get step(): number { return this.nextStep; }
  get bpm(): number { return this.phase.bpm; }
  setPhase(time: number): void { this.phase = musicPhase(time); }
  start(reset = false, preview = false): void {
    if (this.running && !reset) return;
    if (this.running) this.pause();
    if (!this.canPlay()) return;
    if (reset) { this.nextStep = 0; this.remainder = 0.015; }
    const now = this.ctx.currentTime;
    this.previewRemaining = preview ? BGM_STEPS : -1; this.finishAt = Infinity;
    this.nextTime = now + Math.max(0.012, this.remainder); this.timeline = []; this.running = true;
    this.gain.gain.cancelScheduledValues(now); this.gain.gain.setValueAtTime(0, now); this.gain.gain.linearRampToValueAtTime(BGM_MIX, now + 0.02);
    this.tick(); if (this.running) this.handle = this.clock.start(() => this.tick(), BGM_INTERVAL_MS);
  }
  pause(): void {
    if (!this.running) return;
    const now = this.ctx.currentTime, future = this.timeline.find(t => t.time > now);
    if (future) { this.nextStep = future.step; this.remainder = future.time - now; }
    else this.remainder = Math.max(0.012, Math.min(60 / this.phase.bpm / 4, this.nextTime - now));
    this.running = false; this.clock.stop(this.handle); this.handle = undefined;
    this.gain.gain.cancelScheduledValues(now); this.gain.gain.setValueAtTime(this.gain.gain.value, now); this.gain.gain.linearRampToValueAtTime(0, now + 0.03);
    for (const v of this.voices) {
      v.gain.gain.cancelScheduledValues(now); v.gain.gain.setTargetAtTime(0.00001, now, 0.004);
      try { v.source.stop(now + 0.03); } catch { /* A completed voice may already be stopped. */ }
    }
    this.timeline = [];
  }
  tick(): void {
    if (!this.running) return;
    if (!this.canPlay() || this.ctx.state === 'closed') { this.pause(); return; }
    if (this.ctx.state === 'suspended') return;
    const now = this.ctx.currentTime, stepSeconds = 60 / this.phase.bpm / 4;
    for (const v of this.voices) if (v.end < now) { v.source.disconnect(); v.gain.disconnect(); this.voices.delete(v); }
    this.timeline = this.timeline.filter(t => t.time >= now - stepSeconds);
    if (now >= this.finishAt) { this.pause(); this.onPreviewEnd(); return; }
    // A stalled/throttled timer skips missed notes instead of dumping them all
    // into the present. Visibility/blur normally stop the clock before this.
    if (this.nextTime < now - 0.025) {
      const skipped = Math.ceil((now + 0.012 - this.nextTime) / stepSeconds);
      this.nextStep = (this.nextStep + skipped) % BGM_STEPS; this.nextTime += skipped * stepSeconds;
      if (this.previewRemaining > 0) this.previewRemaining = Math.max(0, this.previewRemaining - skipped);
    }
    while (this.nextTime < now + BGM_LOOKAHEAD && this.previewRemaining !== 0) {
      this.timeline.push({ step: this.nextStep, time: this.nextTime });
      for (const event of musicEvents(this.nextStep, this.phase)) this.play(event, this.nextTime, stepSeconds);
      this.nextStep = (this.nextStep + 1) % BGM_STEPS; this.nextTime += stepSeconds;
      if (this.previewRemaining > 0 && --this.previewRemaining === 0) this.finishAt = this.nextTime + 0.025;
    }
    if (this.previewRemaining === 0 && this.finishAt === Infinity) this.finishAt = now + 0.03;
  }
  private play(event: MusicEvent, at: number, step: number): void {
    const ctx = this.ctx, envelope = ctx.createGain();
    const duration = event.channel === 'hat' ? 0.035 : event.channel === 'kick' ? 0.095 : step * event.length;
    let source: OscillatorNode | AudioBufferSourceNode;
    if (event.channel === 'hat') { const noise = ctx.createBufferSource(); noise.buffer = this.noise; source = noise; }
    else {
      const oscillator = ctx.createOscillator(); oscillator.type = event.channel === 'bass' ? 'triangle' : event.channel === 'kick' ? 'sine' : 'square';
      oscillator.frequency.setValueAtTime(event.frequency, at);
      if (event.channel === 'kick') oscillator.frequency.exponentialRampToValueAtTime(42, at + 0.075);
      source = oscillator;
    }
    const attack = Math.min(0.008, duration / 4);
    envelope.gain.setValueAtTime(0.00001, at); envelope.gain.linearRampToValueAtTime(event.level, at + attack);
    if (event.channel === 'lead' || event.channel === 'bass' || event.channel === 'arp') envelope.gain.linearRampToValueAtTime(event.level * 0.85, at + Math.max(attack, duration - 0.025));
    envelope.gain.exponentialRampToValueAtTime(0.00001, at + duration);
    source.connect(envelope).connect(event.channel === 'lead' || event.channel === 'arp' ? this.lead : event.channel === 'bass' ? this.bass : event.channel === 'hat' ? this.hats : this.gain);
    const voice: Voice = { source, gain: envelope, end: at + duration + 0.015 };
    this.voices.add(voice);
    source.onended = () => { source.disconnect(); envelope.disconnect(); this.voices.delete(voice); };
    source.start(at); source.stop(voice.end);
  }
}
