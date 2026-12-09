import type { Action, Shape } from './types';

const KEYS: Record<string, Action> = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'slim', KeyW: 'slim', ArrowDown: 'flat', KeyS: 'flat' };

export class Input {
  private held = new Map<string, { action: Action; order: number }>();
  private sequence = 0;
  private blocked = false;
  onStart = () => {};
  onPause = () => {};
  onBlur = () => {};
  onGesture = () => {};
  onDismiss = () => {};
  setBlocked(value: boolean): void { this.clear(); this.blocked = value; }
  constructor() {
    window.addEventListener('keydown', e => {
      const target = e.target as Element | null;
      const interactive = typeof target?.closest === 'function' && !!target.closest('button,input,select,textarea');
      if (this.blocked) {
        if (e.code === 'Escape') { e.preventDefault(); if (!e.repeat) this.onDismiss(); }
        else if (!interactive && (KEYS[e.code] || e.code === 'Space' || e.code === 'Enter')) e.preventDefault();
        return;
      }
      // A focused SHARE/settings button owns its native Enter/Space activation.
      if (interactive && (e.code === 'Space' || e.code === 'Enter')) return;
      if (KEYS[e.code] || e.code === 'Space') e.preventDefault();
      if (e.repeat) return;
      this.onGesture();
      const action = KEYS[e.code];
      if (action) this.press(e.code, action);
      else if (e.code === 'Space' || e.code === 'Enter') this.onStart();
      else if (e.code === 'KeyP' || e.code === 'Escape') this.onPause();
    });
    window.addEventListener('keyup', e => { this.held.delete(e.code); });
    window.addEventListener('blur', () => { this.clear(); this.onBlur(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.clear(); this.onBlur(); } });
  }
  private press(id: string, action: Action): void { if (!this.held.has(id)) this.held.set(id, { action, order: ++this.sequence }); }
  private latest(a: Action, b: Action): Action | undefined {
    let latest: { action: Action; order: number } | undefined;
    for (const entry of this.held.values()) if ((entry.action === a || entry.action === b) && (!latest || entry.order > latest.order)) latest = entry;
    return latest?.action;
  }
  get direction(): number { const a = this.latest('left', 'right'); return a === 'left' ? -1 : a === 'right' ? 1 : 0; }
  get shape(): Shape { const a = this.latest('slim', 'flat'); return a === 'slim' ? 'SLIM' : a === 'flat' ? 'FLAT' : 'NORMAL'; }
  clear(): void { this.held.clear(); document.querySelectorAll('.held').forEach(el => el.classList.remove('held')); }
  bind(button: HTMLElement, action: Action): void {
    const pointers = new Set<number>();
    const release = (e: PointerEvent) => {
      pointers.delete(e.pointerId); this.held.delete(`pointer:${e.pointerId}`);
      if (!pointers.size) button.classList.remove('held');
    };
    button.addEventListener('pointerdown', e => {
      if (this.blocked) { e.preventDefault(); return; }
      e.preventDefault(); this.onGesture(); button.setPointerCapture(e.pointerId);
      pointers.add(e.pointerId); this.press(`pointer:${e.pointerId}`, action); button.classList.add('held');
    });
    button.addEventListener('pointermove', e => {
      const r = button.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) release(e);
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave']) button.addEventListener(event, e => release(e as PointerEvent));
    button.addEventListener('contextmenu', e => e.preventDefault());
  }
}
