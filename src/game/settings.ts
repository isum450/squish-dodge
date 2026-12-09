export type TouchPadMode = 'AUTO' | 'ON' | 'OFF';
export const SETTINGS_KEYS = { volume: 'squish_dodge_volume', shake: 'squish_dodge_screen_shake', touch: 'squish_dodge_touch_pad', sfx: 'squish_dodge_sfx_enabled', bgm: 'squish_dodge_bgm_enabled' } as const;
interface Store { getItem(key: string): string | null; setItem(key: string, value: string): void }
function browserStore(): Store | undefined { try { return globalThis.localStorage; } catch { return undefined; } }

export class Preferences {
  volume = 0.7;
  shake = true;
  touch: TouchPadMode = 'AUTO';
  sfxEnabled = true;
  bgmEnabled = true;
  constructor(private store = browserStore()) {
    const volume = this.read(SETTINGS_KEYS.volume);
    if (volume !== null && volume.trim() !== '' && Number.isFinite(Number(volume))) this.volume = Math.max(0, Math.min(1, Number(volume)));
    this.shake = this.read(SETTINGS_KEYS.shake) !== 'false';
    this.sfxEnabled = this.read(SETTINGS_KEYS.sfx) !== 'false'; this.bgmEnabled = this.read(SETTINGS_KEYS.bgm) !== 'false';
    const touch = this.read(SETTINGS_KEYS.touch);
    if (touch === 'AUTO' || touch === 'ON' || touch === 'OFF') this.touch = touch;
  }
  private read(key: string): string | null { try { return this.store?.getItem(key) ?? null; } catch { return null; } }
  private write(key: string, value: string): void { try { this.store?.setItem(key, value); } catch { /* Keep in-memory settings when storage is unavailable. */ } }
  setVolume(value: number): void { this.volume = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0.7; this.write(SETTINGS_KEYS.volume, String(this.volume)); }
  setShake(value: boolean): void { this.shake = value; this.write(SETTINGS_KEYS.shake, String(value)); }
  setSfxEnabled(value: boolean): void { this.sfxEnabled = value; this.write(SETTINGS_KEYS.sfx, String(value)); }
  setBgmEnabled(value: boolean): void { this.bgmEnabled = value; this.write(SETTINGS_KEYS.bgm, String(value)); }
  setTouch(value: TouchPadMode): void { this.touch = value; this.write(SETTINGS_KEYS.touch, value); }
  cycleTouch(): void { this.setTouch(this.touch === 'AUTO' ? 'ON' : this.touch === 'ON' ? 'OFF' : 'AUTO'); }
}

interface SettingsGame { mode: string; pause(): void; input: { setBlocked(value: boolean): void } }
export class SettingsSession {
  isOpen = false;
  constructor(private game: SettingsGame, private onClose = () => {}) {}
  open(): void {
    if (this.isOpen) return;
    if (this.game.mode === 'playing') this.game.pause();
    this.game.input.setBlocked(true); this.isOpen = true;
  }
  close(): void { this.onClose(); this.game.input.setBlocked(false); this.isOpen = false; }
}

export class RecordReset {
  private until = 0;
  constructor(private now = () => performance.now()) {}
  get armed(): boolean { return this.until > this.now(); }
  disarm(): void { this.until = 0; }
  request(reset: () => void): boolean {
    if (this.armed) { this.disarm(); reset(); return true; }
    this.until = this.now() + 3000; return false;
  }
}
