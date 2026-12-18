import type { AchievementId, Phase, Rank, RunStats, SkinId } from './types';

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
export const STORAGE = {
  score: 'squish_dodge_best_score', time: 'squish_dodge_best_time', muted: 'squish_dodge_muted',
  meta: 'squish_dodge_meta_v1', daily: 'squish_dodge_daily_record',
};
export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
export const phaseAt = (time: number): Phase => time < 15 ? 1 : time < 35 ? 2 : time < 60 ? 3 : 4;
export const PHASE_LABELS = ['WARM UP', 'SPEED UP!', 'RUSH!', 'OVERDRIVE!'];
export const RANKS: readonly { rank: Rank; min: number; color: string }[] = [
  { rank: 'D', min: 0, color: '#8792b0' }, { rank: 'C', min: 200, color: '#a7ffca' },
  { rank: 'B', min: 450, color: '#38e8ff' }, { rank: 'A', min: 800, color: '#ff9f43' },
  { rank: 'S', min: 1300, color: '#ff3b9a' }, { rank: 'S+', min: 2000, color: '#ffe477' },
];
export const ACHIEVEMENTS: readonly {
  id: AchievementId; name: string; condition: string; achieved: (stats: RunStats) => boolean;
}[] = [
  { id: 'first_close', name: '아슬아슬 입문', condition: '첫 CLOSE CALL', achieved: s => s.closeCalls >= 1 },
  { id: 'orb_hunter', name: '변형 사냥꾼', condition: '한 판 오브 5개', achieved: s => s.orbCount >= 5 },
  { id: 'razor_edge', name: '면도날 회피', condition: '한 판 CLOSE 5회', achieved: s => s.closeCalls >= 5 },
  { id: 'score_600', name: '아케이드 에이스', condition: '600점 달성', achieved: s => s.score >= 600 },
  { id: 'phase_four', name: '오버드라이브', condition: '60초 생존', achieved: s => s.time >= 60 },
  { id: 'daily_run', name: '오늘의 도전자', condition: 'DAILY 15초 생존', achieved: s => s.gameMode === 'daily' && s.time >= 15 },
];
export interface Skin {
  color: string; light: string; shade: string; edge: string; badge?: AchievementId;
}
export const SKINS: Record<SkinId, Skin> = {
  mint: { color: COLORS.mint, light: '#a7ffca', shade: '#31ba76', edge: '#237d5c' },
  gold: { color: '#ffe477', light: '#fff6c7', shade: '#f6aa37', edge: '#a65825', badge: 'score_600' },
  cyber: { color: '#38e8ff', light: '#bdfaff', shade: '#188dcc', edge: '#285589', badge: 'razor_edge' },
  sakura: { color: '#ff6ec7', light: '#ffd5ef', shade: '#dc429d', edge: '#942d73', badge: 'orb_hunter' },
};
