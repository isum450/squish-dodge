export type Shape = 'NORMAL' | 'SLIM' | 'FLAT';
export type Mode = 'title' | 'playing' | 'paused' | 'dying' | 'over';
export type GameMode = 'classic' | 'daily';
export type Phase = 1 | 2 | 3 | 4;
export type Theme = 'city' | 'ruins' | 'grid' | 'forest';
export type Rank = 'D' | 'C' | 'B' | 'A' | 'S' | 'S+';
export type SkinId = 'mint' | 'gold' | 'cyber' | 'sakura';
export type AchievementId = 'first_close' | 'orb_hunter' | 'razor_edge' | 'score_600' | 'phase_four' | 'daily_run';
export interface RunStats { gameMode: GameMode; score: number; time: number; closeCalls: number; orbCount: number }
export type Action = 'left' | 'right' | 'slim' | 'flat';
export type Kind = 'drop' | 'gate' | 'heavy' | 'low' | 'high' | 'slant';
export interface Rect { x: number; y: number; w: number; h: number }
export interface Player { x: number; w: number; h: number; shape: Shape; fromW: number; fromH: number; morph: number; facing: number }
interface Projectile extends Rect {
  id: number; vx: number; vy: number; warning: number; near: boolean; awarded: boolean;
}
export interface Slant extends Projectile {
  kind: 'slant';
  readonly startCenterX: number; readonly targetX: number;
  readonly minX: number; readonly maxX: number;
}
export type Obstacle = (Projectile & { kind: Exclude<Kind, 'slant'> }) | Slant;
export interface SquishOrb extends Rect { kind: 'high_star' | 'low_gem'; life: number }
export interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number }
export interface Popup { x: number; y: number; life: number; text: string }
export interface Reservation { kind: 'gate' | 'low'; start: number; end: number }
