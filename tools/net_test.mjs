// Headless online-race test: node tools/net_test.mjs [delayTicks]
// Runs a host and a guest copy of one race with a fake network delay and checks that the guest's own kart, which it
// guesses ahead, lands where the host says it is, and that both end with the same result.
import { TRACKS } from '../js/sim/tracks.js';
import { makeWorld } from '../js/sim/world.js';
import { driveAI } from '../js/sim/ai.js';
import { HostSync, GuestSync, encodeCmd } from '../js/sim/netsync.js';

const LAG = +(process.argv[2] || 4), EVERY = 3, wire = m => JSON.parse(JSON.stringify(m));
const mk = () => makeWorld(TRACKS[0], null, { seed: 99, laps: 2, humans: [
  { name: 'Host', char: 'bomber', outfit: 'original', build: { bumper: 'doubletube', wheels: 'street', paint: 'teal' } },
  { name: 'Guest', char: 'masked', outfit: 'orange', build: { bumper: 'chunky', wheels: 'street', paint: 'orange' } }] });
const drive = (w, k) => { driveAI(k, w, 1 / 60); return encodeCmd(k.input, false); };   // stand-in for a person at the keys

let fail = 0;
for (const lag of [0, LAG, LAG * 3]) {
  const hw = mk(), gw = mk(), host = new HostSync(hw), guest = new GuestSync(gw, 1);
  const toHost = [], toGuest = [], mine = new Map(); let t = 0, sum = 0, max = 0, n = 0, bytes = 0, snaps = 0, corr = 0, corrMax = 0;
  while (t < 60 * 300 && hw.finishOrder.length < hw.karts.length) {
    t++;
    // guest: take any snapshot that has arrived, then step with its own controls
    while (toGuest.length && toGuest[0].at <= t) { const m = toGuest.shift().m, k = gw.humans[1], bx = k.x, bz = k.z; guest.apply(m.k, m.a, m.s); const e = Math.hypot(k.x - bx, k.z - bz); corr += e; corrMax = Math.max(corrMax, e); }
    const gc = drive(gw, gw.humans[1]), gn = guest.step(gc); gw.events.length = 0; mine.set(gn, [gw.humans[1].x, gw.humans[1].z]);
    toHost.push({ at: t + lag, m: wire({ n: gn, c: gc }) });
    // host: take the controls that have arrived, then step
    while (toHost.length && toHost[0].at <= t) { const m = toHost.shift().m; host.push(1, m.n, m.c); }
    host.step(drive(hw, hw.humans[0])); hw.events.length = 0;
    const p = mine.get(host.ack[1]); if (p) { const e = Math.hypot(hw.humans[1].x - p[0], hw.humans[1].z - p[1]); sum += e; max = Math.max(max, e); n++; mine.delete(host.ack[1]); }
    if (host.tick % EVERY === 0) { const m = { k: host.tick, a: host.ack[1], s: host.snapshot() }; bytes += JSON.stringify(m).length; snaps++; toGuest.push({ at: t + lag, m: wire(m) }); }
    for (const k of [...hw.karts, ...gw.karts]) if (!Number.isFinite(k.x + k.z + k.yaw + k.vx + k.vz)) { console.log('NaN at tick', t); fail++; t = 1e9; break; }
  }
  // let the last snapshots land, then compare
  for (const q of toGuest) guest.apply(q.m.k, q.m.a, q.m.s);
  const same = JSON.stringify(hw.finishOrder) === JSON.stringify(gw.finishOrder), done = hw.finishOrder.length === hw.karts.length;
  console.log(`delay ${String(Math.round(lag * 1000 / 60)).padStart(3)} ms each way: race ${(t / 60).toFixed(0)} s, finished ${hw.finishOrder.length}/${hw.karts.length}, same result ${same}` +
    `, guess vs host: mean ${(sum / n).toFixed(3)} m, worst ${max.toFixed(2)} m; snap corrections mean ${(corr / snaps).toFixed(3)} m, worst ${corrMax.toFixed(2)} m; ${(bytes / snaps / 1024).toFixed(1)} KB a snapshot, ${(bytes / (t / 60) / 1024).toFixed(0)} KB/s`);
  if (!same || !done || sum / n > 0.5) fail++;
}
console.log(fail ? 'FAIL' : 'PASS'); process.exit(fail ? 1 : 0);
