// Exercise the real TypeScript modules without a test runtime dependency.
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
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
        const horizontal = o.kind === 'low' || o.kind === 'high';
        if (!horizontal) assert.ok(Math.abs(o.y + o.h - 36) < 1e-9);
        if (o.kind === 'slant') assert.ok(o.warning >= .55 && o.warning <= .70 && time >= 45);
        else assert.ok(o.warning >= (horizontal ? .55 : .45) && o.warning <= (horizontal ? .75 : .60));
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
  Math.random = nativeRandom;
  assert.deepEqual(seen, new Set(['drop', 'gate', 'heavy', 'low', 'high', 'slant']));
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
const brandImages = await Promise.all(['favicon.png', 'apple-touch-icon.png', 'og-card.png', 'tetro-beat-card.png'].map(name => readFile(new URL(`../public/${name}`, import.meta.url))));
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
check('v1.2 branding PNGs and favicon and absolute OG/Twitter metadata', () => {
  for (const [index, [w, h]] of [[64, 64], [180, 180], [1200, 630], [1200, 630]].entries()) {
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
const redirectNames = ['games', 'squish-dodge', 'tetro-beat', ...pageNames];
const routes = { index: '/', ...Object.fromEntries(redirectNames.map(name => [name, '/' + name])) };
const pages = Object.fromEntries(await Promise.all(
  [...Object.keys(routes), '404'].map(async name => [name, await readSource(`${name}.html`)]),
));
const [viteSource, robotsSource, sitemapSource, wranglerSource, redirectsSource, mainSource, styleSource] = await Promise.all(
  ['vite.config.ts', 'public/robots.txt', 'public/sitemap.xml', 'wrangler.jsonc', 'public/_redirects', 'src/main.ts', 'src/style.css'].map(readSource),
);
const adsTxtSource = await readSource('public/ads.txt');
const adsenseTag = '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-6193853909911496" crossorigin="anonymous"></script>';
check('AdSense: every page head loads the account script once, ads.txt authorizes the publisher, no manual ad slots', () => {
  for (const [name, source] of Object.entries(pages)) {
    const head = source.match(/<head>([\s\S]+?)<\/head>/)[1];
    assert.equal(source.split('adsbygoogle.js').length - 1, 1, name);
    assert.ok(head.includes(adsenseTag), name);
    assert.doesNotMatch(source, /class="adsbygoogle"|data-ad-slot/, name);
  }
  assert.equal(adsTxtSource.replace(/\r\n/g, '\n'), 'google.com, pub-6193853909911496, DIRECT, f08c47fec0942fa0\n');
});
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

check('v2.1 home: static center badge, launch to /games and four reading links', () => {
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
  assert.deepEqual(cards, ['/squish-dodge#guide', '/tetro-beat#guide', '/devlog', '/faq']);
  for (const credit of ['CC0 1.0', 'MIT', 'SIL OFL 1.1']) assert.ok(home.includes(credit));
  assert.doesNotMatch(home, /id="games"|class="game-card"|squish_dodge_best_score|<img[^>]+src="\/og-card\.png"|<script(?! type="application\/ld\+json">| async src="https:\/\/pagead2\.googlesyndication\.com\/)/i);
  assert.doesNotMatch(home, forbiddenPortalContent);
  assert.doesNotMatch(home, /\/src\/(?:style|static-page)\.css/);
  const website = structuredData(home);
  assert.equal(website['@type'], 'WebSite');
  assert.equal(website.name, 'ocdol');
  assert.equal(website.url, origin + '/');
});

check('v2.3 game list: pixel cartridge catalog with two playable cards, optional best score and collection metadata', () => {
  const catalog = pages.games;
  assert.match(catalog, /<h1 id="catalog-title">카트리지 카탈로그<\/h1>/);
  assert.doesNotMatch(catalog, /catalog-heading|class="hero|data-filter|id="lucky"/);
  assert.equal((catalog.match(/<h1[\s>]/gi) ?? []).length, 1);
  assert.match(catalog, /<a href="\/games" aria-current="page">게임<\/a>/);
  const games = catalog.match(/<section id="games"[^>]*>([\s\S]+?)<\/section>/)[1];
  assert.equal((games.match(/class="game-card"/g) ?? []).length, 2);
  const second = games.split('<li class="game-card">')[2];
  assert.match(second, /class="cover-no">NO\.002</);
  assert.match(second, /<h2>TETRO BEAT<\/h2>[\s\S]+NO\. 002 · 리듬 아케이드/);
  for (const text of ['href="/tetro-beat-card.png"', '6곡 · 3난이도', '키보드 · 터치',
    'class="pixel-button game-play" href="/tetro-beat"', 'href="/tetro-beat#guide"', '공략 보기']) {
    assert.ok(second.includes(text), text);
  }
  assert.match(second, /id="best-score-tetro-beat"[^>]*\bhidden>/);
  assert.match(catalog, /localStorage\.getItem\('tetro-beat-best-v1'\)/);
  assert.match(catalog, /<span class="cart-count">002 CARTRIDGES<\/span>/);
  assert.match(games, /<h2>SQUISH DODGE<\/h2>[\s\S]+NO\. 001/);
  assert.match(games, /class="cart-cover" aria-hidden="true"[\s\S]+class="cover-no">NO\.001</);
  for (const sprite of ['s-frog', 's-rock', 's-saw']) assert.ok(games.includes(`spr ${sprite}`), sprite);
  assert.match(games, /href="\/assets\/pixel-adventure\/terrain\.png"/);
  assert.match(games, /class="pixel-button game-play" href="\/squish-dodge"/);
  assert.match(games, /href="\/squish-dodge#guide">[\s\S]*?공략 보기<\/a>/);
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
    { '@type': 'ListItem', position: 2, name: 'NO. 002 TETRO BEAT', url: origin + '/tetro-beat' },
  ]);
});

check('catalog scores: legacy fallback, safe maxima, corrupt data and back navigation', () => {
  const records = new Map([['squish_dodge_best_score', '1234'], ['tetro-beat-opus2-best', '{"pop":{"score":999}}']]);
  const badges = {};
  let restore;
  runInNewContext(pages.games.match(/<script>([\s\S]*?)<\/script>/)[1], {
    document: { getElementById: id => badges[id] = { querySelector() { return this; } } },
    localStorage: { getItem: key => records.get(key) ?? null },
    window: { addEventListener(name, fn) { if (name === 'pageshow') restore = fn; } },
  });
  const badge = badges['best-score-tetro-beat'];
  assert.equal(badge.textContent, '999');
  records.set('tetro-beat-best-v1', '{"pop":{"score":100},"cyber":{"score":2345},"bad":{"score":1e20}}');
  restore({ persisted: true });
  assert.equal(badge.hidden, false);
  assert.equal(badge.textContent, '2,345');
  for (const invalid of ['{', 'null', '{"pop":{"score":0},"cyber":{"score":"12"}}']) {
    records.set('tetro-beat-best-v1', invalid);
    restore({ persisted: true });
    assert.equal(badge.hidden, true);
    assert.equal(badges['best-score'].textContent, '1,234');
  }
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

const hostedGame = await readSource('public/play/tetro-beat.html');
const tetroTracks = [
  '01-stage-select.mp3',
  '02-cyber-boss.mp3',
  '03-chiptune-stage1.mp3',
  '04-venus-drive.mp3',
  '05-chiptune-stage2.mp3',
  '06-boss-fight.mp3'
];
const tetroAudio = await Promise.all(tetroTracks.map(file =>
  readFile(new URL(`../public/play/audio/${file}`, import.meta.url))));
check('TETRO BEAT v1.4: six nonempty MP3 files referenced by the hosted game', () => {
  tetroTracks.forEach((file, i) => {
    assert.ok(tetroAudio[i].length > 0, file);
    assert.ok(hostedGame.includes(`./audio/${file}`), file);
  });
});
check('TETRO BEAT: hosted game, public guide and structured metadata', () => {
  const source = pages['tetro-beat'];
  assert.match(source, /<iframe[^>]+src="\/play\/tetro-beat\.html"/);
  assert.match(source, /<script type="module" src="\/src\/tetro-host\.ts"><\/script>/);
  assert.match(hostedGame, /<head>[\s\S]*?<meta name="robots" content="noindex" \/>[\s\S]*?<\/head>/);
  assert.equal((source.match(/<h1[\s>]/gi) ?? []).length, 1);
  const guide = source.match(/<article id="guide"[^>]*>([\s\S]*?)<\/article>/)[1];
  assert.ok((guide.replace(/<[^>]+>/g, '').match(/[가-힣]/g) ?? []).length >= 1000);
  for (const word of ['TETRO BEAT란?', '조작 방법', 'DOUBLE!', 'PLAYER’S HANDBOOK · v1.4', 'HOLD', 'RUSH', 'HOLD CLEAR!', 'HOLD BREAK!', 'RUSH CLEAR!', 'IN-OUT DOUBLE!', 'PERFECT ±55ms', 'GREAT ±115ms',
    'GOOD ±180ms', '10×16', 'LINE CLEAR FEVER ×2', '500×n²', 'TOP OUT', 'STACK', 'DANGER!', '가비지', 'v1.1', 'STAGE SELECT 90 BPM', 'CYBER BOSS 120 BPM', 'CHIPTUNE RUN 140 BPM',
    'VENUS DRIVE 150 BPM', 'NEON STAGE 2 154 BPM', 'BOSS FIGHT 174 BPM',
    'Juhani Junkala', 'SketchyLogic', 'CC0 1.0', 'OpenGameArt.org', 'Web Audio', '미리듣기', 'EASY', 'HARD', 'ENDLESS', '곡×난이도', 'v1.2', 'localStorage', 'Changelog']) assert.ok(guide.includes(word), word);
  const game = structuredData(source);
  assert.equal(game['@type'], 'VideoGame');
  assert.equal(game.name, 'TETRO BEAT');
  assert.equal(game.url, origin + '/tetro-beat');
  assert.equal(game.image, origin + '/tetro-beat-card.png');
});

check('v2.1 navigation: eleven pages use root-absolute clean routes and valid fragments', () => {
  const pagesByRoute = new Map(Object.entries(routes).map(([name, path]) => [path, pages[name]]));
  for (const [name, source] of Object.entries(pages)) {
    const headers = [...source.matchAll(/<header class="site-header(?: site-header--home)?">([\s\S]*?)<\/header>/g)];
    assert.equal(headers.length, 1, name + ' site header');
    assert.match(headers[0][1], /aria-label="ocdol 홈"/, name);
    assert.match(headers[0][1], /<img class="brand-badge" src="\/ocdol-badge\.svg" width="24" height="24" alt="" \/><span class="brand-name">ocdol<\/span>/, name);
    const isPortal = name === 'index' || name === 'games';
    const isGame = name === 'squish-dodge' || name === 'tetro-beat';
    const expectedNav = isPortal ? portalNav : isGame ? gameNav : staticNav;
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
      assert.doesNotMatch(source.replace(adsenseTag, ''), /<script\b/i, name);
    }
    if (name === '404') {
      assert.ok(source.includes('name="robots" content="noindex"'));
      assert.equal(canonical(source), undefined);
      assert.match(source, /<li><a href="\/games">게임 목록<\/a><\/li>/);
      assert.match(source, /<li><a href="\/tetro-beat">TETRO BEAT 플레이하기<\/a><\/li>/);
      assert.match(source, /<li><a href="\/squish-dodge">SQUISH DODGE 플레이하기<\/a><\/li>/);
      continue;
    }
    assert.equal(canonical(source), origin + routes[name], name);
    assert.ok(source.includes('property="og:url" content="' + origin + routes[name] + '"'), name);
    const image = origin + (name === 'tetro-beat' ? '/tetro-beat-card.png' : '/og-card.png');
    assert.ok(source.includes('property="og:image" content="' + image + '"'), name);
    if (isPortal || isGame) assert.ok(source.includes('name="twitter:image" content="' + image + '"'), name);
  }
});
check('v1.5 trust and content pages: public contacts, privacy disclosures and original guides', () => {
  assert.match(pages.contact, /운영: ocdol<\/p>/);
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
    '2026-12-20', '게임 플레이 중에는 이름, 이메일 등 개인정보를 서버로 전송하거나 별도의 이용자 데이터베이스에 수집하지 않습니다.',
    '이메일 주소', '문의 본문', '문의 확인 및 회신', '문의 처리 완료 후 1년', '관계 법령', '지체 없이 파기',
    '열람·정정·삭제', 'Cloudflare Email Routing', '수신 메일 서비스', '국외', '운영자 (ocdol)',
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
  assert.match(mainSource, /<p class="game-logo sr-only" role="heading" aria-level="2">SQUISH DODGE<\/p>/);
  assert.match(mainSource, /if \(event\.code === 'Enter' \|\| event\.code === 'Space'\) event\.stopPropagation\(\);/);
  assert.deepEqual(styleSource.match(/#app\s*\{[^}]*\}/g), ['#app { flex-shrink: 0; }']);
  assert.match(mainSource, /settings-credits">v2\.2 · Pixel Adventure 1 \(CC0\) · Galmuri \(OFL\)/);
  assert.ok(mainSource.includes("'.site-header, .guide-jump'"));
  assert.match(mainSource, /if \(lastMode !== game\.mode\) \{[\s\S]+const playing = game\.mode === 'playing';/);
  assert.match(mainSource, /for \(const element of pageNavigation\) \{\s+element\.inert = playing;\s+if \(playing\) element\.dataset\.playing = 'true';\s+else delete element\.dataset\.playing;/);
});
check('v2.1 build and SEO: eleven Vite inputs and ten sitemap canonicals', () => {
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
    tetroBeat: 'tetro-beat.html',
    ...Object.fromEntries(pageNames.map(name => [name, name + '.html'])),
    notFound: '404.html',
  });
  assert.match(robotsSource, /^User-agent: \*$/m);
  assert.match(robotsSource, /^Allow: \/$/m);
  assert.ok(robotsSource.split(/\r?\n/).includes(`Sitemap: ${origin}/sitemap.xml`));
  assert.match(sitemapSource, /^<\?xml version="1.0" encoding="UTF-8"\?>/);
  assert.match(sitemapSource, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  const sitemapEntries = [...sitemapSource.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>\s*<\/url>/g)];
  assert.equal((sitemapSource.match(/<url>/g) ?? []).length, 10);
  assert.deepEqual(sitemapEntries.map(match => match[1]).sort(), Object.keys(routes).map(name => canonical(pages[name])).sort());
  for (const [, url, lastmod] of sitemapEntries) {
    assert.equal(lastmod, url === origin + '/tetro-beat' ? '2026-12-21' : url === origin + '/games' ? '2026-12-20' : url === origin + '/squish-dodge' ? '2026-12-18' : '2026-12-12', url);
  }
  assert.match(sitemapSource.trim(), /<\/urlset>$/);
});
check('v2.1 Workers Static Assets: custom 404 and nine legacy 301 redirects', () => {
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

// v2.2. Exercise the real engine with a controlled local calendar and storage.
const { mulberry32, todayDateKey, dailySeedFromDate } = await import(new URL('rng.js', output));
const { Meta, rankForScore, nextGoal } = await import(new URL('meta.js', output));
const { Scene, THEMES, chooseTheme, drawTitle, PALETTES, luminance, contrastRatio } = await import(new URL('scene.js', output));
const { ACHIEVEMENTS, RANKS, SKINS, MORPH_SECONDS, WIDTH, HUD_HEIGHT, COLORS } = await import(new URL('constants.js', output));
const almost = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} ≠ ${b}`);
function run({ mode = 'classic', sound = {}, meta = new Meta(memoryStore(), () => '2026-12-17') } = {}) {
  const input = { shape: 'NORMAL', direction: 0, clear() { this.shape = 'NORMAL'; this.direction = 0; } };
  const game = new Engine(input, { ...audio, ...sound }, meta);
  game.start(mode);
  game.spawner.update = () => [];
  game.spawner.spawnOrb = () => undefined;
  return game;
}
function pose(game, shape) {
  game.input.shape = shape;
  const { w, h } = SHAPES[shape];
  Object.assign(game.player, { shape, w, h, fromW: w, fromH: h, morph: 1 });
}
const orbAt = (kind, x = 154) => ({ kind, x, y: kind === 'high_star' ? 300 : 344, w: 12, h: 12, life: 6.5 });

check('v2.2 Mulberry32 reference sequence, local midnight and unsigned day hashes', () => {
  const rng = mulberry32(1);
  assert.deepEqual(Array.from({ length: 4 }, () => rng() * 2 ** 32), [2693262067, 11749833, 2265367787, 4213581821]);
  assert.equal(todayDateKey(new Date(2026, 0, 9, 0, 0, 1)), '2026-01-09');
  assert.equal(todayDateKey(new Date(2026, 11, 31, 23, 59, 59)), '2026-12-31');
  const hashes = Array.from({ length: 366 }, (_, day) => dailySeedFromDate(todayDateKey(new Date(2028, 0, 1 + day))));
  assert.equal(new Set(hashes).size, 366);
  assert.ok(hashes.every(v => (v >>> 0) === v));
});

check('v2.2 start selects all four CLASSIC themes, DAILY is fixed per local date with no global RNG draw', () => {
  const nativeRandom = Math.random, seen = new Set(), daily = new Set();
  try {
    for (const n of [0, 0.25, 0.5, 0.75, 0.99999]) {
      Math.random = () => n;
      const game = run();
      seen.add(game.theme);
      assert.equal(game.theme, THEMES[Math.floor(n * 4)]);
    }
    Math.random = () => { throw Error('DAILY must use isolated streams'); };
    for (let day = 1; day <= 32; day++) {
      const date = todayDateKey(new Date(2026, 0, day));
      const meta = new Meta(memoryStore(), () => date);
      const game = run({ mode: 'daily', meta });
      daily.add(game.theme); assert.equal(game.theme, chooseTheme('daily', date));
      game.mode = 'over'; wallTime += 401; game.start();
      assert.equal(game.theme, chooseTheme('daily', date));
    }
  } finally { Math.random = nativeRandom; }
  assert.deepEqual(seen, new Set(['city', 'ruins', 'grid', 'forest'])); assert.deepEqual(daily, seen);
});

check('v2.2 same-day 180s replay matches obstacles and orbs even with unrelated scene and bonus draws', () => {
  const replay = (date, noise, withOrbs = true) => {
    const engine = new Engine(new Input(), audio, new Meta(memoryStore(), () => date));
    engine.start('daily');
    const hazards = [], orbs = [];
    let active = [];
    for (let frame = 0; frame < 180 * 60; frame++) {
      const t = frame / 60, x = 160 + Math.sin(t * 1.2) * 130;
      if (noise && frame % 7 === 0) { chooseTheme('classic', date); chooseTheme('daily', date); Math.random(); }
      const spawned = engine.spawner.update(t, x, active);
      if (spawned.length) hazards.push([frame, JSON.stringify(spawned)]);
      active.push(...spawned);
      if (withOrbs) {
        const orb = engine.spawner.spawnOrb(t, x, active);
        if (orb) orbs.push([frame, orb]);
      }
      for (const o of active) {
        if (o.warning > 0) o.warning -= 1 / 60;
        else { o.x += o.vx / 60; o.y += o.vy / 60; }
      }
      active = active.filter(o => o.y < 405 && o.x > -100 && o.x < 420 && (o.kind !== 'slant' || o.y + o.h < GROUND_Y));
    }
    return { hazards, orbs };
  };
  const a = replay('2026-12-17', false);
  assert.deepEqual(a, replay('2026-12-17', true));
  assert.deepEqual(a.hazards, replay('2026-12-17', true, false).hazards);
  const next = replay('2026-12-18', false);
  assert.notDeepEqual(a.hazards, next.hazards); assert.notDeepEqual(a.orbs, next.orbs);
  assert.ok(a.hazards.length > 100 && a.orbs.length > 15);
});

function forceSlant(x, time = 45, roll = 0.1) {
  const spawner = new Spawner(() => roll);
  spawner.nextGate = spawner.nextHorizontal = Infinity;
  return spawner.update(time, x, [])[0];
}
function verifySlant(o, time, playerX) {
  assert.ok(time >= 45);
  assert.equal(o.kind, 'slant'); assert.equal(o.w, 24); assert.equal(o.h, 24); assert.equal(o.y, 12);
  const start = o.x + 12, target = Math.min(296, Math.max(24, playerX));
  assert.equal(o.targetX, target); almost(o.startCenterX, start);
  assert.ok(start >= 20 && start <= 300);
  const offset = Math.abs(start - target);
  assert.ok(offset >= 70 && offset <= 125);
  assert.ok(o.warning >= .55 && o.warning <= .70);
  almost(o.vy, (115 + 115 * Math.min(time / 60, 1)) * .85);
  const flight = (356 - 12 - 24) / o.vy;
  assert.ok(Math.abs(o.vx) >= 45 && Math.abs(o.vx) <= 95);
  almost(start + o.vx * flight, target);
  almost(o.minX, Math.min(start, target) - 12); almost(o.maxX, Math.max(start, target) + 12);
  assert.ok(o.minX >= 8 && o.maxX <= 312);
}
check('v2.2 slant locks at telegraph, follows one line despite player reversal and lands exactly on the bracket', () => {
  assert.notEqual(forceSlant(160, 44.999).kind, 'slant');
  for (const t of [45, 57, 60, 90, 175]) for (const x of [0, 7, 24, 85, 160, 273, 296, 313, 320]) {
    for (const roll of [0, .07, .21]) verifySlant(forceSlant(x, t, roll), t, x);
  }
  const game = run(), o = forceSlant(160);
  game.obstacles = [o];
  const initialX = o.x, locked = o.targetX;
  for (let frame = 0; frame < 480 && game.obstacles.length; frame++) {
    game.player.x = frame < 100 ? 300 : 25;
    game.update(1 / 120);
    assert.equal(o.targetX, locked);
    if (o.warning > 0) { assert.equal(o.x, initialX); assert.equal(o.y, 12); }
    almost(o.x, initialX + (o.y - 12) * o.vx / o.vy);
  }
  assert.equal(game.mode, 'playing'); assert.equal(game.obstacles.length, 0);
  assert.equal(o.x + 12, 160); assert.equal(o.y + 24, GROUND_Y);
});

check('v2.2 gate rejects a swept diagonal footprint and suppresses all drops through end + 0.3s', () => {
  const a = new Spawner(() => .01);
  a.nextHorizontal = a.nextVertical = Infinity;
  const slant = { ...forceSlant(98), x: 201, minX: 86, maxX: 225 };
  assert.equal(a.update(45, 160, [slant]).length, 0);
  assert.equal(a.nextGate, 45.25); assert.equal(a.reservations.length, 0);
  const b = new Spawner(() => .01);
  b.nextGate = b.nextHorizontal = Infinity;
  assert.ok(b.reserve('gate', 47, 48));
  for (const t of [45, 47, 48, 48.299]) assert.equal(b.update(t, 160, []).length, 0);
  assert.equal(b.update(48.301, 160, [])[0].kind, 'slant');
});

check('v2.2 500 × 180s at 120Hz: locked landings, full corridors, pincer reservations and 0.9s separation', () => {
  let shots = 0, impacts = 0, gates = 0, swept = 0, pincer = 0, single = 0, high = 0, pairs = 0;
  const dt = 1 / 120;
  for (let seed = 1; seed <= 500; seed++) {
    const s = new Spawner(mulberry32(seed)), intervals = [];
    let active = [], holdUntil = 0;
    // Close out the final in-flight projectiles without scheduling new waves.
    for (let frame = 0; frame < 184 * 120; frame++) {
      const time = frame / 120, playerX = 160 + Math.sin(time + seed) * 153;
      const wave = time < 180 ? s.update(time, playerX, active) : [];
      if (wave.length) {
        const gate = wave.filter(o => o.kind === 'gate');
        if (gate.length) {
          gates++;
          const gapIndex = gate.findIndex((o, i) => i > 0 && o.x - gate[i - 1].x - gate[i - 1].w > 1);
          assert.ok(gapIndex > 0);
          const left = gate[gapIndex - 1].x + gate[gapIndex - 1].w, right = gate[gapIndex].x;
          for (const b of active) {
            if (!['slant', 'drop', 'heavy'].includes(b.kind)) continue;
            let min = b.x, max = b.x + b.w;
            if (b.kind === 'slant') {
              min = Math.min(b.startCenterX, b.targetX) - 12; max = Math.max(b.startCenterX, b.targetX) + 12;
              swept++;
            }
            assert.ok(max + 6 <= left + 1e-8 || min - 6 >= right - 1e-8);
          }
          const g = gate[0], start = time + g.warning + (296 - g.y - g.h) / g.vy;
          const end = time + g.warning + (356 - g.y) / g.vy + 1 / 30;
          const reservation = s.reservations.find(r => r.kind === 'gate' && Math.abs(start - r.start) < 1e-8);
          assert.ok(reservation); almost(reservation.end, end);
          intervals.push(reservation);
          holdUntil = end + .3;
        }
        const flyers = wave.filter(o => o.kind === 'low' || o.kind === 'high');
        if (flyers.length) {
          const first = flyers[0], start = time + first.warning;
          const reserved = s.reservations.filter(r => r.kind === 'low' && Math.abs(start - r.start) < 1e-8);
          assert.equal(reserved.length, 1);
          almost(reserved[0].end, start + 348 / Math.abs(first.vx) + 1 / 30);
          intervals.push(reserved[0]);
          if (flyers.length > 1) {
            assert.ok(time >= 40); assert.equal(flyers.length, 2);
            const other = flyers[1];
            assert.ok(flyers.every(o => o.kind === 'low' && o.y === 320 && o.h === 16 && o.w === 28));
            assert.equal(first.warning, other.warning); assert.equal(first.vx, -other.vx);
            assert.deepEqual([first.x, other.x], [-28, 320]); pincer++;
          } else if (first.kind === 'high') high++;
          else single++;
        }
        for (const o of wave) {
          if (o.kind === 'drop' || o.kind === 'heavy' || o.kind === 'slant') assert.ok(time + 1e-8 >= holdUntil);
          if (o.kind === 'slant') { verifySlant(o, time, playerX); shots++; }
        }
        active.push(...wave);
      }
      let kept = 0;
      for (const o of active) {
        if (o.warning > 0) o.warning -= dt;
        else {
          if (o.kind === 'slant' && o.y + o.h + o.vy * dt >= 356) {
            // Interpolate from the last actual tick to the precise impact.
            const remainder = (356 - o.y - o.h) / o.vy;
            almost(o.x + o.w / 2 + o.vx * remainder, o.targetX);
            impacts++; continue;
          }
          o.x += o.vx * dt; o.y += o.vy * dt;
        }
        if (o.y < 405 && o.x > -100 && o.x < 420) active[kept++] = o;
      }
      active.length = kept;
    }
    for (const a of intervals.filter(r => r.kind === 'gate')) for (const b of intervals) {
      if (b.kind !== 'low') continue;
      assert.ok(a.end + .9 <= b.start || b.end + .9 <= a.start); pairs++;
    }
  }
  assert.equal(shots, impacts);
  assert.ok(impacts > 5000 && swept > 250 && gates > 5000);
  assert.ok(single > 1000 && high > 1000 && pincer > 1000 && pairs > 10000);
  console.log(`  ${shots} slants, ${impacts} impacts, ${swept} swept corridors, ${gates} gates, ${pincer} pincers, ${pairs} interval pairs`);
});

check('v2.2 Dual Low Pincer thresholds, shared reservation and FLAT clearing both near misses', () => {
  for (const [time, value, count] of [[39.999, 0, 1], [40, .21999, 2], [40, .22, 1], [59.999, .25, 1], [60, .29999, 2], [60, .30, 1]]) {
    const s = new Spawner(() => value);
    s.nextGate = s.nextVertical = Infinity;
    const wave = s.update(time, 160, []);
    assert.equal(wave.length, count); assert.equal(s.reservations.length, 1);
    if (count === 1) continue;
    const game = run(); pose(game, 'FLAT'); game.obstacles = wave;
    for (let i = 0; i < 300; i++) game.update(1 / 120);
    assert.equal(game.mode, 'playing'); assert.equal(game.bonus, 50); assert.equal(game.closeCalls, 2);
  }
});

check('v2.2 orb timings, preferred range, no unsafe overlap, retry after a full blockage', () => {
  const s = new Spawner(mulberry32(101), mulberry32(771));
  assert.equal(s.spawnOrb(5.999, 160, []), undefined);
  const kinds = new Set();
  let t = 6;
  for (let i = 0; i < 240; i++) {
    const playerX = [7, 150, 313][i % 3];
    const orb = s.spawnOrb(t, playerX, []); assert.ok(orb);
    const distance = Math.abs(orb.x + 6 - playerX);
    assert.ok(distance >= 45 && distance <= 135);
    assert.ok(orb.x >= 36 && orb.x <= 284);
    assert.equal(orb.w, 12); assert.equal(orb.h, 12); assert.equal(orb.life, 6.5);
    assert.equal(orb.y, orb.kind === 'high_star' ? 300 : 344);
    kinds.add(orb.kind);
    assert.ok(s.nextOrb - t >= 5.5 && s.nextOrb - t <= 8.5);
    assert.equal(s.spawnOrb(s.nextOrb - 0.001, playerX, []), undefined);
    t = s.nextOrb;
  }
  assert.deepEqual(kinds, new Set(['high_star', 'low_gem']));
  const blocker = (kind, x, w) => obstacle({ kind, x, w, warning: .3, vx: 0, vy: 150, y: 12 });
  assert.equal(s.spawnOrb(t, 160, [blocker('gate', 0, 320)]), undefined);
  const blocks = [blocker('gate', 0, 61), blocker('drop', 61, 32), blocker('heavy', 93, 52),
    { ...forceSlant(165), minX: 165, maxX: 320 }];
  const safe = s.spawnOrb(t + .25, 140, blocks);
  assert.ok(safe.x >= 145 && safe.x + 12 <= 165);
});

check('v2.2 only one orb through repeated spawn deadlines, expiry resets streak and pause freezes lifetime', () => {
  const game = new Engine(new Input(), audio, new Meta(memoryStore()));
  game.start('classic'); game.spawner.update = () => []; game.spawner.orbRng = () => 0;
  game.time = 5.99; game.update(.01);
  const first = game.orb; assert.ok(first); assert.equal(first.life, 6.5);
  game.orbStreak = 2; game.pause(); game.update(30); assert.equal(first.life, 6.5);
  game.pause();
  for (let i = 0; i < 779; i++) { game.update(1 / 120); assert.equal(game.orb, first); }
  game.update(.01);
  assert.notEqual(game.orb, first); assert.equal(game.orbStreak, 0); assert.equal(game.orbCount, 0);
});

check('v2.2 each orb requires both its intended pose and overlap, including mid-morph rejection', () => {
  for (const kind of ['high_star', 'low_gem']) for (const shape of Object.keys(SHAPES)) {
    const game = run();
    pose(game, shape); game.orb = orbAt(kind, 25);
    game.update(1 / 120); assert.equal(game.orbCount, 0);
    game.orb = orbAt(kind); game.update(1 / 120);
    const valid = shape === (kind === 'high_star' ? 'SLIM' : 'FLAT');
    assert.equal(game.bonus, valid ? 40 : 0); assert.equal(game.orbCount, Number(valid));
    assert.equal(!!game.orb, !valid);
  }
  const game = run(); pose(game, 'SLIM'); game.orb = orbAt('high_star');
  game.input.shape = 'NORMAL'; game.update(.001);
  assert.ok(overlaps(hitbox(game.player), game.orb)); assert.equal(game.bonus, 0);
});

check('v2.2 consecutive orb score, popup, sparkle and sound, GOLD from third until a miss', () => {
  const picks = [], game = run({ sound: { pickup: gold => picks.push(gold) } });
  for (const [i, total] of [40, 80, 140, 200].entries()) {
    pose(game, i % 2 ? 'SLIM' : 'FLAT'); game.orb = orbAt(i % 2 ? 'high_star' : 'low_gem');
    game.update(1 / 120);
    assert.equal(game.orb, undefined); assert.equal(game.orbCount, i + 1); assert.equal(game.orbStreak, i + 1);
    assert.equal(game.bonus, total); assert.equal(game.popups.at(-1).text, i < 2 ? '+40' : 'GOLD +60');
    assert.ok(game.particles.length);
  }
  game.orb = { ...orbAt('high_star'), life: .001 }; game.update(.005);
  assert.equal(game.orbStreak, 0); assert.equal(game.bonus, 200);
  game.orb = orbAt('high_star'); game.update(.005);
  assert.deepEqual(picks, [false, false, true, true, false]); assert.equal(game.bonus, 240);
  assert.equal(game.orbCount, 5); assert.equal(game.closeCalls, 0); assert.ok(game.meta.isUnlocked('sakura'));
});

check('v2.2 lethal collision wins over pickup for both shapes, even with a gold streak pending', () => {
  for (const kind of ['high_star', 'low_gem']) {
    const game = run({ sound: { pickup() { assert.fail('pickup after lethal hit'); } } });
    pose(game, kind === 'high_star' ? 'SLIM' : 'FLAT'); game.orb = orbAt(kind); game.orbStreak = 2;
    game.obstacles = [obstacle({ x: 0 }), obstacle({ id: 2, kind: 'drop', x: 150, y: 340, vx: 0, vy: 120 })];
    game.update(1 / 120);
    assert.equal(game.mode, 'dying'); assert.equal(game.orbCount, 0); assert.equal(game.bonus, 0);
    assert.equal(game.orbStreak, 2); assert.equal(game.popups.length, 0);
  }
});

check('v2.2 phase changes once at each music boundary, 1.8s banner, 2.2s queued badges, reset on retry', () => {
  const phases = [], events = [];
  const game = run({ mode: 'daily', sound: {
    phaseUp() { phases.push(game.phase); },
    syncBgm(mode, time) { if (mode === 'playing') events.push(musicPhase(time).bpm); },
    badge() { events.push(game.badge); },
  } });
  const theme = game.theme;
  for (const [t, phase] of [[15, 2], [35, 3], [60, 4]]) {
    game.time = t - .01; game.update(.005); assert.equal(game.phase, phase - 1);
    game.update(.006); assert.equal(game.phase, phase); assert.equal(game.phaseBanner, 1.8);
    assert.equal(game.theme, theme); assert.equal(game.phase, musicPhase(game.time).phase);
    if (t === 15) { assert.equal(game.badge, 'daily_run'); assert.equal(game.badgeTime, 2.2); }
    game.update(1.79); assert.ok(game.phaseBanner > 0); game.update(.02); assert.equal(game.phaseBanner, 0);
    if (t === 60) assert.equal(game.badge, 'score_600');
    game.update(.4);
    if (t === 60) { assert.equal(game.badge, 'phase_four'); assert.equal(game.badgeTime, 2.2); game.update(2.21); }
    assert.equal(game.badge, undefined);
  }
  assert.deepEqual(phases, [2, 3, 4]); assert.deepEqual(events, [136, 'daily_run', 144, 152, 'score_600', 'phase_four']);
  game.mode = 'over'; wallTime += 500; game.start();
  assert.equal(game.phase, 1); assert.equal(game.phaseBanner, 0); assert.equal(game.badgeTime, 0);
  assert.equal(game.orbStreak + game.closeCalls + game.orbCount, 0); assert.ok(game.meta.isUnlocked('gold'));
});

check('v2.2 D through S+ exact boundaries, palette and reachable personal/next-rank goals', () => {
  const table = [[0, 'D', '#8792b0'], [200, 'C', '#a7ffca'], [450, 'B', '#38e8ff'],
    [800, 'A', '#ff9f43'], [1300, 'S', '#ff3b9a'], [2000, 'S+', '#ffe477']];
  assert.deepEqual(RANKS.map(r => [r.min, r.rank, r.color]), table);
  for (const [i, [min, rank]] of table.entries()) {
    assert.equal(rankForScore(min), rank);
    if (i) assert.equal(rankForScore(min - 1), table[i - 1][1]);
  }
  assert.equal(nextGoal(599, 612), '최고 기록까지 13점!');
  assert.equal(nextGoal(599, 599), '다음 랭크(A)까지 201점!');
  assert.equal(nextGoal(1999, 3000), '다음 랭크(S+)까지 1점!');
  assert.equal(nextGoal(2050, 2050), '최고 랭크 S+ 달성!');
});

check('v2.2 six one-time badges, four gated skins and safe restoration of malformed or inaccessible saves', () => {
  assert.equal(STORAGE.meta, 'squish_dodge_meta_v1');
  const store = memoryStore(), meta = new Meta(store);
  const stats = { gameMode: 'classic', time: 14.99, score: 0, closeCalls: 0, orbCount: 0 };
  assert.deepEqual(Object.keys(SKINS), ['mint', 'gold', 'cyber', 'sakura']);
  assert.equal(meta.skin, 'mint'); assert.equal(meta.isUnlocked('mint'), true);
  assert.equal(meta.selectSkin('gold'), false); assert.equal(meta.selectSkin('constructor'), false);
  assert.deepEqual(meta.evaluate(stats), []);
  assert.deepEqual(meta.evaluate({ ...stats, score: 599, closeCalls: 4, orbCount: 4 }), ['first_close']);
  assert.deepEqual(meta.evaluate({ ...stats, score: 600 }), ['score_600']); assert.ok(meta.selectSkin('gold'));
  assert.deepEqual(meta.evaluate({ ...stats, closeCalls: 5 }), ['razor_edge']); assert.ok(meta.selectSkin('cyber'));
  assert.deepEqual(meta.evaluate({ ...stats, orbCount: 5 }), ['orb_hunter']); assert.ok(meta.selectSkin('sakura'));
  assert.deepEqual(meta.evaluate({ ...stats, time: 60 }), ['phase_four']);
  assert.deepEqual(meta.evaluate({ ...stats, gameMode: 'daily' }), []);
  assert.deepEqual(meta.evaluate({ ...stats, gameMode: 'daily', time: 15 }), ['daily_run']);
  assert.equal(meta.achievements.size, 6);
  const restored = new Meta(store);
  assert.deepEqual(restored.achievements, new Set(ACHIEVEMENTS.map(a => a.id)));
  assert.equal(restored.skin, 'sakura');
  assert.deepEqual(restored.evaluate({ gameMode: 'daily', score: 900, closeCalls: 6, orbCount: 8, time: 75 }), []);
  for (const bad of ['null', '{', '42', '{"skin":"gold","achievements":["not_a_badge"]}', '{"skin":"__proto__"}']) {
    const m = new Meta(memoryStore([[STORAGE.meta, bad]]));
    assert.equal(m.skin, 'mint'); assert.equal(m.achievements.size, 0);
  }
  const denied = new Meta({ getItem() { throw Error(); }, setItem() { throw Error(); } }, () => '2026-12-17');
  denied.evaluate({ ...stats, score: 600 }); assert.ok(denied.selectSkin('gold'));
  denied.recordDaily({ date: denied.today(), bestScore: 33, bestTime: 3.3 });
  assert.equal(denied.dailyRecord().bestScore, 33);
});

check('v2.2 daily best stores independent maxima, stale game cannot overwrite a newer day, reset keeps skins', () => {
  assert.equal(STORAGE.daily, 'squish_dodge_daily_record');
  const store = memoryStore(), date = '2026-12-17'; let today = date;
  const meta = new Meta(store, () => today);
  meta.recordDaily({ date, bestScore: 450, bestTime: 24 });
  meta.recordDaily({ date, bestScore: 420, bestTime: 36 });
  assert.deepEqual(JSON.parse(store.data.get(STORAGE.daily)), { date, bestScore: 450, bestTime: 36 });
  const classic = { score: storage.get(STORAGE.score), time: storage.get(STORAGE.time) };
  const game = run({ mode: 'daily', meta });
  assert.equal(game.bestScore, 450); assert.equal(game.bestTime, 36);
  game.time = 60; game.obstacles = [obstacle({ x: 154 })]; game.update(.01);
  assert.ok(game.newRecord); assert.equal(meta.dailyRecord().bestScore, 600);
  assert.equal(storage.get(STORAGE.score), classic.score); assert.equal(storage.get(STORAGE.time), classic.time);
  assert.ok(meta.selectSkin('gold'));
  const old = run({ mode: 'daily', meta });
  old.time = 70; old.pause(); today = '2026-12-18'; old.refreshDate();
  assert.equal(old.dailyDate, date);
  const otherTab = new Meta(store, () => today);
  assert.deepEqual(otherTab.dailyRecord(), { date: today, bestScore: 0, bestTime: 0 });
  otherTab.recordDaily({ date: today, bestScore: 215, bestTime: 20 });
  old.pause(); old.obstacles = [obstacle({ x: 156 })]; old.update(.01);
  assert.equal(old.mode, 'dying');
  assert.deepEqual(meta.dailyRecord(), { date: today, bestScore: 215, bestTime: 20 });
  old.update(.08); old.update(.33); wallTime += 500; old.start();
  assert.equal(old.dailyDate, today); assert.equal(old.bestScore, 215); assert.equal(old.bestTime, 20);
  old.resetRecords();
  assert.deepEqual(otherTab.dailyRecord(), { date: today, bestScore: 0, bestTime: 0 });
  assert.equal(new Meta(store).skin, 'gold'); assert.ok(new Meta(store).achievements.has('phase_four'));
  old.mode = 'over'; old.returnToTitle(); old.selectMode('daily'); today = '2026-12-19'; old.refreshDate();
  assert.equal(old.dailyDate, today); assert.equal(old.bestScore, 0);
  store.data.set(STORAGE.daily, JSON.stringify({ date: today, bestScore: 'bad', bestTime: -3 }));
  assert.deepEqual(meta.dailyRecord(), { date: today, bestScore: 0, bestTime: 0 });
});

check('v2.2 bindPad slides two thumbs, bridges gaps, releases on all exits and tolerates failed haptics', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator'), taps = [];
  const group = actions => {
    const pad = new FakeButton();
    const buttons = actions.map((action, i) => {
      const button = new FakeButton();
      button.dataset = { action }; button.held = false;
      button.classList = { add() { button.held = true; }, remove() { button.held = false; } };
      button.getBoundingClientRect = () => ({ left: i * 55, right: 45 + i * 55, top: 0, bottom: 100 });
      return button;
    });
    pad.querySelectorAll = () => buttons;
    return { pad, buttons };
  };
  try {
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { vibrate(ms) { taps.push(ms); } } });
    const input = new Input(), move = group(['left', 'right']), morph = group(['slim', 'flat']);
    input.bindPad(move.pad); input.bindPad(morph.pad);
    pointer(move.pad, 'pointerdown', 1, 20); pointer(morph.pad, 'pointerdown', 2, 20);
    assert.equal(input.direction, -1); assert.equal(input.shape, 'SLIM');
    pointer(move.pad, 'pointermove', 1, 50); assert.equal(input.direction, -1);
    pointer(move.pad, 'pointermove', 1, 80); pointer(morph.pad, 'pointermove', 2, 75);
    pointer(morph.pad, 'pointermove', 2, 80);
    assert.equal(input.direction, 1); assert.equal(input.shape, 'FLAT'); assert.deepEqual(taps, [8, 8, 8, 8]);
    assert.deepEqual(morph.buttons.map(b => b.held), [false, true]);
    pointer(move.pad, 'pointerdown', 3, 80); pointer(move.pad, 'pointerup', 1);
    assert.equal(move.buttons[1].held, true); assert.equal(input.direction, 1);
    pointer(move.pad, 'pointermove', 3, 121); assert.equal(input.direction, 0);
    pointer(morph.pad, 'lostpointercapture', 2); assert.equal(input.shape, 'NORMAL');
    navigator.vibrate = () => { throw Error('unavailable'); };
    pointer(morph.pad, 'pointerdown', 4, 20); assert.equal(input.shape, 'SLIM');
    pointer(morph.pad, 'pointercancel', 4); assert.equal(input.shape, 'NORMAL');
    pointer(move.pad, 'pointerdown', 5, 10); input.setBlocked(true);
    pointer(move.pad, 'pointermove', 5, 90); pointer(morph.pad, 'pointerdown', 6, 20);
    input.setBlocked(false); pointer(move.pad, 'pointermove', 5, 10);
    assert.equal(input.direction, 0); assert.equal(input.shape, 'NORMAL');
    pointer(move.pad, 'pointerdown', 7, 9); window.dispatchEvent(new Event('blur'));
    assert.equal(input.direction, 0); assert.equal(move.buttons[0].held, false);
  } finally {
    if (original) Object.defineProperty(globalThis, 'navigator', original);
    else delete globalThis.navigator;
  }
});

check('v2.2 pickup arpeggios, phase fanfare, three-note badge chord and SFX off', () => {
  const a = new Audio(), notes = [];
  a.tone = (...args) => notes.push(args);
  a.pickup(); assert.equal(notes.length, 2); assert.ok(notes[0][0] < notes[1][0]); notes.length = 0;
  a.pickup(true); assert.deepEqual(notes.map(n => n[0]), [784, 1047, 1568]); notes.length = 0;
  a.phaseUp(); assert.ok(notes.length >= 3 && notes.at(-1)[0] > notes[0][0]); notes.length = 0;
  a.badge(); assert.equal(new Set(notes.map(n => n[0])).size, 3); assert.equal(new Set(notes.map(n => n[3])).size, 1);
  withMusicAudio((sound, prefs) => {
    prefs.setSfxEnabled(false); const n = sound.context.sources.length;
    sound.pickup(true); sound.badge(); sound.phaseUp();
    assert.equal(sound.context.sources.length, n);
  });
});

check('v2.2 four-field share stays byte identical, extended daily and classic lines precede a safe URL', () => {
  const result = { score: 853, time: 45.72, bestScore: 853, newRecord: true };
  const legacy = '🐸 SQUISH DODGE\nSCORE 00853 · TIME 45.7s\nNEW RECORD!\nBEST 853';
  assert.equal(formatShareText(result), legacy);
  assert.equal(formatShareText(result, 'https://example.org/'), legacy + '\nhttps://example.org/');
  const stats = { ...result, rank: 'A', phase: 3, closeCalls: 4, orbCount: 6 };
  const daily = formatShareText({ ...stats, gameMode: 'daily', dailyDate: '2026-12-17' }, 'https://example.org/');
  assert.equal(daily, legacy.replace('NEW RECORD!', 'DAILY BEST!') + '\nDAILY RUN 2026-12-17\nRANK A · PHASE 3 · CLOSE 4 · ORB 6\nhttps://example.org/');
  assert.equal(formatShareText({ ...stats, gameMode: 'classic' }, 'file:///private'), legacy + '\nCLASSIC\nRANK A · PHASE 3 · CLOSE 4 · ORB 6');
});

// Record native-size layer contents, including colors and sprite readback.
// A non-browser runtime without either canvas API already exercises fallback above.
function withLayers(fn, failRead = false) {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'OffscreenCanvas');
  const layers = [];
  class Offscreen {
    constructor(width, height) {
      this.width = width; this.height = height;
      const { ctx, calls } = canvasMock();
      this.calls = calls; this.ctx = ctx;
      ctx.fillRect = (...args) => calls.push(['fillRect', ...args, ctx.fillStyle]);
      ctx.getImageData = () => {
        if (failRead) throw Error('readback denied');
        return { data: new Uint8ClampedArray([
          164,204,66,255, 114,161,29,255, 40,134,15,255, 7,96,41,255,
          33,31,48,255, 204,48,72,255, 255,255,255,255, 114,161,29,0,
        ]) };
      };
      ctx.putImageData = image => { this.pixels = [...image.data]; };
      layers.push(this);
    }
    getContext() { return this.ctx; }
  }
  Object.defineProperty(globalThis, 'OffscreenCanvas', { value: Offscreen, configurable: true });
  try { fn(layers); }
  finally {
    if (old) Object.defineProperty(globalThis, 'OffscreenCanvas', old);
    else delete globalThis.OffscreenCanvas;
  }
}

check('v2.2 WCAG contrast reaches 3:1 for all 224 background and gameplay color pairs', () => {
  almost(luminance('#ff0000'), .2126);
  almost(luminance('#808080'), .2158605);
  almost(contrastRatio('#000000', '#ffffff'), 21);
  const surfaces = ['sky', 'haze', 'horizon', 'glow', 'far', 'mid', 'near', 'rim'];
  const foregrounds = [COLORS.mint, COLORS.vertical, '#ff9f43', COLORS.low, COLORS.high, '#ffe477', '#54ffe4'];
  let pairs = 0, minimum = Infinity, worst;
  for (const phase of [1, 2, 3, 4]) {
    for (const key of surfaces) {
      const bg = PALETTES[phase][key];
      for (const fg of foregrounds) {
        const ratio = contrastRatio(bg, fg);
        const pair = `P${phase} ${key} ${bg} / ${fg}`;
        assert.ok(ratio >= 3, `${pair}: ${ratio}:1`);
        if (ratio < minimum) { minimum = ratio; worst = pair; }
        pairs++;
      }
    }
  }
  assert.equal(pairs, 224);
  console.log(`  minimum contrast ${minimum.toFixed(4)}:1 (${worst})`);
});

check('v2.2 seven grid rows advance and wrap without repainting the cached grid or terrain', () => withLayers(layers => {
  const scene = new Scene(), { ctx, calls } = canvasMock(), terrain = imageMocks(true).bank.get('terrain');
  ctx.fillRect = (...args) => calls.push(['row', ...args, ctx.fillStyle]);
  function rows(clock) {
    calls.length = 0;
    assert.ok(scene.draw(ctx, 'grid', 4, false, clock, terrain));
    const lines = calls.filter(c => c[0] === 'row');
    assert.equal(lines.length, 7);
    return lines.map(([, x, y, w, h, color]) => {
      assert.deepEqual([x, w, h, color], [0, WIDTH, 1, PALETTES[4].rim]);
      assert.ok(Number.isInteger(y) && y >= 250 && y < GROUND_Y);
      return y;
    });
  }
  const start = rows(0);
  assert.deepEqual(start, [250, 252, 258, 269, 284, 304, 327]);
  assert.ok(!layers[0].calls.some(([op, , y, w, h]) => op === 'fillRect' && y > 248 && y < GROUND_Y && w === WIDTH && h === 1));
  layers[0].calls.length = 0;
  const later = rows(2);
  assert.ok(later.every((y, i) => y > start[i]));
  assert.equal(rows(2.25).at(-1), 250);
  assert.equal(layers.length, 1);
  assert.equal(layers[0].calls.length, 0);
}));

check('v2.2 forest fireflies drift and pulse smoothly within the playfield', () => withLayers(layers => {
  const scene = new Scene(), { ctx } = canvasMock(), dots = [];
  ctx.globalAlpha = 1;
  ctx.fillRect = (x, y, w, h) => {
    assert.equal(w, 1); assert.equal(h, 1);
    assert.ok(Number.isInteger(x) && x >= 1 && x <= WIDTH - 2);
    assert.ok(Number.isInteger(y) && y >= HUD_HEIGHT + 2 && y <= GROUND_Y - 2);
    assert.ok(ctx.globalAlpha > 0 && ctx.globalAlpha <= 1);
    dots.push({ x, y, alpha: ctx.globalAlpha });
  };
  let previous;
  const movedX = new Set(), movedY = new Set(), pulsed = new Set();
  for (let i = 0; i <= 104; i++) {
    dots.length = 0;
    assert.ok(scene.draw(ctx, 'forest', 2, false, i / 8));
    assert.equal(dots.length, 17);
    assert.equal(ctx.globalAlpha, 1);
    if (!i) layers[0].calls.length = 0;
    else dots.forEach(({ x, y, alpha }, j) => {
      const last = previous[j];
      assert.ok(Math.abs(x - last.x) <= 1 && Math.abs(y - last.y) <= 1);
      if (x !== last.x) movedX.add(j);
      if (y !== last.y) movedY.add(j);
      if (alpha !== last.alpha) pulsed.add(j);
    });
    previous = dots.slice();
  }
  assert.deepEqual([movedX.size, movedY.size, pulsed.size], [17, 17, 17]);
  assert.equal(layers.length, 1);
  assert.equal(layers[0].calls.length, 0);
}));

check('v2.2 scene reuses one 320×400 cache, four distinct silhouettes invariant across all 16 palettes', () => withLayers(layers => {
  const scene = new Scene(), { ctx, calls } = canvasMock();
  const shapes = new Set();
  for (const theme of THEMES) {
    const colors = new Set(); let geometry;
    for (const phase of [1, 2, 3, 4]) {
      assert.ok(scene.draw(ctx, theme, phase, false, 0));
      assert.equal(layers.length, 1);
      const layer = layers[0]; assert.equal(layer.width, 320); assert.equal(layer.height, 400);
      assert.equal(layer.ctx.imageSmoothingEnabled, false);
      const boxes = layer.calls.filter(c => c[0] === 'fillRect');
      assert.ok(boxes.length > 500);
      const coords = JSON.stringify(boxes.map(c => c.slice(1, 5)));
      if (!geometry) geometry = coords;
      else assert.ok(geometry === coords, `${theme} changed geometry at P${phase}`);
      colors.add(boxes[0][5]);
      layer.calls.length = 0;
      for (let i = 0; i < 8; i++) scene.draw(ctx, theme, phase, false, i / 3);
      assert.equal(layer.calls.length, 0, 'repainted unchanged scenery');
    }
    assert.equal(colors.size, 4);
    shapes.add(geometry);
  }
  assert.equal(shapes.size, 4);
  assert.equal(calls.filter(c => c[0] === 'drawImage').length, 16 * 9);
}));

check('v2.2 two native bevel lettering rows live only on the title and survive an unavailable layer', () => {
  withLayers(layers => {
    const scene = new Scene(), { ctx } = canvasMock();
    scene.draw(ctx, 'city', 1, true, 0);
    const layer = layers[0], boxes = layer.calls.filter(c => c[0] === 'fillRect');
    assert.ok(boxes.some(c => c[2] === 49 && c[5] === '#f1fff5'));
    assert.ok(boxes.some(c => c[2] === 99 && c[5] === '#fffdec'));
    for (const color of ['#54ffab','#1bb981','#0e474d','#ffe467','#ff9f33','#692e39']) assert.ok(boxes.some(c => c[5] === color));
    assert.ok(boxes.every(c => c.slice(1, 5).every(Number.isInteger)));
    assert.equal(layer.calls.some(c => c[0] === 'fillText'), false);
    layer.calls.length = 0;
    scene.draw(ctx, 'city', 1, true, 1); assert.equal(layer.calls.length, 0);
    scene.draw(ctx, 'city', 1, false, 2);
    assert.equal(layer.calls.some(c => c[5] === '#f1fff5' || c[5] === '#fffdec'), false);
    assert.equal(layers.length, 1);
  });
  const { ctx, calls } = canvasMock();
  assert.equal(new Scene().draw(ctx, 'forest', 1, true, 0), false);
  drawTitle(ctx);
  assert.ok(calls.length > 300 && calls.every(c => c[0] === 'fillRect' && c[2] >= 36 && c[2] + c[4] < 155));
});

function unlockedGame() {
  const game = run();
  game.meta.evaluate({ gameMode: 'daily', score: 800, time: 61, closeCalls: 5, orbCount: 5 });
  return game;
}

check('v2.2 mint bypass, tinted sheet reuse, all four green tones remapped, non-green pixels and alpha untouched', () => withLayers(layers => {
  const game = unlockedGame(), { canvas, calls } = canvasMock(), { bank } = imageMocks(true);
  const renderer = new Renderer(canvas, bank);
  renderer.draw(game, 1);
  assert.equal(layers.length, 1);
  assert.ok(calls.some(c => c[0] === 'drawImage' && c[1].src === ASSET_MANIFEST.idle.url));
  const rgb = color => color.slice(1).match(/../g).map(v => parseInt(v, 16));
  for (const id of ['gold', 'cyber', 'sakura']) {
    assert.ok(game.meta.selectSkin(id));
    for (const shape of ['NORMAL', 'SLIM', 'FLAT']) {
      pose(game, shape);
      const count = layers.length;
      calls.length = 0; renderer.draw(game, 1.1); renderer.draw(game, 1.2);
      assert.equal(layers.length, count + 1);
      const sheet = layers.at(-1);
      assert.equal(sheet.calls.filter(c => c[0] === 'drawImage').length, 1);
      assert.deepEqual(sheet.pixels.slice(0, 16), ['light', 'color', 'shade', 'edge'].flatMap(k => [...rgb(SKINS[id][k]), 255]));
      assert.deepEqual(sheet.pixels.slice(16), [33,31,48,255, 204,48,72,255, 255,255,255,255, 114,161,29,0]);
      const draws = calls.filter(c => c[0] === 'drawImage' && c[1] === sheet);
      assert.equal(draws.length, 2);
      for (const c of draws) { assert.equal(c[7] + c[9], 356); assert.equal(c[8], SHAPES[shape].w); }
    }
  }
  assert.equal(layers.length, 10);
}));

check('v2.2 all four fallback palettes and denied sprite readback retain the 356px foot line', () => {
  const game = unlockedGame();
  function checkFallback(ready, id) {
    const { canvas, ctx, calls } = canvasMock(), { bank } = imageMocks(ready);
    ctx.fillRect = (...args) => calls.push(['fillRect', ...args, ctx.fillStyle]);
    game.meta.selectSkin(id); new Renderer(canvas, bank).draw(game, 1);
    assert.ok(calls.some(c => c[0] === 'fillRect' && c[5] === SKINS[id].color && c[3] === 28));
    assert.ok(calls.some(c => c[0] === 'fillRect' && c[5] === SKINS[id].edge && c[2] + c[4] === 356));
  }
  for (const id of Object.keys(SKINS)) checkFallback(false, id);
  withLayers(() => checkFallback(true, 'sakura'), true);
});

check('v2.2 restrained morph: 70ms, only two opposed dust sprites and seven dots, no extra drawing pass', () => {
  assert.equal(MORPH_SECONDS, .07);
  for (const [before, after] of [['NORMAL', 'SLIM'], ['SLIM', 'FLAT'], ['FLAT', 'NORMAL']]) {
    const sounds = [], game = run({ sound: { morph: shape => sounds.push(shape) } });
    const { canvas, calls, ctx } = canvasMock(), { bank } = imageMocks(true);
    const renderer = new Renderer(canvas, bank);
    ctx.fillRect = (...args) => calls.push(['fillRect', ...args, ctx.fillStyle]);
    pose(game, before); renderer.draw(game, 1);
    game.input.shape = after; game.update(.035);
    assert.equal(game.player.morph, .5); assert.equal(game.particles.length, 7);
    assert.ok(game.particles.every(p => p.x === 160 && p.y === GROUND_Y - 2 && p.color === '#a5b4c8'));
    calls.length = 0; renderer.draw(game, 1.035);
    const dust = c => c[0] === 'drawImage' && c[1].src === ASSET_MANIFEST.dust.url;
    const dot = c => c[0] === 'fillRect' && c[5] === '#a5b4c8';
    assert.deepEqual(calls.filter(dust).map(c => [c[6] + c[8] / 2, c[7] + c[9]]), [[152,356],[168,356]]);
    assert.equal(calls.filter(dot).length, 7);
    const rest = list => list.filter(c => c[0] !== 'save' && c[0] !== 'restore' && !dust(c) && !dot(c));
    const frame = rest(calls);
    // A renderer with no shape-change history must emit exactly the other commands.
    calls.length = 0; new Renderer(canvas, bank).draw(game, 1.035);
    assert.deepEqual(frame, rest(calls));
    game.update(.035); assert.deepEqual(sounds, [after]); assert.equal(game.player.w, SHAPES[after].w);
    assert.equal(game.player.h, SHAPES[after].h); assert.equal(hitbox(game.player).y + hitbox(game.player).h, 354);
  }
});

check('v2.2 slant dashes march toward fixed brackets in both directions without blur or state changes', () => withLayers(() => {
  const game = run(), { canvas, ctx, calls } = canvasMock(), { bank } = imageMocks(true);
  const renderer = new Renderer(canvas, bank);
  game.theme = 'ruins';
  ctx.fillRect = (...args) => calls.push(['box', ...args, ctx.fillStyle]);
  for (const target of [40, 280]) {
    const slant = forceSlant(target);
    game.obstacles = [slant];
    const snapshot = JSON.stringify([game.obstacles, game.player]);
    for (let step = 0; step <= 10; step++) {
      game.time = 45 + (step + .5) / 36;
      calls.length = 0;
      renderer.draw(game, game.time);
      assert.equal(JSON.stringify([game.obstacles, game.player]), snapshot);
      assert.ok(!('shadowBlur' in ctx));
      const boxes = calls.filter(c => c[0] === 'box');
      const dots = boxes.filter(c => c[3] === 2 && ['#ff9f43', '#ffe477'].includes(c[5]));
      const heads = dots.filter(c => c[5] === '#ff9f43');
      assert.ok(heads.length >= 28);
      heads.forEach((c, i) => assert.equal(c[2], 60 + step % 10 + i * 10));
      for (const [, x, y, , h] of dots) {
        assert.ok(Number.isInteger(x) && Number.isInteger(y) && y >= 60 && y + h <= GROUND_Y - 10);
        const center = slant.startCenterX + (target - slant.startCenterX) * (y - 36) / (GROUND_Y - 36);
        assert.ok(Math.abs(x + 1 - center) <= .5);
      }
      for (const side of [-1, 1]) {
        assert.ok(boxes.some(c => c[1] === target + 18 * side - 1 && c[2] === GROUND_Y - 9 && c[3] === 3 && c[4] === 8));
      }
    }
  }
}));

check('v2.2 slant telegraph, moving tail, pincer walls, orb blink, banners and status stay in bounds', () => {
  const game = run(), { canvas, ctx, calls } = canvasMock(), { bank } = imageMocks(true);
  const renderer = new Renderer(canvas, bank);
  ctx.fillRect = (...args) => calls.push(['box', ...args, ctx.fillStyle, ctx.globalAlpha]);
  ctx.fillText = (...args) => calls.push(['text', ...args, ctx.fillStyle, ctx.globalAlpha]);
  const slant = forceSlant(160);
  game.obstacles = [slant, obstacle({ x: -28, warning: .6 }), obstacle({ x: 320, warning: .6, vx: -200 })];
  game.player.x = 55; game.phase = 3; game.phaseBanner = .21; game.badges = ['first_close']; game.badgeTime = .5;
  game.orb = { ...orbAt('low_gem', 101), life: 1.2 }; game.time = 45.1;
  const snapshot = JSON.stringify([game.orb, game.obstacles, game.player]);
  renderer.draw(game, 2);
  assert.equal(JSON.stringify([game.orb, game.obstacles, game.player]), snapshot);
  const boxes = calls.filter(c => c[0] === 'box'), texts = calls.filter(c => c[0] === 'text');
  assert.ok(boxes.some(c => c[2] === 38 && c[3] === 24));
  for (const label of ['!', '! ▶', '◀ !']) assert.ok(texts.some(c => c[1] === label));
  const dots = boxes.filter(c => c[3] === 2 && c[4] === 3 && c[5] === '#ff9f43');
  assert.ok(dots.length > 25);
  assert.ok(Math.abs(dots[0][1] - slant.startCenterX) < 10);
  assert.ok(Math.abs(dots.at(-1)[1] - slant.targetX) < 8);
  for (const side of [-1, 1]) assert.ok(boxes.some(c => c[1] === 160 + 18 * side - 1 && c[2] === 347 && c[4] === 8));
  assert.ok(boxes.some(c => c[2] === 64 && c[6] === .5));
  assert.ok(texts.some(c => c[1] === 'PHASE 3 · RUSH!' && c[3] > 64 && c[3] < 83));
  assert.ok(texts.some(c => c[1] === 'BADGE: 아슬아슬 입문' && c[3] >= 87));
  assert.ok(boxes.some(c => c[2] === 376 && c[4] === 20));
  for (const word of ['NORMAL', 'P3', 'CLOSE 0', 'ORB 0']) assert.ok(texts.some(c => c[1] === word && c[3] === 391));
  assert.ok(boxes.some(c => c[2] === 335 && c[5] === '#54ffe4' && c[6] < .4));
  calls.length = 0; slant.warning = 0; slant.y = 128; renderer.draw(game, 2.1);
  assert.ok(calls.some(c => c[0] === 'drawImage' && c[1].src === ASSET_MANIFEST.spike.url && c[8] === 24));
  assert.ok(calls.some(c => c[0] === 'box' && c[2] < 128 && c[5] === '#ff9f43'));
});

const [rendererSource, guideReadme] = await Promise.all(
  ['src/game/renderer.ts', 'README.md'].map(readSource));
check('v2.2 no shadowBlur, two accessible modal tabs, compact results and mobile gamepad wiring', () => {
  assert.doesNotMatch(rendererSource, /shadowBlur/);
  assert.equal((mainSource.match(/<button[^>]+role="tab"/g) ?? []).length, 2);
  for (const token of ['CLASSIC', 'DAILY', 'SKINS', '◀ TITLE', 'game.returnToTitle()', 'BEST SCORE', 'LONGEST', 'DAILY BEST!', 'NEW RECORD!',
    'RANK', 'PHASE', 'CLOSE', 'ORB', 'RETRY', 'SHARE', 'RESET RECORD', 'CONFIRM?', 'settings-panel',
    'skins-panel', 'aria-selected', 'v2.2 · Pixel Adventure 1 (CC0) · Galmuri (OFL)', 'input.bindPad(']) {
    assert.ok(mainSource.includes(token), token);
  }
  assert.match(styleSource, /aspect-ratio:\s*4\s*\/\s*5/);
  assert.match(styleSource, /image-rendering:\s*pixelated/);
  assert.match(styleSource, /100svh/);
  assert.doesNotMatch(styleSource, /overflow(?:-y)?:\s*(?:auto|scroll)/);
});
check('v2.2 guide and README describe both orbs, targeted slant, pincer, daily, progression and controls', () => {
  const guide = pages['squish-dodge'].match(/<article id="guide"[^>]*>([\s\S]*?)<\/article>/)[1];
  assert.match(guide, /<p class="kicker">PLAYER’S HANDBOOK · v2\.2<\/p>/);
  assert.match(guide, /<ul class="changelog">\s*<li><strong>v2\.2<\/strong>/);
  for (const source of [guide, guideReadme]) {
    for (const word of ['v2.2', 'Changelog', '도트 레터링', '반딧불', '◀ TITLE', 'CLASSIC', 'DAILY RUN', 'High Star', 'Low Gem', 'GOLD +60', '슬라이드',
      'Dual Low Pincer', 'Slant', '브래킷', '랭크', 'S+', '업적', '스킨', 'CYBER', 'SAKURA', 'RESET RECORD']) assert.ok(source.includes(word), word);
  }
});

check('v2.2 fixed 120Hz ticks score every tenth and switch phases, banner and badge without a late frame', () => {
  const changes = [];
  const game = run({ mode: 'daily', sound: { phaseUp: () => changes.push(game.time) } });
  for (let tick = 1; tick <= 7200; tick++) {
    game.update(1 / 120);
    assert.equal(game.score, Math.floor(tick / 12));
    if (tick === 1800) { assert.equal(game.phaseBanner, 1.8); assert.equal(game.badgeTime, 2.2); }
    if (tick === 2016) assert.equal(game.phaseBanner, 0);
    if (tick === 2064) assert.equal(game.badgeTime, 0);
    if (tick >= 5400 && tick <= 7200) verifySlant(forceSlant(80, tick / 120, 0), tick / 120, 80);
  }
  assert.deepEqual(changes, [15, 35, 60]);
  assert.equal(game.phase, 4); assert.ok(game.meta.achievements.has('phase_four'));
});

check('v2.2 delayed terrain joins the same scene cache once and skips all 60 tile draws on later frames', () => withLayers(layers => {
  const scene = new Scene(), { ctx } = canvasMock(), { bank } = imageMocks(true);
  scene.draw(ctx, 'city', 1, false, 0);
  const terrain = bank.get('terrain');
  const tiles = () => layers[0].calls.filter(c => c[0] === 'drawImage' && c[1] === terrain).length;
  assert.equal(tiles(), 0);
  scene.draw(ctx, 'city', 1, false, 1, terrain);
  assert.equal(tiles(), 60);
  for (let i = 0; i < 10; i++) scene.draw(ctx, 'city', 1, false, 2 + i, terrain);
  assert.equal(layers.length, 1); assert.equal(tiles(), 60);
}));
check('v2.2 write-denied daily storage cannot roll an in-memory score or reset back to old data', () => {
  const date = '2026-12-17';
  const stale = { date, bestScore: 40, bestTime: 4 };
  const meta = new Meta({ getItem() { return JSON.stringify(stale); }, setItem() { throw Error('quota'); } }, () => date);
  assert.deepEqual(meta.dailyRecord(), stale);
  meta.recordDaily({ date, bestScore: 100, bestTime: 8 });
  assert.deepEqual(meta.dailyRecord(), { date, bestScore: 100, bestTime: 8 });
  meta.resetDaily(); assert.deepEqual(meta.dailyRecord(), { date, bestScore: 0, bestTime: 0 });
});

check('v2.2 full DAILY keyboard replay reaches P4, all badges, S+ and preserves the best on retry', () => {
  // Each change is the elapsed tenth of a second and the set of arrows held.
  // N = neutral. This production-build replay uses the real input and spawner.
  const trace = `
    0N 60R 62UR 63U 65UR 69L 76N 92D 97N 126L 131D 132R 136N 142DR 143D
    145N 171UR 173U 180L 182N 198D 202N 207R 208N 209R 215N 219UL 220L 226N 232L
    233N 235R 236N 239D 242DR 243N 260R 262U 266L 269N 282D 283DL 285UL 286R 289N
    331L 333U 337R 339N 347L 350DL 353UR 354R 358N 377L 379N 382R 384N 391L 394U
    398R 401N 406L 409DL 410DR 415D 417N 429L 431N 433R 435N 465DL 466D 467DL 469U
    473UR 474R 475N 489D 492N 515R 517N 518L 520N 522L 528N 532UR 536R 538N 539R
    540N 543L 544N 558D 561N 573R 575N 576L 578N 592R 593N 597L 600DL 601R 602N
    603R 604N 615UL 616U 621R 622N 653L 655N 656R 658N 664DL 669DR 670R 673N 677R
    678N 683D 684N
  `;
  const changes = new Map(trace.trim().split(/\s+/).map(token => {
    const [, time, arrows] = /^(\d+)([NLURD]+)$/.exec(token);
    return [Number(time) * 12, arrows];
  }));
  const keys = { U: 'ArrowUp', D: 'ArrowDown', L: 'ArrowLeft', R: 'ArrowRight' };
  const meta = new Meta(memoryStore(), () => '2026-12-17');
  const game = new Engine(new Input(), audio, meta);
  game.selectMode('daily'); key('keydown', 'Space'); key('keyup', 'Space');
  const theme = game.theme;
  let held = '';
  for (let tick = 0; tick < 90 * 120 && game.mode === 'playing'; tick++) {
    if (changes.has(tick)) {
      const next = changes.get(tick);
      for (const [id, code] of Object.entries(keys)) {
        if (held.includes(id) && !next.includes(id)) key('keyup', code);
        if (!held.includes(id) && next.includes(id)) key('keydown', code);
      }
      held = next;
    }
    game.update(1 / 120);
  }
  assert.equal(game.mode, 'dying');
  assert.deepEqual([game.phase, game.time.toFixed(1), game.score, game.rank], [4, '68.4', 2319, 'S+']);
  assert.deepEqual([game.closeCalls, game.orbCount, game.orbStreak], [43, 10, 10]);
  assert.equal(meta.achievements.size, 6);
  for (const skin of Object.keys(SKINS)) assert.ok(meta.isUnlocked(skin));
  assert.equal(meta.dailyRecord().bestScore, 2319);
  game.update(.08); game.update(.33); wallTime += 401; key('keydown', 'Enter'); key('keyup', 'Enter');
  assert.equal(game.mode, 'playing'); assert.equal(game.theme, theme); assert.equal(game.bestScore, 2319);
  assert.equal(game.score + game.orbCount + game.closeCalls + game.orbStreak, 0);
});
console.log(`${checks} verification groups passed`);
