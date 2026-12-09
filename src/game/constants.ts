export const WIDTH = 320;
export const HEIGHT = 400;
export const GROUND_Y = 356;
export const HUD_HEIGHT = 36;
export const MORPH_SECONDS = 0.07;
export const FAIRNESS_GAP = 0.9;
export const GATE_BLOCK_CLEARANCE = 6;
export const SHAPES = {
  NORMAL: { w: 32, h: 32, speed: 165 },
  SLIM: { w: 14, h: 60, speed: 175 },
  FLAT: { w: 60, h: 14, speed: 115 },
} as const;
export const COLORS = { bg: '#0f1226', mint: '#4ef58e', vertical: '#ff5a36', low: '#ff3b9a', high: '#38e8ff', ink: '#e9edff', muted: '#8792b0' };
export const STORAGE = { score: 'squish_dodge_best_score', time: 'squish_dodge_best_time', muted: 'squish_dodge_muted' };
export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
