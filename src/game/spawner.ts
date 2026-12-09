import { clamp, FAIRNESS_GAP, GATE_BLOCK_CLEARANCE, GROUND_Y, WIDTH } from './constants';
import type { Kind, Obstacle, Reservation } from './types';

const random = (a: number, b: number) => a + Math.random() * (b - a);
export class Spawner {
  private nextVertical = 1;
  private nextHorizontal = 8;
  private nextGate = 15;
  private id = 0;
  reservations: Reservation[] = [];
  reset(): void { this.nextVertical = 1; this.nextHorizontal = 8; this.nextGate = 15; this.id = 0; this.reservations = []; }
  /** Reserve the entire possible collision interval, at any player x and shape.
   * This is stricter than comparing center arrival times: even a late edge
   * crossing has a full 0.9 s before the incompatible pattern can threaten. */
  reserve(kind: 'gate' | 'low', start: number, end: number): boolean {
    if (this.reservations.some(r => r.kind !== kind && start < r.end + FAIRNESS_GAP && end + FAIRNESS_GAP > r.start)) return false;
    this.reservations.push({ kind, start, end }); return true;
  }
  private gapCenter(playerX: number, gap: number, active: readonly Obstacle[]): number | undefined {
    // Keep the gate reachable and leave 6px between its whole gap and every
    // existing drop/heavy footprint, including blocks still in telegraph.
    let free = [[clamp(playerX - 60, 40, 280), clamp(playerX + 60, 40, 280)]];
    for (const block of active) {
      if ((block.kind !== 'drop' && block.kind !== 'heavy') || block.y >= 405) continue;
      const left = block.x - gap / 2 - GATE_BLOCK_CLEARANCE;
      const right = block.x + block.w + gap / 2 + GATE_BLOCK_CLEARANCE;
      free = free.flatMap(([a, b]) => {
        if (right <= a || left >= b) return [[a, b]];
        return [[a, Math.min(b, left)], [Math.max(a, right), b]].filter(([x, y]) => y - x > 0.001);
      });
    }
    const total = free.reduce((sum, [a, b]) => sum + b - a, 0);
    if (total <= 0.001) return undefined;
    let pick = random(0, total);
    for (const [a, b] of free) { if (pick <= b - a) return a + pick; pick -= b - a; }
    return free[free.length - 1][1];
  }
  update(time: number, playerX: number, active: readonly Obstacle[]): Obstacle[] {
    this.reservations = this.reservations.filter(r => r.end + FAIRNESS_GAP >= time);
    const result: Obstacle[] = [];
    const difficulty = Math.min(time / 90, 1);
    const verticalSpeed = 115 + 115 * difficulty;
    const horizontalSpeed = 185 + 125 * difficulty;
    const make = (kind: Kind, x: number, y: number, w: number, h: number, vx: number, vy: number, warning: number): Obstacle => ({ id: ++this.id, kind, x, y, w, h, vx, vy, warning, near: false, awarded: false });
    if (time >= this.nextGate) {
      const warning = random(0.45, 0.60), h = 26;
      const y0 = 36 - h;
      const start = time + warning + (GROUND_Y - 60 - y0 - h) / verticalSpeed;
      const end = time + warning + (GROUND_Y - y0) / verticalSpeed + 1 / 30;
      const gap = random(26, 30), center = this.gapCenter(playerX, gap, active);
      if (center !== undefined && this.reserve('gate', start, end)) {
        const left = center - gap / 2, right = center + gap / 2;
        // Individual blocks meet exactly so only the advertised gap is open.
        for (const [a, b] of [[0, left], [right, WIDTH]]) {
          const count = Math.ceil((b - a) / 40), w = (b - a) / count;
          for (let i = 0; i < count; i++) result.push(make('gate', a + w * i, y0, w, h, 0, verticalSpeed, warning));
        }
        this.nextGate = time + random(6.5, 9) - difficulty;
        this.nextVertical = Math.max(this.nextVertical, end + 0.3);
      } else this.nextGate = time + 0.25;
    }
    if (time >= this.nextHorizontal) {
      const high = time >= 35 && Math.random() < 0.38;
      const warning = random(0.55, 0.75), w = 28;
      const start = time + warning;
      const end = start + (WIDTH + w) / horizontalSpeed + 1 / 30;
      // High flyers also conflict with the slim pose required by a gate.
      // Apply the same conservative reservation to both horizontal variants.
      if (this.reserve('low', start, end)) {
        const fromLeft = Math.random() < 0.5;
        result.push(make(high ? 'high' : 'low', fromLeft ? -w : WIDTH, GROUND_Y - (high ? 54 : 36), w, 16, fromLeft ? horizontalSpeed : -horizontalSpeed, 0, warning));
        this.nextHorizontal = time + (time < 15 ? 5 : time < 35 ? 4.3 : 3.5) - difficulty * 0.7;
      } else this.nextHorizontal = time + 0.25;
    }
    if (time >= this.nextVertical) {
      const heavy = time >= 25 && Math.random() < 0.24;
      const w = heavy ? 52 : random(24, 34), h = heavy ? 36 : random(24, 30);
      result.push(make(heavy ? 'heavy' : 'drop', random(0, WIDTH - w), 36 - h, w, h, 0, verticalSpeed * (heavy ? 0.8 : 1), random(0.45, 0.60)));
      this.nextVertical = time + random(1.0, 1.5) - difficulty * 0.4;
    }
    return result;
  }
}
