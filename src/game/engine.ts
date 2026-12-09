import { clamp, COLORS, GROUND_Y, MORPH_SECONDS, SHAPES, STORAGE, WIDTH } from './constants';
import { Audio, readNumber, save } from './audio';
import { Input } from './input';
import { Spawner } from './spawner';
import type { Mode, Obstacle, Particle, Player, Popup, Rect } from './types';

export function overlaps(a: Rect, b: Rect): boolean { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
export function rectDistance(a: Rect, b: Rect): number {
  return Math.hypot(Math.max(a.x - b.x - b.w, b.x - a.x - a.w, 0), Math.max(a.y - b.y - b.h, b.y - a.y - a.h, 0));
}
export function hitbox(p: Pick<Player, 'x' | 'w' | 'h'>): Rect { return { x: p.x - p.w / 2 + 2, y: GROUND_Y - p.h + 2, w: p.w - 4, h: p.h - 4 }; }
const newPlayer = (): Player => ({ x: 160, w: 32, h: 32, shape: 'NORMAL', fromW: 32, fromH: 32, morph: 1, facing: 1 });
export class Engine {
  mode: Mode = 'title';
  player = newPlayer();
  obstacles: Obstacle[] = [];
  particles: Particle[] = [];
  popups: Popup[] = [];
  spawner = new Spawner();
  time = 0;
  bonus = 0;
  bestScore = readNumber(STORAGE.score);
  bestTime = readNumber(STORAGE.time);
  newRecord = false;
  shake = 0;
  hitstop = 0;
  private deathAge = 0;
  private overWallTime = 0;
  // Read-only animation progress; gameplay timing and hitboxes stay unchanged.
  get deathProgress(): number { return Math.min(1, this.deathAge / 0.32); }
  get score(): number { return Math.floor(this.time * 10) + this.bonus; }
  resetRecords(): void {
    this.bestScore = 0; this.bestTime = 0; this.newRecord = false;
    save(STORAGE.score, '0'); save(STORAGE.time, '0');
  }
  constructor(public input: Input, public audio: Audio) {
    input.onGesture = () => audio.unlock();
    input.onStart = () => this.start(); input.onPause = () => this.pause();
    input.onBlur = () => { if (this.mode === 'playing') this.pause(); };
  }
  start(): void {
    this.audio.unlock();
    if (this.mode !== 'title' && this.mode !== 'over') return;
    if (this.mode === 'over' && performance.now() - this.overWallTime < 400) return;
    this.input.clear(); this.player = newPlayer(); this.obstacles = []; this.particles = []; this.popups = [];
    this.spawner.reset(); this.time = 0; this.bonus = 0; this.newRecord = false; this.shake = 0; this.hitstop = 0;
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
    this.audio.hit(); this.burst(this.player.x, GROUND_Y - this.player.h / 2, 40, COLORS.mint);
    this.newRecord = this.score > this.bestScore || this.time > this.bestTime;
    this.bestScore = Math.max(this.score, this.bestScore); this.bestTime = Math.max(this.time, this.bestTime);
    save(STORAGE.score, String(this.bestScore)); save(STORAGE.time, String(this.bestTime));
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
    this.time += dt;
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
      o.x += o.vx * dt; o.y += o.vy * dt;
      if (overlaps(box, o)) { this.die(); return; }
      if (rectDistance(box, o) <= 8) o.near = true;
      const passed = o.vy > 0 ? o.y >= GROUND_Y : o.vx > 0 ? o.x > box.x + box.w : o.x + o.w < box.x;
      if (passed && o.near && !o.awarded) {
        o.awarded = true; this.bonus += 25; this.audio.coin();
        let y = GROUND_Y - p.h - 8;
        // Recheck after every shift so a burst of bonuses forms a readable stack.
        while (this.popups.some(popup => Math.abs(popup.x - p.x) < 42 && Math.abs(popup.y - y) < 16)) y -= 16;
        this.popups.push({ x: p.x, y, life: 1, text: '+25' });
      }
    }
    this.obstacles = this.obstacles.filter(o => o.y < 405 && o.x > -100 && o.x < 420);
  }
}
