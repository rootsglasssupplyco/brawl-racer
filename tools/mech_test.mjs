// Player mechanics check with no rivals: drift -> Heat tiers -> boost, Ram, ramp trick, items, wall, respawn.
import { TRACKS } from '../js/sim/tracks.js'; import { makeWorld, stepWorld } from '../js/sim/world.js'; import { DT } from '../js/sim/config.js';
const w = makeWorld(TRACKS[0], { name: 'P', char: 'bomber', build: { bumper: 'doubletube', wheels: 'street', paint: 'teal' } }, { rivals: 0, seed: 5 });
const p = w.player, log = [], ev = {};
const run = (sec, inp) => { for (let i = 0; i < Math.round(sec / DT); i++) { Object.assign(p.input, { steer: 0, gas: 1, brake: 0, drift: false, bump: false, item: false }, typeof inp === 'function' ? inp(i * DT) : inp); stepWorld(w, DT); for (const e of w.events) { ev[e.type] = (ev[e.type] || 0) + 1; if (['heatTier', 'boost', 'ram', 'trick', 'wobble', 'land', 'wall', 'driftStart', 'driftEnd'].includes(e.type)) log.push(`${w.raceTime.toFixed(2)} ${e.type} ${e.tier || e.kind || ''}`); } w.events.length = 0; } };
const st = l => console.log(l.padEnd(26), `v=${p.speed.toFixed(1)} s=${p.s.toFixed(0)} d=${p.d.toFixed(1)} drift=${p.drift} heat=${p.heat.toFixed(2)} tier=${p.heatTier} boost=${p.boostT.toFixed(2)} y=${p.y.toFixed(2)} gnd=${p.grounded}`);
// AI-free steering helper: follow the centre line with a simple P controller
const follow = (extra = {}) => () => { const tr = w.track, i = (p.idx + 8) % tr.N, tx = tr.px[i], tz = tr.pz[i]; let a = Math.atan2(tx - p.x, tz - p.z) - p.yaw; while (a > Math.PI) a -= 6.283; while (a < -Math.PI) a += 6.283; return { steer: Math.max(-1, Math.min(1, -a * 2.5)), ...extra }; };
run(3.3, { gas: 0 }); run(6.4, follow()); st('at first bend');
run(0.35, { steer: -1, drift: true }); st('hop + left');
console.log('bend radius', (1 / w.track.curv[p.idx]).toFixed(0)); run(2.6, () => { const f = follow()(); return { steer: f.steer, drift: true }; }); st('drift 2.6 s');
run(0.1, { steer: 0 }); st('released -> boost'); run(1.0, follow()); st('+1 s');
run(4, follow()); run(0.35, { steer: -1, drift: true }); run(1.3, () => ({ steer: follow()().steer, drift: true })); st('second drift'); run(0.05, { steer: -0.4, drift: true, bump: true }); st('ram pressed'); run(0.5, follow()); st('after ram');
// drive to the ramp (at 0.535 of the lap) and trick
while (p.s < 0.53 * w.track.L || p.s > 0.6 * w.track.L) run(0.1, follow()); st('before ramp');
let tr = 0; while (p.grounded && tr++ < 200) run(DT, follow()); st('airborne'); run(0.12, follow()); run(0.05, follow({ drift: true })); st('trick pressed'); while (!p.grounded) run(DT, follow()); st('landed');
run(40, follow()); st('40 s later'); console.log('lap', p.lap, 'lastLap', p.lastLap.toFixed(2), 'events', JSON.stringify(ev)); console.log(log.join(' | '));
