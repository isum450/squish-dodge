import { STORAGE } from './constants';
import type { Mode, Shape } from './types';
import { Preferences } from './settings';
import { Bgm } from './bgm';

export function readNumber(key: string): number {
  try { const n = Number(localStorage.getItem(key)); return Number.isFinite(n) && n > 0 ? n : 0; } catch { return 0; }
}
export function save(key: string, value: string): void { try { localStorage.setItem(key, value); } catch { /* Private browsing may disallow storage. */ } }

export class Audio {
  private mutedValue = (() => { try { return localStorage.getItem(STORAGE.muted) === 'true'; } catch { return false; } })();
  private context?: AudioContext;
  private output?: GainNode;
  private music?: Bgm;
  private mode: Mode = 'title';
  private gameTime = 0;
  private preview = false;
  private background = false;
  private musicReset = false;
  constructor(readonly preferences = new Preferences()) {
    this.background = document.hidden;
    window.addEventListener('blur', () => this.suspendMusic());
    window.addEventListener('focus', () => { this.background = document.hidden; this.reconcileMusic(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.suspendMusic();
      else { this.background = false; this.reconcileMusic(); }
    });
  }
  get isPreviewing(): boolean { return this.preview && !!this.music?.running; }
  get muted(): boolean { return this.mutedValue; }
  set muted(value: boolean) { this.setMuted(value); }
  private suspendMusic(): void { this.background = true; this.preview = false; this.music?.pause(); }
  unlock(): void {
    try {
      if (!this.context) { this.context = new AudioContext(); this.output = this.context.createGain(); this.output.connect(this.context.destination); }
      this.syncGain(); void this.context.resume().then(() => this.reconcileMusic()).catch(() => {});
    } catch { /* Silent fallback when Web Audio is unavailable. */ }
  }
  private syncGain(): void { if (this.context && this.output) this.output.gain.setValueAtTime(this.muted ? 0 : this.preferences.volume, this.context.currentTime); }
  setVolume(value: number): void { this.preferences.setVolume(value); this.syncGain(); this.reconcileMusic(); }
  setMuted(value: boolean): void { if (value) this.stopPreview(); this.mutedValue = value; save(STORAGE.muted, String(value)); this.syncGain(); this.reconcileMusic(); }
  toggle(): void { this.unlock(); this.setMuted(!this.muted); }
  setSfxEnabled(value: boolean): void { this.preferences.setSfxEnabled(value); if (value) this.setMuted(false); this.unlock(); }
  setBgmEnabled(value: boolean): void {
    this.preferences.setBgmEnabled(value); if (value) this.setMuted(false); else this.stopPreview();
    this.unlock(); this.reconcileMusic();
  }
  syncBgm(mode: Mode, time: number): void {
    this.mode = mode; this.gameTime = time;
    if (mode === 'playing' && this.preview) this.stopPreview();
    this.reconcileMusic();
  }
  stopBgm(): void { this.mode = 'dying'; this.preview = false; this.musicReset = false; this.music?.pause(); }
  startPreview(): void {
    this.preview = false; this.music?.pause(); this.preferences.setBgmEnabled(true); this.setMuted(false); this.unlock();
    this.preview = true; this.reconcileMusic(true);
  }
  stopPreview(): void { if (this.preview) { this.preview = false; this.musicReset = false; this.music?.pause(); } }
  private canPlayMusic(): boolean { return !this.background && !this.muted && this.preferences.bgmEnabled && this.preferences.volume > 0 && (this.preview || this.mode === 'playing'); }
  private reconcileMusic(reset = false): void {
    this.musicReset ||= reset;
    if (!this.canPlayMusic() || !this.context || !this.output) { this.music?.pause(); return; }
    try {
      this.music ??= new Bgm(this.context, this.output, undefined, () => this.canPlayMusic(), () => { this.preview = false; });
      this.music.setPhase(this.preview ? 0 : this.gameTime); this.music.start(this.musicReset, this.preview); this.musicReset = false;
    } catch { this.music?.pause(); /* Keep SFX and gameplay available on limited audio engines. */ }
  }
  confirm(): void { this.tone(660, 880, 0.055, 0, 'triangle'); }
  private tone(from: number, to: number, duration: number, delay = 0, type: OscillatorType = 'square'): void {
    if (this.muted || !this.preferences.sfxEnabled || this.preferences.volume <= 0 || !this.context || !this.output) return;
    const ctx = this.context, t = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(from, t); osc.frequency.exponentialRampToValueAtTime(to, t + duration);
    gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(0.045, t + 0.006); gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(this.output); osc.start(t); osc.stop(t + duration + 0.01);
  }
  start(): void {
    this.stopPreview(); this.mode = 'playing'; this.gameTime = 0; this.reconcileMusic(true);
    this.tone(262, 262, 0.09); this.tone(392, 392, 0.09, 0.09); this.tone(523, 784, 0.18, 0.18);
  }
  morph(shape: Shape): void {
    if (shape === 'SLIM') this.tone(240, 700, 0.07, 0, 'triangle');
    else if (shape === 'FLAT') this.tone(560, 160, 0.07, 0, 'triangle');
    else this.tone(360, 300, 0.045, 0, 'sine');
  }
  warning(): void { this.tone(760, 760, 0.055); }
  coin(): void { this.tone(988, 988, 0.08); this.tone(1319, 1319, 0.13, 0.08); }
  pickup(gold = false): void {
    const notes = gold ? [784, 1047, 1568] : [659, 988];
    notes.forEach((hz, i) => this.tone(hz, hz * 1.06, 0.095, i * 0.055, 'triangle'));
  }
  phaseUp(): void {
    [392, 523, 659, 784].forEach((hz, i) => this.tone(hz, hz, i === 3 ? 0.16 : 0.06, i * 0.065));
  }
  badge(): void {
    for (const hz of [523, 659, 784]) this.tone(hz, hz, 0.28, 0, 'sine');
  }
  hit(): void {
    this.stopBgm();
    if (!this.muted && this.preferences.sfxEnabled && this.preferences.volume > 0 && this.context && this.output) {
      const ctx = this.context, buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.18), ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      const source = ctx.createBufferSource(), gain = ctx.createGain(); source.buffer = buffer; gain.gain.value = 0.12;
      source.connect(gain).connect(this.output); source.start();
    }
    this.tone(360, 80, 0.26, 0.08); this.tone(180, 45, 0.32, 0.3, 'triangle');
  }
}
