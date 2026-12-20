type GameWindow = Window & {
  TB?: { state?: () => { screen: string; paused: boolean } };
};

const stage = document.querySelector<HTMLElement>('#tetro-stage')!;
const frame = document.querySelector<HTMLIFrameElement>('#tetro-frame')!;
const fullscreen = document.querySelector<HTMLButtonElement>('#tetro-fullscreen')!;
const jump = document.querySelector<HTMLElement>('.guide-jump')!;
const controls = document.querySelectorAll<HTMLElement>('.site-header, .guide-jump');
const focusGame = () => frame.contentWindow?.focus();

frame.addEventListener('load', focusGame);
stage.addEventListener('click', focusGame);
window.addEventListener('keydown', event => {
  if (document.activeElement === document.body && window.scrollY === 0 &&
      ['Space', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'].includes(event.code)) {
    event.preventDefault();
    focusGame();
  }
});

fullscreen.hidden = !document.fullscreenEnabled;
fullscreen.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await stage.requestFullscreen();
  } catch {
    // The browser may deny fullscreen even when the API is available.
  } finally {
    focusGame();
  }
});
document.addEventListener('fullscreenchange', () => {
  fullscreen.hidden = !document.fullscreenEnabled || (playing && document.fullscreenElement === stage);
  (document.fullscreenElement === stage ? stage : jump).append(fullscreen);
  fullscreen.textContent = document.fullscreenElement ? '⛶ 전체 화면 종료' : '⛶ 전체 화면';
});

let playing = false;
window.setInterval(() => {
  let active = false;
  try {
    const st = (frame.contentWindow as GameWindow | null)?.TB?.state?.();
    active = st?.screen === 'play' && !st.paused;
  } catch {
    // Keep navigation available while the game is reloading.
  }
  if (playing === active) return;
  playing = active;
  fullscreen.hidden = !document.fullscreenEnabled || (playing && document.fullscreenElement === stage);
  for (const control of controls) {
    control.inert = playing;
    if (playing) control.dataset.playing = 'true';
    else delete control.dataset.playing;
  }
}, 200);
