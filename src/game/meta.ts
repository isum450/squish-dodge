import { ACHIEVEMENTS, RANKS, SKINS, STORAGE } from './constants';
import { todayDateKey } from './rng';
import type { AchievementId, Rank, RunStats, SkinId } from './types';

export function rankForScore(score: number): Rank {
  let result: Rank = 'D';
  for (const { rank, min } of RANKS) if (score >= min) result = rank;
  return result;
}

export function nextGoal(score: number, bestScore: number): string {
  const next = RANKS.find(r => r.min > score);
  if (bestScore > score && (!next || bestScore < next.min)) return `최고 기록까지 ${bestScore - score}점!`;
  return next ? `다음 랭크(${next.rank})까지 ${next.min - score}점!` : '최고 랭크 S+ 달성!';
}

export interface DailyRecord { date: string; bestScore: number; bestTime: number }
type Store = Pick<Storage, 'getItem' | 'setItem'>;
function browserStore(): Store | undefined { try { return globalThis.localStorage; } catch { return undefined; } }
function safeNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

/** Saved achievements and the daily board have independent reset lifetimes. */
export class Meta {
  readonly achievements = new Set<AchievementId>();
  private selected: SkinId = 'mint';
  private daily?: DailyRecord;

  constructor(private store = browserStore(), readonly today = todayDateKey) {
    const data = this.read(STORAGE.meta);
    if (Array.isArray(data.achievements)) {
      for (const { id } of ACHIEVEMENTS) if (data.achievements.includes(id)) this.achievements.add(id);
    }
    if (typeof data.skin === 'string' && this.isUnlocked(data.skin as SkinId)) this.selected = data.skin as SkinId;
  }

  private read(key: string): Record<string, unknown> {
    try {
      const value = JSON.parse(this.store?.getItem(key) ?? 'null');
      if (value && typeof value === 'object') return value;
    } catch { /* Storage may be disabled or contain an incomplete save. */ }
    return {};
  }

  private write(key: string, data: unknown): void {
    try { this.store?.setItem(key, JSON.stringify(data)); }
    catch {
      // Some private contexts can still read an old save after rejecting a
      // write. Subsequent reads must not roll back this session's progress.
      this.store = undefined;
    }
  }

  private save(): void {
    this.write(STORAGE.meta, { achievements: [...this.achievements], skin: this.selected });
  }

  get skin(): SkinId { return this.selected; }
  isUnlocked(id: SkinId): boolean {
    if (!Object.hasOwn(SKINS, id)) return false;
    const badge = SKINS[id].badge;
    return !badge || this.achievements.has(badge);
  }

  selectSkin(id: SkinId): boolean {
    if (!this.isUnlocked(id)) return false;
    if (this.selected !== id) { this.selected = id; this.save(); }
    return true;
  }

  evaluate(stats: RunStats): AchievementId[] {
    const earned: AchievementId[] = [];
    for (const { id, achieved } of ACHIEVEMENTS) {
      if (!this.achievements.has(id) && achieved(stats)) {
        this.achievements.add(id);
        earned.push(id);
      }
    }
    if (earned.length) this.save();
    return earned;
  }

  dailyRecord(): DailyRecord {
    const date = this.today();
    const saved = this.read(STORAGE.daily);
    if (saved.date === date) {
      this.daily = { date, bestScore: Math.floor(safeNumber(saved.bestScore)), bestTime: safeNumber(saved.bestTime) };
    } else if (this.daily?.date !== date) {
      this.daily = { date, bestScore: 0, bestTime: 0 };
      if (saved.date) this.write(STORAGE.daily, this.daily);
    }
    return { ...this.daily };
  }

  recordDaily(result: DailyRecord): void {
    // A game paused across midnight may still show its own result. Never post
    // that score to today's board or overwrite a newer run from a second tab.
    const current = this.dailyRecord();
    if (result.date !== current.date) return;
    this.daily = {
      date: current.date,
      bestScore: Math.max(current.bestScore, Math.floor(safeNumber(result.bestScore))),
      bestTime: Math.max(current.bestTime, safeNumber(result.bestTime)),
    };
    this.write(STORAGE.daily, this.daily);
  }

  resetDaily(): void {
    this.daily = { date: this.today(), bestScore: 0, bestTime: 0 };
    this.write(STORAGE.daily, this.daily);
  }
}
