import { ACHIEVEMENTS, COLORS, GROUND_Y, HEIGHT, PHASE_LABELS, SKINS, WIDTH } from './constants';
import type { Engine } from './engine';
import type { Obstacle, SkinId, Slant, SquishOrb } from './types';
import { Assets, type AssetKey } from './assets';
import { createLayer, drawGround, drawTitle, Scene } from './scene';
import type { Preferences } from './settings';

interface SpriteEffect { kind: 'dust' | 'confetti'; x: number; y: number; age: number; seed: number }

// Pixel Adventure uses precisely these four greens across all five frog sheets.
// Preserve the transparent margins, dark outline, white eyes and red markings.
const FROG_TONES = new Map([
  [0xa4cc42, 'light'], [0x72a11d, 'color'], [0x28860f, 'shade'], [0x076029, 'edge'],
] as const);

export class Renderer {
  readonly ctx: CanvasRenderingContext2D;
  private scene = new Scene();
  private tints = new Map<string, CanvasImageSource | null>();
  private lastGame?: Engine;
  private lastShape = 'NORMAL';
  private lastBonus = 0;
  private lastTime = 0;
  private lastClock = 0;
  private effects: SpriteEffect[] = [];
  constructor(canvas: HTMLCanvasElement, readonly assets = new Assets(), private preferences: Pick<Preferences, 'shake'> = { shake: true }) {
    canvas.width = WIDTH; canvas.height = HEIGHT;
    this.ctx = canvas.getContext('2d')!; this.ctx.imageSmoothingEnabled = false;
  }
  private rect(x: number, y: number, w: number, h: number, color: string): void {
    this.ctx.fillStyle = color; this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  private text(text: string, x: number, y: number, size = 8, color: string = COLORS.ink, align: CanvasTextAlign = 'left'): void {
    this.ctx.fillStyle = color; this.ctx.font = `bold ${size}px Galmuri11, monospace`; this.ctx.textAlign = align; this.ctx.fillText(text, Math.round(x), Math.round(y));
  }
  draw(game: Engine, clock: number): void {
    const c = this.ctx;
    this.updateEffects(game, clock);
    c.clearRect(0, 0, WIDTH, HEIGHT); this.rect(0, 0, WIDTH, HEIGHT, COLORS.bg);
    c.save();
    if (this.preferences.shake && game.shake > 0) c.translate(Math.round((Math.random() - 0.5) * game.shake * 16), Math.round((Math.random() - 0.5) * game.shake * 16));
    const title = game.mode === 'title', sceneTime = title ? clock : game.time;
    const terrain = this.assets.get('terrain');
    if (!this.scene.draw(c, game.theme, game.phase, title, sceneTime, terrain)) {
      this.background(sceneTime);
      if (title) drawTitle(c);
      drawGround(c, terrain);
    }
    if (!title) this.statusStrip(game);
    c.save(); c.beginPath(); c.rect(0, 36, WIDTH, 320); c.clip();
    if (game.mode === 'playing') this.messages(game);
    if (game.mode !== 'over') {
      if (game.orb) this.orb(game.orb, game.time);
      for (const o of game.obstacles) this.obstacle(o, sceneTime);
      if (game.mode === 'dying' && game.hitstop <= 0) {
        // Keep the 96px frame's transparent margins: the burst expands naturally.
        this.assets.draw(c, 'disappear', Math.floor(game.deathProgress * 7), { x: game.player.x - 48, y: GROUND_Y - game.player.h / 2 - 48, w: 96, h: 96 }, false, false);
      } else this.player(game, clock);
      for (const o of game.obstacles) if (o.kind === 'slant' && o.warning > 0) this.landing(o, sceneTime);
    }
    this.drawEffects();
    for (const p of game.particles) { c.globalAlpha = Math.min(1, p.life / p.max * 2); this.rect(p.x, p.y, p.size, p.size, p.color); }
    c.globalAlpha = 1;
    for (const p of game.popups) {
      c.globalAlpha = Math.min(1, p.life * 3); this.text(p.text, p.x, p.y, 12, '#ffe477', 'center');
    }
    c.restore();
    c.restore();
  }
  private statusStrip(game: Engine): void {
    this.rect(0, 376, WIDTH, 20, '#0d1328');
    this.rect(0, 376, WIDTH, 1, '#384567');
    for (const x of [88, 139, 231]) this.rect(x, 381, 1, 11, '#384567');
    this.text(game.player.shape, 44, 391, 11, SKINS[game.meta.skin].color, 'center');
    this.text(`P${game.phase}`, 114, 391, 11, '#bdc6f9', 'center');
    this.text(`CLOSE ${game.closeCalls}`, 185, 391, 11, '#ffacdb', 'center');
    this.text(`ORB ${game.orbCount}`, 276, 391, 11, '#ffe477', 'center');
  }
  private messages(game: Engine): void {
    // Banners sit under both the warning band and the projectile drawing pass.
    const c = this.ctx;
    if (game.phaseBanner > 0) {
      c.globalAlpha = Math.min(1, game.phaseBanner / 0.42, (1.8 - game.phaseBanner) / 0.13 + 0.1);
      this.rect(68, 64, 184, 19, '#11152f');
      for (const x of [68, 250]) this.rect(x, 64, 2, 19, '#ffe477');
      this.text(`PHASE ${game.phase} · ${PHASE_LABELS[game.phase - 1]}`, 160, 78, 11, '#ffe477', 'center');
      c.globalAlpha = 1;
    }
    if (game.badge) {
      const name = ACHIEVEMENTS.find(a => a.id === game.badge)!.name;
      c.globalAlpha = Math.min(1, game.badgeTime / 0.35);
      this.rect(75, 87, 170, 18, '#11152f');
      this.text(`BADGE: ${name}`, 160, 100, 11, '#a7ffca', 'center');
      c.globalAlpha = 1;
    }
  }
  private orb(orb: SquishOrb, time: number): void {
    const { x, y } = orb;
    const high = orb.kind === 'high_star';
    const color = high ? '#ffe477' : '#54ffe4';
    if (orb.life <= 1.5 && Math.floor(time * 10) % 2) this.ctx.globalAlpha = 0.32;
    if (high) {
      // Five-point star with a warm lower bevel.
      this.rect(x + 5, y, 2, 10, color); this.rect(x + 4, y + 2, 4, 7, color);
      this.rect(x, y + 4, 12, 2, color); this.rect(x + 2, y + 6, 8, 2, color);
      this.rect(x + 3, y + 8, 6, 2, '#ffad3e');
      this.rect(x + 2, y + 10, 2, 2, color); this.rect(x + 8, y + 10, 2, 2, color);
      this.rect(x + 4, y + 4, 3, 2, '#fffade');
    } else {
      this.rect(x + 2, y, 8, 2, color); this.rect(x, y + 2, 12, 3, color);
      this.rect(x + 1, y + 5, 10, 2, '#29ceb8'); this.rect(x + 3, y + 7, 6, 2, '#29ceb8');
      this.rect(x + 5, y + 9, 2, 2, color); this.rect(x + 5, y + 4, 2, 5, color);
      this.rect(x + 2, y + 2, 4, 2, '#e1fff9');
    }
    for (let i = 0; i < 3; i++) this.rect(x + 5 - i * 2, y - 9 + (high ? i : 2 - i) * 2, 2 + i * 4, 2, color);
    this.ctx.globalAlpha = 1;
  }
  private tintedSheet(key: AssetKey, id: SkinId): CanvasImageSource | null {
    const cacheKey = id + ':' + key;
    const cached = this.tints.get(cacheKey);
    if (cached !== undefined) return cached;
    const image = this.assets.get(key);
    if (!image) return null; // A pending image can become ready on the next frame.
    const layer = createLayer(image.naturalWidth, image.naturalHeight);
    if (layer) {
      try {
        const { canvas, ctx } = layer;
        ctx.drawImage(image, 0, 0);
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const rgb = new Map<number, number>();
        for (const [from, tone] of FROG_TONES) rgb.set(from, parseInt(SKINS[id][tone].slice(1), 16));
        const d = pixels.data;
        for (let i = 0; i < d.length; i += 4) {
          const tint = rgb.get((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
          if (d[i + 3] === 0 || tint === undefined) continue;
          d[i] = tint >> 16; d[i + 1] = (tint >> 8) & 255; d[i + 2] = tint & 255;
        }
        ctx.putImageData(pixels, 0, 0);
        this.tints.set(cacheKey, canvas);
        return canvas;
      } catch { /* Fall through to palette-based pixel art on canvas readback failure. */ }
    }
    this.tints.set(cacheKey, null);
    return null;
  }
  private player(game: Engine, clock: number): void {
    const p = game.player, w = Math.round(p.w), h = Math.round(p.h), x = Math.round(p.x - w / 2), y = GROUND_Y - h;
    const pose: AssetKey = game.mode === 'dying' ? 'hit' : p.shape === 'SLIM' ? 'jump' : p.shape === 'FLAT' ? 'fall' : game.mode === 'playing' && game.input.direction !== 0 ? 'run' : 'idle';
    const animationTime = game.mode === 'title' ? clock : game.time;
    const frames = pose === 'idle' ? 11 : pose === 'run' ? 12 : pose === 'hit' ? 7 : 1;
    const frame = pose === 'hit' ? Math.floor((0.08 - game.hitstop) * 20) : Math.floor(animationTime * 20) % frames;
    // Per-frame alpha crops remove Run's varying 3..4px bottom padding.
    // The destination always ends at 356, including stretched/squashed poses.
    const id = game.meta.skin, palette = SKINS[id];
    if (id === 'mint') {
      if (this.assets.draw(this.ctx, pose, frame, { x, y, w, h }, p.facing < 0)) return;
    } else {
      const sheet = this.tintedSheet(pose, id);
      if (sheet && this.assets.draw(this.ctx, pose, frame, { x, y, w, h }, p.facing < 0, true, sheet)) return;
    }
    this.rect(x + 3, y, w - 6, h, palette.edge); this.rect(x, y + 3, w, h - 6, palette.edge);
    this.rect(x + 2, y + 4, w - 4, h - 7, palette.color); this.rect(x + 5, y + 2, w - 10, 3, palette.light);
    this.rect(x + 3, y + h - 6, w - 6, 3, palette.shade);
    const center = p.x + p.facing * 2, eyeY = y + Math.min(12, h * 0.32);
    if (p.shape === 'FLAT') {
      this.rect(center - 9, eyeY, 5, 2, '#112b30'); this.rect(center + 4, eyeY, 5, 2, '#112b30');
    } else {
      const gap = w < 20 ? 3 : 7, eh = p.shape === 'SLIM' ? 9 : 6;
      this.rect(center - gap - 2, eyeY, 4, eh, '#112b30'); this.rect(center + gap - 2, eyeY, 4, eh, '#112b30');
      this.rect(center - gap - 1 + p.facing, eyeY + 1, 1, 2, '#e9ffed'); this.rect(center + gap - 1 + p.facing, eyeY + 1, 1, 2, '#e9ffed');
    }
    this.rect(center - 2, eyeY + (p.shape === 'SLIM' ? 14 : p.shape === 'FLAT' ? 4 : 10), 4, 2, '#112b30');
    if (game.mode === 'title' && Math.sin(clock * 3) > 0) this.rect(x - 4, GROUND_Y - 2, 3, 2, palette.light);
  }
  private landing(o: Slant, clock: number): void {
    const color = Math.floor(clock * 9) % 2 ? '#ff9f43' : '#ffe477';
    const x = o.targetX;
    // Keep both tips visible even while the frog is standing on the target.
    for (const side of [-1, 1]) {
      const edge = x + 18 * side;
      this.rect(edge - 2, GROUND_Y - 10, 5, 10, '#492039');
      this.rect(edge - 1, GROUND_Y - 9, 3, 8, color);
      this.rect(side < 0 ? edge : edge - 6, GROUND_Y - 3, 7, 2, color);
    }
  }
  private obstacle(o: Obstacle, clock: number): void {
    const horizontal = o.kind === 'low' || o.kind === 'high';
    const color = horizontal ? o.kind === 'low' ? COLORS.low : COLORS.high : o.kind === 'slant' ? '#ff9f43' : COLORS.vertical;
    if (o.warning > 0) {
      const blink = Math.floor(clock * 9) % 2 === 0;
      this.ctx.globalAlpha = blink ? 1 : 0.57;
      if (horizontal) {
        for (let x = 0; x < WIDTH; x += 9) this.rect(x, o.y + 8, 4, 1, color);
        this.rect(o.vx > 0 ? 0 : 286, o.y - 2, 34, 20, '#24243c');
        this.text(o.vx > 0 ? '! ▶' : '◀ !', o.vx > 0 ? 3 : 289, o.y + 11, 10, color);
      } else {
        if (o.kind === 'slant') {
          const k = (o.targetX - o.startCenterX) / (GROUND_Y - 36);
          const offset = (clock * 36) % 10;
          const end = GROUND_Y - 10;
          for (let y = 60 + Math.floor(offset); y < end; y += 10) {
            const x = o.startCenterX + k * (y - 36);
            this.rect(x - 1, y, 2, Math.min(3, end - y), color);
            if (y + 3 < end) this.rect(x + 3 * k - 1, y + 3, 2, Math.min(2, end - y - 3), '#ffe477');
          }
        }
        this.rect(o.x, 38, o.w, 3, color);
        this.rect(o.x, 38, 1, 22, color); this.rect(o.x + o.w - 1, 38, 1, 22, color);
        this.text('!', o.x + o.w / 2, 54, 12, color, 'center');
      }
      this.ctx.globalAlpha = 1; return;
    }
    if (o.kind === 'slant') {
      for (let i = 0; i < 5; i++) {
        const d = 11 + 5 * i;
        this.rect(o.x + 12 - d * o.vx / o.vy - (5 - i), o.y + 12 - d, 10 - i * 2, 4, i % 2 ? '#ffe477' : '#ff9f43');
      }
    }
    if (this.spriteObstacle(o, clock)) return;
    if (horizontal) {
      const left = o.vx > 0, x = o.x, y = o.y;
      this.rect(x + 3, y + 3, o.w - 6, 10, color);
      this.rect(left ? x + o.w - 7 : x, y + 6, 7, 4, color);
      this.rect(left ? x : x + o.w - 3, y, 3, 16, color);
      this.rect(x + 7, y + 5, 10, 2, '#ffe9fa');
      this.rect(left ? x - 7 : x + o.w + 2, y + 6, 5, 4, '#ffe477');
    } else {
      this.rect(o.x, o.y, o.w, o.h, '#942f35'); this.rect(o.x + 1, o.y + 1, o.w - 2, o.h - 4, color);
      this.rect(o.x + 3, o.y + 3, o.w - 6, 3, '#ffad66');
      if (o.kind === 'heavy') { this.text('×', o.x + o.w / 2, o.y + 26, 22, '#942f35', 'center'); }
      else { this.rect(o.x + 5, o.y + 11, 3, 3, '#942f35'); this.rect(o.x + o.w - 8, o.y + 11, 3, 3, '#942f35'); }
    }
  }
  private background(clock: number): void {
    const c = this.ctx, image = this.assets.get('bg');
    c.save(); c.beginPath(); c.rect(0, 36, WIDTH, GROUND_Y - 36); c.clip();
    if (image) {
      const offset = Math.floor(clock * 6) % 64;
      for (let x = 0; x < WIDTH; x += 64) for (let y = 36 - 64 + offset; y < GROUND_Y; y += 64) c.drawImage(image, x, y);
      this.rect(0, 36, WIDTH, GROUND_Y - 36, 'rgba(12, 16, 36, 0.58)');
    } else {
      for (let x = 0; x < WIDTH; x += 20) this.rect(x, 36, 1, 320, '#171c35');
      for (let y = 36; y < GROUND_Y; y += 20) this.rect(0, y, WIDTH, 1, '#171c35');
      for (let i = 0; i < 35; i++) {
        const x = (i * 79 + 19) % WIDTH, y = 42 + ((i * 47 + clock * (i % 3 + 1) * 2) % 306);
        this.rect(x, y, 1, 1, i % 3 ? '#3b4567' : '#687a97');
      }
    }
    c.restore();
  }
  private spriteObstacle(o: Obstacle, clock: number): boolean {
    const c = this.ctx;
    if (o.kind === 'gate') {
      if (!this.assets.get('block')) return false;
      const x = Math.round(o.x), y = Math.round(o.y), w = Math.round(o.w), h = Math.round(o.h);
      c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
      for (let tx = x; tx < x + w; tx += 16) for (let ty = y; ty < y + h; ty += 16) this.assets.draw(c, 'block', 0, { x: tx, y: ty, w: 16, h: 16 });
      c.strokeStyle = '#ffad66'; c.lineWidth = 1; c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      c.restore(); return true;
    }
    const horizontal = o.kind === 'low' || o.kind === 'high';
    const key: AssetKey = o.kind === 'low' ? 'saw' : o.kind === 'high' ? 'ball' : o.kind === 'heavy' || o.kind === 'slant' ? 'spike' : 'rock';
    if (!this.assets.get(key)) return false;
    c.save();
    let drawn: boolean;
    if (horizontal) {
      const size = o.kind === 'low' ? 22 : 20, cx = o.x + o.w / 2, cy = o.y + o.h / 2;
      // Colors remain readable even in the same frame as a vertical block.
      const color = o.kind === 'low' ? COLORS.low : COLORS.high;
      this.rect(o.vx > 0 ? cx - 26 : cx, cy - 1, 26, 2, color);
      this.rect(o.vx > 0 ? cx - 20 : cx + 8, cy + 3, 12, 1, color);
      if (o.kind === 'high') { c.translate(Math.round(cx), Math.round(cy)); c.rotate(clock * 4); drawn = this.assets.draw(c, key, 0, { x: -size / 2, y: -size / 2, w: size, h: size }); }
      else drawn = this.assets.draw(c, key, Math.floor(clock * 20) % 8, { x: cx - size / 2, y: cy - size / 2, w: size, h: size });
    } else {
      const blink = (clock + o.id * 0.17) % 2.6;
      const frame = blink < 2.4 ? 0 : Math.min(3, 1 + Math.floor((blink - 2.4) * 15));
      drawn = this.assets.draw(c, key, frame, o);
      if (drawn) {
        const color = o.kind === 'slant' ? '#ff9f43' : COLORS.vertical;
        for (const edge of [o.x, o.x + o.w - 5]) this.rect(edge, o.y + o.h - 1, 5, 1, color);
      }
    }
    c.restore(); return drawn;
  }
  private updateEffects(game: Engine, clock: number): void {
    const dt = game.mode === 'paused' ? 0 : Math.max(0, Math.min(0.05, clock - this.lastClock));
    if (game !== this.lastGame || game.time < this.lastTime) {
      this.effects = []; this.lastShape = game.player.shape; this.lastBonus = game.bonus;
    }
    for (const e of this.effects) e.age += dt;
    this.effects = this.effects.filter(e => e.age < (e.kind === 'dust' ? 0.3 : 0.75));
    if (game.player.shape !== this.lastShape) {
      for (const seed of [-1, 1]) this.effects.push({ kind: 'dust', x: game.player.x, y: GROUND_Y, age: 0, seed });
    }
    if (game.bonus > this.lastBonus) {
      for (let seed = 0; seed < 8; seed++) this.effects.push({ kind: 'confetti', x: game.player.x, y: GROUND_Y - game.player.h - 4, age: 0, seed });
    }
    this.lastGame = game; this.lastShape = game.player.shape; this.lastBonus = game.bonus; this.lastTime = game.time; this.lastClock = clock;
  }
  private drawEffects(): void {
    const c = this.ctx;
    for (const e of this.effects) {
      c.save();
      if (e.kind === 'dust') {
        c.globalAlpha = Math.max(0, 1 - e.age / 0.3);
        this.assets.draw(c, 'dust', 0, { x: e.x + e.seed * (8 + e.age * 60) - 7, y: e.y - 8 - e.age * 8, w: 14 + e.age * 20, h: 8 });
      } else {
        c.globalAlpha = Math.min(1, (0.75 - e.age) * 4);
        const angle = e.seed * Math.PI / 4;
        const x = e.x + Math.cos(angle) * e.age * 65, y = e.y - e.age * 65 + Math.sin(angle) * e.age * 30 + e.age * e.age * 75;
        c.translate(Math.round(x), Math.round(y)); c.rotate(e.age * (e.seed % 2 ? 8 : -8));
        this.assets.draw(c, 'confetti', (e.seed + Math.floor(e.age * 20)) % 6, { x: -2, y: -2, w: 4, h: 4 });
      }
      c.restore();
    }
  }
}
