import { ASSET_MANIFEST } from './asset-manifest';
import type { Rect } from './types';

export { ASSET_MANIFEST };
export type AssetKey = keyof typeof ASSET_MANIFEST;
export const TERRAIN_TILES = { surface: { x: 112, y: 0, w: 16, h: 16 }, fill: { x: 112, y: 16, w: 16, h: 16 } } as const;

/** Each sprite can fail independently; no drawImage call sees a pending,
 * broken, or unexpected-size image. A caller can always draw its code fallback. */
export class Assets {
  private images: Partial<Record<AssetKey, HTMLImageElement>> = {};
  private failed = new Set<AssetKey>();
  constructor(createImage: () => HTMLImageElement = () => new Image()) {
    for (const key of Object.keys(ASSET_MANIFEST) as AssetKey[]) {
      try {
        const image = createImage();
        this.images[key] = image;
        image.decoding = 'async';
        image.onerror = () => { this.failed.add(key); };
        image.src = ASSET_MANIFEST[key].url;
      } catch { this.failed.add(key); }
    }
  }
  get(key: AssetKey): HTMLImageElement | undefined {
    const image = this.images[key], spec = ASSET_MANIFEST[key];
    return !this.failed.has(key) && image?.complete && image.naturalWidth === spec.width && image.naturalHeight === spec.height ? image : undefined;
  }
  draw(ctx: CanvasRenderingContext2D, key: AssetKey, frame: number, dest: Rect, flip = false, trim = true,
       image: CanvasImageSource | undefined = this.get(key)): boolean {
    if (!image) return false;
    const spec = ASSET_MANIFEST[key];
    const index = Math.max(0, Math.min(spec.frames - 1, Math.floor(frame)));
    const crop = trim ? spec.crops[index] : { x: 0, y: 0, w: spec.frameWidth, h: spec.frameHeight };
    const sx = index * spec.frameWidth + crop.x;
    const x = Math.round(dest.x), y = Math.round(dest.y), w = Math.round(dest.w), h = Math.round(dest.h);
    ctx.save();
    try {
      if (flip) { ctx.translate(x + w, 0); ctx.scale(-1, 1); }
      ctx.drawImage(image, sx, crop.y, crop.w, crop.h, flip ? 0 : x, y, w, h);
      return true;
    } catch { return false; }
    finally { ctx.restore(); }
  }
}
