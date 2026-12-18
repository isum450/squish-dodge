import { clamp, GROUND_Y, MORPH_SECONDS, phaseAt, SHAPES, SKINS, STORAGE, WIDTH } from './constants';
import { Audio, readNumber, save } from './audio';
import { Input } from './input';
import { Meta, rankForScore, type DailyRecord } from './meta';
import { dailySeedFromDate, mulberry32 } from './rng';
import { chooseTheme } from './scene';
import { Spawner } from './spawner';
import type { AchievementId, GameMode, Mode, Obstacle, Particle, Phase, Player, Popup, Rank, Rect, SquishOrb, Theme } from './types';

export function overlaps(a: Rect, b: Rect): boolean { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
export function rectDistance(a: Rect, b: Rect): number {
  return Math.hypot(Math.max(a.x - b.x - b.w, b.x - a.x - a.w, 0), Math.max(a.y - b.y - b.h, b.y - a.y - a.h, 0));
}
export function hitbox(p: Pick<Player, 'x' | 'w' | 'h'>): Rect { return { x: p.x - p.w / 2 + 2, y: GROUND_Y - p.h + 2, w: p.w - 4, h: p.h - 4 }; }
const newPlayer = (): Player => ({ x: 160, w: 32, h: 32, shape: 'NORMAL', fromW: 32, fromH: 32, morph: 1, facing: 1 });
const countdown = (seconds: number, dt: number) => seconds - dt > 1e-9 ? seconds - dt : 0;
export class Engine {
  mode: Mode = 'title';
  gameMode: GameMode = 'classic';
  theme: Theme = 'city';
  phase: Phase = 1;
  phaseBanner = 0;
  private badges: AchievementId[] = [];
  badgeTime = 0;
  get badge(): AchievementId | undefined { return this.badges[0]; }
  player = newPlayer();
  obstacles: Obstacle[] = [];
  orb?: SquishOrb;
  orbStreak = 0;
  orbCount = 0;
  closeCalls = 0;
  particles: Particle[] = [];
  popups: Popup[] = [];
  spawner = new Spawner();
  time = 0;
  private timeError = 0;
  bonus = 0;
  private classic = { bestScore: readNumber(STORAGE.score), bestTime: readNumber(STORAGE.time) };
  private daily: DailyRecord;
  get dailyDate(): string { return this.daily.date; }
  private get record() { return this.gameMode === 'daily' ? this.daily : this.classic; }
  get bestScore(): number { return this.record.bestScore; }
  set bestScore(value: number) { this.record.bestScore = value; }
  get bestTime(): number { return this.record.bestTime; }
  set bestTime(value: number) { this.record.bestTime = value; }
  get rank(): Rank { return rankForScore(this.score); }
  newRecord = false;
  shake = 0;
  hitstop = 0;
  private deathAge = 0;
  private overWallTime = 0;
  // Read-only animation progress; gameplay timing and hitboxes stay unchanged.
  get deathProgress(): number { return Math.min(1, this.deathAge / 0.32); }
  get score(): number { return Math.floor(this.time * 10) + this.bonus; }
  resetRecords(): void {
    this.classic.bestScore = this.classic.bestTime = 0;
    this.daily.bestScore = this.daily.bestTime = 0;
    this.newRecord = false;
    this.meta.resetDaily();
    save(STORAGE.score, '0'); save(STORAGE.time, '0');
  }
  constructor(public input: Input, public audio: Audio, readonly meta = new Meta()) {
    this.daily = meta.dailyRecord();
    input.onGesture = () => audio.unlock();
    input.onStart = () => this.start(); input.onPause = () => this.pause();
    input.onBlur = () => { if (this.mode === 'playing') this.pause(); };
  }
  refreshDate(): void {
    if (this.mode === 'title' && this.daily.date !== this.meta.today()) this.daily = this.meta.dailyRecord();
  }
  selectMode(mode: GameMode): void {
    if (this.mode !== 'title') return;
    this.refreshDate();
    this.gameMode = mode;
  }
  private clearRun(): void {
    this.input.clear(); this.player = newPlayer(); this.obstacles = []; this.particles = []; this.popups = [];
    this.time = 0; this.timeError = 0; this.bonus = 0; this.newRecord = false; this.shake = 0; this.hitstop = 0;
    this.orb = undefined; this.orbCount = 0; this.orbStreak = 0; this.closeCalls = 0;
    this.phase = 1; this.phaseBanner = 0; this.badges = []; this.badgeTime = 0;
  }
  returnToTitle(): void {
    if (this.mode !== 'over') return;
    this.clearRun(); this.mode = 'title'; this.refreshDate();
  }
  start(mode = this.gameMode): void {
    this.audio.unlock();
    if (this.mode !== 'title' && this.mode !== 'over') return;
    if (this.mode === 'over' && performance.now() - this.overWallTime < 400) return;
    this.clearRun(); this.gameMode = mode;
    this.daily = this.meta.dailyRecord();
    const seed = mode === 'daily' ? dailySeedFromDate(this.dailyDate) : Math.floor(Math.random() * 0x100000000);
    this.theme = chooseTheme(mode, this.dailyDate);
    this.spawner.reset(mulberry32(seed), mulberry32(seed ^ 0x6f726221));
    this.mode = 'playing'; this.audio.start();
  }
  pause(): void {
    if (this.mode === 'playing') { this.mode = 'paused'; this.input.clear(); }
    else if (this.mode === 'paused') { this.mode = 'playing'; this.input.clear(); }
    this.audio.syncBgm?.(this.mode, this.time);
  }
  private burst(x: number, y: number, amount: number, color: string): void {
    for (let i = 0; i < amount; i++) { const life = 0.25 + Math.random() * 0.6; this.particles.push({ x, y, vx: (Math.random() - 0.5) * 160, vy: -Math.random() * 150, life, max: life, color, size: 2 + Math.floor(Math.random() * 3) }); }
  }
  private die(): void {
    this.audio.stopBgm?.();
    this.mode = 'dying'; this.hitstop = 0.08; this.deathAge = 0; this.shake = 0.5;
    this.audio.hit(); this.burst(this.player.x, GROUND_Y - this.player.h / 2, 40, SKINS[this.meta.skin].color);
    this.meta.evaluate(this);
    this.newRecord = this.score > this.bestScore || this.time > this.bestTime;
    this.bestScore = Math.max(this.score, this.bestScore); this.bestTime = Math.max(this.time, this.bestTime);
    if (this.gameMode === 'daily') this.meta.recordDaily(this.daily);
    else { save(STORAGE.score, String(this.bestScore)); save(STORAGE.time, String(this.bestTime)); }
  }
  private popup(text: string): void {
    const p = this.player;
    let y = GROUND_Y - p.h - 8;
    const margin = text.length > 3 ? 38 : 14;
    const x = clamp(p.x, margin, WIDTH - margin);
    while (this.popups.some(other => Math.abs(other.x - x) < 52 && Math.abs(other.y - y) < 16)) y -= 16;
    this.popups.push({ x, y, life: 1, text });
  }
  private updateOrb(box: Rect, dt: number): void {
    if (this.orb) this.orb.life = countdown(this.orb.life, dt);
    if (this.orb?.life === 0) {
      this.orb = undefined; this.orbStreak = 0;
    }
    this.orb ??= this.spawner.spawnOrb(this.time, this.player.x, this.obstacles);
    const orb = this.orb;
    if (!orb || this.player.shape !== (orb.kind === 'high_star' ? 'SLIM' : 'FLAT') || !overlaps(box, orb)) return;
    this.orb = undefined;
    this.orbCount++;
    const gold = ++this.orbStreak >= 3;
    this.bonus += gold ? 60 : 40;
    this.popup(gold ? 'GOLD +60' : '+40');
    this.audio.pickup?.(gold);
    this.burst(orb.x + 6, orb.y + 6, 8, gold || orb.kind === 'high_star' ? '#ffe477' : '#54ffe4');
  }
  private updateBadges(dt: number, changed: boolean): void {
    if (this.badgeTime > 0) {
      this.badgeTime = countdown(this.badgeTime, dt);
      if (!this.badgeTime) this.badges.shift();
    }
    if (changed) this.badges.push(...this.meta.evaluate(this));
    if (this.badge && !this.badgeTime) {
      this.badgeTime = 2.2;
      this.audio.badge?.();
    }
  }
  update(dt: number): void {
    if (this.mode === 'paused' || this.mode === 'title') return;
    if (this.hitstop > 0) { this.hitstop = Math.max(0, this.hitstop - dt); return; }
    this.shake = Math.max(0, this.shake - dt);
    for (const p of this.particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; }
    this.particles = this.particles.filter(p => p.life > 0);
    for (const p of this.popups) { p.life -= dt; p.y -= 22 * dt; }
    this.popups = this.popups.filter(p => p.life > 0);
    if (this.mode === 'dying') {
      this.deathAge += dt;
      if (this.deathAge >= 0.32) { this.mode = 'over'; this.overWallTime = performance.now(); }
      return;
    }
    if (this.mode !== 'playing') return;
    const lastScore = this.score;
    // Compensated addition keeps 1,800, 4,200 and 7,200 ticks exactly on the
    // 15, 35 and 60 second boundaries for scoring, music and pattern unlocks.
    const step = dt - this.timeError;
    const nextTime = this.time + step;
    this.timeError = (nextTime - this.time) - step;
    this.time = nextTime;
    const phase = phaseAt(this.time);
    const changedPhase = this.phase !== phase;
    if (changedPhase) {
      this.phase = phase; this.phaseBanner = 1.8;
      this.audio.phaseUp?.();
      this.audio.syncBgm?.(this.mode, this.time);
    } else this.phaseBanner = countdown(this.phaseBanner, dt);
    const p = this.player, target = this.input.shape;
    if (target !== p.shape) {
      p.fromW = p.w; p.fromH = p.h; p.morph = 0; p.shape = target;
      this.audio.morph(target); this.burst(p.x, GROUND_Y - 2, 7, '#a5b4c8');
    }
    p.morph = Math.min(1, p.morph + dt / MORPH_SECONDS);
    const t = 1 - (1 - p.morph) ** 2, shape = SHAPES[p.shape];
    p.w = p.fromW + (shape.w - p.fromW) * t; p.h = p.fromH + (shape.h - p.fromH) * t;
    const direction = this.input.direction;
    if (direction) p.facing = direction;
    p.x = clamp(p.x + direction * shape.speed * dt, p.w / 2, WIDTH - p.w / 2);
    const spawned = this.spawner.update(this.time, p.x, this.obstacles);
    if (spawned.length) { this.obstacles.push(...spawned); this.audio.warning(); }
    const box = hitbox(p);
    for (const o of this.obstacles) {
      if (o.warning > 0) { o.warning -= dt; continue; }
      // Stop exactly at first ground contact, even when it falls between ticks.
      if (o.kind === 'slant' && o.y + o.h + o.vy * dt >= GROUND_Y) {
        o.x = o.targetX - o.w / 2; o.y = GROUND_Y - o.h;
      } else { o.x += o.vx * dt; o.y += o.vy * dt; }
      if (overlaps(box, o)) { this.die(); return; }
      if (rectDistance(box, o) <= 8) o.near = true;
      const passed = o.kind === 'slant' ? o.y + o.h >= GROUND_Y : o.vy > 0 ? o.y >= GROUND_Y
        : o.vx > 0 ? o.x > box.x + box.w : o.x + o.w < box.x;
      if (passed && o.near && !o.awarded) {
        o.awarded = true; this.bonus += 25; this.closeCalls++; this.audio.coin(); this.popup('+25');
      }
    }
    this.obstacles = this.obstacles.filter(o => o.kind === 'slant' ? o.y + o.h < GROUND_Y : o.y < 405 && o.x > -100 && o.x < 420);
    this.updateOrb(box, dt);
    this.updateBadges(dt, changedPhase || lastScore !== this.score);
  }
}
