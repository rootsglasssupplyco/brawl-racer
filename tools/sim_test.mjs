// Headless race test: node tools/sim_test.mjs [trackId] [seed]
import { TRACKS } from '../js/sim/tracks.js';
import { DT } from '../js/sim/config.js';
import { makeWorld, stepWorld } from '../js/sim/world.js';

const only = process.argv[2], seed = +(process.argv[3] || 7);
let fail = 0;
for (const def of TRACKS) {
  if (only && only !== 'all' && def.id !== only) continue;
  const w = makeWorld(def, { name: 'Auto', char: 'bomber', build: { bumper: 'foambrick', wheels: 'street', paint: 'teal' } }, { autoPlayer: true, seed });
  const counts = {}, laps = {}; let steps = 0, nan = false, maxSpd = 0, air = 0;
  while (steps < 60 * 400 && w.finishOrder.length < w.karts.length) {
    stepWorld(w, DT); steps++;
    for (const e of w.events) { counts[e.type] = (counts[e.type] || 0) + 1; if (e.type === 'lap' || e.type === 'finish') (laps[e.kart] ||= []).push(+w.karts[e.kart].lastLap.toFixed(1)); }
    w.events.length = 0;
    for (const k of w.karts) { if (!Number.isFinite(k.x + k.y + k.z + k.yaw + k.vx + k.vz)) nan = true; if (k.speed > maxSpd) maxSpd = k.speed; if (!k.grounded) air++; }
    if (nan) break;
  }
  const done = w.finishOrder.length;
  console.log(`\n== ${def.name}: length ${w.track.L.toFixed(0)} m, ${w.track.N} samples, sim ${(steps / 60).toFixed(0)} s, finished ${done}/${w.karts.length}, NaN ${nan}, top speed ${maxSpd.toFixed(1)}`);
  for (const id of w.finishOrder) { const k = w.karts[id]; console.log(`  ${String(k.name).padEnd(7)} ${k.finishTime.toFixed(1)} s  laps ${JSON.stringify(laps[id])}${k.isPlayer ? '  (auto player)' : ''}`); }
  for (const k of w.karts) if (!k.finished) console.log(`  DNF ${k.name} lap ${k.lap} s=${k.s.toFixed(0)} d=${k.d.toFixed(1)} speed ${k.speed.toFixed(1)}`);
  console.log('  events', JSON.stringify(counts));
  let cm = 0; for (let i = 0; i < w.track.N; i++) cm = Math.max(cm, Math.abs(w.track.curv[i])); console.log('  tightest radius', (1 / cm).toFixed(1), 'm');
  if (nan || done < w.karts.length) fail++;
}
console.log(fail ? `\nFAIL (${fail})` : '\nPASS'); process.exit(fail ? 1 : 0);
