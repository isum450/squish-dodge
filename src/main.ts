import './style.css';
import { Audio } from './game/audio';
import { Input } from './game/input';
import { Engine } from './game/engine';
import { Renderer } from './game/renderer';
import type { Action } from './game/types';
import { Preferences, RecordReset, SettingsSession } from './game/settings';
import { formatShareText, legacyCopyText, shareResult } from './game/share';

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <section class="machine" aria-label="SQUISH DODGE 게임">
    <div class="cabinet-label"><span>SQUISH DODGE</span><span class="live-dot">● ONE MORE TRY</span></div>
    <div class="screen">
      <canvas aria-label="SQUISH DODGE 플레이 화면. 방향키로 이동과 변형, P로 일시정지." tabindex="0"></canvas>
      <div class="hud" aria-label="점수 및 게임 설정">
        <div class="hud-stat"><span>SCORE</span><strong id="score">00000</strong></div>
        <div class="hud-stat"><span>BEST</span><strong id="best">00000</strong></div>
        <div class="hud-stat"><span>TIME</span><strong id="time">0.0s</strong></div>
        <div class="hud-actions"><button id="sound" aria-label="전체 사운드 음소거 전환">♪</button><button id="settings" aria-label="환경 설정" aria-haspopup="dialog" aria-expanded="false">⚙</button><button id="pause" aria-label="일시정지">Ⅱ</button></div>
      </div>
      <div class="overlay" id="overlay" data-mode="title">
        <div class="overlay-card">
          <section id="title-panel" aria-label="게임 시작 안내">
            <p class="eyebrow">TINY BODY. BIG TROUBLE.</p>
            <p class="game-logo" role="heading" aria-level="2"><span>SQUISH</span><span>DODGE</span></p>
            <div class="records"><span>BEST SCORE <strong data-value="best">0</strong></span><span>LONGEST <strong data-value="longest">0.0s</strong></span></div>
            <div class="controls-guide"><p><b>← → / A D</b><span>이동</span></p><p><b>↑ / W</b><span>홀쭉 · 낙하물 틈 통과</span></p><p><b>↓ / S</b><span>납작 · 측면 미사일 회피</span></p></div>
          </section>
          <section id="paused-panel" aria-label="일시정지" hidden>
            <p class="eyebrow">TAKE A BREATHER</p><h2>PAUSED</h2><p class="panel-copy">숨을 고르고 다시 도전하세요.</p>
          </section>
          <section id="over-panel" aria-label="게임 결과" hidden>
            <p id="record-badge" class="record-badge" hidden>NEW RECORD!</p><h2>GAME OVER</h2>
            <div class="result-grid"><div><span>SCORE</span><strong data-value="score">0</strong></div><div><span>TIME</span><strong data-value="time">0.0s</strong></div></div>
            <div class="records"><span>BEST <strong data-value="best">0</strong></span><span>LONGEST <strong data-value="longest">0.0s</strong></span></div>
          </section>
          <div class="menu-actions"><button class="primary" id="primary">START <span>▶</span></button><button id="share" class="secondary" hidden>SHARE</button></div>
          <p class="start-hint" id="start-hint">SPACE / ENTER / TAP</p>
        </div>
      </div>
      <div id="settings-modal" class="settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title" hidden>
        <div class="settings-card">
          <h2 id="settings-title">SETTINGS <span>환경 설정</span></h2>
          <div class="settings-row"><label for="setting-sfx">효과음 <small>SFX</small></label><button id="setting-sfx" class="setting-toggle">ON</button></div>
          <div class="settings-row"><label for="setting-bgm">배경음악 <small>BGM</small></label><div class="bgm-controls"><button id="preview-bgm" class="setting-toggle preview-bgm" aria-label="배경음악 미리듣기" aria-pressed="false">▶</button><button id="setting-bgm" class="setting-toggle">ON</button></div></div>
          <div class="volume-row"><label for="volume">볼륨 <small>VOLUME</small><output id="volume-value" for="volume">70%</output></label><input id="volume" type="range" min="0" max="100" step="1" value="70" /></div>
          <div class="settings-row"><label for="setting-shake">화면 흔들림 <small>SHAKE</small></label><button id="setting-shake" class="setting-toggle">ON</button></div>
          <div class="settings-row"><label for="setting-touch">터치 패드 <small>TOUCH PAD</small></label><button id="setting-touch" class="setting-toggle">AUTO</button></div>
          <div class="settings-row reset-row"><span>최고 기록</span><button id="reset-record" class="secondary danger">RESET RECORD</button></div>
          <button id="close-settings" class="secondary close-settings">CLOSE <span>ESC</span></button>
          <p class="settings-credits">v1.5 · Pixel Adventure 1 (CC0) · Galmuri (OFL)</p>
        </div>
      </div>
      <div class="floor-caption" aria-hidden="true">SQUASH. STRETCH. SURVIVE.</div>
    </div>
    <div class="gamepad" aria-label="터치 게임패드">
      <div class="move-pad"><button data-action="left" aria-label="왼쪽 이동">◀</button><button data-action="right" aria-label="오른쪽 이동">▶</button></div>
      <div class="shape-pad"><button data-action="slim" aria-label="홀쭉 변형">▲ <small>홀쭉</small></button><button data-action="flat" aria-label="납작 변형">▼ <small>납작</small></button></div>
    </div>
    <footer class="cabinet-footer"><span>HOLD TO TRANSFORM</span><span>100% SQUISHABLE</span></footer>
  </section>
  <p class="desktop-help"><kbd>←</kbd><kbd>→</kbd> 이동 <i>·</i> <kbd>↑</kbd> 홀쭉 <kbd>↓</kbd> 납작 <i>·</i> <kbd>P</kbd> 일시정지</p>
  <p class="page-note">작아져도 괜찮아. 살아남으면 되니까.</p>
  <div id="status" class="sr-only" role="status" aria-live="polite"></div>
`;

const canvas = document.querySelector('canvas')!;
const primary = document.querySelector<HTMLButtonElement>('#primary')!;
const sound = document.querySelector<HTMLButtonElement>('#sound')!;
const pause = document.querySelector<HTMLButtonElement>('#pause')!;
const status = document.querySelector<HTMLDivElement>('#status')!;
const overlay = document.querySelector<HTMLDivElement>('#overlay')!;
const score = document.querySelector<HTMLElement>('#score')!;
const best = document.querySelector<HTMLElement>('#best')!;
const time = document.querySelector<HTMLElement>('#time')!;
const panels = { title: document.querySelector<HTMLElement>('#title-panel')!, paused: document.querySelector<HTMLElement>('#paused-panel')!, over: document.querySelector<HTMLElement>('#over-panel')! };
const values = [...document.querySelectorAll<HTMLElement>('[data-value]')];
const preferences = new Preferences(), input = new Input(), audio = new Audio(preferences), game = new Engine(input, audio), renderer = new Renderer(canvas, undefined, preferences);
const settings = new SettingsSession(game, () => audio.stopPreview()), reset = new RecordReset();
const machine = document.querySelector<HTMLElement>('.machine')!;
const pageNavigation = document.querySelectorAll<HTMLElement>('.site-header, .guide-jump');
const settingsButton = document.querySelector<HTMLButtonElement>('#settings')!;
const settingsModal = document.querySelector<HTMLDivElement>('#settings-modal')!;
const settingSfx = document.querySelector<HTMLButtonElement>('#setting-sfx')!;
const settingBgm = document.querySelector<HTMLButtonElement>('#setting-bgm')!;
const previewBgm = document.querySelector<HTMLButtonElement>('#preview-bgm')!;
const settingShake = document.querySelector<HTMLButtonElement>('#setting-shake')!;
const settingTouch = document.querySelector<HTMLButtonElement>('#setting-touch')!;
const volume = document.querySelector<HTMLInputElement>('#volume')!;
const resetButton = document.querySelector<HTMLButtonElement>('#reset-record')!;
const shareButton = document.querySelector<HTMLButtonElement>('#share')!;
let shareTimer: ReturnType<typeof setTimeout> | undefined, resetTimer: ReturnType<typeof setTimeout> | undefined;
for (const element of pageNavigation) {
  element.addEventListener('keydown', event => {
    // Navigation links keep their native keyboard behavior.
    if (event.code === 'Enter' || event.code === 'Space') event.stopPropagation();
  });
}
document.querySelectorAll<HTMLButtonElement>('[data-action]').forEach(button => input.bind(button, button.dataset.action as Action));
primary.addEventListener('click', () => { if (settings.isOpen) return; if (game.mode === 'paused') game.pause(); else game.start(); primary.blur(); });
document.querySelector('.screen')!.addEventListener('pointerdown', e => {
  if (settings.isOpen || (e.target as Element).closest('button')) return;
  audio.unlock(); if (game.mode === 'title' || game.mode === 'over') game.start();
});
sound.addEventListener('click', () => { audio.toggle(); syncPreferences(); sound.blur(); });
pause.addEventListener('click', () => { if (!settings.isOpen) game.pause(); pause.blur(); });
function syncPreferences(): void {
  sound.dataset.muted = String(audio.muted); sound.setAttribute('aria-pressed', String(!audio.muted)); sound.title = audio.muted ? '전체 사운드 OFF' : '전체 사운드 ON'; sound.textContent = audio.muted ? 'MUTE' : '♪';
  settingSfx.textContent = preferences.sfxEnabled ? 'ON' : 'OFF'; settingSfx.setAttribute('aria-pressed', String(preferences.sfxEnabled));
  settingBgm.textContent = preferences.bgmEnabled ? 'ON' : 'OFF'; settingBgm.setAttribute('aria-pressed', String(preferences.bgmEnabled));
  syncPreview();
  settingShake.textContent = preferences.shake ? 'ON' : 'OFF'; settingShake.setAttribute('aria-pressed', String(preferences.shake));
  settingTouch.textContent = preferences.touch;
  volume.value = String(Math.round(preferences.volume * 100));
  document.querySelector('#volume-value')!.textContent = `${volume.value}%`;
  machine.dataset.touchPad = preferences.touch;
}
function syncPreview(): void {
  previewBgm.textContent = audio.isPreviewing ? '■' : '▶'; previewBgm.setAttribute('aria-pressed', String(audio.isPreviewing));
  previewBgm.setAttribute('aria-label', audio.isPreviewing ? '배경음악 미리듣기 정지' : '배경음악 미리듣기');
}
function openSettings(): void {
  settings.open(); settingsModal.hidden = false; overlay.inert = true;
  document.querySelector<HTMLElement>('.gamepad')!.inert = true;
  settingsButton.setAttribute('aria-expanded', 'true'); pause.disabled = true;
  syncPreferences(); settingSfx.focus(); status.textContent = '환경 설정. Esc 또는 CLOSE로 닫을 수 있습니다.';
}
function closeSettings(): void {
  settings.close(); settingsModal.hidden = true; overlay.inert = false;
  document.querySelector<HTMLElement>('.gamepad')!.inert = false;
  settingsButton.setAttribute('aria-expanded', 'false'); reset.disarm(); clearTimeout(resetTimer); resetButton.textContent = 'RESET RECORD';
  pause.disabled = !['playing', 'paused'].includes(game.mode); settingsButton.focus();
  status.textContent = game.mode === 'paused' ? '설정을 닫았습니다. 일시정지 상태입니다. RESUME으로 재개하세요.' : '환경 설정을 닫았습니다.';
}
settingsButton.addEventListener('click', () => { audio.unlock(); if (settings.isOpen) closeSettings(); else openSettings(); });
document.querySelector('#close-settings')!.addEventListener('click', closeSettings);
input.onDismiss = closeSettings;
settingsModal.addEventListener('pointerdown', e => e.stopPropagation());
document.addEventListener('keydown', e => {
  if (!settings.isOpen || e.key !== 'Tab') return;
  const controls = [...settingsModal.querySelectorAll<HTMLElement>('button,input')].filter(el => !el.hasAttribute('disabled'));
  const first = controls[0], last = controls[controls.length - 1];
  if (!settingsModal.contains(document.activeElement)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); return; }
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});
settingSfx.addEventListener('click', () => { audio.setSfxEnabled(!preferences.sfxEnabled); audio.confirm(); syncPreferences(); });
settingBgm.addEventListener('click', () => { audio.setBgmEnabled(!preferences.bgmEnabled); syncPreferences(); });
previewBgm.addEventListener('click', () => {
  if (audio.isPreviewing) audio.stopPreview(); else audio.startPreview();
  syncPreferences(); status.textContent = audio.isPreviewing ? '배경음악 미리듣기 중입니다. 다시 누르거나 설정을 닫으면 정지합니다.' : '배경음악 미리듣기를 정지했습니다.';
});
volume.addEventListener('input', () => { audio.unlock(); audio.setVolume(Number(volume.value) / 100); syncPreferences(); });
volume.addEventListener('change', () => { audio.confirm(); });
settingShake.addEventListener('click', () => { preferences.setShake(!preferences.shake); syncPreferences(); });
settingTouch.addEventListener('click', () => { preferences.cycleTouch(); input.clear(); syncPreferences(); });
resetButton.addEventListener('click', () => {
  clearTimeout(resetTimer);
  if (reset.request(() => game.resetRecords())) { syncStats(); resetButton.textContent = 'RESET RECORD'; status.textContent = '최고 점수와 최장 생존 시간을 초기화했습니다.'; }
  else { resetButton.textContent = 'CONFIRM?'; status.textContent = '3초 안에 다시 누르면 최고 기록이 초기화됩니다.'; resetTimer = setTimeout(() => { reset.disarm(); resetButton.textContent = 'RESET RECORD'; }, 3000); }
});
shareButton.addEventListener('pointerdown', e => e.stopPropagation());
shareButton.addEventListener('click', async e => {
  e.preventDefault(); e.stopPropagation();
  if (game.mode !== 'over' || settings.isOpen) return;
  audio.unlock(); shareButton.disabled = true;
  const text = formatShareText(game, location.href);
  const result = await shareResult(text, {
    clipboard: text => navigator.clipboard.writeText(text),
    legacyCopy: legacyCopyText,
    nativeShare: typeof navigator.share === 'function' ? text => navigator.share({ text }) : undefined,
  });
  shareButton.disabled = false;
  if (result === 'failed') { status.textContent = '공유하지 못했습니다. 브라우저의 클립보드 설정을 확인하세요.'; return; }
  clearTimeout(shareTimer); shareButton.textContent = 'COPIED!';
  status.textContent = result === 'copied' ? '게임 결과를 클립보드에 복사했습니다.' : '게임 결과를 공유했습니다.';
  audio.confirm(); shareTimer = setTimeout(() => { shareButton.textContent = 'SHARE'; }, 1800);
});
syncPreferences();
let lastMode = '', last = performance.now(), accumulator = 0;
function setText(element: HTMLElement, text: string): void { if (element.textContent !== text) element.textContent = text; }
function syncStats(): void {
  setText(score, String(game.score).padStart(5, '0'));
  setText(best, String(game.bestScore).padStart(5, '0'));
  setText(time, `${game.time.toFixed(1)}s`);
  const results: Record<string, string> = { score: String(game.score).padStart(5, '0'), time: `${game.time.toFixed(1)}s`, best: String(game.bestScore), longest: `${game.bestTime.toFixed(1)}s` };
  for (const element of values) setText(element, results[element.dataset.value!]!);
  document.querySelector<HTMLElement>('#record-badge')!.hidden = !game.newRecord;
}
function frame(now: number): void {
  // Fixed 120 Hz steps prevent fast projectiles from tunneling through thin shapes.
  accumulator += Math.min((now - last) / 1000, 0.05); last = now;
  while (accumulator >= 1 / 120) { game.update(1 / 120); accumulator -= 1 / 120; }
  audio.syncBgm(game.mode, game.time); syncPreview();
  renderer.draw(game, now / 1000);
  syncStats();
  if (lastMode !== game.mode) {
    lastMode = game.mode;
    const playing = game.mode === 'playing';
    for (const element of pageNavigation) {
      element.inert = playing;
      if (playing) element.dataset.playing = 'true';
      else delete element.dataset.playing;
    }
    overlay.hidden = !['title', 'paused', 'over'].includes(game.mode);
    overlay.dataset.mode = game.mode;
    for (const [mode, panel] of Object.entries(panels)) panel.hidden = game.mode !== mode;
    primary.innerHTML = `${game.mode === 'paused' ? 'RESUME' : game.mode === 'over' ? 'RETRY' : 'START'} <span>▶</span>`;
    document.querySelector<HTMLElement>('#start-hint')!.textContent = game.mode === 'paused' ? 'P / ESC 또는 RESUME' : 'SPACE / ENTER / TAP';
    shareButton.hidden = game.mode !== 'over'; clearTimeout(shareTimer); shareButton.textContent = 'SHARE';
    pause.disabled = settings.isOpen || !['playing', 'paused'].includes(game.mode);
    pause.textContent = game.mode === 'paused' ? '▶' : 'Ⅱ';
    pause.setAttribute('aria-label', game.mode === 'paused' ? '게임 재개' : '일시정지');
    if (!settings.isOpen) status.textContent = game.mode === 'over' ? `게임 오버. 점수 ${game.score}, 생존 ${game.time.toFixed(1)}초${game.newRecord ? ', 신기록' : ''}. RETRY로 다시 시작하세요.` : game.mode === 'paused' ? '일시정지' : game.mode === 'playing' ? '게임 시작' : 'START로 게임을 시작하세요.';
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
