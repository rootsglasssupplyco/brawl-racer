// Keyboard (physical key codes) and controllers -> one command object per player per frame.
// One player: the whole keyboard and the first controller.
// Two players: no controller -> WASD and arrow keys. One controller -> it is player 1 and the whole keyboard is player 2.
// Two controllers -> one each. The Swap button on the track screen flips who has what.
const ONE = {
  gas: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  drift: ['Space', 'ShiftLeft', 'ShiftRight'], bump: ['KeyJ', 'KeyX', 'KeyF'], item: ['KeyK', 'KeyC', 'KeyE'],
};
const P1 = { gas: ['KeyW'], brake: ['KeyS'], left: ['KeyA'], right: ['KeyD'], drift: ['Space', 'ShiftLeft'], bump: ['KeyF', 'KeyJ'], item: ['KeyE', 'KeyK'] };
const P2 = { gas: ['ArrowUp'], brake: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], drift: ['ShiftRight', 'ControlRight', 'Numpad0'], bump: ['Slash', 'Numpad1'], item: ['Period', 'Numpad2'] };
const SYS = { pause: ['Escape', 'KeyP'], respawn: ['KeyR'], respawn2: ['Backspace'], mute: ['KeyM'], ok: ['Enter'] };
const blank = () => ({ steer: 0, gas: 0, brake: 0, drift: false, bump: false, item: false });

export class Input {
  constructor() {
    this.down = new Set(); this.edges = new Set(); this.two = false; this.st = [0, 0]; this.cmd = blank(); this.cmd2 = blank(); this.padPrev = {}; this.padEdge = {}; this.padCount = 0;
    this.swap = false; this.padOf = [null, null]; this.nav = { dx: 0, dy: 0, back: false }; this.navPrev = {};
    const all = new Set([ONE, P1, P2, SYS].flatMap(m => Object.values(m).flat()));
    addEventListener('keydown', e => { if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return; if (all.has(e.code)) { if (!e.repeat) { this.down.add(e.code); this.edges.add(e.code); } if (e.code !== 'Enter') e.preventDefault(); } });
    addEventListener('keyup', e => { this.down.delete(e.code); });
    addEventListener('blur', () => this.down.clear());
  }
  // connected controllers. A browser only shows a controller after a button on it has been pressed.
  pads() { const out = []; let list = []; try { list = navigator.getGamepads ? navigator.getGamepads() : []; } catch { /* blocked inside some embedded pages */ } for (const p of list) if (p && p.connected && p.buttons.length > 9) out.push(p); return out; }
  // who drives with what in a two-player race
  assign(pads = this.pads()) {
    const s = this.swap;
    if (!pads.length) return [{ pad: null, map: P1, kind: 'keys1' }, { pad: null, map: P2, kind: 'keys2' }];
    if (pads.length === 1) { const a = { pad: pads[0], map: null, kind: 'pad', n: 1 }, b = { pad: null, map: ONE, kind: 'keys' }; return s ? [b, a] : [a, b]; }
    return [{ pad: pads[s ? 1 : 0], map: P1, kind: 'pad', n: s ? 2 : 1 }, { pad: pads[s ? 0 : 1], map: P2, kind: 'pad', n: s ? 1 : 2 }];
  }
  labels() { return this.assign().map(a => a.kind === 'pad' ? 'Controller ' + a.n : a.kind === 'keys' ? 'Keyboard' : a.kind === 'keys1' ? 'WASD keys' : 'Arrow keys'); }
  is(map, name) { return !!map && map[name].some(c => this.down.has(c)); }
  // true once per press
  took(name) { let hit = false; for (const c of SYS[name]) if (this.edges.delete(c)) hit = true; if (this.padEdge[name]) { this.padEdge[name] = false; hit = true; } return hit; }
  edge(name, key, v) { if (v && !this.padPrev[key]) this.padEdge[name] = true; this.padPrev[key] = v; }
  one(i, map, pad, dt) {
    const c = i ? this.cmd2 : this.cmd, target = (this.is(map, 'right') ? 1 : 0) - (this.is(map, 'left') ? 1 : 0);
    let gas = this.is(map, 'gas') ? 1 : 0, brake = this.is(map, 'brake') ? 1 : 0, drift = this.is(map, 'drift'), bump = this.is(map, 'bump'), item = this.is(map, 'item'), analog = null;
    if (pad) {
      const b = n => pad.buttons[n] ? pad.buttons[n].value : 0, ax = Math.abs(pad.axes[0]) > 0.14 ? pad.axes[0] : 0;
      if (ax || b(14) || b(15)) analog = ax || (b(15) - b(14));
      gas = Math.max(gas, b(7), b(0)); brake = Math.max(brake, b(6), b(1)); drift = drift || b(5) > 0.5; bump = bump || b(2) > 0.5; item = item || b(4) > 0.5 || b(3) > 0.5;
      this.edge(i ? 'respawn2' : 'respawn', 'r' + pad.index, b(8) > 0.5);
    }
    if (analog !== null) this.st[i] = Math.sign(analog) * Math.pow(Math.abs(analog), 1.3);
    else { const s = this.st[i], rate = target === 0 ? 9 : (Math.sign(target) !== Math.sign(s) && s !== 0 ? 14 : 6.5), d = target - s; this.st[i] = s + Math.sign(d) * Math.min(Math.abs(d), rate * dt); }
    c.steer = this.st[i]; c.gas = gas; c.brake = brake; c.drift = drift; c.bump = bump; c.item = item;
    return c;
  }
  // buttons every controller shares: Start pauses, A confirms, B goes back, stick or D-pad moves through a menu
  menu(pads) {
    const now = performance.now();
    for (const p of pads) {
      const b = n => !!(p.buttons[n] && p.buttons[n].value > 0.5), ax = p.axes[0] || 0, ay = p.axes[1] || 0;
      this.edge('pause', 'p' + p.index, b(9)); this.edge('ok', 'o' + p.index, b(0));
      const dx = b(15) || ax > 0.6 ? 1 : b(14) || ax < -0.6 ? -1 : 0, dy = dx ? 0 : b(13) || ay > 0.6 ? 1 : b(12) || ay < -0.6 ? -1 : 0;
      const key = dx + ',' + dy, st = this.navPrev[p.index] || (this.navPrev[p.index] = { key: '0,0', t: 0, back: false });
      if (key !== st.key) { st.key = key; st.t = now + 380; if (dx || dy) { this.nav.dx = dx; this.nav.dy = dy; } }
      else if ((dx || dy) && now > st.t) { st.t = now + 140; this.nav.dx = dx; this.nav.dy = dy; }      // held: repeat
      const back = b(1); if (back && !st.back) this.nav.back = true; st.back = back;
    }
  }
  // returns player 1's command; player 2's is in this.cmd2 when this.two is set
  poll(dt) {
    const pads = this.pads(); this.padCount = pads.length; this.menu(pads);
    if (!this.two) { this.padOf = [pads[0] || null, null]; return this.one(0, ONE, pads[0], dt); }
    const a = this.assign(pads); this.padOf = [a[0].pad, a[1].pad];
    if (pads.length === 1) {          // the keyboard player has the whole keyboard, so either reset key is theirs
      let hit = false; for (const c of ['KeyR', 'Backspace']) if (this.edges.delete(c)) hit = true;
      if (hit) this.padEdge[a[0].pad ? 'respawn2' : 'respawn'] = true;
    }
    this.one(1, a[1].map, a[1].pad, dt);
    return this.one(0, a[0].map, a[0].pad, dt);
  }
  // shake player i's controller, where the controller and browser can
  rumble(i, a) {
    const p = this.padOf[i], v = p && p.vibrationActuator; if (!v || !v.playEffect || a < 0.25) return;
    try { const r = v.playEffect('dual-rumble', { duration: 90 + a * 160, strongMagnitude: Math.min(1, a), weakMagnitude: Math.min(1, a * 0.7) }); if (r && r.catch) r.catch(() => {}); } catch { /* no rumble on this one */ }
  }
  clearEdges() { this.edges.clear(); }
}
