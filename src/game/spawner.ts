import { clamp, FAIRNESS_GAP, GATE_BLOCK_CLEARANCE, GROUND_Y, HUD_HEIGHT, WIDTH } from './constants';
import type { Kind, Obstacle, Reservation, Slant, SquishOrb } from './types';

type Random = () => number;
const SLANT_SIZE = 24;

// The warning and the entire flight occupy the same corridor for planning.
// A gate must also clear the part of the trajectory already traversed.
function footprint(o: Obstacle): [number, number] {
  return o.kind === 'slant' ? [o.minX, o.maxX] : [o.x, o.x + o.w];
}

export class Spawner {
  private nextVertical = 1;
  private nextHorizontal = 8;
  private nextGate = 15;
  private nextOrb = 6;
  private id = 0;
  reservations: Reservation[] = [];

  constructor(private rng: Random = Math.random, private orbRng: Random = rng) {}

  reset(rng?: Random, orbRng = rng): void {
    if (rng) this.rng = rng;
    if (orbRng) this.orbRng = orbRng;
    this.nextVertical = 1; this.nextHorizontal = 8; this.nextGate = 15; this.nextOrb = 6;
    this.id = 0; this.reservations = [];
  }

  private range(min: number, max: number): number { return min + this.rng() * (max - min); }

  /** Reserve the entire possible collision interval, at any player x and shape.
   * This is stricter than comparing center arrival times: even a late edge
   * crossing has a full 0.9 s before the incompatible pattern can threaten. */
  reserve(kind: 'gate' | 'low', start: number, end: number): boolean {
    if (this.reservations.some(r => r.kind !== kind && start < r.end + FAIRNESS_GAP && end + FAIRNESS_GAP > r.start)) return false;
    this.reservations.push({ kind, start, end }); return true;
  }

  private gapCenter(playerX: number, gap: number, active: readonly Obstacle[]): number | undefined {
    let free = [[clamp(playerX - 60, 40, 280), clamp(playerX + 60, 40, 280)]];
    for (const block of active) {
      if ((block.kind !== 'drop' && block.kind !== 'heavy' && block.kind !== 'slant') || block.y >= 405) continue;
      const [minX, maxX] = footprint(block);
      const left = minX - gap / 2 - GATE_BLOCK_CLEARANCE;
      const right = maxX + gap / 2 + GATE_BLOCK_CLEARANCE;
      free = free.flatMap(([a, b]) => {
        if (right <= a || left >= b) return [[a, b]];
        return [[a, Math.min(b, left)], [Math.max(a, right), b]].filter(([x, y]) => y - x > 0.001);
      });
    }
    const total = free.reduce((sum, [a, b]) => sum + b - a, 0);
    if (total <= 0.001) return undefined;
    let pick = this.range(0, total);
    for (const [a, b] of free) { if (pick <= b - a) return a + pick; pick -= b - a; }
    return free[free.length - 1][1];
  }

  private slant(playerX: number, verticalSpeed: number): Slant {
    const targetX = clamp(playerX, 24, WIDTH - 24);
    const y = HUD_HEIGHT - SLANT_SIZE, vy = verticalSpeed * 0.85;
    const fallTime = (GROUND_Y - y - SLANT_SIZE) / vy;
    // Intersect the speed and distance constraints before drawing an offset.
    // Clamping vx afterwards would send the meteor past its advertised target.
    // Start at the first whole pixel strictly inside the lower speed bound.
    const minimum = Math.max(70, Math.floor(45 * fallTime) + 1);
    const offset = this.range(minimum, Math.min(125, 95 * fallTime));
    const left = targetX - offset >= 20, right = targetX + offset <= WIDTH - 20;
    const fromLeft = left && (!right || this.rng() < 0.5);
    const startCenterX = targetX + (fromLeft ? -offset : offset);
    return {
      id: ++this.id, kind: 'slant', x: startCenterX - SLANT_SIZE / 2, y, w: SLANT_SIZE, h: SLANT_SIZE,
      vx: (targetX - startCenterX) / fallTime, vy, warning: this.range(0.55, 0.70), near: false, awarded: false,
      startCenterX, targetX, minX: Math.min(startCenterX, targetX) - SLANT_SIZE / 2,
      maxX: Math.max(startCenterX, targetX) + SLANT_SIZE / 2,
    };
  }

  /** Called only when the previous orb has been collected or expired. */
  spawnOrb(time: number, playerX: number, active: readonly Obstacle[]): SquishOrb | undefined {
    if (time < this.nextOrb) return;
    const blocked = active.filter(o => o.kind !== 'high' && o.kind !== 'low' && o.y < GROUND_Y).map(footprint);
    const preferred: number[] = [], other: number[] = [];
    for (let x = 36; x <= WIDTH - 36 - 6; x++) {
      if (blocked.some(([left, right]) => x + 12 > left && x < right)) continue;
      const distance = Math.abs(x + 6 - playerX);
      (distance >= 45 && distance <= 135 ? preferred : other).push(x);
    }
    const candidates = preferred.length ? preferred : other;
    if (!candidates.length) { this.nextOrb = time + 0.25; return; }
    const x = candidates[Math.floor(this.orbRng() * candidates.length)];
    const high = this.orbRng() < 0.5;
    this.nextOrb = time + 5.5 + this.orbRng() * 3;
    return { kind: high ? 'high_star' : 'low_gem', x, y: GROUND_Y - (high ? 56 : 12), w: 12, h: 12, life: 6.5 };
  }

  update(time: number, playerX: number, active: readonly Obstacle[]): Obstacle[] {
    this.reservations = this.reservations.filter(r => r.end + FAIRNESS_GAP >= time);
    const result: Obstacle[] = [];
    const difficulty = Math.min(time / 60, 1);
    const verticalSpeed = 115 + 115 * difficulty;
    const horizontalSpeed = 185 + 125 * difficulty;
    const make = (kind: Exclude<Kind, 'slant'>, x: number, y: number, w: number, h: number, vx: number, vy: number, warning: number): Obstacle =>
      ({ id: ++this.id, kind, x, y, w, h, vx, vy, warning, near: false, awarded: false });
    if (time >= this.nextGate) {
      const warning = this.range(0.45, 0.60), h = 26;
      const y0 = HUD_HEIGHT - h;
      const start = time + warning + (GROUND_Y - 60 - y0 - h) / verticalSpeed;
      const end = time + warning + (GROUND_Y - y0) / verticalSpeed + 1 / 30;
      const gap = this.range(26, 30), center = this.gapCenter(playerX, gap, active);
      if (center !== undefined && this.reserve('gate', start, end)) {
        const left = center - gap / 2, right = center + gap / 2;
        // Individual blocks meet exactly so only the advertised gap is open.
        for (const [a, b] of [[0, left], [right, WIDTH]]) {
          const count = Math.ceil((b - a) / 40), w = (b - a) / count;
          for (let i = 0; i < count; i++) result.push(make('gate', a + w * i, y0, w, h, 0, verticalSpeed, warning));
        }
        this.nextGate = time + this.range(6.5, 9) - difficulty;
        this.nextVertical = Math.max(this.nextVertical, end + 0.3);
      } else this.nextGate = time + 0.25;
    }
    if (time >= this.nextHorizontal) {
      const warning = this.range(0.55, 0.75), w = 28;
      const start = time + warning;
      const end = start + (WIDTH + w) / horizontalSpeed + 1 / 30;
      // Both sides of a pincer and both flyer heights share this single window.
      if (this.reserve('low', start, end)) {
        const pincer = time >= 40 && this.rng() < (time >= 60 ? 0.30 : 0.22);
        const high = !pincer && time >= 35 && this.rng() < 0.38;
        const flyer = (fromLeft: boolean) => make(high ? 'high' : 'low', fromLeft ? -w : WIDTH,
          GROUND_Y - (high ? 54 : 36), w, 16, fromLeft ? horizontalSpeed : -horizontalSpeed, 0, warning);
        if (pincer) result.push(flyer(true), flyer(false));
        else result.push(flyer(this.rng() < 0.5));
        this.nextHorizontal = time + (time < 15 ? 5 : time < 35 ? 4.3 : 3.5) - difficulty * 0.7;
      } else this.nextHorizontal = time + 0.25;
    }
    if (time >= this.nextVertical && !this.reservations.some(r => r.kind === 'gate' && time < r.end + 0.3)
        && !active.some(o => o.kind === 'gate' && o.y < GROUND_Y)) {
      if (time >= 45 && this.rng() < 0.22) result.push(this.slant(playerX, verticalSpeed));
      else {
        const heavy = time >= 25 && this.rng() < 0.24;
        const w = heavy ? 52 : this.range(24, 34), h = heavy ? 36 : this.range(24, 30);
        result.push(make(heavy ? 'heavy' : 'drop', this.range(0, WIDTH - w), HUD_HEIGHT - h, w, h, 0,
          verticalSpeed * (heavy ? 0.8 : 1), this.range(0.45, 0.60)));
      }
      this.nextVertical = time + this.range(1.0, 1.5) - difficulty * 0.4;
    }
    return result;
  }
}
