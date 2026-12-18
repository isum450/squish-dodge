import './style.css';
import { Audio } from './game/audio';
import { Input } from './game/input';
import { Engine } from './game/engine';
import { Renderer } from './game/renderer';
import { ACHIEVEMENTS, RANKS, SKINS } from './game/constants';
import { nextGoal } from './game/meta';
import type { GameMode, SkinId } from './game/types';
import { Preferences, RecordReset, SettingsSession } from './game/settings';
import { formatShareText, legacyCopyText, shareResult } from './game/share';

const skinButtons = (Object.keys(SKINS) as SkinId[]).map(id => {
  const skin = SKINS[id], unlock = ACHIEVEMENTS.find(a => a.id === skin.badge);
  return `<button data-skin="${id}" style="--skin:${skin.color}">
    <span class="frog-icon" aria-hidden="true"></span><b>${id.toUpperCase()}</b>
    <small>${unlock?.condition ?? '기본 스킨'}</small>
  </button>`;
}).join('');
const achievementList = ACHIEVEMENTS.map(a => `<li data-badge="${a.id}">
  <span class="badge-mark" aria-hidden="true"></span><b>${a.name}</b><span>${a.condition}</span>
</li>`).join('');

document.querySelector<HTMLElement>('#app')!.innerHTML = `
  <section class="machine" aria-label="SQUISH DODGE 게임">
    <div class="cabinet-label"><span>SQUISH DODGE</span><span class="live-dot">ONE MORE TRY</span></div>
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
            <p class="game-logo sr-only" role="heading" aria-level="2">SQUISH DODGE</p>
            <div class="mode-switch" role="group" aria-label="게임 모드">
              <button data-mode-choice="classic" aria-pressed="true">CLASSIC</button>
              <button data-mode-choice="daily" aria-pressed="false">DAILY <span id="daily-date"></span></button>
            </div>
            <div class="records"><span>BEST SCORE <strong data-value="best">0</strong></span><span>LONGEST <strong data-value="longest">0.0s</strong></span></div>
            <div class="controls-guide">
              <p><b>← → / A D</b><span>좌우 이동</span></p>
              <p><b>↑ / W</b><span>홀쭉 · 좁은 틈 통과</span></p>
              <p><b>↓ / S</b><span>납작 · 저공 톱날 회피</span></p>
            </div>
          </section>
          <section id="paused-panel" aria-label="일시정지" hidden>
            <p class="eyebrow">TAKE A BREATHER</p><h2>PAUSED</h2><p class="panel-copy">숨을 고르고 다시 도전하세요.</p>
          </section>
          <section id="over-panel" aria-label="게임 결과" hidden>
            <div class="report-heading">
              <div class="rank-badge"><span>RANK</span><strong id="rank"></strong></div>
              <div><p class="eyebrow" id="result-mode"></p><h2>GAME OVER</h2>
                <p id="record-badge" class="record-badge" hidden>NEW RECORD!</p>
              </div>
            </div>
            <div class="result-grid">
              <div><span>SCORE</span><strong data-value="score">0</strong></div>
              <div><span>TIME</span><strong data-value="time">0.0s</strong></div>
              <div><span>PHASE</span><strong data-value="phase">1</strong></div>
            </div>
            <p class="run-totals">CLOSE <b data-value="close"></b> <i>·</i> ORB <b data-value="orbs"></b></p>
            <div class="records"><span>BEST <strong data-value="best">0</strong></span><span>LONGEST <strong data-value="longest">0.0s</strong></span></div>
            <p id="next-goal"></p>
          </section>
          <div class="menu-actions">
            <button class="primary" id="primary">START <span>▶</span></button>
            <button id="skins" class="secondary" aria-haspopup="dialog"><span class="frog-icon" aria-hidden="true"></span>SKINS</button>
            <button id="share" class="secondary" hidden>SHARE</button>
          </div>
          <p class="start-hint" id="start-hint">SPACE / ENTER / TAP</p>
          <button id="to-title" hidden>◀ TITLE</button>
        </div>
      </div>
      <div id="settings-modal" class="settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title" hidden>
        <div class="settings-card">
          <h2 id="settings-title" class="sr-only">환경 설정 및 스킨과 업적</h2>
          <div class="settings-tabs" role="tablist" aria-label="환경 설정 및 도감">
            <button id="settings-tab" role="tab" aria-controls="settings-panel" aria-selected="true">SETTINGS</button>
            <button id="skins-tab" role="tab" aria-controls="skins-panel" aria-selected="false" tabindex="-1">SKINS <span id="badge-count">0/6</span></button>
          </div>
          <section id="settings-panel" role="tabpanel" aria-labelledby="settings-tab">
            <div class="settings-row"><label for="setting-sfx">효과음 <small>SFX</small></label><button id="setting-sfx" class="setting-toggle">ON</button></div>
            <div class="settings-row"><label for="setting-bgm">배경음악 <small>BGM</small></label><div class="bgm-controls"><button id="preview-bgm" class="setting-toggle preview-bgm" aria-label="배경음악 미리듣기" aria-pressed="false">▶</button><button id="setting-bgm" class="setting-toggle">ON</button></div></div>
            <div class="volume-row"><label for="volume">볼륨 <small>VOLUME</small><output id="volume-value" for="volume">70%</output></label><input id="volume" type="range" min="0" max="100" step="1" value="70" /></div>
            <div class="settings-row"><label for="setting-shake">화면 흔들림 <small>SHAKE</small></label><button id="setting-shake" class="setting-toggle">ON</button></div>
            <div class="settings-row"><label for="setting-touch">터치 패드 <small>TOUCH PAD</small></label><button id="setting-touch" class="setting-toggle">AUTO</button></div>
            <div class="settings-row reset-row"><span>최고 기록</span><button id="reset-record" class="secondary danger">RESET RECORD</button></div>
          </section>
          <section id="skins-panel" role="tabpanel" aria-labelledby="skins-tab" hidden>
            <div class="skin-grid">${skinButtons}</div>
            <ul class="achievements" aria-label="업적 목록">${achievementList}</ul>
          </section>
          <button id="close-settings" class="secondary close-settings">CLOSE <span>ESC</span></button>
          <p class="settings-credits">v2.2 · Pixel Adventure 1 (CC0) · Galmuri (OFL)</p>
        </div>
      </div>
      <div class="floor-caption" aria-hidden="true">SPACE / ENTER / TAP</div>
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
const skinsButton = document.querySelector<HTMLButtonElement>('#skins')!;
const toTitle = document.querySelector<HTMLButtonElement>('#to-title')!;
const modeButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-mode-choice]')];
const tabs = [...settingsModal.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
const dailyDate = document.querySelector<HTMLElement>('#daily-date')!;
const floorCaption = document.querySelector<HTMLElement>('.floor-caption')!;
const startHint = document.querySelector<HTMLElement>('#start-hint')!;
const pad = document.querySelector<HTMLElement>('.gamepad')!;
let modalOpener = settingsButton;
let shareTimer: ReturnType<typeof setTimeout> | undefined, resetTimer: ReturnType<typeof setTimeout> | undefined;
for (const element of pageNavigation) {
  element.addEventListener('keydown', event => {
    // Navigation links keep their native keyboard behavior.
    if (event.code === 'Enter' || event.code === 'Space') event.stopPropagation();
  });
}
for (const group of pad.querySelectorAll<HTMLElement>('.move-pad, .shape-pad')) input.bindPad(group);
for (const button of modeButtons) button.addEventListener('click', () => {
  if (settings.isOpen || game.mode !== 'title') return;
  game.selectMode(button.dataset.modeChoice as GameMode);
  audio.unlock(); audio.confirm(); syncMenu(); button.blur();
});
toTitle.addEventListener('click', () => { game.returnToTitle(); audio.confirm(); toTitle.blur(); });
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
  if (previewBgm.getAttribute('aria-pressed') === String(audio.isPreviewing)) return;
  previewBgm.textContent = audio.isPreviewing ? '■' : '▶'; previewBgm.setAttribute('aria-pressed', String(audio.isPreviewing));
  previewBgm.setAttribute('aria-label', audio.isPreviewing ? '배경음악 미리듣기 정지' : '배경음악 미리듣기');
}
function syncSkins(): void {
  const meta = game.meta;
  skinsButton.style.setProperty('--skin', SKINS[meta.skin].color);
  setText(document.querySelector('#badge-count')!, `${meta.achievements.size}/${ACHIEVEMENTS.length}`);
  for (const button of settingsModal.querySelectorAll<HTMLButtonElement>('[data-skin]')) {
    const id = button.dataset.skin as SkinId;
    const badge = ACHIEVEMENTS.find(a => a.id === SKINS[id].badge);
    button.disabled = !meta.isUnlocked(id);
    button.setAttribute('aria-pressed', String(id === meta.skin));
    setText(button.querySelector('small')!, button.disabled ? badge!.condition : id === meta.skin ? '사용 중' : '선택');
  }
  for (const item of settingsModal.querySelectorAll<HTMLElement>('[data-badge]')) {
    const achievement = ACHIEVEMENTS.find(a => a.id === item.dataset.badge)!;
    const earned = meta.achievements.has(achievement.id);
    item.dataset.earned = String(earned);
    item.setAttribute('aria-label', `${achievement.name} · ${achievement.condition} · ${earned ? '달성' : '미달성'}`);
    setText(item.querySelector('.badge-mark')!, earned ? '✓' : '');
  }
}
for (const button of settingsModal.querySelectorAll<HTMLButtonElement>('[data-skin]')) {
  button.addEventListener('click', () => {
    if (game.meta.selectSkin(button.dataset.skin as SkinId)) {
      audio.confirm(); syncSkins();
      status.textContent = `${game.meta.skin.toUpperCase()} 스킨을 선택했습니다.`;
    }
  });
}
function disarmReset(): void {
  reset.disarm(); clearTimeout(resetTimer); resetButton.textContent = 'RESET RECORD';
}
function showTab(active: HTMLButtonElement): void {
  if (active.id === 'skins-tab') { audio.stopPreview(); syncPreview(); disarmReset(); }
  for (const tab of tabs) {
    const selected = tab === active;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    document.getElementById(tab.getAttribute('aria-controls')!)!.hidden = !selected;
  }
  active.focus({ preventScroll: true });
}
for (const tab of tabs) {
  tab.addEventListener('click', () => showTab(tab));
  tab.addEventListener('keydown', e => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    showTab(e.key === 'Home' ? tabs[0] : e.key === 'End' ? tabs[1] : tabs[1 - tabs.indexOf(tab)]);
  });
}
function openSettings(opener: HTMLButtonElement): void {
  modalOpener = opener;
  settings.open(); settingsModal.hidden = false; overlay.inert = true; pad.inert = true;
  settingsButton.setAttribute('aria-expanded', 'true'); pause.disabled = true; sound.disabled = true;
  syncPreferences(); syncSkins(); showTab(tabs[opener === skinsButton ? 1 : 0]);
  status.textContent = '환경 설정과 스킨. Esc 또는 CLOSE로 닫을 수 있습니다.';
}
function closeSettings(): void {
  settings.close(); settingsModal.hidden = true; overlay.inert = false; pad.inert = false;
  settingsButton.setAttribute('aria-expanded', 'false'); disarmReset();
  pause.disabled = !['playing', 'paused'].includes(game.mode); sound.disabled = false;
  modalOpener.focus({ preventScroll: true });
  status.textContent = game.mode === 'paused' ? '설정을 닫았습니다. 일시정지 상태입니다. RESUME으로 재개하세요.' : '환경 설정을 닫았습니다.';
}
settingsButton.addEventListener('click', () => { audio.unlock(); if (settings.isOpen) closeSettings(); else openSettings(settingsButton); });
skinsButton.addEventListener('click', () => { audio.unlock(); openSettings(skinsButton); });
document.querySelector('#close-settings')!.addEventListener('click', closeSettings);
input.onDismiss = closeSettings;
settingsModal.addEventListener('pointerdown', e => e.stopPropagation());
document.addEventListener('keydown', e => {
  if (!settings.isOpen || e.key !== 'Tab') return;
  const controls = [...settingsModal.querySelectorAll<HTMLElement>('button,input')].filter(el =>
    el.tabIndex >= 0 && !el.hasAttribute('disabled') && !el.closest('[hidden]'));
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
  if (reset.request(() => game.resetRecords())) { syncStats(); syncMenu(); resetButton.textContent = 'RESET RECORD'; status.textContent = '클래식과 데일리 최고 기록을 초기화했습니다. 업적과 스킨은 유지됩니다.'; }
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
syncPreferences(); syncSkins();
let lastMode = '', last = performance.now(), accumulator = 0, nextDateCheck = 0;
function setText(element: HTMLElement, text: string): void { if (element.textContent !== text) element.textContent = text; }
function syncStats(): void {
  setText(score, String(game.score).padStart(5, '0'));
  setText(best, String(game.bestScore).padStart(5, '0'));
  setText(time, `${game.time.toFixed(1)}s`);
}
function syncMenu(): void {
  const date = game.dailyDate.slice(5).replace('-', '/');
  setText(dailyDate, `(${date})`);
  for (const button of modeButtons) button.setAttribute('aria-pressed', String(button.dataset.modeChoice === game.gameMode));
  const results: Record<string, string> = {
    score: String(game.score).padStart(5, '0'), time: `${game.time.toFixed(1)}s`,
    best: String(game.bestScore), longest: `${game.bestTime.toFixed(1)}s`,
    phase: String(game.phase), close: String(game.closeCalls), orbs: String(game.orbCount),
  };
  for (const element of values) setText(element, results[element.dataset.value!]!);
  if (game.mode !== 'over') return;
  const record = document.querySelector<HTMLElement>('#record-badge')!;
  record.hidden = !game.newRecord;
  setText(record, game.gameMode === 'daily' ? 'DAILY BEST!' : 'NEW RECORD!');
  setText(document.querySelector('#rank')!, game.rank);
  panels.over.style.setProperty('--rank', RANKS.find(r => r.rank === game.rank)!.color);
  setText(document.querySelector('#result-mode')!, game.gameMode === 'daily' ? `DAILY RUN · ${date}` : 'CLASSIC');
  setText(document.querySelector('#next-goal')!, nextGoal(game.score, game.bestScore));
}
function frame(now: number): void {
  // Fixed 120 Hz steps prevent fast projectiles from tunneling through thin shapes.
  accumulator += Math.min((now - last) / 1000, 0.05); last = now;
  while (accumulator >= 1 / 120) { game.update(1 / 120); accumulator -= 1 / 120; }
  if (settings.isOpen) syncPreview();
  if (game.mode === 'title' && now >= nextDateCheck) {
    nextDateCheck = now + 1000;
    const date = game.dailyDate;
    game.refreshDate();
    if (date !== game.dailyDate) syncMenu();
  }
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
    if (game.mode === 'playing' && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
    audio.syncBgm(game.mode, game.time);
    syncMenu();
    overlay.hidden = !['title', 'paused', 'over'].includes(game.mode);
    overlay.dataset.mode = game.mode;
    for (const [mode, panel] of Object.entries(panels)) panel.hidden = game.mode !== mode;
    primary.innerHTML = `${game.mode === 'paused' ? 'RESUME' : game.mode === 'over' ? 'RETRY' : 'START'} <span>▶</span>`;
    startHint.textContent = game.mode === 'paused' ? 'P / ESC 또는 RESUME' : 'SPACE / ENTER / TAP';
    startHint.hidden = game.mode === 'over';
    skinsButton.hidden = floorCaption.hidden = game.mode !== 'title';
    toTitle.hidden = game.mode !== 'over';
    shareButton.hidden = game.mode !== 'over'; clearTimeout(shareTimer); shareButton.textContent = 'SHARE';
    pause.disabled = settings.isOpen || !['playing', 'paused'].includes(game.mode);
    pause.textContent = game.mode === 'paused' ? '▶' : 'Ⅱ';
    pause.setAttribute('aria-label', game.mode === 'paused' ? '게임 재개' : '일시정지');
    if (!settings.isOpen) status.textContent = game.mode === 'over' ? `게임 오버. 랭크 ${game.rank}, 점수 ${game.score}, 생존 ${game.time.toFixed(1)}초${game.newRecord ? ', 신기록' : ''}. RETRY로 다시 시작하세요.` : game.mode === 'paused' ? '일시정지' : game.mode === 'playing' ? '게임 시작' : 'START로 게임을 시작하세요.';
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
