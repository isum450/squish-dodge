import type { Action, Shape } from './types';

const KEYS: Record<string, Action> = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'slim', KeyW: 'slim', ArrowDown: 'flat', KeyS: 'flat' };

function haptic(): void {
  try { globalThis.navigator?.vibrate?.(8); } catch { /* Unsupported or blocked by the host. */ }
}

export class Input {
  private held = new Map<string, { action: Action; order: number }>();
  private padTouches = new Map<number, { pad: HTMLElement; button: HTMLElement }>();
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
      if (action) {
        this.press(e.code, action);
        if (action === 'slim' || action === 'flat') haptic();
      }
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
  clear(): void {
    this.held.clear();
    for (const { button } of this.padTouches.values()) button.classList.remove('held');
    this.padTouches.clear();
    document.querySelectorAll('.held').forEach(el => el.classList.remove('held'));
  }
  /** Capture on the group so crossing a button boundary never drops a hold.
   * In the small gap keep the previous button until the thumb reaches its sibling. */
  bindPad(pad: HTMLElement): void {
    const buttons = [...pad.querySelectorAll<HTMLElement>('[data-action]')];
    const release = (id: number) => {
      const touch = this.padTouches.get(id);
      if (touch?.pad !== pad) return;
      this.padTouches.delete(id);
      this.held.delete(`pointer:${id}`);
      for (const other of this.padTouches.values()) if (other.button === touch.button) return;
      touch.button.classList.remove('held');
    };
    const move = (e: PointerEvent) => {
      const within = (element: HTMLElement) => {
        const r = element.getBoundingClientRect();
        return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      };
      const id = e.pointerId;
      if (this.blocked || !within(pad)) { release(id); return; }
      const button = buttons.find(within);
      if (!button || this.padTouches.get(id)?.button === button) return;
      release(id);
      this.padTouches.set(id, { pad, button });
      this.press(`pointer:${id}`, button.dataset.action as Action);
      button.classList.add('held');
      if (e.pointerType !== 'mouse') haptic();
    };
    pad.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (this.blocked) return;
      this.onGesture();
      try { pad.setPointerCapture(e.pointerId); } catch { /* pointerleave still releases the pad. */ }
      move(e);
    });
    pad.addEventListener('pointermove', e => {
      if (this.padTouches.get(e.pointerId)?.pad === pad) move(e);
    });
    for (const event of ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture']) {
      pad.addEventListener(event, e => release((e as PointerEvent).pointerId));
    }
    pad.addEventListener('contextmenu', e => e.preventDefault());
  }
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
      if (e.pointerType !== 'mouse') haptic();
    });
    button.addEventListener('pointermove', e => {
      const r = button.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) release(e);
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave']) button.addEventListener(event, e => release(e as PointerEvent));
    button.addEventListener('contextmenu', e => e.preventDefault());
  }
}
