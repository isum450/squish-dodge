// Exercise the real TypeScript modules without a test runtime dependency.
import assert from 'node:assert/strict';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import ts from 'typescript';
const output = new URL('../.vite/verification/', import.meta.url);
await mkdir(output, { recursive: true });
for (const name of await readdir(new URL('../src/game/', import.meta.url))) {
  if (!name.endsWith('.ts')) continue;
  const source = await readFile(new URL(`../src/game/${name}`, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } });
  await writeFile(new URL(name.replace('.ts', '.js'), output), outputText.replace(/from '(\.\/[^']+)'/g, "from '$1.js'"));
}
const storage = new Map();
let wallTime = 1000;
Object.defineProperty(globalThis, 'performance', { value: { now: () => wallTime }, configurable: true });
globalThis.localStorage = { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) };
globalThis.window = new EventTarget();
globalThis.document = Object.assign(new EventTarget(), { hidden: false, querySelectorAll: () => [] });
const { Input } = await import(new URL('input.js', output));
const { Engine, hitbox, overlaps } = await import(new URL('engine.js', output));
const { Spawner } = await import(new URL('spawner.js', output));
const { SHAPES, GROUND_Y, STORAGE, GATE_BLOCK_CLEARANCE } = await import(new URL('constants.js', output));
const { Audio } = await import(new URL('audio.js', output));
const { Assets, ASSET_MANIFEST, TERRAIN_TILES } = await import(new URL('assets.js', output));
const { Renderer } = await import(new URL('renderer.js', output));
const { Preferences, SettingsSession, RecordReset, SETTINGS_KEYS } = await import(new URL('settings.js', output));
const { formatShareText, shareResult } = await import(new URL('share.js', output));
const { Bgm, BGM_STEPS, BGM_MIX, BGM_MELODY, BGM_CHORDS, musicPhase, musicEvents, midiToHz } = await import(new URL('bgm.js', output));
const audio = { unlock() {}, start() {}, morph() {}, warning() {}, coin() {}, hit() {} };
let checks = 0;
const check = (name, fn) => {
  // Each case owns its window/document so Input listeners cannot leak into a
  // later case (the production app creates just one Input instance).
  globalThis.window = new EventTarget();
  globalThis.document = Object.assign(new EventTarget(), { hidden: false, querySelectorAll: () => [] });
  fn(); checks++; console.log(`PASS ${name}`);
};
function key(type, code, repeat = false) { const e = new Event(type, { cancelable: true }); Object.assign(e, { code, repeat }); window.dispatchEvent(e); return e; }
check('keyboard aliases, latest press priority, key repeat, release fallback, scrolling', () => {
  const input = new Input();
  assert.equal(key('keydown', 'ArrowLeft').defaultPrevented, true); assert.equal(input.direction, -1);
  key('keydown', 'KeyD'); assert.equal(input.direction, 1);
  key('keydown', 'ArrowLeft', true); assert.equal(input.direction, 1);
  key('keyup', 'KeyD'); assert.equal(input.direction, -1);
  key('keydown', 'KeyW'); key('keydown', 'ArrowDown'); assert.equal(input.shape, 'FLAT');
  key('keyup', 'ArrowDown'); assert.equal(input.shape, 'SLIM'); key('keyup', 'KeyW'); assert.equal(input.shape, 'NORMAL');
  assert.equal(key('keydown', 'Space').defaultPrevented, true); window.dispatchEvent(new Event('blur')); assert.equal(input.direction, 0);
});
class FakeButton extends EventTarget {
  classList = { add() {}, remove() {} }; setPointerCapture() {}
  getBoundingClientRect() { return { left: 0, right: 100, top: 0, bottom: 100 }; }
}
function pointer(button, type, id, x = 50) { const e = new Event(type, { cancelable: true }); Object.assign(e, { pointerId: id, clientX: x, clientY: 50 }); button.dispatchEvent(e); }
check('multitouch move + morph, last pointer priority, leave/cancel/capture release', () => {
  const input = new Input(), left = new FakeButton(), slim = new FakeButton(), flat = new FakeButton();
  input.bind(left, 'left'); input.bind(slim, 'slim'); input.bind(flat, 'flat');
  pointer(left, 'pointerdown', 1); pointer(slim, 'pointerdown', 2); assert.equal(input.direction, -1); assert.equal(input.shape, 'SLIM');
  pointer(flat, 'pointerdown', 3); assert.equal(input.shape, 'FLAT');
  pointer(flat, 'pointercancel', 3); assert.equal(input.shape, 'SLIM');
  pointer(left, 'pointermove', 1, 150); assert.equal(input.direction, 0);
  pointer(slim, 'lostpointercapture', 2); assert.equal(input.shape, 'NORMAL');
});
check('Low Flyer 320..336 hits NORMAL/SLIM; High Flyer 302..318 hits only SLIM', () => {
  for (const [shape, dims] of Object.entries(SHAPES)) {
    const box = hitbox({ x: 160, ...dims });
    assert.equal(box.w, dims.w - 4); assert.equal(box.h, dims.h - 4);
    assert.equal(overlaps(box, { x: 130, y: GROUND_Y - 36, w: 60, h: 16 }), shape !== 'FLAT');
    assert.equal(overlaps(box, { x: 130, y: GROUND_Y - 54, w: 60, h: 16 }), shape === 'SLIM');
  }
});
function setup(sound = audio) { const input = new Input(), game = new Engine(input, sound); game.start(); game.spawner.update = () => []; return { input, game }; }
function obstacle(extra = {}) { return { id: 1, kind: 'low', x: 110, y: 320, w: 28, h: 16, vx: 200, vy: 0, warning: 0, near: false, awarded: false, ...extra }; }
check('70ms morph, interpolated hitbox, foot anchor and wall clamping in all forms', () => {
  const morphs = [];
  const { input, game } = setup({ ...audio, morph: shape => morphs.push(shape) });
  key('keydown', 'ArrowUp'); game.update(1 / 120); assert.ok(game.player.w < 32 && game.player.w > 14);
  for (let i = 0; i < 9; i++) game.update(1 / 120);
  assert.equal(game.player.w, 14); assert.equal(game.player.h, 60); assert.equal(hitbox(game.player).y, 298);
  game.player.x = 1; key('keydown', 'ArrowDown');
  for (let i = 0; i < 10; i++) { game.update(1 / 120); assert.ok(game.player.x >= game.player.w / 2); }
  assert.equal(game.player.w, 60); input.clear(); game.update(1 / 120);
  assert.deepEqual(morphs, ['SLIM', 'FLAT', 'NORMAL']);
});
check('survival score, deferred Close Call exactly once and popup', () => {
  const { game } = setup();
  game.player.shape = 'FLAT'; game.player.w = 60; game.player.h = 14; game.player.fromW = 60; game.player.fromH = 14;
  key('keydown', 'ArrowDown'); game.obstacles = [obstacle()];
  for (let i = 0; i < 120; i++) game.update(1 / 120);
  assert.equal(game.mode, 'playing'); assert.equal(game.bonus, 25); assert.ok(game.popups.some(p => p.text === '+25'));
  for (let i = 0; i < 120; i++) game.update(1 / 120);
  assert.equal(game.bonus, 25); assert.ok(game.score >= 44 && game.score <= 45);
});
check('simultaneous Close Call bonuses stack popup baselines by at least 16px', () => {
  const { game } = setup();
  game.player.shape = 'FLAT'; game.player.w = 60; game.player.h = 14; game.player.fromW = 60; game.player.fromH = 14;
  key('keydown', 'ArrowDown');
  game.obstacles = [1, 2, 3].map(id => obstacle({ id, x: 191, near: true }));
  game.update(1 / 120);
  assert.equal(game.bonus, 75); assert.equal(game.popups.length, 3);
  const ys = game.popups.map(p => p.y).sort((a, b) => a - b);
  assert.ok(ys[1] - ys[0] >= 16); assert.ok(ys[2] - ys[1] >= 16);
});
check('pause and records; retry blocked for 400ms AFTER over entry despite elapsed death animation', () => {
  const { game } = setup(); game.update(0.01); game.pause(); const time = game.time; game.update(1); assert.equal(game.time, time); game.pause();
  game.obstacles = [obstacle({ x: 155 })]; game.update(1 / 120); assert.equal(game.mode, 'dying'); assert.equal(game.hitstop, 0.08);
  assert.ok(game.newRecord); assert.ok(Number(storage.get(STORAGE.time)) > 0);
  wallTime += 80; game.update(0.08); assert.equal(game.mode, 'dying');
  wallTime += 320; game.update(0.32); assert.equal(game.mode, 'over');
  game.start(); assert.equal(game.mode, 'over');
  const fresh = new Engine(new Input(), audio); assert.equal(fresh.bestScore, game.bestScore); assert.equal(fresh.bestTime, game.bestTime);
  wallTime += 399; game.start(); assert.equal(game.mode, 'over');
  wallTime += 2; game.start(); assert.equal(game.mode, 'playing'); assert.equal(game.time, 0); assert.equal(game.obstacles.length, 0);
});
check('mute preference survives a new audio instance', () => {
  const a = new Audio(); a.toggle(); assert.equal(a.muted, true); assert.equal(storage.get(STORAGE.muted), 'true'); assert.equal(new Audio().muted, true);
});
check('three distinct morph sounds: rising SLIM, falling FLAT, shorter sine NORMAL pop', () => {
  const a = new Audio(), tones = [];
  a.tone = (...args) => tones.push(args);
  a.morph('SLIM'); a.morph('FLAT'); a.morph('NORMAL');
  assert.ok(tones[0][0] < tones[0][1]); assert.ok(tones[1][0] > tones[1][1]);
  assert.equal(tones[2][4], 'sine'); assert.ok(tones[2][2] < tones[0][2]);
  assert.notDeepEqual(tones[1], tones[2]);
});
check('gate postpones exactly 0.25s when all reachable gaps are blocked; no phantom reservation', () => {
  const spawner = new Spawner();
  const blockers = [90, 142, 194].map(x => obstacle({ kind: 'heavy', x, y: 100, w: 52, h: 36, vx: 0, vy: 120 }));
  assert.equal(spawner.update(15, 160, blockers).some(o => o.kind === 'gate'), false);
  assert.equal(spawner.reservations.some(r => r.kind === 'gate'), false);
  assert.equal(spawner.nextGate, 15.25);
  assert.equal(spawner.update(15.249, 160, blockers).some(o => o.kind === 'gate'), false);
  assert.equal(spawner.nextGate, 15.25);
  assert.equal(spawner.update(15.25, 160, blockers).some(o => o.kind === 'gate'), false);
  assert.equal(spawner.nextGate, 15.5);
  assert.equal(new Spawner().update(15, 160, []).some(o => o.kind === 'gate'), true);
});
check('500 seeded 3-minute runs: natural entry, gate/drop clearance, reservations, unlocks and caps', () => {
  const nativeRandom = Math.random;
  const seen = new Set(); let pairs = 0, gates = 0, blockComparisons = 0;
  for (let seed = 1; seed <= 500; seed++) {
    let state = seed; Math.random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    const spawner = new Spawner(), reservations = [], ids = new Set();
    let active = [], protectedGaps = [];
    for (let frame = 0; frame < 180 * 60; frame++) {
      const time = frame / 60;
      const obstacles = spawner.update(time, 160 + Math.sin(time) * 130, active);
      for (const r of spawner.reservations) { if (!ids.has(r)) { ids.add(r); reservations.push(r); } }
      for (const o of obstacles) {
        seen.add(o.kind);
        const horizontal = o.vx !== 0;
        if (!horizontal) assert.ok(Math.abs(o.y + o.h - 36) < 1e-9);
        assert.ok(o.warning >= (horizontal ? .55 : .45) && o.warning <= (horizontal ? .75 : .60));
        if (horizontal) { assert.equal(o.h, 16); assert.ok(Math.abs(o.vx) >= 185 && Math.abs(o.vx) <= 310); }
        if (o.kind === 'low') { assert.ok(time >= 8); assert.equal(o.y, 320); }
        if (o.kind === 'high') { assert.ok(time >= 35); assert.equal(o.y, 302); }
        if (o.kind === 'heavy') { assert.ok(time >= 25); assert.equal(o.w, 52); assert.equal(o.h, 36); }
        if (o.kind === 'drop') { assert.ok(o.w >= 24 && o.w <= 34); assert.ok(o.h >= 24 && o.h <= 30); assert.ok(o.vy >= 115 && o.vy <= 230); }
        if (o.kind === 'gate') assert.ok(time >= 15);
      }
      const gate = obstacles.filter(o => o.kind === 'gate');
      if (gate.length) {
        const gaps = gate.slice(1).map((o, i) => ({ left: gate[i].x + gate[i].w, right: o.x })).filter(g => g.right - g.left > 0.001);
        assert.equal(gaps.length, 1);
        const gap = gaps[0], first = gate[0];
        const width = gap.right - gap.left;
        assert.ok(width >= 26 - 1e-9 && width <= 30 + 1e-9);
        const start = time + first.warning + (GROUND_Y - 60 - first.y - first.h) / first.vy;
        const end = time + first.warning + (GROUND_Y - first.y) / first.vy + 1 / 30;
        assert.ok(spawner.reservations.some(r => r.kind === 'gate' && Math.abs(r.start - start) < 1e-9 && Math.abs(r.end - end) < 1e-9));
        for (const b of [...active, ...obstacles].filter(o => o.kind === 'drop' || o.kind === 'heavy')) {
          assert.ok(b.x + b.w + GATE_BLOCK_CLEARANCE <= gap.left + 1e-9 || b.x - GATE_BLOCK_CLEARANCE >= gap.right - 1e-9);
          blockComparisons++;
        }
        protectedGaps.push({ ...gap, end }); gates++;
      }
      protectedGaps = protectedGaps.filter(g => g.end >= time);
      for (const g of protectedGaps) for (const b of obstacles.filter(o => o.kind === 'drop' || o.kind === 'heavy')) {
        assert.ok(b.x + b.w + GATE_BLOCK_CLEARANCE <= g.left + 1e-9 || b.x - GATE_BLOCK_CLEARANCE >= g.right - 1e-9);
      }
      active.push(...obstacles);
      for (const o of active) { if (o.warning > 0) o.warning -= 1 / 60; else { o.x += o.vx / 60; o.y += o.vy / 60; } }
      active = active.filter(o => o.y < 405 && o.x > -100 && o.x < 420);
    }
    for (let i = 0; i < reservations.length; i++) for (let j = i + 1; j < reservations.length; j++) {
      const a = reservations[i], b = reservations[j]; if (a.kind === b.kind) continue;
      assert.ok(a.end + .9 <= b.start || b.end + .9 <= a.start); pairs++;
    }
  }
  Math.random = nativeRandom; assert.equal(seen.size, 5);
  assert.ok(gates > 1000 && blockComparisons > 1000);
  console.log(`  ${pairs} cross-pattern interval pairs, ${gates} gates, ${blockComparisons} active-block clearance checks verified`);
});
const assetRoot = new URL('../public/assets/pixel-adventure/', import.meta.url);
const pngFiles = await readdir(assetRoot);
const pngData = new Map(await Promise.all(pngFiles.map(async name => [name, await readFile(new URL(name, assetRoot))])));
check('asset manifest: exactly 15 relative no-space PNGs, measured dimensions/frames/crops and terrain slices', () => {
  assert.equal(Object.keys(ASSET_MANIFEST).length, 15); assert.equal(pngFiles.length, 15);
  for (const spec of Object.values(ASSET_MANIFEST)) {
    assert.ok(spec.url.startsWith('./assets/pixel-adventure/')); assert.equal(/\s/.test(spec.url), false);
    const data = pngData.get(spec.url.split('/').pop()); assert.ok(data);
    assert.equal(data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(data.readUInt32BE(16), spec.width); assert.equal(data.readUInt32BE(20), spec.height);
    assert.equal(spec.frames * spec.frameWidth, spec.width); assert.equal(spec.frameHeight, spec.height); assert.equal(spec.crops.length, spec.frames);
    for (const c of spec.crops) { assert.ok(c.w > 0 && c.h > 0 && c.x >= 0 && c.y >= 0); assert.ok(c.x + c.w <= spec.frameWidth && c.y + c.h <= spec.frameHeight); }
  }
  for (const t of Object.values(TERRAIN_TILES)) { assert.equal(t.w, 16); assert.equal(t.h, 16); assert.ok(t.x + t.w <= ASSET_MANIFEST.terrain.width && t.y + t.h <= ASSET_MANIFEST.terrain.height); }
  assert.equal([...pngData.values()].reduce((sum, b) => sum + b.length, 0), 24273);
});
function canvasMock() {
  const calls = [];
  const ctx = new Proxy({}, { get: (obj, key) => key in obj ? obj[key] : (...args) => { calls.push([key, ...args]); }, set: (obj, key, value) => { obj[key] = value; return true; } });
  return { canvas: { width: 0, height: 0, getContext: () => ctx }, ctx, calls };
}
function imageMocks(ready = false) {
  const images = [];
  const bank = new Assets(() => { const i = { complete: false, naturalWidth: 0, naturalHeight: 0 }; images.push(i); return i; });
  if (ready) for (const i of images) { const spec = Object.values(ASSET_MANIFEST).find(s => s.url === i.src); i.complete = true; i.naturalWidth = spec.width; i.naturalHeight = spec.height; }
  return { bank, images };
}
check('image safety: pending, failed, unexpected dimensions and draw failure return to fallback', () => {
  const { bank, images } = imageMocks(), { ctx, calls } = canvasMock();
  const box = { x: 10, y: 20, w: 32, h: 32 };
  assert.equal(bank.draw(ctx, 'idle', 0, box), false); assert.equal(calls.length, 0);
  const idle = images.find(i => i.src === ASSET_MANIFEST.idle.url);
  idle.complete = true; idle.naturalWidth = 1; idle.naturalHeight = 1;
  assert.equal(bank.get('idle'), undefined);
  idle.naturalWidth = 352; idle.naturalHeight = 32;
  assert.equal(bank.draw(ctx, 'idle', 0, box), true);
  ctx.drawImage = () => { throw new Error('decode/draw failure'); };
  assert.equal(bank.draw(ctx, 'idle', 0, box), false);
  idle.onerror(); assert.equal(bank.draw(ctx, 'idle', 0, box), false);
  assert.doesNotThrow(() => new Assets(() => { throw new Error('Image unavailable'); }));
});
check('renderer fallback: all modes/shapes/hazards draw safely without images and never mutate physics', () => {
  const { game, input } = setup(), { canvas, calls } = canvasMock(), { bank } = imageMocks();
  const renderer = new Renderer(canvas, bank);
  game.obstacles = ['drop', 'gate', 'heavy', 'low', 'high'].flatMap((kind, id) => [obstacle({ kind, id }), obstacle({ kind, id: id + 5, warning: .5 })]);
  for (const mode of ['title', 'playing', 'paused', 'dying', 'over']) for (const shape of ['NORMAL', 'SLIM', 'FLAT']) {
    game.mode = mode; Object.assign(game.player, { shape, ...SHAPES[shape] });
    const before = JSON.stringify({ player: game.player, obstacles: game.obstacles, time: game.time, bonus: game.bonus });
    assert.doesNotThrow(() => renderer.draw(game, 3));
    assert.equal(JSON.stringify({ player: game.player, obstacles: game.obstacles, time: game.time, bonus: game.bonus }), before);
  }
  assert.equal(calls.filter(c => c[0] === 'drawImage').length, 0);
  assert.ok(calls.some(c => c[0] === 'fillRect')); assert.equal(canvas.width, 320); assert.equal(canvas.height, 400);
  input.clear();
});
check('loaded sprites: cropped feet at 356, Run flip, hit/disappear, 22px saw and 20px ball keep hitboxes', () => {
  const { game, input } = setup(), { canvas, calls } = canvasMock(), { bank } = imageMocks(true);
  const renderer = new Renderer(canvas, bank);
  for (const shape of ['NORMAL', 'SLIM', 'FLAT']) {
    calls.length = 0; Object.assign(game.player, { shape, ...SHAPES[shape] }); renderer.draw(game, 2);
    const key = shape === 'SLIM' ? 'jump' : shape === 'FLAT' ? 'fall' : 'idle';
    const draw = calls.find(c => c[0] === 'drawImage' && c[1].src === ASSET_MANIFEST[key].url);
    assert.ok(draw); assert.equal(draw[7] + draw[9], 356); assert.equal(draw[8], SHAPES[shape].w); assert.equal(draw[9], SHAPES[shape].h);
    assert.ok(draw[3] >= ASSET_MANIFEST[key].crops[0].y);
  }
  Object.assign(game.player, { ...SHAPES.NORMAL, shape: 'NORMAL', facing: -1 }); key('keydown', 'ArrowLeft'); calls.length = 0; renderer.draw(game, 3);
  assert.ok(calls.some(c => c[0] === 'drawImage' && c[1].src === ASSET_MANIFEST.run.url)); assert.ok(calls.some(c => c[0] === 'scale' && c[1] === -1)); input.clear();
  game.mode = 'dying'; game.hitstop = .08; calls.length = 0; renderer.draw(game, 4);
  assert.ok(calls.some(c => c[0] === 'drawImage' && c[1].src === ASSET_MANIFEST.hit.url));
  game.hitstop = 0; game.deathAge = .16; calls.length = 0; renderer.draw(game, 4.16);
  assert.ok(calls.some(c => c[0] === 'drawImage' && c[1].src === ASSET_MANIFEST.disappear.url && c[4] === 96 && c[5] === 96));
  game.mode = 'playing'; game.obstacles = [obstacle(), obstacle({ kind: 'high', y: 302 })]; calls.length = 0;
  const before = JSON.stringify(game.obstacles); renderer.draw(game, 5); assert.equal(JSON.stringify(game.obstacles), before);
  const saw = calls.find(c => c[0] === 'drawImage' && c[1].src === ASSET_MANIFEST.saw.url), ball = calls.find(c => c[0] === 'drawImage' && c[1].src === ASSET_MANIFEST.ball.url);
  assert.equal(saw[8], 22); assert.equal(saw[9], 22); assert.equal(saw[7] + 11, 328);
  assert.equal(ball[8], 20); assert.equal(ball[9], 20); assert.ok(calls.some(c => c[0] === 'translate' && c[2] === 310));
  game.bonus += 25; calls.length = 0; renderer.draw(game, 5.1);
  assert.ok(calls.some(c => c[0] === 'drawImage' && c[1].src === ASSET_MANIFEST.confetti.url));
});
function memoryStore(seed = []) {
  const data = new Map(seed);
  return { data, getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
}
check('v1.2 preferences: defaults, bounded volume, shake/touch persistence and denied/corrupt storage', () => {
  const store = memoryStore(), p = new Preferences(store);
  assert.equal(p.volume, .7); assert.equal(p.shake, true); assert.equal(p.touch, 'AUTO');
  p.setVolume(.35); p.setShake(false); p.cycleTouch(); assert.equal(p.touch, 'ON');
  const restored = new Preferences(store); assert.equal(restored.volume, .35); assert.equal(restored.shake, false); assert.equal(restored.touch, 'ON');
  p.cycleTouch(); assert.equal(p.touch, 'OFF'); assert.equal(new Preferences(store).touch, 'OFF');
  p.cycleTouch(); assert.equal(p.touch, 'AUTO');
  p.setVolume(2); assert.equal(p.volume, 1); p.setVolume(-1); assert.equal(p.volume, 0);
  const invalid = new Preferences(memoryStore([[SETTINGS_KEYS.volume, 'bad'], [SETTINGS_KEYS.touch, 'BAD']]));
  assert.equal(invalid.volume, .7); assert.equal(invalid.touch, 'AUTO');
  const denied = new Preferences({ getItem() { throw Error(); }, setItem() { throw Error(); } });
  assert.doesNotThrow(() => { denied.setVolume(.4); denied.setShake(false); denied.setTouch('OFF'); }); assert.equal(denied.volume, .4);
});
check('v1.2 modal: playing pauses, held input clears, keys/touch block, Escape only closes and never resumes', () => {
  const { game, input } = setup(); const session = new SettingsSession(game);
  key('keydown', 'ArrowLeft'); assert.equal(input.direction, -1);
  session.open(); assert.equal(game.mode, 'paused'); assert.equal(input.direction, 0);
  assert.equal(key('keydown', 'Space').defaultPrevented, true); key('keydown', 'Enter'); key('keydown', 'ArrowRight'); key('keydown', 'KeyP');
  const button = new FakeButton(); input.bind(button, 'slim'); pointer(button, 'pointerdown', 41);
  assert.equal(game.mode, 'paused'); assert.equal(input.direction, 0); assert.equal(input.shape, 'NORMAL');
  input.onDismiss = () => session.close(); key('keydown', 'Escape'); assert.equal(session.isOpen, false); assert.equal(game.mode, 'paused');
  for (const mode of ['title', 'paused', 'over']) { game.mode = mode; session.open(); session.close(); assert.equal(game.mode, mode); }
  let starts = 0; input.onStart = () => starts++;
  for (const code of ['Enter', 'Space']) {
    const e = new Event('keydown', { cancelable: true }); Object.assign(e, { code });
    Object.defineProperty(e, 'target', { value: { closest: () => ({}) } }); window.dispatchEvent(e);
  }
  assert.equal(starts, 0); input.clear();
});
check('v1.2 audio master gain: 70% default, live volume, mute and 0% silence including hit/noise', () => {
  const previous = globalThis.AudioContext, oldMuted = storage.get(STORAGE.muted);
  let voices = 0;
  const param = () => ({ value: 0, setValueAtTime(v) { this.value = v; }, exponentialRampToValueAtTime(v) { this.value = v; } });
  const node = () => ({ gain: param(), frequency: param(), connect(dest) { return dest; }, start() { voices++; }, stop() {} });
  globalThis.AudioContext = class {
    currentTime = 0; destination = {}; sampleRate = 1000;
    createGain() { return node(); } createOscillator() { return node(); } createBufferSource() { return node(); }
    createBuffer(_channels, length) { return { getChannelData: () => new Float32Array(length) }; }
    resume() { return Promise.resolve(); }
  };
  try {
    const p = new Preferences(memoryStore()), a = new Audio(p); a.muted = false; a.unlock();
    assert.equal(a.output.gain.value, .7); a.confirm(); assert.equal(voices, 1);
    a.setVolume(.25); assert.equal(a.output.gain.value, .25);
    a.toggle(); assert.equal(a.output.gain.value, 0); a.confirm(); assert.equal(voices, 1);
    a.toggle(); assert.equal(a.output.gain.value, .25);
    a.setVolume(0); a.confirm(); a.hit(); assert.equal(a.output.gain.value, 0); assert.equal(voices, 1);
    assert.equal(new Preferences(p.store).volume, 0);
  } finally { globalThis.AudioContext = previous; if (oldMuted === undefined) storage.delete(STORAGE.muted); else storage.set(STORAGE.muted, oldMuted); }
});
check('v1.2 shake OFF suppresses only camera translation and leaves game state unchanged', () => {
  const { game } = setup(), p = new Preferences(memoryStore()), { canvas, calls } = canvasMock(), { bank } = imageMocks();
  game.mode = 'over'; game.shake = .5;
  const r = new Renderer(canvas, bank, p); p.setShake(false); r.draw(game, 1);
  assert.equal(calls.filter(c => c[0] === 'translate').length, 0); assert.equal(game.shake, .5);
  p.setShake(true); calls.length = 0; r.draw(game, 2); assert.equal(calls.filter(c => c[0] === 'translate').length, 1);
});
check('v1.2 two-stage record reset: expiry, confirm within 3s, persistent zero and current run retained', () => {
  const { game } = setup(); game.time = 12.3; game.bonus = 25; game.bestScore = 999; game.bestTime = 99; game.newRecord = true;
  let now = 1000; const reset = new RecordReset(() => now), apply = () => game.resetRecords();
  assert.equal(reset.request(apply), false); assert.equal(game.bestScore, 999);
  now += 3000; assert.equal(reset.armed, false); assert.equal(reset.request(apply), false); assert.equal(game.bestScore, 999);
  now += 2999; assert.equal(reset.request(apply), true); assert.equal(game.bestScore, 0); assert.equal(game.bestTime, 0); assert.equal(game.newRecord, false);
  assert.equal(game.time, 12.3); assert.equal(game.bonus, 25); assert.equal(storage.get(STORAGE.score), '0'); assert.equal(storage.get(STORAGE.time), '0');
  assert.equal(new Engine(new Input(), audio).bestScore, 0); assert.equal(new Engine(new Input(), audio).bestTime, 0);
  reset.request(apply); reset.disarm(); assert.equal(reset.armed, false);
});
check('v1.2 share text: score/time/record/best, valid web URL only and invalid numeric safety', () => {
  const text = formatShareText({ score: 123, time: 12.34, bestScore: 456, newRecord: true }, 'https://example.com/game/');
  assert.ok(text.startsWith('🐸 SQUISH DODGE\n')); assert.ok(text.includes('SCORE 00123 · TIME 12.3s')); assert.ok(text.includes('NEW RECORD!')); assert.ok(text.includes('BEST 456')); assert.ok(text.endsWith('https://example.com/game/'));
  for (const url of ['javascript:alert(1)', 'file:///game.html', 'invalid', 'https://user:secret@example.com']) {
    const plain = formatShareText({ score: NaN, time: -2, bestScore: Infinity, newRecord: false }, url);
    assert.equal(plain, '🐸 SQUISH DODGE\nSCORE 00000 · TIME 0.0s\nBEST 0');
  }
});
{
  const steps = [];
  assert.equal(await shareResult('text', { clipboard: async () => { steps.push('clipboard'); }, legacyCopy: () => { steps.push('legacy'); return true; }, nativeShare: async () => { steps.push('native'); } }), 'copied');
  assert.deepEqual(steps, ['clipboard']); steps.length = 0;
  assert.equal(await shareResult('text', { clipboard: async () => { steps.push('clipboard'); throw Error(); }, legacyCopy: () => { steps.push('legacy'); return true; }, nativeShare: async () => { steps.push('native'); } }), 'copied');
  assert.deepEqual(steps, ['clipboard', 'legacy']); steps.length = 0;
  assert.equal(await shareResult('text', { clipboard: async () => { steps.push('clipboard'); throw Error(); }, legacyCopy: () => { steps.push('legacy'); throw Error(); }, nativeShare: async () => { steps.push('native'); } }), 'shared');
  assert.deepEqual(steps, ['clipboard', 'legacy', 'native']);
  assert.equal(await shareResult('text', { legacyCopy: () => false, nativeShare: async () => { throw Error('cancelled'); } }), 'failed');
  checks++; console.log('PASS v1.2 share fallback order: clipboard, execCommand, native share, safe cancellation');
}
const brandImages = await Promise.all(['favicon.png', 'apple-touch-icon.png', 'og-card.png'].map(name => readFile(new URL(`../public/${name}`, import.meta.url))));
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
check('v1.2 branding PNGs and favicon and absolute OG/Twitter metadata', () => {
  for (const [index, [w, h]] of [[64, 64], [180, 180], [1200, 630]].entries()) {
    const b = brandImages[index]; assert.equal(b.subarray(0, 8).toString('hex'), '89504e470d0a1a0a'); assert.equal(b.readUInt32BE(16), w); assert.equal(b.readUInt32BE(20), h);
  }
  for (const path of ['/favicon.png', '/apple-touch-icon.png', 'https://ocdol.com/og-card.png']) assert.ok(html.includes(path));
  for (const tag of ['og:type', 'og:title', 'og:description', 'og:image', 'og:image:width', 'og:image:height', 'twitter:card', 'twitter:title', 'twitter:description', 'twitter:image']) assert.ok(html.includes(tag));
  assert.ok(html.includes('summary_large_image'));
});
function musicParam(value = 0) {
  return { value, events: [],
    setValueAtTime(v, t) { this.value = v; this.events.push(['set', v, t]); },
    linearRampToValueAtTime(v, t) { this.value = v; this.events.push(['linear', v, t]); },
    exponentialRampToValueAtTime(v, t) { this.value = v; this.events.push(['exponential', v, t]); },
    setTargetAtTime(v, t, c) { this.value = v; this.events.push(['target', v, t, c]); },
    cancelScheduledValues(t) { this.events.push(['cancel', t]); },
  };
}
class MusicContext {
  currentTime = 0; state = 'running'; sampleRate = 8000; destination = {}; sources = []; filters = [];
  node() { return { gain: musicParam(1), frequency: musicParam(), Q: musicParam(), connect(dest) { return dest; }, disconnect() {} }; }
  createGain() { return this.node(); }
  createBiquadFilter() { const f = this.node(); this.filters.push(f); return f; }
  createBuffer(_channels, length) { return { getChannelData: () => new Float32Array(length) }; }
  source() {
    const s = { ...this.node(), starts: [], stops: [], start(t = 0) { this.starts.push(t); }, stop(t = 0) { this.stops.push(t); } };
    this.sources.push(s); return s;
  }
  createOscillator() { return this.source(); } createBufferSource() { return this.source(); }
  resume() { return Promise.resolve(); }
}
function musicTimer() {
  const jobs = new Map(), delays = []; let id = 0;
  return { jobs, delays, start(fn, ms) { delays.push(ms); jobs.set(++id, fn); return id; }, stop(handle) { jobs.delete(handle); }, at(ctx, t) { ctx.currentTime = t; for (const fn of [...jobs.values()]) fn(); } };
}
check('v1.3 score: 64-step A/B, C-G-Am-F/C-G-F-G, valid C-major frequencies and phase BPM/layers', () => {
  assert.equal(BGM_STEPS, 64); assert.equal(BGM_MELODY.length, 64); assert.equal(BGM_CHORDS.length, 8);
  assert.deepEqual(BGM_CHORDS.map(c => c.name), ['C', 'G', 'Am', 'F', 'C', 'G', 'F', 'G']);
  for (const [time, bpm] of [[0, 128], [14.999, 128], [15, 136], [34.999, 136], [35, 144], [59.999, 144], [60, 152], [180, 152]]) assert.equal(musicPhase(time).bpm, bpm);
  for (const note of BGM_MELODY.filter(Boolean)) { assert.ok([0, 2, 4, 5, 7, 9, 11].includes(note % 12)); assert.ok(midiToHz(note) > 0); }
  const events = [0, 15, 35, 60].map(t => Array.from({ length: 64 }, (_, s) => musicEvents(s, musicPhase(t))).flat());
  for (const e of events.flat()) assert.ok(Number.isFinite(e.frequency) && e.frequency > 0 && e.frequency < 10000 && e.length > 0);
  assert.equal(events[0].some(e => e.channel === 'hat' || e.channel === 'arp'), false);
  assert.ok(events[1].some(e => e.channel === 'hat')); assert.ok(events[2].some(e => e.channel === 'arp'));
  assert.ok(events[3].filter(e => e.channel === 'hat').length > events[2].filter(e => e.channel === 'hat').length);
  assert.equal(BGM_MIX, .6);
});
check('v1.3 scheduler: 25ms clock, 100ms horizon, soft filters, beat-preserving resume and no catch-up burst', () => {
  const ctx = new MusicContext(), timer = musicTimer(), m = new Bgm(ctx, ctx.createGain(), timer);
  m.start(true); assert.equal(timer.jobs.size, 1); assert.equal(timer.delays[0], 25);
  assert.deepEqual(ctx.filters.map(f => [f.type, f.frequency.value]), [['lowpass', 2200], ['lowpass', 850], ['highpass', 4800]]);
  assert.ok(ctx.sources.every(s => s.starts[0] >= 0 && s.starts[0] < .1));
  timer.at(ctx, .05); ctx.currentTime = .06; m.pause(); assert.equal(timer.jobs.size, 0); assert.equal(m.step, 1);
  assert.ok(ctx.sources.every(s => Math.abs(s.stops.at(-1) - .09) < 1e-9));
  assert.ok(m.gain.gain.events.some(e => e[0] === 'linear' && e[1] === 0 && Math.abs(e[2] - .09) < 1e-9));
  ctx.currentTime = 5; m.start(); assert.equal(m.timeline[0].step, 1); assert.ok(m.timeline[0].time > 5 && m.timeline[0].time < 5.1);
  const anchor = m.timeline[0].time;
  const count = ctx.sources.length; timer.at(ctx, 100);
  const late = ctx.sources.slice(count); assert.ok(late.length <= 5); assert.ok(late.every(s => s.starts[0] >= 100 && s.starts[0] < 100.1));
  const grid = (m.nextTime - anchor) / (60 / 128 / 4); assert.ok(Math.abs(grid - Math.round(grid)) < 1e-7);
  m.setPhase(60); assert.equal(m.bpm, 152); m.start(true); assert.equal(m.timeline[0].step, 0);
  m.pause(); assert.equal(timer.jobs.size, 0);
});
check('v1.3 preview: exactly one 64-step loop, automatic stop and no gameplay RNG consumption', () => {
  const ctx = new MusicContext(), timer = musicTimer(); let ended = 0;
  const nativeRandom = Math.random; let m;
  try { Math.random = () => { throw Error('BGM must not consume gameplay randomness'); }; m = new Bgm(ctx, ctx.createGain(), timer, () => true, () => ended++); }
  finally { Math.random = nativeRandom; }
  m.start(true, true);
  for (let t = .025; t < 9; t += .025) timer.at(ctx, t);
  assert.equal(m.running, false); assert.equal(timer.jobs.size, 0); assert.equal(ended, 1);
  const expected = Array.from({ length: 64 }, (_, i) => musicEvents(i, musicPhase(0)).length).reduce((a, b) => a + b, 0);
  assert.equal(ctx.sources.length, expected);
  const count = ctx.sources.length; timer.at(ctx, 100); assert.equal(ctx.sources.length, count);
});
function withMusicAudio(fn) {
  const originalContext = globalThis.AudioContext, originalSet = globalThis.setInterval, originalClear = globalThis.clearInterval;
  const timer = musicTimer(), p = new Preferences(memoryStore()); let a;
  globalThis.AudioContext = MusicContext;
  globalThis.setInterval = (callback, ms) => timer.start(callback, ms); globalThis.clearInterval = handle => timer.stop(handle);
  try { a = new Audio(p); a.muted = false; a.unlock(); fn(a, p, timer); }
  finally { a?.stopPreview(); a?.syncBgm('over', 0); globalThis.AudioContext = originalContext; globalThis.setInterval = originalSet; globalThis.clearInterval = originalClear; storage.delete(STORAGE.muted); }
}
check('v1.3 lifecycle: playing starts, paused/dying/over/title stop, disabled/muted/zero create no BGM notes', () => withMusicAudio((a, p, timer) => {
  const ctx = a.context;
  for (const mode of ['paused', 'dying', 'over', 'title']) {
    a.syncBgm('playing', 0); assert.equal(a.music.running, true);
    a.syncBgm(mode, 1); assert.equal(a.music.running, false); assert.equal(timer.jobs.size, 0);
    const count = ctx.sources.length; timer.at(ctx, ctx.currentTime + 1); assert.equal(ctx.sources.length, count);
  }
  a.setMuted(true); const muted = ctx.sources.length; a.syncBgm('playing', 0); assert.equal(ctx.sources.length, muted);
  a.syncBgm('over', 0); a.setMuted(false); a.setBgmEnabled(false);
  const disabled = ctx.sources.length; a.syncBgm('playing', 0); assert.equal(ctx.sources.length, disabled);
  a.syncBgm('over', 0); a.setBgmEnabled(true); a.setVolume(0);
  const zero = ctx.sources.length; a.syncBgm('playing', 0); assert.equal(ctx.sources.length, zero);
  // Starting a NEW game while silent must still reset to bar one on unmute.
  a.start(); a.setVolume(.7); assert.equal(a.music.timeline[0].step, 0);
  a.syncBgm('playing', 35); assert.equal(a.music.bpm, 144);
  a.hit(); assert.equal(a.music.running, false); assert.equal(timer.jobs.size, 0);
  assert.equal(p.bgmEnabled, true);
}));
check('v1.3 settings: independent SFX/BGM persistence, ON unmutes, preview toggles and modal close ends preview', () => withMusicAudio((a, p, timer) => {
  assert.equal(p.sfxEnabled, true); assert.equal(p.bgmEnabled, true);
  a.setMuted(true); a.setSfxEnabled(false); assert.equal(a.muted, true);
  a.setSfxEnabled(true); assert.equal(a.muted, false);
  a.setMuted(true); a.setBgmEnabled(true); assert.equal(a.muted, false);
  a.setSfxEnabled(false); a.syncBgm('playing', 0); const count = a.context.sources.length;
  a.confirm(); assert.equal(a.context.sources.length, count); assert.equal(a.music.running, true);
  a.syncBgm('paused', 0); a.setBgmEnabled(false); a.setMuted(true); a.startPreview();
  assert.equal(a.muted, false); assert.equal(p.bgmEnabled, true); assert.equal(a.isPreviewing, true);
  const restored = new Preferences(p.store); assert.equal(restored.sfxEnabled, false); assert.equal(restored.bgmEnabled, true);
  const modal = new SettingsSession({ mode: 'paused', pause() {}, input: { setBlocked() {} } }, () => a.stopPreview());
  modal.open(); modal.close(); assert.equal(a.isPreviewing, false); assert.equal(timer.jobs.size, 0);
  a.startPreview(); a.stopPreview(); assert.equal(a.isPreviewing, false);
  a.startPreview(); a.start(); assert.equal(a.isPreviewing, false); assert.equal(a.music.timeline[0].step, 0);
}));
check('v1.3 visibility/blur: stop preview and timer immediately, no background burst or preview auto-resume', () => withMusicAudio((a, _p, timer) => {
  a.startPreview(); assert.equal(a.isPreviewing, true); window.dispatchEvent(new Event('blur'));
  assert.equal(a.isPreviewing, false); assert.equal(timer.jobs.size, 0);
  const count = a.context.sources.length; timer.at(a.context, 120); assert.equal(a.context.sources.length, count);
  window.dispatchEvent(new Event('focus')); assert.equal(a.isPreviewing, false); assert.equal(timer.jobs.size, 0);
  a.startPreview(); document.hidden = true; document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(a.isPreviewing, false); assert.equal(timer.jobs.size, 0);
  document.hidden = false; document.dispatchEvent(new Event('visibilitychange')); assert.equal(timer.jobs.size, 0);
}));
// Check source HTML before JavaScript mounts the game.
const readSource = name => readFile(new URL(`../${name}`, import.meta.url), 'utf8');
const origin = 'https://ocdol.com';
const pageNames = ['faq', 'devlog', 'about', 'contact', 'privacy', 'terms'];
const redirectNames = ['games', 'squish-dodge', ...pageNames];
const routes = { index: '/', ...Object.fromEntries(redirectNames.map(name => [name, '/' + name])) };
const pages = Object.fromEntries(await Promise.all(
  [...Object.keys(routes), '404'].map(async name => [name, await readSource(`${name}.html`)]),
));
const [viteSource, robotsSource, sitemapSource, wranglerSource, redirectsSource, mainSource, styleSource] = await Promise.all(
  ['vite.config.ts', 'public/robots.txt', 'public/sitemap.xml', 'wrangler.jsonc', 'public/_redirects', 'src/main.ts', 'src/style.css'].map(readSource),
);
const canonical = source => source.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
const anchorLinks = source => [...source.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map(match => match[1]);
const portalNav = ['/', '/games', '/devlog', '/faq', '/about', '/contact'];
const gameNav = ['/', '/games', '#guide', '/faq', '/devlog', '/about', '/contact'];
const footerLinks = ['/', '/games', '/faq', '/devlog', '/about', '/contact', '/privacy', '/terms'];
const staticNav = footerLinks.slice(0, 6);
const structuredData = source => JSON.parse(source.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1]);
const issueUrl = 'https://github.com/isum450/squish-dodge/issues';

const [badgeSvg, badgeDraft, portalStyle] = await Promise.all(
  ['public/ocdol-badge.svg', 'docs/icon-drafts/b4-od-pixel-emblem.svg', 'src/portal.css'].map(readSource),
);
const forbiddenPortalContent = /Coming Soon|CONCEPT|준비 중|AD SLOT|PULSE STACK|NEON RICOCHET|\/src\/main\.ts|id="app"/i;

check('v2.1 badge: keeps the B4 pixel grid and removes the yellow exterior', () => {
  assert.match(badgeSvg, /viewBox="0 0 24 24" shape-rendering="crispEdges"/);
  assert.equal(badgeSvg.replace(/\r\n/g, '\n'), badgeDraft.replace(/\r\n/g, '\n')
    .replace('  <rect width="24" height="24" fill="#ffc800"/>\n', ''));
});

check('v2.1 home: static center badge, launch to /games and three reading links', () => {
  const home = pages.index;
  const hero = home.match(/<section class="hero"[^>]*>([\s\S]+?)<\/section>/)[1];
  assert.match(home, /<title>ocdol[^<]*<\/title>/);
  assert.equal((home.match(/<h1[\s>]/gi) ?? []).length, 1);
  assert.match(hero, /<h1 id="portal-title">ocdol<\/h1>/);
  assert.match(hero, /<img class="hero-badge" src="\/ocdol-badge\.svg" width="144" height="144" alt="" \/>/);
  assert.match(hero, /설치 없이 바로 즐기는 작은 웹 게임/);
  assert.match(hero, /<a class="pixel-button hero-start" href="\/games"><span[^>]*>▶<\/span> 게임 시작하기<\/a>/);
  assert.match(portalStyle, /\.hero-layout\s*\{[^}]*justify-items: center;/);
  assert.match(portalStyle, /\.hero-start\s*\{[^}]*min-height: 68px;/);
  const cards = [...home.matchAll(/<a class="reading-card" href="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(cards, ['/squish-dodge#guide', '/devlog', '/faq']);
  for (const credit of ['CC0 1.0', 'MIT', 'SIL OFL 1.1']) assert.ok(home.includes(credit));
  assert.doesNotMatch(home, /id="games"|class="game-card"|squish_dodge_best_score|<img[^>]+src="\/og-card\.png"|<script(?! type="application\/ld\+json">)/i);
  assert.doesNotMatch(home, forbiddenPortalContent);
  assert.doesNotMatch(home, /\/src\/(?:style|static-page)\.css/);
  const website = structuredData(home);
  assert.equal(website['@type'], 'WebSite');
  assert.equal(website.name, 'ocdol');
  assert.equal(website.url, origin + '/');
});

check('v2.1 game list: one playable card, optional best score and collection metadata', () => {
  const catalog = pages.games;
  assert.match(catalog, /<h1>게임 목록<\/h1>/);
  assert.equal((catalog.match(/<h1[\s>]/gi) ?? []).length, 1);
  assert.match(catalog, /<a href="\/games" aria-current="page">게임<\/a>/);
  const games = catalog.match(/<section id="games"[^>]*>([\s\S]+?)<\/section>/)[1];
  assert.equal((games.match(/class="game-card"/g) ?? []).length, 1);
  assert.match(games, /NO\. 001[\s\S]+<h2>SQUISH DODGE<\/h2>/);
  assert.match(games, /<img class="game-cover" src="\/og-card\.png"/);
  assert.match(games, /class="pixel-button game-play" href="\/squish-dodge"/);
  assert.match(games, /href="\/squish-dodge#guide">공략 보기/);
  assert.match(games, /id="best-score"[^>]*\bhidden>/);
  assert.match(catalog, /localStorage\.getItem\('squish_dodge_best_score'\)/);
  for (const tag of ['회피 서바이벌', '1판 약 30초~1분', '키보드 · 터치']) assert.ok(games.includes(tag));
  for (const tag of ['og:type', 'og:title', 'og:description', 'og:image', 'twitter:card', 'twitter:title', 'twitter:description', 'twitter:image']) assert.ok(catalog.includes(tag));
  assert.doesNotMatch(catalog, forbiddenPortalContent);
  const collection = structuredData(catalog);
  assert.equal(collection['@type'], 'CollectionPage');
  assert.equal(collection.url, origin + '/games');
  assert.equal(collection.mainEntity['@type'], 'ItemList');
  assert.deepEqual(collection.mainEntity.itemListElement, [
    { '@type': 'ListItem', position: 1, name: 'NO. 001 SQUISH DODGE', url: origin + '/squish-dodge' },
  ]);
});

check('v2.0 game route: preserved cabinet entry and useful static guide with a single h1', () => {
  const source = pages['squish-dodge'];
  const guide = source.slice(source.indexOf('</main>') + 7);
  for (const word of ['SQUISH DODGE란?', '조작 방법', '장애물 5종', '점수 &amp;', 'Changelog', 'Rock Head', 'Blocks', 'Spike Head', 'Saw', 'Spiked Ball', '10점/초', 'CLOSE CALL(+25)', '128→136→144→152', 'Space / Enter', '멀티터치', '가장 나중']) assert.ok(guide.includes(word), word);
  assert.ok(guide.replace(/<[^>]+>/g, '').replace(/\s/g, '').length >= 1000);
  assert.match(guide, /<article id="guide"/);
  assert.match(guide, /<strong>v2\.0<\/strong>/);
  assert.match(source, /<main[^>]+id="app"[^>]*><\/main>/);
  assert.match(source, /<script type="module" src="\/src\/main\.ts"><\/script>/);
  assert.equal((source.match(/<h1[\s>]/gi) ?? []).length, 1);
  const game = structuredData(source);
  assert.equal(game['@type'], 'VideoGame');
  assert.equal(game.url, origin + '/squish-dodge');
  assert.equal(game.image, origin + '/og-card.png');
});

check('v2.1 navigation: ten pages use root-absolute clean routes and valid fragments', () => {
  const pagesByRoute = new Map(Object.entries(routes).map(([name, path]) => [path, pages[name]]));
  for (const [name, source] of Object.entries(pages)) {
    const headers = [...source.matchAll(/<header class="site-header(?: site-header--home)?">([\s\S]*?)<\/header>/g)];
    assert.equal(headers.length, 1, name + ' site header');
    assert.match(headers[0][1], /aria-label="ocdol 홈"/, name);
    assert.match(headers[0][1], /<img class="brand-badge" src="\/ocdol-badge\.svg" width="24" height="24" alt="" \/><span class="brand-name">ocdol<\/span>/, name);
    const isPortal = name === 'index' || name === 'games';
    const expectedNav = isPortal ? portalNav : name === 'squish-dodge' ? gameNav : staticNav;
    assert.deepEqual(anchorLinks(headers[0][1]), expectedNav, name);
    const footers = [...source.matchAll(/<footer class="site-footer">([\s\S]*?)<\/footer>/g)];
    assert.equal(footers.length, 1, name + ' site footer');
    assert.deepEqual(anchorLinks(footers[0][1]), footerLinks, name);
    for (const href of anchorLinks(source)) {
      if (href.startsWith('mailto:')) continue;
      if (/^https?:\/\//.test(href) && new URL(href).origin !== origin) continue;
      const [path, fragment] = href.split('#');
      const target = href.startsWith('#') ? source : pagesByRoute.get(path);
      assert.ok(target, name + ': unexpected internal link ' + href);
      if (fragment) assert.ok(target.includes('id="' + fragment + '"'), name + ': missing fragment ' + href);
    }
    const stylesheet = isPortal ? '/src/portal.css' : '/src/static-page.css';
    const head = source.match(/<head>([\s\S]+?)<\/head>/)[1];
    for (const link of [
      '<link rel="icon" type="image/svg+xml" href="/ocdol-badge.svg" />',
      '<link rel="icon" type="image/png" href="/favicon.png" />',
      '<link rel="apple-touch-icon" href="/apple-touch-icon.png" />',
      '<link rel="stylesheet" href="' + stylesheet + '" />',
    ]) assert.ok(head.includes(link), name + ': ' + link);
    if (pageNames.includes(name) || name === '404') {
      assert.match(source, /<a class="back-link" href="\/">← 포털로 돌아가기<\/a>/, name);
      assert.doesNotMatch(source, /<script\b/i, name);
    }
    if (name === '404') {
      assert.ok(source.includes('name="robots" content="noindex"'));
      assert.equal(canonical(source), undefined);
      assert.match(source, /<li><a href="\/games">게임 목록<\/a><\/li>/);
      assert.match(source, /<li><a href="\/squish-dodge">SQUISH DODGE 플레이하기<\/a><\/li>/);
      continue;
    }
    assert.equal(canonical(source), origin + routes[name], name);
    assert.ok(source.includes('property="og:url" content="' + origin + routes[name] + '"'), name);
    assert.ok(source.includes('property="og:image" content="' + origin + '/og-card.png"'), name);
    if (isPortal || name === 'squish-dodge') assert.ok(source.includes('name="twitter:image" content="' + origin + '/og-card.png"'), name);
  }
});
check('v1.5 trust and content pages: public contacts, privacy disclosures and original guides', () => {
  assert.match(pages.contact, /운영: ocdol \(POCKET ARCADE\)/);
  assert.match(pages.contact, /rel="preconnect" href="https:\/\/cdn\.jsdelivr\.net"/);
  assert.ok(pages.contact.includes('galmuri@2.40.3'));
  assert.ok(pages.contact.includes('name="twitter:card"'));
  const contactEmail = 'ocdolContact@ocdol.com';
  const contactMailto = 'mailto:' + contactEmail;
  const contactAnchor = '<a href="' + contactMailto + '">' + contactEmail + '</a>';
  for (const name of ['contact', 'about', 'terms', 'privacy']) {
    assert.ok(pages[name].includes(contactAnchor), name + ': official contact link');
    assert.doesNotMatch(pages[name], /\b(?:contact|privacy)@ocdol\.com\b/i, name + ': legacy contact address');
  }
  for (const name of ['contact', 'about', 'terms']) assert.ok(pages[name].includes(issueUrl), name);
  assert.deepEqual(
    anchorLinks(pages.contact).filter(href => href.startsWith('mailto:')),
    [contactMailto, contactMailto],
  );
  for (const name of ['about', 'terms']) assert.match(pages[name], /<main[^>]*>[\s\S]+href="\/contact">문의 페이지<\/a>/, name);
  for (const word of [
    '2026-12-10', '게임 플레이 중에는 이름, 이메일 등 개인정보를 서버로 전송하거나 별도의 이용자 데이터베이스에 수집하지 않습니다.',
    '이메일 주소', '문의 본문', '문의 확인 및 회신', '문의 처리 완료 후 1년', '관계 법령', '지체 없이 파기',
    '열람·정정·삭제', 'Cloudflare Email Routing', '수신 메일 서비스', '국외', '운영자 (ocdol / POCKET ARCADE)',
    'localStorage', '최고 점수', '최장 생존 시간', '음소거', '효과음', 'BGM', '볼륨', '화면 흔들림', '터치 패드', 'RESET RECORD', '사이트 데이터', 'CDN',
    'AdSense', '쿠키', '맞춤형 광고', 'https://adssettings.google.com', 'https://policies.google.com/technologies/partner-sites', 'https://www.aboutads.info/choices/', 'EEA', '영국', '스위스', 'CMP',
  ]) assert.ok(pages.privacy.includes(word), word);
  for (const word of ['무료', 'CC0 1.0', 'SIL OFL 1.1', 'Web Audio', 'localStorage', '약관을 변경']) assert.ok(pages.terms.includes(word), word);
  for (const word of ['Vite', 'TypeScript', 'HTML5 Canvas 2D', 'Web Audio API', 'Pixel Adventure 1', 'Galmuri']) assert.ok(pages.about.includes(word), word);
  for (const word of ['자주 묻는 질문', '멀티터치', 'CLOSE CALL(+25)', 'localStorage']) assert.ok(pages.faq.includes(word), word);
  for (const word of ['개발 노트', 'GROUND_Y = 356', '0.9초', 'Web Audio API']) assert.ok(pages.devlog.includes(word), word);
});
check('v2.1 game navigation: inert only while playing, no duplicate masthead or h1', () => {
  assert.doesNotMatch(mainSource, /masthead|<h1[\s>]/i);
  assert.doesNotMatch(styleSource, /\.masthead/);
  assert.match(mainSource, /class="game-logo" role="heading" aria-level="2"/);
  assert.match(mainSource, /settings-credits">v2\.1 · Pixel Adventure 1 \(CC0\) · Galmuri \(OFL\)/);
  assert.ok(mainSource.includes("'.site-header, .guide-jump'"));
  assert.match(mainSource, /if \(lastMode !== game\.mode\) \{[\s\S]+const playing = game\.mode === 'playing';/);
  assert.match(mainSource, /for \(const element of pageNavigation\) \{\s+element\.inert = playing;\s+if \(playing\) element\.dataset\.playing = 'true';\s+else delete element\.dataset\.playing;/);
});
check('v2.1 build and SEO: ten Vite inputs and nine sitemap canonicals', () => {
  const ast = ts.createSourceFile('vite.config.ts', viteSource, ts.ScriptTarget.Latest, true);
  const properties = [];
  function visit(node) { if (ts.isPropertyAssignment(node)) properties.push(node); ts.forEachChild(node, visit); }
  visit(ast);
  assert.ok(properties.some(p => p.name.getText(ast) === 'base' && p.initializer.text === '/'));
  const build = properties.find(p => p.name.getText(ast) === 'build');
  assert.ok(build && ts.isObjectLiteralExpression(build.initializer));
  const rollup = build.initializer.properties.find(p => p.name.getText(ast) === 'rollupOptions');
  const input = rollup?.initializer.properties.find(p => p.name.getText(ast) === 'input');
  assert.ok(input && ts.isObjectLiteralExpression(input.initializer));
  assert.deepEqual(Object.fromEntries(input.initializer.properties.map(p => [p.name.getText(ast), p.initializer.text])), {
    main: 'index.html',
    games: 'games.html',
    squishDodge: 'squish-dodge.html',
    ...Object.fromEntries(pageNames.map(name => [name, name + '.html'])),
    notFound: '404.html',
  });
  assert.match(robotsSource, /^User-agent: \*$/m);
  assert.match(robotsSource, /^Allow: \/$/m);
  assert.ok(robotsSource.split(/\r?\n/).includes(`Sitemap: ${origin}/sitemap.xml`));
  assert.match(sitemapSource, /^<\?xml version="1.0" encoding="UTF-8"\?>/);
  assert.match(sitemapSource, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  const sitemapEntries = [...sitemapSource.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>\s*<\/url>/g)];
  assert.equal((sitemapSource.match(/<url>/g) ?? []).length, 9);
  assert.deepEqual(sitemapEntries.map(match => match[1]).sort(), Object.keys(routes).map(name => canonical(pages[name])).sort());
  assert.ok(sitemapEntries.every(match => match[2] === '2026-12-12'));
  assert.match(sitemapSource.trim(), /<\/urlset>$/);
});
check('v2.1 Workers Static Assets: custom 404 and eight legacy 301 redirects', () => {
  const { config, error } = ts.parseConfigFileTextToJson('wrangler.jsonc', wranglerSource);
  assert.equal(error, undefined);
  assert.equal(config.name, 'squish-dodge');
  assert.equal(config.compatibility_date, '2026-12-10');
  assert.deepEqual(config.assets, {
    directory: './dist',
    html_handling: 'auto-trailing-slash',
    not_found_handling: '404-page',
  });
  const redirects = redirectsSource.trim().split(/\r?\n/).map(line => line.trim().split(/\s+/).join(' '));
  assert.deepEqual(redirects.sort(), redirectNames.map(name => `/${name}.html /${name} 301`).sort());
});
console.log(`${checks} verification groups passed`);
