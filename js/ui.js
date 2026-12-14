// Menus and HUD in the Refero monochrome style (art/style/ui-style.md). Color comes from the 3D world.
import { CHARACTERS, OUTFITS, BUMPERS, WHEELS, PAINTS, BODIES, ITEMS } from './sim/config.js';
import { TRACKS } from './sim/tracks.js';

const P = {
  flag: '<path d="M5 21V4m0 1h12l-2.5 4 2.5 4H5"/>', right: '<path d="M5 12h14m-6-6 6 6-6 6"/>', left: '<path d="M19 12H5m6-6-6 6 6 6"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c1-4 4-5.5 7-5.5s6 1.5 7 5.5"/>',
  users: '<circle cx="9" cy="8.5" r="3"/><path d="M3 19.5c.8-3.4 3.2-4.8 6-4.8s5.200 1.4 6 4.800"/><path d="M15.500 5.800a3 3 0 0 1 0 5.400m2.300 3.900c1.700.700 2.800 2.100 3.200 4.400"/>',
  kart: '<path d="M3 15h18l-2-5H9l-2 3H3z"/><circle cx="7.5" cy="17" r="2"/><circle cx="16.5" cy="17" r="2"/>',
  map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zm0 0v14m6-12v14"/>',
  bumper: '<rect x="3" y="9" width="18" height="6" rx="3"/><path d="M8 9v6m8-6v6"/>', wheels: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/>',
  paint: '<path d="M12 3.5c3.2 4 5.5 6.9 5.5 10a5.5 5.5 0 0 1-11 0c0-3.1 2.3-6 5.5-10z"/>',
  sound: '<path d="M4 10v4h3l5 4V6L7 10H4z"/><path d="M16 9a4 4 0 0 1 0 6m2.5-9a8 8 0 0 1 0 12"/>', mute: '<path d="M4 10v4h3l5 4V6L7 10H4z"/><path d="m16 9.5 5 5m0-5-5 5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.8 3.9 5.8 3.9 9s-1.300 6.200-3.900 9c-2.600-2.800-3.900-5.800-3.900-9S9.400 5.800 12 3z"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 17h.01"/>',
  nitro: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.3 2-4.5.3 1.6 1 2.4 2 2.8-.3-2.8-.2-5.6 1-8.3z"/>',
  cones: '<path d="M10 4h4l4 14H6L10 4zM4 20h16M8.6 9h6.8M7.4 13.5h9.2"/>', pulse: '<circle cx="12" cy="12" r="2"/><path d="M7.5 7.5a6.4 6.4 0 0 0 0 9m9-9a6.4 6.4 0 0 1 0 9M4.5 4.5a10.6 10.6 0 0 0 0 15m15-15a10.6 10.6 0 0 1 0 15"/>',
  paintbomb: '<circle cx="12" cy="13.5" r="6"/><path d="M12 7.5V5l3-1.5M9.5 12.5a2.6 2.6 0 0 1 2-2"/>',
  none: '<rect x="5" y="5" width="14" height="14" rx="4" stroke-dasharray="3 3"/>', restart: '<path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5"/>',
  star: '<path d="m12 4 2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.7 9.6 9z"/>',
};
const ico = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n] || P.none}</svg>`;
const ITEM_ICON = { nitro: 'nitro', cones: 'cones', paint: 'paintbomb', pulse: 'pulse' };
const ord = n => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');
export const fmt = t => { if (t === undefined || t === null || t < 0) return '--:--.--'; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2); };
const el = (html) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const put = (e, v) => { if (e && e._v !== v) { e._v = v; e.textContent = v; } };
// what the Original outfit swatch shows for each driver, and the keys shown to each player in a two-player race
const ORIGINAL = { bomber: '#4f7d58', skater: '#7d7a48', masked: '#8dbb3c' };
const KEYS2 = [`<span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> drive</span><span><kbd>Space</kbd> drift</span><span><kbd>F</kbd> bump</span><span><kbd>E</kbd> item</span><span><kbd>R</kbd> reset</span>`,
  `<span><kbd>↑</kbd><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd> drive</span><span><kbd>Right Shift</kbd> drift</span><span><kbd>/</kbd> bump</span><span><kbd>.</kbd> item</span><span><kbd>Backspace</kbd> reset</span>`];
const KEYS1 = `<span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> drive</span><span><kbd>Space</kbd> hop, hold to drift</span><span><kbd>J</kbd> bump or ram</span><span><kbd>K</kbd> item</span><span><kbd>Esc</kbd> pause</span>`;
const PAD = `<span>Controller: <kbd>Stick</kbd> steer</span><span><kbd>RT</kbd> or <kbd>A</kbd> gas</span><span><kbd>LT</kbd> brake</span><span><kbd>RB</kbd> drift</span><span><kbd>X</kbd> bump</span><span><kbd>LB</kbd> item</span><span><kbd>Start</kbd> pause</span>`;
const HINTS = { pad: PAD, keys: KEYS1 };
const badge = r => `<span class="badge ${r}">${r === 'legendary' ? '★ ' : ''}${r[0].toUpperCase() + r.slice(1)}</span>`;

export class UI {
  constructor(sel, h) {
    this.sel = sel; this.h = h; this.root = document.getElementById('ui'); this.tab = 'bumper'; this.cur = []; this.muted = false; this.edit = 0; this.split = false; this.hx = [{}, {}]; this.online = null;
    this.root.append(
      el(`<div id="title" class="screen"><div class="topright"><button class="btn icon glass" data-a="mute" aria-label="Sound">${ico('sound')}</button></div>
        <div class="card glass"><span class="label">Demo build</span><h1>Brawl Racer</h1>
        <p>Kart racing where bumping is the point. Drift to build Heat, then spend it ramming whoever is in front of you.</p>
        <div class="row"><button class="btn primary grow" data-a="solo">${ico('flag')} Race</button><button class="btn icon" data-a="help" aria-label="How to play">${ico('help')}</button></div>
        <div class="row"><button class="btn grow" data-a="duo">${ico('users')} 2 players</button><button class="btn grow" data-a="online">${ico('globe')} Online</button></div>
        <p style="font-size:12px">3 tracks · 3 drivers · 10 outfit colours · 2 players on one screen · up to 4 online</p>
        <p style="font-size:12px" id="pad-title"></p></div></div>`),
      el(`<div id="online" class="screen"><div class="steps tabs" id="steps3"></div><div class="card panel" id="opanel"></div></div>`),
      el(`<div id="garage" class="screen"><div class="steps tabs" id="steps"></div><div class="card panel" id="gpanel"></div></div>`),
      el(`<div id="tracksel" class="screen center"><div class="steps tabs" id="steps2"></div><div class="card col" style="width:980px;max-width:100%;max-height:100%;overflow:auto;gap:16px">
        <div class="row between"><div><span class="label">Step 3 of 3</span><h2>Pick a track</h2></div><span class="label" id="tinfo"></span></div><div class="tracks" id="tracks"></div>
        <div class="row between" id="pad-two" style="display:none"><div><span class="label">Controls</span><div id="pad-who" style="font-weight:500"></div><p style="font-size:12px" id="pad-tip"></p></div><button class="btn" data-a="swap" id="pad-swap">Swap</button></div>
        <div class="row between"><button class="btn" data-a="go:kart">${ico('left')} Back</button><button class="btn primary" data-a="race">${ico('flag')} Start race</button></div></div></div>`),
      el(`<div id="hud" class="screen"><div id="streaks"></div><div id="splat"></div>
        <div class="hud-tl"><div class="card glass"><div class="place" id="h-place">1st</div></div><div class="card glass"><span class="label">Lap</span><div class="big" id="h-lap">1/3</div></div></div>
        <div class="hud-tr"><div class="card glass" style="text-align:right"><span class="label">Time</span><div class="big" id="h-time">0:00.00</div><span class="label" id="h-best"></span></div><div class="card glass" style="padding:6px"><canvas id="minimap" width="300" height="300"></canvas></div></div>
        <div class="hud-bl card glass"><div class="row between"><span class="label">Heat</span><span class="label" id="h-tier"></span></div><div class="heat"><i id="h-heat"></i></div>
          <div class="ticks"><span style="left:35%" id="t1">I</span><span style="left:70%" id="t2">II</span><span style="left:100%" id="t3">III</span></div>
          <div class="row between" style="margin-top:8px"><span class="label">Bumper</span><div class="pips" id="h-pips"><i></i><i></i><i></i></div></div></div>
        <div class="hud-br"><div class="card glass" style="text-align:right"><div class="big" id="h-speed">0</div><span class="label">km/h</span></div><div class="card glass item empty" id="h-item">${ico('none')}<span class="nm" id="h-itemn">Item</span></div></div>
        <div class="half" id="half0"><div class="hx tl card glass"><span class="label">Player 1</span><div class="place" id="x0-place">1st</div><span class="label" id="x0-lap">Lap 1/3</span></div>
          <div class="hx bl card glass"><div class="row between"><span class="label">Heat</span><span class="label" id="x0-tier"></span></div><div class="heat"><i id="x0-heat"></i></div>
            <div class="row between" style="margin-top:6px"><span class="label">Bumper</span><div class="pips" id="x0-pips"><i></i><i></i><i></i></div></div></div>
          <div class="hx br"><div class="card glass" style="text-align:right"><div class="big" id="x0-speed">0</div><span class="label">km/h</span></div><div class="card glass item empty" id="x0-item">${ico('none')}<span class="nm" id="x0-itemn">Item</span></div></div>
          <div class="hx toasts" id="x0-toast"></div><div class="hx wrongway" id="x0-wrong">Wrong way</div><div class="hx keysx" id="x0-keys"></div></div>
        <div class="half" id="half1"><div class="hx tl card glass"><span class="label">Player 2</span><div class="place" id="x1-place">1st</div><span class="label" id="x1-lap">Lap 1/3</span></div>
          <div class="hx bl card glass"><div class="row between"><span class="label">Heat</span><span class="label" id="x1-tier"></span></div><div class="heat"><i id="x1-heat"></i></div>
            <div class="row between" style="margin-top:6px"><span class="label">Bumper</span><div class="pips" id="x1-pips"><i></i><i></i><i></i></div></div></div>
          <div class="hx br"><div class="card glass" style="text-align:right"><div class="big" id="x1-speed">0</div><span class="label">km/h</span></div><div class="card glass item empty" id="x1-item">${ico('none')}<span class="nm" id="x1-itemn">Item</span></div></div>
          <div class="hx toasts" id="x1-toast"></div><div class="hx wrongway" id="x1-wrong">Wrong way</div><div class="hx keysx" id="x1-keys"></div></div>
        <div id="count"></div><div id="toast"></div><div id="wrong">Wrong way</div>
        <div id="hint">${KEYS1}</div>
        <div id="debug"></div></div>`),
      el(`<div id="pause" class="screen center dim"><div class="card col" style="width:340px"><h2 id="p-head">Paused</h2>
        <button class="btn primary wide" data-a="resume">Resume</button><button class="btn wide" data-a="restart" id="p-restart">${ico('restart')} Restart race</button>
        <button class="btn wide" data-a="music" id="musicbtn">Music: on</button><button class="btn wide" data-a="help">${ico('help')} How to play</button><button class="btn wide danger" data-a="quit">Quit to menu</button></div></div>`),
      el(`<div id="results" class="screen center"><div class="card glass col" style="width:440px;max-width:100%"><div><span class="label" id="r-track"></span><h2 id="r-head">Finished</h2></div><table id="r-table"></table>
        <div class="row" id="r-row"></div></div></div>`),
      el(`<div id="help" class="screen center dim"><div class="card col" style="width:520px;max-width:100%;max-height:100%;overflow:auto"><h2>How to play</h2>
        <div class="keys"><span><kbd>W</kbd> <kbd>↑</kbd></span><span>Gas</span><span><kbd>S</kbd> <kbd>↓</kbd></span><span>Brake, then reverse</span><span><kbd>A</kbd> <kbd>D</kbd> <kbd>←</kbd> <kbd>→</kbd></span><span>Steer</span>
        <span><kbd>Space</kbd></span><span>Hop. Keep holding while steering to drift. Press again in the air for a trick</span><span><kbd>J</kbd> <kbd>X</kbd></span><span>Side swipe. During a drift with Heat: Ram</span>
        <span><kbd>K</kbd> <kbd>C</kbd></span><span>Use item</span><span><kbd>R</kbd></span><span>Reset to the track</span><span><kbd>Esc</kbd> <kbd>M</kbd></span><span>Pause, mute</span></div>
        <p><b style="color:var(--ink)">Heat.</b> Drifting fills the Heat meter through three tiers. Let go of drift to cash it in as a boost, or press bump mid-drift to spend it on a Ram that shoves the kart ahead. A full meter spins them out.</p>
        <p><b style="color:var(--ink)">Bumpers.</b> Each Ram you take costs a bumper pip. At zero pips you get knocked twice as far. Pips come back every lap.</p>
        <p><b style="color:var(--ink)">Controller.</b> Plug it in and press any button. Stick or D-pad steers, <kbd>RT</kbd> or <kbd>A</kbd> gas, <kbd>LT</kbd> or <kbd>B</kbd> brake, <kbd>RB</kbd> drift, <kbd>X</kbd> bump, <kbd>LB</kbd> or <kbd>Y</kbd> item, <kbd>Start</kbd> pause, <kbd>Back</kbd> reset. In the menus the stick moves the highlight, <kbd>A</kbd> selects and <kbd>B</kbd> goes back. In a two-player race one controller is player 1 and the keyboard is player 2; two controllers get one player each.</p>
        <p><b style="color:var(--ink)">Two players.</b> Pick 2 players on the title screen and the race splits the screen in half. Player 1 drives with <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>, <kbd>Space</kbd> drift, <kbd>F</kbd> bump, <kbd>E</kbd> item. Player 2 drives with the arrow keys, <kbd>Right Shift</kbd> drift, <kbd>/</kbd> bump, <kbd>.</kbd> item. With one gamepad plugged in it belongs to player 2; with two, each player gets one.</p>
        <p><b style="color:var(--ink)">Online.</b> Pick Online on the title screen. One player hosts and shares the four-letter room code; up to three friends open the same page, pick Online and type it in. The host picks the track and starts. Everyone uses the one-player keys.</p>
        <button class="btn primary" data-a="closehelp">Got it</button></div></div>`),
    );
    this.root.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) this.act(b.dataset.a, b); });
    this.root.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'o-code') this.h.join(); else if (e.key === 'Enter' && e.target.id === 'o-name') e.target.blur(); });
    this.root.addEventListener('input', e => { if (e.target.id === 'o-code') e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); });
    this.$ = id => document.getElementById(id);
    this.mini = this.$('minimap'); this.mctx = this.mini.getContext('2d'); this.pipsEl = [...this.$('h-pips').children]; this.helpFrom = [];
  }

  act(a, b) {
    const h = this.h, [cmd, arg] = a.split(':');
    if (cmd === 'go') { h.sound('select'); h.nav(arg); }
    else if (cmd === 'pick') { const [kind, id] = arg.split('='); h.sound('ui'); h.pick(kind, id); }
    else if (cmd === 'tab') { this.tab = arg; h.sound('ui'); this.renderKart(); }
    else if (cmd === 'who') { h.sound('ui'); h.who(+arg); }
    else if (cmd === 'help') { this.helpFrom = this.cur.slice(); this.show([...this.cur.filter(s => s !== 'pause'), 'help']); h.sound('ui'); }
    else if (cmd === 'closehelp') { this.show(this.helpFrom); h.sound('back'); }
    else if (cmd === 'mute') { h.mute(); }
    else if (h[cmd]) { h.sound(cmd === 'quit' ? 'back' : 'select'); h[cmd](); }
  }
  setMuted(m) { this.muted = m; const b = this.root.querySelector('[data-a="mute"]'); if (b) b.innerHTML = ico(m ? 'mute' : 'sound'); }
  setMusic(on) { this.$('musicbtn').textContent = 'Music: ' + (on ? 'on' : 'off'); }
  show(list) { this.padClear(); this.cur = list; for (const s of this.root.querySelectorAll('.screen')) s.classList.toggle('on', list.includes(s.id)); }
  primary() { const on = [...this.root.querySelectorAll('.screen.on')].pop(); const b = on && [...on.querySelectorAll('.btn.primary')].pop(); if (b) b.click(); }
  loading(f, txt) { this.$('loadbar').style.width = Math.round(f * 100) + '%'; if (txt) this.$('loadtxt').textContent = txt; }

  steps(active) {
    const html = [['driver', 'user', 'Driver'], ['kart', 'kart', 'Kart'], this.sel.online ? ['online', 'globe', 'Online'] : ['track', 'map', 'Track']].map(([id, ic, n]) => `<button class="tab ${id === active ? 'sel' : ''}" data-a="go:${id}">${ico(ic)} ${n}</button>`).join('');
    this.$('steps').innerHTML = html; this.$('steps2').innerHTML = html; this.$('steps3').innerHTML = html;
  }
  // the driver and kart being edited: player 1's, or player 2's when their tab is picked
  prof() { return this.edit ? this.sel.p2 : this.sel; }
  whoTabs() { return this.sel.players === 2 ? `<div class="tabs">${[0, 1].map(i => `<button class="tab ${this.edit === i ? 'sel' : ''}" data-a="who:${i}">Player ${i + 1}</button>`).join('')}</div>` : ''; }
  renderDriver() {
    this.steps('driver'); const s = this.prof(), ch = CHARACTERS.find(c => c.id === s.char) || CHARACTERS[0], two = this.sel.players === 2;
    this.$('gpanel').innerHTML = `<div class="row between"><div><span class="label">Step 1 of 3</span><h2>Customize your driver</h2></div>${this.whoTabs()}</div>
      <div class="tiles three">${CHARACTERS.map(c => `<button class="tile person ${c.id === s.char ? 'sel' : ''}" data-a="pick:char=${c.id}"><img src="assets/ui/char_${c.id}.jpg" alt="${c.name}"><div class="txt"><div class="name">${c.name}</div><div class="sub">${c.crew}</div></div></button>`).join('')}</div>
      <div class="row between"><h3>Outfit colour</h3><span class="label">${ch.part}</span></div>
      <div class="swatches ten">${OUTFITS.map(o => `<button class="swatch ${o.id === (s.outfit || 'original') ? 'sel' : ''}" style="background:${o.h === undefined ? ORIGINAL[ch.id] : o.hex}" data-a="pick:outfit=${o.id}" aria-label="${o.name}" title="${o.name}"></button>`).join('')}</div>
      <p>${ch.blurb}. ${ch.real ? 'This is the 3D model made from the concept art.' : 'Still a stand-in model; the real one is not made yet.'} Drag the driver to turn them.${two ? ' Each player picks with their own tab.' : ''}</p>
      <div class="row between"><button class="btn" data-a="go:title">${ico('left')} Back</button><button class="btn primary" data-a="go:kart">Next: kart ${ico('right')}</button></div>`;
  }
  renderKart() {
    this.steps('kart'); const s = this.prof(), b = s.build, tab = this.tab;
    const bum = BUMPERS.find(x => x.id === b.bumper) || BUMPERS[0], wh = WHEELS.find(x => x.id === b.wheels) || WHEELS[0], body = BODIES[0];
    const tabs = [['bumper', 'Bumpers', BUMPERS.length], ['wheels', 'Wheels', WHEELS.length], ['paint', 'Paint', PAINTS.length]];
    let grid;
    if (tab === 'paint') grid = `<div class="swatches">${PAINTS.map(p => `<button class="swatch ${p.id === b.paint ? 'sel' : ''}" style="background:${p.hex}" data-a="pick:paint=${p.id}" aria-label="${p.name}" title="${p.name}"></button>`).join('')}</div>`;
    else { const list = tab === 'bumper' ? BUMPERS : WHEELS, cur = tab === 'bumper' ? b.bumper : b.wheels;
      grid = `<div class="tiles">${list.map(i => `<button class="tile ${i.id === cur ? 'sel' : ''}" data-a="pick:${tab}=${i.id}"><div class="name">${i.name}</div>${badge(i.rarity)}<div class="sub">${tab === 'bumper' ? `Bump ${i.bump} · Hold ${i.grip}` : `Grip ${i.grip} · Off-road ${i.offroad}`}</div></button>`).join('')}</div>`; }
    const stat = (n, v) => `<span class="label">${n}</span><div class="bar"><i style="width:${v * 20}%"></i></div><b>${v}</b>`;
    this.$('gpanel').innerHTML = `<div class="row between"><div><span class="label">Step 2 of 3</span><h2>Build your kart</h2></div>${this.whoTabs()}</div>
      <div class="tabs">${tabs.map(([id, n]) => `<button class="tab ${id === tab ? 'sel' : ''}" data-a="tab:${id}">${ico(id)} ${n}</button>`).join('')}</div>
      <div class="row between"><h3>${tabs.find(t => t[0] === tab)[1]}</h3><span class="label">${tabs.find(t => t[0] === tab)[2]} unlocked</span></div>${grid}
      <div class="card" style="border-radius:10px;padding:14px;box-shadow:none"><div class="stats">${stat('Speed', body.top)}${stat('Grip', wh.grip)}${stat('Off-road', wh.offroad)}${stat('Bump', bum.bump)}${stat('Hold', bum.grip)}</div></div>
      <div class="row between"><button class="btn" data-a="go:driver">${ico('left')} Back</button><button class="btn primary" data-a="go:${this.sel.online ? 'online' : 'track'}">Next: ${this.sel.online ? 'play online' : 'track'} ${ico('right')}</button></div>`;
  }
  renderTracks(lengths = {}) {
    this.steps('track'); const s = this.sel;
    this.$('tracks').innerHTML = TRACKS.map(t => `<button class="tile track ${t.id === s.track ? 'sel' : ''}" data-a="pick:track=${t.id}"><img src="assets/ui/track_${t.id}.jpg" alt=""><div class="txt"><div class="name">${t.name}</div><div class="sub">${t.blurb}</div><div class="sub">${lengths[t.id] ? Math.round(lengths[t.id]) + ' m · ' : ''}${t.laps} laps</div></div></button>`).join('');
    this.$('tinfo').textContent = this.sel.players === 2 ? '2 players · 4 rivals · split screen' : '6 karts';
    this.drawPads();
  }
  // ---- controllers: what is plugged in, who has it, and moving through the menus with one
  setPads(count, labels) { this.padCount = count; this.padLabels = labels; this.drawPads(); }
  drawPads() {
    const n = this.padCount || 0, l = this.padLabels || ['WASD keys', 'Arrow keys'];
    put(this.$('pad-title'), n ? `${n} controller${n > 1 ? 's' : ''} connected. Stick moves, A selects, B goes back.` : 'Controller: plug it in and press any button on it.');
    this.$('pad-two').style.display = this.sel.players === 2 ? '' : 'none';
    put(this.$('pad-who'), `Player 1: ${l[0]} · Player 2: ${l[1]}`); this.$('pad-swap').style.display = n ? '' : 'none';
    put(this.$('pad-tip'), n === 0 ? 'Using a controller? Plug it in and press any button on it.' : n === 1 ? 'A second controller? Press any button on it.' : '');
  }
  padItems() {
    const on = this.cur.filter(s => s !== 'hud'), over = on.includes('help') ? ['help'] : on.filter(s => s === 'pause' || s === 'results'), top = over.length ? over : on;
    return top.flatMap(id => [...this.$(id).querySelectorAll('[data-a]')]).filter(e => !e.disabled && e.offsetParent !== null);
  }
  padCur(items = this.padItems()) { if (!this.padA) return null; const same = items.filter(e => e.dataset.a === this.padA); return same[this.padN] || same[0] || null; }
  padSet(e, items) { for (const o of this.root.querySelectorAll('.padfocus')) if (o !== e) o.classList.remove('padfocus'); this.padA = e.dataset.a; this.padN = items.filter(o => o.dataset.a === this.padA).indexOf(e); e.classList.add('padfocus'); e.scrollIntoView({ block: 'nearest' }); }
  padMove(dx, dy) {
    const items = this.padItems(); if (!items.length) return; const cur = this.padCur(items);
    if (!cur) { this.padSet(items.filter(e => e.classList.contains('primary')).pop() || items[0], items); return; }
    const r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, box = cur.closest('.card, .steps');
    const pick = (list, cone) => { let best = null, bs = 1e9;
      for (const e of list) {
        if (e === cur) continue; const q = e.getBoundingClientRect(), ex = q.left + q.width / 2 - cx, ey = q.top + q.height / 2 - cy, along = dx ? ex * dx : ey * dy, across = Math.abs(dx ? ey : ex);
        const ahead = dx > 0 ? q.left >= r.right - 4 : dx < 0 ? q.right <= r.left + 4 : dy > 0 ? q.top >= r.bottom - 4 : q.bottom <= r.top + 4;     // fully past this one's edge
        if (!ahead || (cone && across > along * 3)) continue; const sc = along + across * 2.5; if (sc < bs) { bs = sc; best = e; }
      } return best; };
    const best = pick(items.filter(e => e.closest('.card, .steps') === box)) || pick(items, true);     // stay inside the same panel while it has somewhere to go; leave it only for something roughly straight ahead
    if (best) this.padSet(best, items);
  }
  padOk() { const e = this.padCur(); if (e) e.click(); else this.primary(); }
  padBack() { const items = this.padItems(), e = items.find(o => o.dataset.a === 'resume' || o.dataset.a === 'closehelp') || items.find(o => o.textContent.trim().startsWith('Back')); if (e) e.click(); }
  padSync() { if (!this.padA) return; const items = this.padItems(), e = this.padCur(items); if (e && !e.classList.contains('padfocus')) this.padSet(e, items); }
  padClear() { if (!this.padA) return; this.padA = null; for (const o of this.root.querySelectorAll('.padfocus')) o.classList.remove('padfocus'); }
  // ---- online room: before joining, a name box with Host and Join; in a room, the code, who is in, and the track
  renderOnline(st) {
    this.steps('online'); const s = this.sel, room = st.status === 'room', busy = st.status === 'connecting', me = st.players[st.you];
    this.$('steps3').style.display = room ? 'none' : '';
    const err = st.error ? `<p style="color:var(--red)">${esc(st.error)}</p>` : '';
    if (!room) { this.$('opanel').innerHTML = `<div><span class="label">Step 3 of 3</span><h2>Play online</h2></div>
      <p>One player hosts and shares the room code. Up to 4 players race; computer rivals fill the other karts.</p>
      <label class="label" for="o-name">Your name</label><input class="field" id="o-name" maxlength="12" autocomplete="off" spellcheck="false" placeholder="Racer" value="${esc(s.name || '')}">
      <button class="btn primary wide" data-a="host" ${busy ? 'disabled' : ''}>${ico('flag')} ${busy ? 'Connecting…' : 'Host a race'}</button>
      <div class="row"><input class="field code grow" id="o-code" maxlength="4" autocomplete="off" spellcheck="false" placeholder="Room code" aria-label="Room code"><button class="btn" data-a="join" ${busy ? 'disabled' : ''}>Join</button></div>
      ${err}<div class="row between"><button class="btn" data-a="go:kart">${ico('left')} Back</button></div>`; return; }
    const tr = TRACKS.find(t => t.id === st.track) || TRACKS[0];
    this.$('opanel').innerHTML = `<div class="row between"><div><span class="label">Room code</span><div class="roomcode">${esc(st.code)}</div></div><span class="label">${st.players.length} of 4 players</span></div>
      <p>Friends open this same page, pick Online and type the code.</p>
      <div class="plist">${st.players.map((p, i) => { const ch = CHARACTERS.find(c => c.id === p.char) || CHARACTERS[0];
        return `<div class="prow"><img src="assets/ui/char_${ch.id}.jpg" alt=""><div class="grow"><div class="name">${esc(p.name)}${i === st.you ? ' (you)' : ''}</div><div class="sub">${ch.name}</div></div>${i === 0 ? '<span class="badge rare">Host</span>' : ''}</div>`; }).join('')}</div>
      ${st.host ? `<div class="row between"><h3>Track</h3><span class="label">${tr.laps} laps</span></div><div class="tabs">${TRACKS.map(t => `<button class="tab ${t.id === st.track ? 'sel' : ''}" data-a="pick:track=${t.id}">${t.name}</button>`).join('')}</div>`
        : `<p><b style="color:var(--ink)">${tr.name}</b>, ${tr.laps} laps. Waiting for ${esc(st.players[0] ? st.players[0].name : 'the host')} to start.</p>`}
      ${err}<div class="row between"><button class="btn danger" data-a="leave">Leave room</button>${st.host ? `<button class="btn primary" data-a="startnet">${ico('flag')} Start race</button>` : ''}</div>`;
  }
  // role is 'host' or 'guest' during an online race, null otherwise
  setOnline(role) { this.online = role; put(this.$('p-head'), role ? 'Menu' : 'Paused'); this.$('p-restart').style.display = role === 'guest' ? 'none' : ''; }

  // ---- HUD
  setTrack(tr) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let k = 0; k < tr.N; k++) { x0 = Math.min(x0, -tr.px[k]); x1 = Math.max(x1, -tr.px[k]); z0 = Math.min(z0, -tr.pz[k]); z1 = Math.max(z1, -tr.pz[k]); }
    const S = 300, pad = 26, sc = Math.min((S - pad * 2) / (x1 - x0), (S - pad * 2) / (z1 - z0)), ox = (S - (x1 - x0) * sc) / 2, oz = (S - (z1 - z0) * sc) / 2;
    this.mp = (x, z) => [ox + (-x - x0) * sc, oz + (-z - z0) * sc];
    const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.lineJoin = 'round'; g.lineCap = 'round';
    const path = () => { g.beginPath(); for (let k = 0; k <= tr.N; k += 2) { const [x, y] = this.mp(tr.px[k % tr.N], tr.pz[k % tr.N]); k ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); };
    path(); g.strokeStyle = '#0a0a0a'; g.lineWidth = 13; g.stroke(); path(); g.strokeStyle = '#ffffff'; g.lineWidth = 9; g.stroke();
    const [sx, sy] = this.mp(tr.px[0], tr.pz[0]); g.fillStyle = '#0a0a0a'; g.fillRect(sx - 8, sy - 2.5, 16, 5);
    this.mbase = c; this.$('r-track').textContent = tr.name; const hint = this.padCount ? PAD : KEYS1; if (this.$('hint')._h !== hint) { this.$('hint')._h = hint; this.$('hint').innerHTML = hint; } this.$('hint').style.opacity = 1; this.hintT = 14;
  }
  hud(k, w, dt, dbg) {
    put(this.$('h-place'), ord(k.place)); put(this.$('h-lap'), Math.min(k.lap + 1, w.laps) + '/' + w.laps); put(this.$('h-time'), fmt(k.finished ? k.finishTime : w.raceTime));
    put(this.$('h-best'), k.bestLap ? 'Best ' + fmt(k.bestLap) : ''); put(this.$('h-speed'), String(Math.round(Math.abs(k.speed) * 3.6)));
    const hw = Math.round(k.heat * 100); if (this._hw !== hw) { this._hw = hw; this.$('h-heat').style.width = hw + '%'; }
    const tier = k.heatTier; if (this._tier !== tier) { this._tier = tier; for (let i = 1; i <= 3; i++) this.$('t' + i).classList.toggle('on', tier >= i); put(this.$('h-tier'), ['', 'Tier I', 'Tier II', 'Tier III · max'][tier]); }
    if (this._pips !== k.pips) { this._pips = k.pips; this.pipsEl.forEach((e, i) => e.classList.toggle('off', i >= k.pips)); }
    const it = k.item || ''; if (this._it !== it) { this._it = it; const e = this.$('h-item'); e.classList.toggle('empty', !it); e.querySelector('svg').outerHTML = ico(it ? ITEM_ICON[it] : 'none'); put(this.$('h-itemn'), it ? (ITEMS.find(x => x.id === it) || {}).name : 'Item'); if (it) { e.classList.remove('roll'); void e.offsetWidth; e.classList.add('roll'); } }
    this.$('wrong').classList.toggle('on', k.wrongT > 1.2);
    this.$('streaks').style.opacity = k.boostT > 0 ? 0.7 : 0; this.$('splat').style.opacity = k.splatT > 0 ? Math.min(0.85, k.splatT) : 0;
    if (this.hintT > 0 && w.phase !== 'countdown') { this.hintT -= dt; if (this.hintT <= 0) this.$('hint').style.opacity = 0; }
    // minimap
    const g = this.mctx; g.clearRect(0, 0, 300, 300); if (this.mbase) g.drawImage(this.mbase, 0, 0);
    for (const o of w.karts) if (o !== k) { const [x, y] = this.mp(o.x, o.z); g.fillStyle = (PAINTS.find(p => p.id === o.build.paint) || PAINTS[0]).hex; g.strokeStyle = '#0a0a0a'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); g.stroke(); }
    const [x, y] = this.mp(k.x, k.z); g.fillStyle = '#0a0a0a'; g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
    if (dbg) { const d = this.$('debug'); d.style.display = 'block'; d.textContent = dbg; }
  }
  // ---- two-player HUD: one small set per half of the screen
  setSplit(on, kinds = ['keys1', 'keys2']) {
    this.split = on; this.$('hud').classList.toggle('two', on); this.hx = [{}, {}];
    if (on) { for (const i of [0, 1]) { const e = this.$(`x${i}-keys`); e.innerHTML = HINTS[kinds[i]] || KEYS2[i]; e.style.opacity = 1; } this.keysT = 16; }
  }
  hudHalf(i, k, w, dt) {
    const c = this.hx[i], $ = n => this.$(`x${i}-${n}`), set = (n, v) => { if (c[n] !== v) { c[n] = v; return true; } return false; };
    put($('place'), k.finished ? ord(k.place) + ' · done' : ord(k.place)); put($('lap'), 'Lap ' + Math.min(k.lap + 1, w.laps) + '/' + w.laps); put($('speed'), String(Math.round(Math.abs(k.speed) * 3.6)));
    if (set('heat', Math.round(k.heat * 100))) $('heat').style.width = c.heat + '%';
    if (set('tier', k.heatTier)) put($('tier'), ['', 'Tier I', 'Tier II', 'Tier III · max'][k.heatTier]);
    if (set('pips', k.pips)) [...$('pips').children].forEach((e, j) => e.classList.toggle('off', j >= k.pips));
    const it = k.item || ''; if (set('item', it)) { const e = $('item'); e.classList.toggle('empty', !it); e.querySelector('svg').outerHTML = ico(it ? ITEM_ICON[it] : 'none'); put($('itemn'), it ? (ITEMS.find(x => x.id === it) || {}).name : 'Item'); if (it) { e.classList.remove('roll'); void e.offsetWidth; e.classList.add('roll'); } }
    $('wrong').classList.toggle('on', k.wrongT > 1.2);
    if (i === 0 && this.keysT > 0 && w.phase !== 'countdown') { this.keysT -= dt; if (this.keysT <= 0) for (const j of [0, 1]) this.$(`x${j}-keys`).style.opacity = 0; }
  }
  count(v) { const c = this.$('count'); c.textContent = v; c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); }
  toast(text, bad, who = 0) { const t = el(`<div class="toast ${bad ? 'bad' : ''}"></div>`); t.textContent = text; const box = this.$(this.split ? `x${who > 0 ? 1 : 0}-toast` : 'toast'); box.append(t); while (box.children.length > 3) box.firstChild.remove(); setTimeout(() => t.remove(), 1850); }
  results(w) {
    const p = w.player, hs = w.humans, list = w.karts.slice().sort((a, b) => a.place - b.place);
    if (this.online) {     // online: everyone sees their own result, and only the host can start the next race
      this.$('r-head').textContent = p.place === 1 ? 'You won' : 'You finished ' + ord(p.place);
      this.$('r-table').innerHTML = list.map(k => `<tr class="${k === p ? 'me' : ''}"><td>${ord(k.place)}</td><td>${k === p ? 'You' : esc(k.name)}</td><td>${k.finished ? fmt(k.finishTime) : 'Still racing'}</td></tr>`).join('') +
        `<tr><td></td><td>Your best lap</td><td>${p.bestLap ? fmt(p.bestLap) : '--:--.--'}</td></tr>`;
      this.$('r-row').innerHTML = this.online === 'host' ? `<button class="btn primary grow" data-a="restart">${ico('restart')} Race again</button><button class="btn" data-a="lobby">Room</button><button class="btn danger" data-a="quit">Leave</button>`
        : `<span class="label grow">Waiting for the host</span><button class="btn danger" data-a="quit">Leave</button>`;
      return;
    }
    const two = hs.length === 2;
    this.$('r-row').innerHTML = `<button class="btn primary grow" data-a="restart">${ico('restart')} Race again</button><button class="btn" data-a="go:track">Tracks</button><button class="btn" data-a="go:driver">Garage</button>`;
    const top = two ? (hs[0].place < hs[1].place ? hs[0] : hs[1]) : p;
    this.$('r-head').textContent = two ? (top.place === 1 ? `Player ${top.human + 1} won` : `Player ${top.human + 1} beat Player ${2 - top.human}`) : p.place === 1 ? 'You won' : 'You finished ' + ord(p.place);
    this.$('r-table').innerHTML = list.map(k => `<tr class="${k.isPlayer ? 'me' : ''}"><td>${ord(k.place)}</td><td>${k.isPlayer ? (two ? 'Player ' + (k.human + 1) : 'You') : k.name}</td><td>${k.finished ? fmt(k.finishTime) : 'Still racing'}</td></tr>`).join('') +
      hs.map(h => `<tr><td></td><td>${two ? 'Player ' + (h.human + 1) + ' best lap' : 'Your best lap'}</td><td>${h.bestLap ? fmt(h.bestLap) : '--:--.--'}</td></tr>`).join('');
  }
}
