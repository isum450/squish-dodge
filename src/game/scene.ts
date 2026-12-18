import { TERRAIN_TILES } from './assets';
import { clamp, COLORS, GROUND_Y, HEIGHT, HUD_HEIGHT, WIDTH } from './constants';
import { dailySeedFromDate, mulberry32 } from './rng';
import type { GameMode, Phase, Theme } from './types';

export const THEMES: readonly Theme[] = ['city', 'ruins', 'grid', 'forest'];

export function chooseTheme(mode: GameMode, date: string): Theme {
  const random = mode === 'daily' ? mulberry32(dailySeedFromDate(date) ^ 0x736b7921) : Math.random;
  return THEMES[Math.floor(random() * THEMES.length)];
}

type Brush = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
interface Layer { canvas: HTMLCanvasElement | OffscreenCanvas; ctx: Brush }

export function createLayer(w: number, h: number): Layer | undefined {
  // Detached canvases also work on WebKit versions without OffscreenCanvas.
  try {
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d');
    if (ctx) { ctx.imageSmoothingEnabled = false; return { canvas, ctx }; }
  } catch { /* Try a detached DOM canvas. */ }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) { ctx.imageSmoothingEnabled = false; return { canvas, ctx }; }
  } catch { /* The renderer can still draw the original tiled backdrop. */ }
}

// Each row is a seven-bit silhouette. Bevel only exposed edges so neighbouring
// cells merge into solid letters, including the counters in D, O and Q.
const GLYPHS: Record<string, number[]> = {
  S: [62, 127, 96, 126, 63, 3, 127, 62],
  Q: [62, 127, 99, 99, 107, 111, 126, 61],
  U: [99, 99, 99, 99, 99, 99, 127, 62],
  I: [15, 15, 6, 6, 6, 6, 15, 15],
  H: [99, 99, 99, 127, 127, 99, 99, 99],
  D: [124, 126, 103, 99, 99, 103, 126, 124],
  O: [62, 127, 99, 99, 99, 99, 127, 62],
  G: [62, 127, 96, 111, 111, 99, 127, 62],
  E: [127, 127, 96, 126, 126, 96, 127, 127],
};
const MINT = ['#f1fff5', '#97ffd0', '#54ffab', '#3de99a', '#1bb981', '#127467', '#0e474d'];
const HONEY = ['#fffdec', '#fff6aa', '#ffe467', '#ffce46', '#ff9f33', '#c35c33', '#692e39'];

function word(ctx: Brush, label: string, top: number, sx: number, colors: string[]): void {
  const letters = [...label].map(char => ({ rows: GLYPHS[char], width: char === 'I' ? 4 : 7 }));
  const width = letters.reduce((n, l) => n + l.width + 1, -1) * sx;
  const baseX = Math.floor((WIDTH - width) / 2);
  const sy = 5;
  // Outline and extrusion pass, then a solid face with a two-pixel cut bevel.
  for (const face of [false, true]) {
    let left = baseX;
    for (const { rows, width: columns } of letters) {
      for (let j = 0; j < rows.length; j++) {
        for (let i = 0; i < columns; i++) {
          const bit = 1 << (columns - i - 1);
          if (!(rows[j] & bit)) continue;
          const x = left + i * sx, y = top + j * sy;
          if (!face) {
            ctx.fillStyle = '#080d23'; ctx.fillRect(x - 2, y - 2, sx + 4, sy + 10);
            continue;
          }
          const above = rows[j - 1] & bit, below = rows[j + 1] & bit;
          const west = rows[j] & (bit << 1), east = rows[j] & (bit >> 1);
          if (!below) {
            ctx.fillStyle = colors[6]; ctx.fillRect(x, y + sy, sx, 6);
            ctx.fillStyle = colors[5]; ctx.fillRect(x, y + sy, sx, 3);
          }
          ctx.fillStyle = colors[j < 2 ? 1 : j < 4 ? 2 : 3]; ctx.fillRect(x, y, sx, sy);
          if (!west) { ctx.fillStyle = colors[1]; ctx.fillRect(x, y, 2, sy); }
          if (!east) { ctx.fillStyle = colors[4]; ctx.fillRect(x + sx - 2, y, 2, sy); }
          if (!above) { ctx.fillStyle = colors[0]; ctx.fillRect(x, y, sx, 2); }
          if (!below) { ctx.fillStyle = colors[4]; ctx.fillRect(x, y + sy - 2, sx, 2); }
        }
      }
      left += (columns + 1) * sx;
    }
  }
}

export function drawTitle(ctx: Brush): void {
  word(ctx, 'SQUISH', 49, 6, MINT);
  word(ctx, 'DODGE', 99, 6, HONEY);
  for (const [x, y, r] of [[16, 61, 3], [293, 119, 5], [27, 125, 4], [304, 82, 2]]) {
    ctx.fillStyle = y < 90 ? MINT[1] : HONEY[1];
    ctx.fillRect(x - r, y, 2 * r + 1, 1); ctx.fillRect(x, y - r, 1, 2 * r + 1);
    ctx.fillRect(x - 1, y - 1, 3, 3);
  }
}

export function drawGround(ctx: Brush, image?: HTMLImageElement): void {
  if (image) {
    try {
      for (let y = GROUND_Y; y < HEIGHT; y += 16) {
        const t = y === GROUND_Y ? TERRAIN_TILES.surface : TERRAIN_TILES.fill;
        for (let x = 0; x < WIDTH; x += 16) ctx.drawImage(image, t.x, t.y, t.w, t.h, x, y, 16, 16);
      }
      return;
    } catch { /* A revoked or undecodable image still gets a solid floor. */ }
  }
  ctx.fillStyle = COLORS.mint; ctx.fillRect(0, GROUND_Y, WIDTH, 3);
  ctx.fillStyle = '#202942'; ctx.fillRect(0, GROUND_Y + 3, WIDTH, HEIGHT - GROUND_Y - 3);
  for (let row = 0; row < 3; row++) for (let x = -16; x < WIDTH; x += 32) {
    const left = x + (row % 2) * 16, top = GROUND_Y + 5 + row * 14;
    ctx.fillStyle = '#2d3855'; ctx.fillRect(left, top, 30, 11);
    ctx.fillStyle = '#3a4866'; ctx.fillRect(left + 2, top + 2, 25, 1);
  }
}

type Palette = {
  sky: string; haze: string; horizon: string; glow: string; far: string; mid: string;
  near: string; rim: string; light: string; warm: string;
};
export const PALETTES: Record<Phase, Palette> = {
  1: { sky: '#0b1026', haze: '#172244', horizon: '#25315b', glow: '#2b355f', far: '#1e294b',
       mid: '#141f3b', near: '#0e1731', rim: '#222e56', light: '#627aa4', warm: '#88748a' },
  2: { sky: '#160e2d', haze: '#281b48', horizon: '#40295b', glow: '#492a60', far: '#302050',
       mid: '#20153b', near: '#150f2d', rim: '#38265a', light: '#8c70ab', warm: '#98677c' },
  3: { sky: '#210e24', haze: '#391631', horizon: '#552139', glow: '#60223b', far: '#431b34',
       mid: '#30132b', near: '#200f24', rim: '#4c1f39', light: '#a15e78', warm: '#ac795e' },
  4: { sky: '#100d32', haze: '#201b51', horizon: '#302974', glow: '#332d78', far: '#252259',
       mid: '#1a1740', near: '#0f102e', rim: '#2b266c', light: '#657ec0', warm: '#9672ae' },
};

/** WCAG relative luminance for an sRGB #rrggbb color. */
export function luminance(hex: string): number {
  const linear = (index: number) => {
    const v = parseInt(hex.slice(index, index + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5);
}

export function contrastRatio(a: string, b: string): number {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const GRID_EDGE = 248;
type Light = { x: number; y: number; w: number; color: string } &
  ({ drift?: false } | { drift: true; ph: number });
type Point = [number, number];

class Landscape {
  // A geometry seed belongs solely to the theme, never the phase or run seed.
  private random: () => number;
  readonly lights: Light[] = [];
  constructor(private c: Brush, private p: Palette, theme: Theme) {
    this.random = mulberry32(1733 + THEMES.indexOf(theme));
    this.sky();
    this[theme]();
  }
  private int(min: number, max: number): number { return min + Math.floor(this.random() * (max - min + 1)); }
  private box(x: number, y: number, w: number, h: number, color: string): void {
    this.c.fillStyle = color;
    this.c.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h));
  }
  private line(x: number, y: number, toX: number, toY: number, color: string): void {
    const n = Math.max(1, Math.abs(toX - x), Math.abs(toY - y));
    for (let i = 0; i <= n; i++) this.box(x + (toX - x) * i / n, y + (toY - y) * i / n, 1, 1, color);
  }
  private disc(x: number, y: number, r: number, color: string, striped = false): void {
    for (let h = -r; h <= r; h++) {
      if (striped && h > -3 && h % 6 < 2) continue;
      const w = Math.round(Math.sqrt(r * r - h * h));
      this.box(x - w, y + h, 2 * w + 1, 1, color);
    }
  }
  private sky(): void {
    const { sky, haze, horizon, light } = this.p;
    this.box(0, HUD_HEIGHT, WIDTH, GROUND_Y - HUD_HEIGHT, sky);
    // Banded gradients with a few broken pixels at the transitions.
    for (let i = 1; i <= 16; i++) {
      const y = 44 + i * 12;
      this.c.globalAlpha = i <= 8 ? i / 8 : (i - 8) / 8;
      const color = i <= 8 ? haze : horizon;
      this.box(0, y, WIDTH, GROUND_Y - y, color);
      for (let x = i % 3; x < WIDTH; x += 5) this.box(x, y - this.int(1, 3), 2, 1, color);
    }
    this.c.globalAlpha = 1;
    for (let i = 0; i < 85; i++) {
      const x = this.int(2, 317), y = this.int(41, 196);
      this.box(x, y, 1, 1, i % 4 === 0 ? light : this.p.glow);
      if (i % 13 === 0) {
        this.box(x - 1, y, 3, 1, light); this.box(x, y - 1, 1, 3, light);
      }
    }
  }
  private clouds(top: number, count: number, color: string): void {
    for (let i = 0; i < count; i++) {
      const x = this.int(-36, WIDTH), y = top + this.int(0, 55), w = this.int(22, 66);
      this.box(x, y, w, 2, color); this.box(x + 8, y - 2, w / 2, 3, color);
      this.box(x + 11, y - 4, w / 4, 2, color); this.box(x - 7, y + 4, w / 3, 1, color);
    }
  }
  private city(): void {
    const { haze, horizon, glow, far, mid, near, rim, light, warm } = this.p;
    this.c.globalAlpha = 0.56;
    this.clouds(111, 9, horizon); this.clouds(158, 12, glow);
    this.c.globalAlpha = 1;
    for (const [depth, color] of [far, mid, near].entries()) {
      for (let x = -4; x < WIDTH;) {
        const w = this.int(12, 23) + 4 * depth;
        const top = this.int(166, 225) + depth * 38 + Math.min(x, WIDTH - x) * 0.18;
        const side = depth === 2 ? mid : depth === 1 ? rim : horizon;
        this.box(x, top, w, GROUND_Y - top, color);
        this.box(x, top, 3, GROUND_Y - top, side);
        this.box(x + 3, top - 4, w - 6, 4, color);
        if (this.random() < 0.55) {
          const mast = this.int(9, 28);
          this.box(x + 5, top - 9, 6, 6, color);
          this.box(x + 7, top - mast, 1, mast, color);
          this.lights.push({ x: x + 7, y: Math.floor(top - mast - 1), w: 1, color: warm });
        }
        for (let y = top + 5; y < GROUND_Y; y += 7) {
          for (let col = x + 5; col < x + w - 3; col += 5) {
            const chance = this.random();
            if (chance < 0.48) continue;
            this.box(col, y, 2, 3, chance < 0.89 ? side : glow);
            if (chance > 0.967 && depth === 2) {
              this.lights.push({ x: col, y: Math.floor(y), w: 2, color: this.random() < 0.5 ? light : warm });
            }
          }
        }
        if (depth === 1 && w >= 20) this.box(x + w - 4, top + 1, 3, 21, haze);
        x += w + this.int(0, 3);
      }
    }
    // Unbroken parapet beneath the rooftops.
    this.box(0, 349, WIDTH, 7, near); this.box(0, 349, WIDTH, 1, mid);
  }

  private ruins(): void {
    const { haze, horizon, glow, far, mid, near, rim, light } = this.p;
    // A faint broken ribbon of stardust behind the constellation.
    const band = (x: number) => 174 - x * 0.34 + 8 * Math.sin(x / 31);
    this.c.globalAlpha = 0.14;
    for (let x = 0; x < WIDTH; x += 3) {
      const y = band(x), r = 20 + 6 * Math.sin(x / 17);
      for (let i = 0; i < 3; i++) {
        const width = r / (i + 1);
        this.box(x, y - width + this.int(-6, 5), 3, 2 * width + this.int(-5, 5), i ? glow : horizon);
      }
    }
    this.c.globalAlpha = 0.47;
    for (let i = 0; i < 540; i++) {
      const x = this.int(0, WIDTH);
      this.box(x, band(x) + this.int(-22, 22) + this.int(-12, 12), i % 7 ? 1 : 2, 1, i % 10 ? glow : light);
    }
    this.c.globalAlpha = 1;
    const constellation: Point[] = [[29, 105], [66, 89], [99, 106], [86, 137], [64, 129], [66, 89]];
    for (const [i, [x, y]] of constellation.entries()) {
      if (i) this.line(...constellation[i - 1], x, y, horizon);
      this.box(x - 1, y - 1, 3, 3, light);
    }
    // Distant sanctuary with a stepped triangular pediment.
    for (let x = 0; x < WIDTH; x += 4) {
      const y = 217 + Math.abs(x - 180) * 0.36 + this.int(-2, 3);
      this.box(x, y, 4, GROUND_Y - y, far);
    }
    for (let i = 0; i < 3; i++) this.box(146 - i * 3, 215 + i * 3, 68 + i * 6, 3, far);
    for (let i = 0; i < 6; i++) this.box(150 + i * 11, 193, 5, 24, far);
    for (let i = 0; i < 7; i++) this.box(144 + i * 5, 191 - i * 2, 72 - i * 10, 3, far);
    this.box(142, 193, 76, 2, rim);
    this.c.globalAlpha = 0.3; this.clouds(208, 9, glow); this.c.globalAlpha = 1;
    // A near arcade, broken at each end. The arch is built from stepped stones.
    for (const [x, y] of [[3, 214], [240, 229]]) {
      for (let dx = 0; dx <= 68; dx += 2) {
        const rise = Math.floor(Math.sqrt(Math.max(0, 34 ** 2 - (dx - 34) ** 2)) / 3) * 3;
        this.box(x + dx, y - rise - 12, 2, 13 + (dx < 11 || dx > 57 ? rise : 0), mid);
        this.box(x + dx, y - rise - 13, 2, 2, rim);
      }
      this.box(x + 29, y - 48, 12, 5, rim);
      this.box(x + 31, y - 43, 8, 13, mid);
    }
    for (const [x, y] of [[-7, 214], [60, 214], [103, 283], [215, 290], [230, 229], [299, 229]]) {
      const color = y > 250 ? near : mid;
      this.box(x - 4, y, 28, 6, color); this.box(x - 2, y + 6, 24, 4, color);
      this.box(x - 4, y, 28, 1, rim);
      for (let j = y + 10; j < GROUND_Y; j += 14) {
        this.box(x, j, 20, 14, color); this.box(x + 2, j, 2, 13, rim);
        this.box(x + 13, j, 3, 13, near); this.box(x, j + 13, 20, 1, haze);
      }
      for (let i = 0; i < 4; i++) this.box(x + this.int(-4, 20), y + 2, 2, this.int(4, 26), near);
    }
    for (let x = 0; x < WIDTH; x += 8) this.box(x, this.int(326, 346), 10, 33, near);
  }

  private grid(): void {
    const { horizon, glow, far, mid, near, rim, light } = this.p;
    this.c.globalAlpha = 0.3; this.disc(160, 180, 65, glow);
    this.c.globalAlpha = 0.7; this.disc(160, 180, 49, light, true);
    this.c.globalAlpha = 1;
    const edge = GRID_EDGE;
    for (const [layer, color] of [far, mid, near].entries()) {
      const peaks: number[] = [];
      for (let i = 0; i < 12; i++) {
        peaks.push(192 + 17 * layer - this.int(0, 47) + 34 * Math.sin(i / 11 * Math.PI));
      }
      for (let x = 0; x < WIDTH; x += 2) {
        const i = Math.floor(x / 30);
        const y = Math.min(edge, peaks[i] + (peaks[i + 1] - peaks[i]) * (x % 30) / 30 + this.int(-2, 2));
        this.box(x, y, 2, edge - y, color);
        if (peaks[i + 1] > peaks[i]) this.box(x, y, 2, 2, rim);
      }
    }
    this.box(0, edge, WIDTH, GROUND_Y - edge, near);
    this.box(0, edge, WIDTH, 11, mid);
    for (let i = -12; i <= 12; i++) this.line(160 + i * 6, edge, 160 + i * 49, GROUND_Y, rim);
    this.box(0, edge - 3, WIDTH, 5, horizon); this.box(0, edge - 1, WIDTH, 1, glow);
  }

  private forest(): void {
    const { horizon, glow, far, mid, near, light, warm } = this.p;
    this.c.globalAlpha = 0.25; this.disc(228, 119, 48, glow);
    this.c.globalAlpha = 0.5; this.disc(228, 119, 34, glow);
    this.c.globalAlpha = 1; this.disc(228, 119, 25, light);
    this.disc(218, 124, 5, glow); this.disc(226, 131, 3, glow); this.disc(239, 109, 3, glow);
    this.c.globalAlpha = 0.58; this.clouds(118, 10, horizon); this.c.globalAlpha = 1;
    for (const [layer, color] of [far, mid, near].entries()) {
      for (let x = -8; x < WIDTH + 8; x += 4) {
        const base = 213 + layer * 52 + 15 * Math.sin(x / 44 + layer * 3) + Math.min(x, WIDTH - x) * 0.12;
        this.box(x, base, 4, GROUND_Y - base + 6, color);
        if (this.int(0, layer + 1)) continue;
        const height = this.int(21, 61) + layer * 13;
        this.box(x, base - height, 2, height + 7, color);
        for (let i = 0; i < 4; i++) {
          const y = base - height + i * height * 0.17;
          for (let j = 0; j < 6; j++) {
            const r = Math.floor((1 + i * 0.5) * j * height / 64);
            this.box(x - r, y + j * height / 22, r * 2 + 2, height / 22 + 1, color);
          }
        }
      }
      if (layer < 2) {
        this.c.globalAlpha = 0.3;
        this.clouds(214 + 48 * layer, 17, glow);
        this.c.globalAlpha = 1;
      }
    }
    for (let i = 0; i < 17; i++) {
      this.lights.push({ x: this.int(4, 315), y: this.int(225, 345), w: 1, color: i % 3 ? light : warm,
        drift: true, ph: this.random() * 2 * Math.PI });
    }
  }
}

/** One native-size layer per renderer. Moving grid rows and lights are drawn on top. */
export class Scene {
  private layer = createLayer(WIDTH, HEIGHT);
  private key = '';
  private lights: Light[] = [];

  draw(ctx: CanvasRenderingContext2D, theme: Theme, phase: Phase, title: boolean, clock: number, terrain?: HTMLImageElement): boolean {
    if (!this.layer) return false;
    const key = `${theme}-${phase}-${title}-${!!terrain}`;
    try {
      if (this.key !== key) {
        const c = this.layer.ctx;
        c.clearRect(0, 0, WIDTH, HEIGHT);
        c.save(); c.beginPath(); c.rect(0, HUD_HEIGHT, WIDTH, GROUND_Y - HUD_HEIGHT); c.clip();
        this.lights = new Landscape(c, PALETTES[phase], theme).lights;
        if (title) drawTitle(c);
        c.restore();
        drawGround(c, terrain);
        this.key = key;
      }
      ctx.drawImage(this.layer.canvas, 0, 0);
      if (theme === 'grid') {
        ctx.fillStyle = PALETTES[phase].rim;
        for (let i = 0; i < 7; i++) {
          const z = ((i + clock * 0.45) % 7) / 7;
          const y = Math.floor(GRID_EDGE + 2 + (GROUND_Y - GRID_EDGE - 2) * z * z);
          ctx.fillRect(0, y, WIDTH, 1);
        }
      }
      const tick = Math.floor(clock * 2);
      const alpha = ctx.globalAlpha;
      for (let i = 0; i < this.lights.length; i++) {
        const light = this.lights[i];
        const { x, y, w, color } = light;
        if (light.drift) {
          const { ph } = light;
          const dx = clamp(Math.round(x + Math.sin(clock * 0.7 + ph) * 8), 1, WIDTH - 2);
          const dy = clamp(Math.round(y + Math.cos(clock * 0.5 + ph) * 5), HUD_HEIGHT + 2, GROUND_Y - 2);
          ctx.globalAlpha = alpha * (0.65 + 0.3 * Math.sin(clock * 1.8 + ph));
          ctx.fillStyle = color; ctx.fillRect(dx, dy, 1, 1);
        } else if ((tick + i * 3) % 7 < 3) {
          ctx.fillStyle = color; ctx.fillRect(x, y, w, Math.min(w, GROUND_Y - y));
        }
      }
      if (theme === 'forest') ctx.globalAlpha = alpha;
      return true;
    } catch {
      this.layer = undefined;
      return false;
    }
  }
}
