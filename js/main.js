// Brawl Racer demo: wires the pure sim (js/sim) to the three.js view, sound, input and UI.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { DT, TUNE, SURF, clamp, wrapPi, CHARACTERS, OUTFITS, BUMPERS, WHEELS, PAINTS } from './sim/config.js';
import { TRACKS } from './sim/tracks.js';
import { buildTrack } from './sim/track.js';
import { makeWorld, stepWorld, respawn } from './sim/world.js';
import { HostSync, GuestSync, encodeCmd } from './sim/netsync.js';
import { Net } from './net.js';
import { buildTrackScene } from './view/trackmesh.js';
import { loadModels, KartView, DriverStand, TIER_COLORS } from './view/kartview.js';
import { FX } from './view/fx.js';
import { ChaseCam } from './view/camera.js';
import { Sound } from './audio.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import ART from '../assets/art.js';

const Q = new URLSearchParams(location.search), DEBUG = Q.has('debug'), RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = { get() { try { return JSON.parse(localStorage.getItem('brawlracer.sel')); } catch { return null; } }, set(v) { try { localStorage.setItem('brawlracer.sel', JSON.stringify(v)); } catch { /* storage may be blocked */ } } };
// sel is player 1's driver and kart plus the shared choices; sel.p2 is player 2's driver and kart
const sel = Object.assign({ char: 'bomber', outfit: 'original', build: { bumper: 'doubletube', wheels: 'street', paint: 'teal' }, track: 'highway', players: 1, p2: null, name: '', online: false }, store.get() || {});
if (!sel.p2) sel.p2 = { char: 'masked', outfit: 'orange', build: { bumper: 'chunky', wheels: 'street', paint: 'orange' } };
if (Q.has('p2')) sel.players = 2;
const prof = i => i ? sel.p2 : sel;

// ---- renderer
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.info.autoReset = false;
const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 2200), camera2 = new THREE.PerspectiveCamera(62, 1, 0.3, 2200), gcam = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
const raceScene = new THREE.Scene(), garage = new THREE.Scene();
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt), renderPass = new RenderPass(raceScene, camera), bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.5, 0.5, 0.85);
composer.addPass(renderPass); composer.addPass(bloom); composer.addPass(new OutputPass());
// second view for two-player split screen
const rt2 = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
const composer2 = new EffectComposer(renderer, rt2), bloom2 = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.5, 0.5, 0.85);
composer2.addPass(new RenderPass(raceScene, camera2)); composer2.addPass(bloom2); composer2.addPass(new OutputPass());

garage.background = new THREE.Color('#f5f5f5');
garage.add(new THREE.HemisphereLight('#ffffff', '#cfcfcf', 2.2));
const gl1 = new THREE.DirectionalLight('#ffffff', 2.4); gl1.position.set(3, 5, 4); garage.add(gl1);
const gl2 = new THREE.DirectionalLight('#ffffff', 0.7); gl2.position.set(-4, 2, -3); garage.add(gl2);
const gfloor = new THREE.Mesh(new THREE.CircleGeometry(2.4, 64), new THREE.MeshBasicMaterial({ color: '#e9e9e9' })); gfloor.rotation.x = -Math.PI / 2; garage.add(gfloor);
const gring = new THREE.Mesh(new THREE.RingGeometry(2.4, 2.43, 64), new THREE.MeshBasicMaterial({ color: '#d4d4d4' })); gring.rotation.x = -Math.PI / 2; gring.position.y = 0.001; garage.add(gring);
gcam.position.set(2.7, 1.5, 3.5); gcam.lookAt(0, 0.5, 0);

const fx = new FX(raceScene), cam = new ChaseCam(camera), cam2 = new ChaseCam(camera2), sound = new Sound(), input = new Input();
let lastCalls = 0, lastTris = 0, models = null, gview = null, world = null, trackScene = null, views = [], mode = 'load', paused = false, acc = 0, last = performance.now(), time = 0, resultsShown = false, finishT = 0, fpsS = 60, gstand = null, gstep = 'kart', edit = 0, split = false, spinHold = 0;
const respawnCd = [0, 0], drag = { on: false, x: 0 };
// ---- online: hs is set on the host's computer during a race, gs on a guest's
let hs = null, gs = null, netAcc = 0, netLast = 0, resetFlag = false, ticker = null;
const pickId = (list, id, d) => list.some(x => x.id === id) ? id : d;
// a player's name, driver and kart as sent between computers; anything odd falls back to a default
const cleanProfile = p => { p = p && typeof p === 'object' ? p : {}; const b = p.build && typeof p.build === 'object' ? p.build : {};
  return { name: String(p.name || '').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 12) || 'Racer', char: pickId(CHARACTERS, p.char, 'bomber'), outfit: pickId(OUTFITS, p.outfit, 'original'),
    build: { bumper: pickId(BUMPERS, b.bumper, 'doubletube'), wheels: pickId(WHEELS, b.wheels, 'street'), paint: pickId(PAINTS, b.paint, 'teal') } }; };
const myProfile = () => cleanProfile({ name: sel.name, char: sel.char, outfit: sel.outfit, build: sel.build });
const lapsFor = id => parseInt(Q.get('laps')) || (TRACKS.find(t => t.id === id) || TRACKS[0]).laps;
// which local screen a kart belongs to: 0 or 1 for a player on this computer, -1 for everyone else
const localIdx = k => !k || !k.isPlayer ? -1 : (hs || gs) ? (k === world.player ? 0 : -1) : k.human;
function endNetRace() { hs = gs = null; if (ticker) { ticker.terminate(); ticker = null; } paused = false; ui.setOnline(null); }
const net = new Net({
  clean: cleanProfile,
  lobby: st => { ui.renderOnline(st); if ((hs || gs) && !st.racing) { endNetRace(); H.nav('online'); } },
  start: (m, me) => startNet(m, me),
  input: (i, n, c) => { if (hs) hs.push(i, n, c); },
  left: i => { if (hs) { hs.drop(i); if (world.humans[i]) ui.toast(world.humans[i].name + ' left', true, 0); } },
  snap: m => { if (gs && world) applySnap(m); },
});
const lengths = {}; for (const t of TRACKS) lengths[t.id] = buildTrack(t).L;

// the garage shows the driver standing (character screen) or seated in the kart (kart screen), for the player being edited
function showGarage(step) {
  gstep = step; const p = prof(edit); gview.root.visible = step === 'kart'; gstand.root.visible = step === 'driver';
  if (step === 'driver') { gstand.set(p.char, p.outfit); const far = innerWidth <= 900; gcam.position.set(0, far ? 1.3 : 1.05, far ? 6.4 : 3.9); gcam.lookAt(0, far ? 0.8 : 0.93, 0); }
  else { gview.setBuild(p.build); if (gview.char !== p.char || gview.outfit !== p.outfit) gview.setDriver(p.char, p.outfit); gcam.position.set(2.7, 1.5, 3.5); gcam.lookAt(0, 0.5, 0); }
}
const H = {
  sound: n => sound.play(n),
  nav(s) {
    if (s !== 'online' && net.status !== 'idle' && !net.racing) net.leave();     // walking away from the room screen leaves the room
    if (s === 'title') { if (mode !== 'attract') startWorld(sel.track, true); ui.show(['title']); }
    else { if (mode !== 'garage') { clearWorld(); mode = 'garage'; layout(); sound.drive(0, 0, 0, 0, 0, 0, false); }
      if (s === 'driver') { showGarage('driver'); ui.renderDriver(); ui.show(['garage']); } else if (s === 'kart') { showGarage('kart'); ui.renderKart(); ui.show(['garage']); }
      else if (s === 'online') { edit = ui.edit = 0; showGarage('kart'); ui.renderOnline(net.state()); ui.show(['online']); } else { ui.renderTracks(lengths); ui.show(['tracksel']); } }
  },
  solo() { sel.players = 1; sel.online = false; edit = ui.edit = 0; store.set(sel); H.nav('driver'); },
  duo() { sel.players = 2; sel.online = false; edit = ui.edit = 0; store.set(sel); H.nav('driver'); },
  online() { sel.players = 1; sel.online = true; edit = ui.edit = 0; store.set(sel); H.nav('driver'); },
  setName() { const e = document.getElementById('o-name'); if (e) { sel.name = cleanProfile({ name: e.value }).name; store.set(sel); } },
  host() { H.setName(); net.host(myProfile(), sel.track); },
  join() { H.setName(); const e = document.getElementById('o-code'), code = (e ? e.value : '').toUpperCase().replace(/[^A-Z]/g, '');
    if (code.length !== 4) { ui.renderOnline({ ...net.state(), error: 'Type the four-letter room code.' }); return; } net.join(code, myProfile()); },
  leave() { net.leave(); },
  swap() { input.swap = !input.swap; },
  startnet() { if (net.role === 'host' && !net.racing) net.start(lapsFor(net.track)); },
  lobby() { if (net.role === 'host') net.toLobby(); },
  who(i) { edit = ui.edit = i; showGarage(gstep); if (gstep === 'driver') ui.renderDriver(); else ui.renderKart(); },
  pick(kind, id) {
    const p = prof(edit);
    if (kind === 'char' || kind === 'outfit') { p[kind] = id; showGarage(gstep); ui.renderDriver(); }
    else if (kind === 'track') { sel.track = id; if (net.role === 'host' && !net.racing) net.setTrack(id); else ui.renderTracks(lengths); }
    else { p.build[kind] = id; gview.setBuild(p.build); ui.renderKart(); }
    store.set(sel);
  },
  race() { startWorld(sel.track, false); ui.show(['hud']); },
  resume() { paused = false; ui.show(['hud']); },
  restart() { if (net.on) { if (net.role === 'host') net.start(lapsFor(net.track)); return; } paused = false; startWorld(sel.track, false); ui.show(['hud']); },
  quit() { if (net.status !== 'idle') { endNetRace(); net.leave(); } paused = false; startWorld(sel.track, true); ui.show(['title']); },
  mute() { try { sound.init(); } catch { /* audio refused */ } sound.setMuted(!sound.muted); ui.setMuted(sound.muted); },
  music() { sound.setMusic(!sound.musicOn); ui.setMusic(sound.musicOn); },
};
const ui = new UI(sel, H);
// drag to turn the driver on the character screen
addEventListener('pointerdown', e => { if (mode === 'garage' && gstep === 'driver' && !(e.target.closest && e.target.closest('.card, .tabs, button'))) { drag.on = true; drag.x = e.clientX; } });
addEventListener('pointermove', e => { if (drag.on) { gstand.yaw += (e.clientX - drag.x) * 0.012; drag.x = e.clientX; } });
addEventListener('pointerup', () => { if (drag.on) { drag.on = false; spinHold = 2.5; } });
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { try { sound.init(); } catch { /* audio refused: play silent */ } });

function disposeTree(o) {
  o.traverse(m => { if (m.geometry) m.geometry.dispose(); const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mt of mats) { for (const key of ['map', 'emissiveMap', 'alphaMap']) if (mt[key]) mt[key].dispose(); mt.dispose(); } });
}
function clearWorld() {
  for (const v of views) { raceScene.remove(v.root); if (v.paintMat) v.paintMat.dispose(); if (v.tag) { v.tag.material.map.dispose(); v.tag.material.dispose(); } }
  views = []; if (trackScene) { raceScene.remove(trackScene.group); disposeTree(trackScene.group); trackScene = null; }
  world = null; fx.clear();
}
function startWorld(trackId, attract) {
  clearWorld(); if (hs || gs) endNetRace();
  const def = TRACKS.find(t => t.id === trackId) || TRACKS[0];
  const two = !attract && sel.players === 2 && !Q.has('auto');
  world = makeWorld(def, { name: two ? 'P1' : 'You', char: sel.char, outfit: sel.outfit, build: { ...sel.build } }, { seed: (Math.random() * 1e9) | 0, laps: attract ? 999 : (parseInt(Q.get('laps')) || def.laps), autoPlayer: attract || Q.has('auto'),
    player2: two ? { name: 'P2', char: sel.p2.char, outfit: sel.p2.outfit, build: { ...sel.p2.build } } : null });
  enterWorld(attract, k => !attract && (!k.isPlayer || two) ? k.name : null);
  if (two) world.humans.forEach((h, i) => { views[h.id].ownCam = i ? camera2 : camera; });
}
// builds the track and kart models for the world that was just made
function enterWorld(attract, tagFor) {
  trackScene = buildTrackScene(world.track, ART); raceScene.add(trackScene.group);
  const th = trackScene.theme; raceScene.fog = new THREE.FogExp2(th.fog, th.fogD); renderer.toneMappingExposure = th.exposure;
  for (const b of [bloom, bloom2]) { b.strength = th.bloom[0]; b.radius = th.bloom[1]; b.threshold = th.bloom[2]; } fx.dust = th.dust;
  views = world.karts.map(k => { const v = new KartView(models, { build: k.build, char: k.char, outfit: k.outfit }, { tag: tagFor(k) }); v.snapshot(k); raceScene.add(v.root); return v; });
  cam.reset(); cam2.reset(); ui.setTrack(world.track); acc = 0; resultsShown = false; finishT = 0; mode = attract ? 'attract' : 'race'; paused = false; input.clearEdges(); layout();
}

// ---- online race. Everyone builds the same world from the host's start message; the host's copy is the real one.
function startNet(m, me) {
  clearWorld(); if (hs || gs) endNetRace();
  const def = TRACKS.find(t => t.id === m.track) || TRACKS[0], humans = m.players.slice(0, 4).map(cleanProfile);
  world = makeWorld(def, null, { seed: m.seed | 0, laps: clamp(m.laps | 0, 1, 9), humans });
  me = clamp(me | 0, 0, humans.length - 1); world.player = world.humans[me];
  if (net.role === 'host') hs = new HostSync(world); else gs = new GuestSync(world, me);
  enterWorld(false, k => k === world.player ? null : k.name);
  netAcc = 0; netLast = performance.now(); resetFlag = false; ui.setOnline(net.role); ui.show(['hud']);
  // a background tab stops drawing, but the race must keep running (above all on the host), so a worker keeps time
  try { ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),15)'], { type: 'text/javascript' }))); ticker.onmessage = () => netPump(performance.now()); } catch { ticker = null; }
}
function netPump(now) {
  if (!world || !(hs || gs)) return;
  netAcc += clamp((now - netLast) / 1000, 0, 0.25); netLast = now; let n = 0;
  while (netAcc >= DT && n < 12) { netStep(); netAcc -= DT; n++; }
  if (n === 12) netAcc = 0;
}
function netStep() {
  const w = world; for (let i = 0; i < views.length; i++) views[i].snapshot(w.karts[i]);
  const c = encodeCmd(input.poll(DT), resetFlag); resetFlag = false;
  if (hs) { hs.step(c); if (hs.tick % 3 === 0) net.sendState(hs.tick, hs.ack, hs.snapshot()); }   // 20 snapshots a second
  else net.sendInput(gs.step(c), c);
  handleEvents(w, w.player);
}
// guest: take the host's snapshot, and ease the karts from where they were drawn to where they really are
function applySnap(m) {
  const w = world, old = w.karts.map(k => [k.x, k.y, k.z, k.yaw]);
  if (!gs.apply(m.k, m.a, m.s)) return;
  w.karts.forEach((k, i) => {
    const v = views[i], o = old[i], ex = o[0] - k.x, ey = o[1] - k.y, ez = o[2] - k.z, ew = wrapPi(o[3] - k.yaw);
    if (ex * ex + ez * ez > 36) { v.nx = v.ny = v.nz = v.nyaw = 0; v.snapshot(k); return; }     // far off: just jump
    v.nx += ex; v.ny += ey; v.nz += ez; v.nyaw += ew; v.px -= ex; v.py -= ey; v.pz -= ez; v.pyaw = wrapPi(v.pyaw - ew);
  });
}

function handleEvents(w, focus) {
  const race = mode === 'race', gain = race ? 1 : 0.25, shake = (i, a) => { if (i >= 0) input.rumble(i, a); if (!RM && i >= 0) (i ? cam2 : cam).shake(a); };
  for (const e of w.events) {
    const k = e.kart !== undefined ? w.karts[e.kart] : null, hi = race ? localIdx(k) : -1, mine = hi >= 0, v = k ? views[k.id] : null;
    const near = (x, z) => gain * clamp(1 - Math.hypot(x - focus.x, z - focus.z) / 48, 0, 1), kv = k ? (mine ? 1 : near(k.x, k.z) * 0.6) : gain;
    switch (e.type) {
      case 'count': if (race) { ui.count(e.n); sound.play('count'); } break;
      case 'go': if (race) { ui.count('GO'); sound.play('go'); } break;
      case 'boost': sound.play('boost', kv * (e.kind === 'pad' ? 0.7 : 1)); if (mine) shake(hi, 0.12); break;
      case 'hop': if (mine) sound.play('hop'); break;
      case 'trick': sound.play('trick', kv); break;
      case 'heatTier': if (mine) sound.play('tier', 1, 1 + (e.tier - 1) * 0.26); fx.burst(k.x, k.y + 0.3, k.z, TIER_COLORS[e.tier], 10, 5, 0.16, 0.3, false); break;
      case 'ram': sound.play('ram', kv); if (mine) ui.toast('Ram', false, hi); break;
      case 'swipe': sound.play('swipe', kv); break;
      case 'hit': {
        const col = e.kind === 'ram' ? '#ff3d8b' : e.kind === 'swipe' ? '#ffb020' : '#ffffff', me = race && [e.a, e.b].some(id => localIdx(w.karts[id]) >= 0);
        fx.burst(e.x, e.y + 0.5, e.z, col, e.kind === 'ram' ? 40 : 16 + e.power * 14, e.kind === 'ram' ? 12 : 7, 0.3, 0.45);
        sound.play(e.kind === 'ram' ? 'ramhit' : 'hit', me ? 0.5 + e.power * 0.5 : near(e.x, e.z) * 0.6);
        if (me) for (const id of [e.a, e.b]) { const li = localIdx(w.karts[id]); if (li >= 0) shake(li, e.kind === 'ram' ? 0.9 : 0.25 + e.power * 0.4); }
        for (const id of [e.a, e.b]) if (views[id]) views[id].bump(0.4 + e.power);
        break;
      }
      case 'wall': if (mine) { sound.play('wall', clamp(e.power / 14, 0.25, 1)); shake(hi, clamp(e.power / 30, 0.08, 0.4)); } fx.burst(k.x, k.y + 0.3, k.z, '#ffe2b0', 5, 4, 0.12, 0.25, false); break;
      case 'land': if (v) v.land(e.power); if (mine) sound.play('land', clamp(e.power / 10, 0.3, 1)); break;
      case 'wobble': if (mine) ui.toast('Bad landing', true, hi); break;
      case 'spin': sound.play('spin', kv); if (mine) ui.toast('Spun out', true, hi); break;
      case 'pip': if (mine && !e.repair) sound.play('pip'); break;
      case 'itemGet': fx.burst(e.x, e.y, e.z, '#ffb020', 18, 6, 0.25, 0.4); if (mine) sound.play('itemGet'); break;
      case 'itemUse': sound.play('itemUse', kv); break;
      case 'coneHit': fx.burst(e.x, e.y + 0.4, e.z, '#ff6a1a', 18, 7, 0.3, 0.4); sound.play('cone', mine ? 1 : near(e.x, e.z) * 0.6); break;
      case 'splat': fx.blobs(e.x, e.y, e.z, '#ff3d8b'); sound.play('splat', mine ? 1 : near(e.x, e.z) * 0.6); break;
      case 'pulse': fx.ring(e.x, e.y, e.z, '#7df9ff', 14, 0.55); sound.play('pulse', kv); break;
      case 'zap': fx.burst(k.x, k.y + 0.5, k.z, '#7df9ff', 14, 6, 0.25, 0.35); if (mine) ui.toast('Zapped', true, hi); break;
      case 'lap': if (mine) { const fin = e.lap === w.laps; ui.toast(fin ? 'Final lap' : 'Lap ' + e.lap, false, hi); sound.play(fin ? 'final' : 'lap'); } break;
      case 'finish': if (mine) { sound.play('finish'); ui.toast(e.place === 1 ? 'You won' : 'Finished ' + e.place + ['th', 'st', 'nd', 'rd'][e.place > 3 ? 0 : e.place], false, hi); fx.confetti(k.x, k.y, k.z); } break;
      case 'respawn': fx.burst(k.x, k.y + 0.5, k.z, '#ffffff', 14, 5, 0.25, 0.35); break;
    }
  }
  w.events.length = 0;
}

// sizes everything; with two players racing each gets half the screen
function layout() {
  const w = innerWidth, h = innerHeight; split = mode === 'race' && !!world && world.humans.length === 2 && !hs && !gs; const vw = split ? Math.floor(w / 2) : w;
  renderer.setSize(w, h, false); composer.setSize(vw, h); composer2.setSize(vw, h); camera.aspect = camera2.aspect = vw / h; gcam.aspect = w / h; camera.updateProjectionMatrix(); camera2.updateProjectionMatrix();
  cam.wide = cam2.wide = split ? 12 : 0; input.two = split; ui.setSplit(split, input.assign().map(a => a.kind));
  if (w > 900) gcam.setViewOffset(w, h, w * 0.17, 0, w, h); else gcam.setViewOffset(w, h, 0, h * 0.24, w, h);
  gcam.updateProjectionMatrix();
}
addEventListener('resize', layout);

function simStep(w, race, cmd, focus) {
  const pk = w.player;
  for (let i = 0; i < views.length; i++) views[i].snapshot(w.karts[i]);
  if (race) w.humans.forEach((h, i) => { if (h.auto || h.finished) return; const c = i ? input.cmd2 : cmd, inp = h.input; inp.steer = c.steer; inp.gas = c.gas; inp.brake = c.brake; inp.drift = c.drift; inp.bump = c.bump; inp.item = c.item; });
  stepWorld(w, DT); handleEvents(w, focus);
}
// controller in the menus: stick or D-pad moves the highlight, A presses it, B goes back
let padSeen = '', resT = 0;
function padMenu() {
  const n = input.nav, key = input.padCount + (input.swap ? 's' : '');
  if (key !== padSeen) { padSeen = key; ui.setPads(input.padCount, input.labels()); }
  if (!ui.cur.some(s => s !== 'hud')) { n.dx = n.dy = 0; n.back = false; return; }
  if (n.dx || n.dy) { ui.padMove(n.dx, n.dy); n.dx = n.dy = 0; }
  if (n.back) { n.back = false; ui.padBack(); }
  ui.padSync();
}
addEventListener('pointerdown', () => ui.padClear());
function loop(now) { requestAnimationFrame(loop); frame(now); }
function frame(now) {
  const dt = Math.min(0.1, Math.max(0.0001, (now - last) / 1000)); last = now; time += dt; fpsS += (1 / dt - fpsS) * 0.05; lastCalls = renderer.info.render.calls; lastTris = renderer.info.render.triangles; renderer.info.reset();
  if (input.took('mute')) ui.h.mute();
  padMenu();
  if (mode === 'garage') {
    input.poll(dt); if (input.took('ok')) ui.padOk(); input.took('pause');
    if (gstep === 'driver') { if (!drag.on) { spinHold -= dt; if (spinHold <= 0) gstand.yaw += dt * 0.35; } gstand.update(time); } else gview.showcase(time, dt);
    sound.music('highway', 0.4);
    renderPass.scene = garage; renderPass.camera = gcam; bloom.enabled = false; renderer.toneMappingExposure = 1; composer.render();
    return;
  }
  if (!world) return;
  const w = world, race = mode === 'race', pk = w.player, online = race && !!(hs || gs), cmd = online ? input.cmd : input.poll(dt);
  if (race) {
    if (input.took('pause') && !resultsShown && !ui.cur.includes('help')) {      // an online race cannot stop, so there the key only opens the menu
      if (online) ui.show(ui.cur.includes('pause') ? ['hud'] : ['hud', 'pause']); else { paused = !paused; ui.show(paused ? ['hud', 'pause'] : ['hud']); } sound.play('ui'); }
    { const ok = input.took('ok'); if (ok && (paused || ui.cur.includes('pause') || (resultsShown && time - resT > 0.8))) ui.padOk(); }   // A is also the gas button, so a press only counts once a menu is up
    if (online) { if (input.took('respawn')) resetFlag = true; input.took('respawn2'); }
    else for (let i = 0; i < 2; i++) { const h = w.humans[i], hit = input.took(i ? 'respawn2' : 'respawn'); respawnCd[i] -= dt; if (h && hit && !paused && respawnCd[i] <= 0 && w.phase === 'race' && !h.finished) { respawn(h, w); respawnCd[i] = 2; } }
  } else { if (input.took('ok')) ui.padOk(); input.took('pause'); input.took('respawn'); input.took('respawn2'); }
  if (world !== w || mode === 'garage') return;      // a button press just left this race or the title screen
  const focus = race ? pk : w.karts[1];
  if (online) { netPump(now); acc = netAcc; const d = Math.exp(-dt * 9); for (const v of views) { v.nx *= d; v.ny *= d; v.nz *= d; v.nyaw *= d; } }
  else if (!paused) {
    acc += dt; let steps = 0;
    while (acc >= DT && steps < 5) { simStep(w, race, cmd, focus); acc -= DT; steps++; }
    if (steps === 5) acc = 0;
  }
  const a = paused ? 1 : acc / DT, vdt = paused ? 0 : dt;
  for (let i = 0; i < views.length; i++) views[i].update(w.karts[i], w, vdt, a, paused ? null : fx, camera);
  fx.update(vdt, w, time);
  const follow = (c, k, m) => { const p = views[k.id].root.position; c.update(k, { x: p.x, y: p.y, z: p.z, yaw: k.yaw + (views[k.id] ? views[k.id].nyaw : 0) }, w, dt, m, time); };
  if (!race) follow(cam, focus, 'attract');
  else (split ? w.humans : [pk]).forEach((h, i) => follow(i ? cam2 : cam, h, w.phase === 'countdown' ? 'intro' : h.finished ? 'finish' : 'race'));
  trackScene.tick(time, vdt, camera); fx.resize(canvas.height, camera.fov);
  if (race) {
    const s01 = clamp(Math.abs(pk.speed) / TUNE.topSpeed, 0, 1.4), sf = SURF[pk.surf] || SURF.asphalt;
    sound.drive(s01, pk.input.gas > 0, pk.boostT > 0, !!pk.drift && pk.grounded, pk.heat, !!sf.offroad || pk.surf === 'water', !paused && w.phase !== 'countdown' || (!paused && w.phase === 'countdown'));
    sound.music(w.track.def.theme, paused ? 0.3 : 1);
    if (w.phase === 'finish') { finishT += dt; if (finishT > 3.4 && !resultsShown) { resultsShown = true; resT = time; ui.results(w); ui.show(['results']); } }
    let dbg = null;
    if (DEBUG) dbg = `fps ${fpsS.toFixed(0)}  calls ${lastCalls}  tris ${(lastTris / 1000).toFixed(0)}k\nv ${pk.speed.toFixed(1)}  s ${pk.s.toFixed(0)}  d ${pk.d.toFixed(1)}  ${pk.surf}  ${pk.grounded ? 'ground' : 'air'}\nheat ${pk.heat.toFixed(2)} t${pk.heatTier}  drift ${pk.drift}  boost ${pk.boostT.toFixed(1)}  lap ${pk.lap}  place ${pk.place}`;
    if (!resultsShown) { if (split) w.humans.forEach((h, i) => ui.hudHalf(i, h, w, vdt)); else ui.hud(pk, w, vdt, dbg); }
  } else { sound.drive(0, 0, 0, 0, 0, 0, false); sound.music('highway', 0.4); }
  renderPass.scene = raceScene; renderPass.camera = camera; bloom.enabled = true;
  if (split) {   // player 1 on the left half, player 2 on the right
    const W = innerWidth, Hh = innerHeight, vw = Math.floor(W / 2); renderer.setScissorTest(true);
    renderer.setViewport(0, 0, vw, Hh); renderer.setScissor(0, 0, vw, Hh); composer.render();
    trackScene.tick(time, 0, camera2); renderer.setViewport(W - vw, 0, vw, Hh); renderer.setScissor(W - vw, 0, vw, Hh); composer2.render();
    renderer.setScissorTest(false); renderer.setViewport(0, 0, W, Hh);
  } else composer.render();
  if (DEBUG && !race) { const d = document.getElementById('debug'); d.style.display = 'block'; d.textContent = `fps ${fpsS.toFixed(0)}  calls ${lastCalls}  tris ${(lastTris / 1000).toFixed(0)}k`; }
}

async function boot() {
  layout(); ui.loading(0.1, 'Loading karts and drivers');
  models = await loadModels(f => ui.loading(0.1 + f * 0.7));
  gview = new KartView(models, { build: sel.build, char: sel.char, outfit: sel.outfit }); garage.add(gview.root);
  gstand = new DriverStand(models); gstand.root.visible = false; garage.add(gstand.root);
  ui.loading(0.9, 'Building the track');
  await new Promise(r => setTimeout(r, 30));
  if (Q.has('track')) { sel.track = TRACKS.some(t => t.id === Q.get('track')) ? Q.get('track') : sel.track; startWorld(sel.track, false); ui.show(['hud']); }
  else if (Q.has('garage')) { mode = 'garage'; if (Q.get('garage') === 'driver') { showGarage('driver'); ui.renderDriver(); } else { showGarage('kart'); ui.renderKart(); } ui.show(['garage']); }
  else { startWorld(sel.track, true); ui.show(['title']); }
  ui.loading(1);
  window.__br = { get world() { return world; }, get mode() { return mode; }, renderer, sel, ui, net, get hs() { return hs; }, get gs() { return gs; }, start: (t, attract) => { sel.track = t; startWorld(t, !!attract); ui.show(attract ? ['title'] : ['hud']); }, views: () => views, cam, cam2, camera, camera2, gcam, raceScene, input, get gview() { return gview; }, get gstand() { return gstand; },
    // test hooks: run the sim for some seconds without waiting on the display, then draw one frame
    advance(sec) { const w = world; if (!w) return; if (hs || gs) { for (let i = 0, n = Math.round(sec / DT); i < n; i++) netStep(); netLast = performance.now(); frame(netLast); return; } const race = mode === 'race', focus = race ? w.player : w.karts[1]; for (let i = 0, n = Math.round(sec / DT); i < n; i++) simStep(w, race, input.poll(DT), focus); frame(performance.now()); },
    draw() { frame(performance.now()); } };
  requestAnimationFrame(loop);
}
boot().catch(e => { console.error(e); document.getElementById('loadtxt').textContent = 'Could not start: ' + e.message; });
