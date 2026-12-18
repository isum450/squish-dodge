import type { GameMode, Rank } from './types';

interface Result {
  score: number; time: number; bestScore: number; newRecord: boolean;
  gameMode?: GameMode; dailyDate?: string; rank?: Rank; phase?: number; closeCalls?: number; orbCount?: number;
}
const safe = (value: number) => Number.isFinite(value) ? Math.max(0, value) : 0;
export function formatShareText(result: Result, url = ''): string {
  const lines = ['🐸 SQUISH DODGE', `SCORE ${Math.floor(safe(result.score)).toString().padStart(5, '0')} · TIME ${safe(result.time).toFixed(1)}s`];
  if (result.newRecord) lines.push(result.gameMode === 'daily' ? 'DAILY BEST!' : 'NEW RECORD!');
  lines.push(`BEST ${Math.floor(safe(result.bestScore))}`);
  if (result.gameMode) {
    const date = result.dailyDate && /^\d{4}-\d{2}-\d{2}$/.test(result.dailyDate) ? ' ' + result.dailyDate : '';
    lines.push(result.gameMode === 'daily' ? 'DAILY RUN' + date : 'CLASSIC');
  }
  const details = [
    result.rank && `RANK ${result.rank}`,
    result.phase !== undefined && `PHASE ${Math.floor(safe(result.phase))}`,
    result.closeCalls !== undefined && `CLOSE ${Math.floor(safe(result.closeCalls))}`,
    result.orbCount !== undefined && `ORB ${Math.floor(safe(result.orbCount))}`,
  ].filter(Boolean);
  if (details.length) lines.push(details.join(' · '));
  try { const parsed = new URL(url); if (['http:', 'https:'].includes(parsed.protocol) && parsed.hostname && !parsed.username && !parsed.password) lines.push(parsed.href); } catch { /* Omit non-web URLs. */ }
  return lines.join('\n');
}
export interface SharePorts {
  clipboard?: (text: string) => Promise<void>;
  legacyCopy: (text: string) => boolean;
  nativeShare?: (text: string) => Promise<void>;
}
export async function shareResult(text: string, ports: SharePorts): Promise<'copied' | 'shared' | 'failed'> {
  try { if (ports.clipboard) { await ports.clipboard(text); return 'copied'; } } catch { /* Try the legacy clipboard path next. */ }
  try { if (ports.legacyCopy(text)) return 'copied'; } catch { /* Try the native share sheet next. */ }
  try { if (ports.nativeShare) { await ports.nativeShare(text); return 'shared'; } } catch { /* Cancellation and denied permissions are normal failures. */ }
  return 'failed';
}
export function legacyCopyText(text: string): boolean {
  const previous = document.activeElement as HTMLElement | null, area = document.createElement('textarea');
  area.value = text; area.readOnly = true; area.setAttribute('aria-hidden', 'true');
  area.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
  document.body.append(area);
  try { area.select(); return document.execCommand('copy'); }
  finally { area.remove(); previous?.focus({ preventScroll: true }); }
}
