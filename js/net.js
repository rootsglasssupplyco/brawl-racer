// Online rooms. Players connect browser to browser (WebRTC through PeerJS and its free public matchmaking server),
// so there is no game server. One player hosts a room and gets a four-letter code; up to three friends join with it.
// This file only moves messages and keeps the room list; the race sync itself is js/sim/netsync.js.
const PREFIX = 'brawlracer-1-', LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ', WHY = { busy: 'A race is running in that room. Try again when it ends.', full: 'That room is full.' };
const code4 = () => Array.from({ length: 4 }, () => LETTERS[Math.random() * LETTERS.length | 0]).join('');

export class Net {
  // cb: clean(profile), lobby(state), start(msg, me), input(i, n, c), left(i), snap(msg)
  constructor(cb) {
    this.cb = cb; this.tok = 0; this.clear();
    addEventListener('beforeunload', () => { try { if (this.peer) this.peer.destroy(); } catch { /* closing anyway */ } });
    setInterval(() => this.beat(), 2000);
  }
  clear() { this.role = null; this.peer = null; this.conn = null; this.conns = []; this.players = []; this.seen = []; this.code = ''; this.track = 'highway'; this.you = 0; this.racing = false; this.race = 0; this.status = 'idle'; this.error = ''; this.lv = 0; this.heard = 0; }
  get on() { return !!this.role; }
  state() { return { status: this.status, code: this.code, players: this.players, you: this.you, host: this.role === 'host', track: this.track, error: this.error, racing: this.racing }; }
  changed() { this.cb.lobby(this.state()); }
  leave(quiet) { this.tok++; try { if (this.peer) this.peer.destroy(); } catch { /* already gone */ } this.clear(); if (!quiet) this.changed(); }
  fail(msg) { this.leave(true); this.error = msg; this.changed(); }
  async lib() {
    if (window.Peer) return;
    await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/peerjs.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
    if (!window.Peer) throw new Error('no peer library');
  }
  async begin() {
    this.leave(true); const tok = this.tok; this.status = 'connecting'; this.changed();
    try { await this.lib(); } catch { if (tok === this.tok) this.fail('Online play does not work from this link. Use the public game link.'); return 0; }
    return tok === this.tok ? tok : 0;
  }

  // ---- host
  async host(profile, track) {
    const tok = await this.begin(); if (!tok) return; let tries = 0;
    const open = () => {
      const code = code4(), peer = new window.Peer(PREFIX + code); this.peer = peer;
      peer.on('open', () => { if (tok !== this.tok) return; this.role = 'host'; this.code = code; this.players = [profile]; this.conns = [null]; this.seen = [0]; this.track = track; this.status = 'room'; this.changed(); });
      peer.on('connection', c => { if (tok === this.tok) this.accept(c); });
      peer.on('disconnected', () => { if (tok === this.tok) try { peer.reconnect(); } catch { /* keep the links we have */ } });
      peer.on('error', e => {
        if (tok !== this.tok) return;
        if (e.type === 'unavailable-id' && tries++ < 5) { try { peer.destroy(); } catch { /* next code */ } open(); }
        else if (this.status === 'connecting') this.fail('Could not open a room. Check your internet and try again.');
      });
    };
    open();
  }
  accept(c) {
    c.on('data', m => {
      if (!m || typeof m !== 'object') return; const i = this.conns.indexOf(c);
      if (i > 0) this.seen[i] = Date.now();
      if (m.t === 'hello' && i < 0) {
        if (this.racing || this.players.length >= 4) { try { c.send({ t: 'no', why: this.racing ? 'busy' : 'full' }); } catch { /* gone */ } return; }
        this.players.push(this.cb.clean(m.p)); this.conns.push(c); this.seen.push(Date.now()); this.sendLobby(); this.changed();
      } else if (m.t === 'i' && i > 0 && this.racing && m.r === this.race) this.cb.input(i, m.n, m.c);
    });
    const bye = () => this.dropConn(c); c.on('close', bye); c.on('error', bye);
  }
  dropConn(c) {
    const i = this.conns.indexOf(c); if (i < 1) return; try { c.close(); } catch { /* gone */ }
    if (this.racing) { this.conns[i] = null; this.cb.left(i); }                 // their kart keeps racing, driven by the computer
    else { this.players.splice(i, 1); this.conns.splice(i, 1); this.seen.splice(i, 1); this.sendLobby(); }
    this.changed();
  }
  each(fn) { this.conns.forEach((c, i) => { if (c && c.open) try { c.send(fn(i)); } catch { /* dropped link */ } }); }
  sendLobby() { const v = ++this.lv; this.each(i => ({ t: 'lobby', v, r: this.race, players: this.players, track: this.track, you: i, code: this.code })); }
  setTrack(id) { if (this.role !== 'host' || this.racing) return; this.track = id; this.sendLobby(); this.changed(); }
  start(laps) {
    if (this.role !== 'host') return; this.race++; this.racing = true;
    const m = { t: 'start', r: this.race, track: this.track, laps, seed: (Math.random() * 1e9) | 0, players: this.players };
    this.each(i => ({ ...m, you: i })); this.cb.start(m, 0);
  }
  sendState(tick, acks, state) { this.each(i => ({ t: 's', r: this.race, k: tick, a: acks[i], s: state })); }
  toLobby() {   // after a race: back to the room, without the players who left
    if (this.role !== 'host') return; this.racing = false;
    for (let i = this.conns.length - 1; i > 0; i--) if (!this.conns[i]) { this.players.splice(i, 1); this.conns.splice(i, 1); this.seen.splice(i, 1); }
    this.sendLobby(); this.changed();
  }

  // ---- guest
  async join(code, profile) {
    const tok = await this.begin(); if (!tok) return;
    const peer = new window.Peer(); this.peer = peer;
    setTimeout(() => { if (tok === this.tok && this.status === 'connecting') this.fail('Could not reach that room. Check the code and try again.'); }, 15000);
    peer.on('open', () => {
      if (tok !== this.tok) return;
      const c = peer.connect(PREFIX + code, { reliable: false, serialization: 'json' }); this.conn = c;   // unordered, so one late message never holds up the rest
      c.on('open', () => { if (tok === this.tok) { this.heard = Date.now(); c.send({ t: 'hello', p: profile }); } });
      c.on('data', m => { if (tok === this.tok && m && typeof m === 'object') this.fromHost(m); });
      const bye = () => { if (tok === this.tok) this.fail('The host left the room.'); }; c.on('close', bye); c.on('error', bye);
    });
    peer.on('error', e => { if (tok === this.tok) this.fail(e.type === 'peer-unavailable' ? 'No room with that code.' : 'Could not connect. Check your internet and try again.'); });
  }
  fromHost(m) {
    this.heard = Date.now();
    if (m.t === 'no') this.fail(WHY[m.why] || 'Could not join that room.');
    else if (m.t === 'lobby') {
      if (!(m.v > this.lv) || m.r < this.race || !Array.isArray(m.players)) return;      // old news
      this.lv = m.v; this.role = 'guest'; this.status = 'room'; this.code = String(m.code || '').slice(0, 4); this.players = m.players.slice(0, 4).map(this.cb.clean);
      this.track = String(m.track || ''); this.you = m.you | 0; this.racing = false; this.changed();
    } else if (m.t === 'start' && m.r > this.race && Array.isArray(m.players)) { this.role = 'guest'; this.status = 'room'; this.race = m.r; this.racing = true; this.you = m.you | 0; this.cb.start(m, this.you); }
    else if (m.t === 's' && this.racing && m.r === this.race) this.cb.snap(m);
  }
  sendInput(n, c) { if (this.conn && this.conn.open) try { this.conn.send({ t: 'i', r: this.race, n, c }); } catch { /* dropped link */ } }

  // ---- keep-alive: notice a closed laptop or a lost connection within a few seconds
  beat() {
    const now = Date.now();
    if (this.role === 'host') { this.each(() => ({ t: 'p' })); this.conns.forEach((c, i) => { if (c && i > 0 && now - this.seen[i] > 9000) this.dropConn(c); }); }
    else if (this.role === 'guest') { if (this.conn && this.conn.open) try { this.conn.send({ t: 'p' }); } catch { /* dropped link */ } if (now - this.heard > 9000) this.fail('Lost the connection to the host.'); }
  }
}
