export type Shape = 'NORMAL' | 'SLIM' | 'FLAT';
export type Mode = 'title' | 'playing' | 'paused' | 'dying' | 'over';
export type Action = 'left' | 'right' | 'slim' | 'flat';
export type Kind = 'drop' | 'gate' | 'heavy' | 'low' | 'high';
export interface Rect { x: number; y: number; w: number; h: number }
export interface Player { x: number; w: number; h: number; shape: Shape; fromW: number; fromH: number; morph: number; facing: number }
export interface Obstacle extends Rect {
  id: number; kind: Kind; vx: number; vy: number; warning: number; near: boolean; awarded: boolean;
}
export interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number }
export interface Popup { x: number; y: number; life: number; text: string }
export interface Reservation { kind: 'gate' | 'low'; start: number; end: number }
