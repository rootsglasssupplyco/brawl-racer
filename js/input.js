// Keyboard (physical key codes) and gamepads -> one command object per player per frame.
// One player: the whole keyboard and any gamepad. Two players: player 1 has WASD, player 2 has the arrow keys;
// with one gamepad it goes to player 2, with two the first goes to player 1.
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
    const all = new Set([ONE, P1, P2, SYS].flatMap(m => Object.values(m).flat()));
    addEventListener('keydown', e => { if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return; if (all.has(e.code)) { if (!e.repeat) { this.down.add(e.code); this.edges.add(e.code); } if (e.code !== 'Enter') e.preventDefault(); } });
    addEventListener('keyup', e => { this.down.delete(e.code); });
    addEventListener('blur', () => this.down.clear());
  }
  is(map, name) { return map[name].some(c => this.down.has(c)); }
  // true once per press
  took(name) { let hit = false; for (const c of SYS[name]) if (this.edges.delete(c)) hit = true; if (this.padEdge[name]) { this.padEdge[name] = false; hit = true; } return hit; }
  one(i, map, pad, dt) {
    const c = i ? this.cmd2 : this.cmd, target = (this.is(map, 'right') ? 1 : 0) - (this.is(map, 'left') ? 1 : 0);
    let gas = this.is(map, 'gas') ? 1 : 0, brake = this.is(map, 'brake') ? 1 : 0, drift = this.is(map, 'drift'), bump = this.is(map, 'bump'), item = this.is(map, 'item'), analog = null;
    if (pad) {
      const b = n => pad.buttons[n] ? pad.buttons[n].value : 0, ax = Math.abs(pad.axes[0]) > 0.14 ? pad.axes[0] : 0;
      if (ax || b(14) || b(15)) analog = ax || (b(15) - b(14));
      gas = Math.max(gas, b(7), b(0)); brake = Math.max(brake, b(6), b(1)); drift = drift || b(5) > 0.5; bump = bump || b(2) > 0.5; item = item || b(4) > 0.5 || b(3) > 0.5;
      const edge = (name, v) => { const key = name + pad.index; if (v && !this.padPrev[key]) this.padEdge[name] = true; this.padPrev[key] = v; };
      edge('pause', b(9) > 0.5); edge('ok', b(0) > 0.5); edge(i ? 'respawn2' : 'respawn', b(8) > 0.5);
    }
    if (analog !== null) this.st[i] = Math.sign(analog) * Math.pow(Math.abs(analog), 1.3);
    else { const s = this.st[i], rate = target === 0 ? 9 : (Math.sign(target) !== Math.sign(s) && s !== 0 ? 14 : 6.5), d = target - s; this.st[i] = s + Math.sign(d) * Math.min(Math.abs(d), rate * dt); }
    c.steer = this.st[i]; c.gas = gas; c.brake = brake; c.drift = drift; c.bump = bump; c.item = item;
    return c;
  }
  // returns player 1's command; player 2's is in this.cmd2 when this.two is set
  poll(dt) {
    const pads = []; for (const p of (navigator.getGamepads ? navigator.getGamepads() : [])) if (p && p.connected && p.buttons.length > 9) pads.push(p);
    this.padCount = pads.length;
    if (!this.two) return this.one(0, ONE, pads[0], dt);
    this.one(1, P2, pads.length > 1 ? pads[1] : pads[0], dt);
    return this.one(0, P1, pads.length > 1 ? pads[0] : null, dt);
  }
  clearEdges() { this.edges.clear(); }
}
