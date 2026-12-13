// All sound is synthesized with WebAudio: engine, tyres, hits, item jingles and a small music loop.
const KEYS = { highway: [57, 53, 48, 55], canal: [50, 46, 53, 48], snow: [52, 48, 55, 50] };   // chord roots (midi)
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

export class Sound {
  constructor() { this.ctx = null; this.muted = false; this.musicOn = true; this.step = 0; this.nextT = 0; this.theme = 'highway'; this.playing = false; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.8;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; this.master.connect(comp); comp.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);
    this.mus = c.createGain(); this.mus.gain.value = 0.32; this.mus.connect(this.master);
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = nb;
    // engine: two oscillators through a low-pass
    this.eng = c.createGain(); this.eng.gain.value = 0; this.engF = c.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 600; this.engF.connect(this.eng); this.eng.connect(this.sfx);
    this.o1 = c.createOscillator(); this.o1.type = 'sawtooth'; this.o2 = c.createOscillator(); this.o2.type = 'square'; const g2 = c.createGain(); g2.gain.value = 0.5;
    this.o1.connect(this.engF); this.o2.connect(g2); g2.connect(this.engF); this.o1.start(); this.o2.start();
    // tyre screech and wind
    const loop = (type, f, q) => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(this.sfx); s.start(); return { g, fl }; };
    this.screech = loop('bandpass', 1900, 5); this.wind = loop('lowpass', 700, 0.5);
  }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05); }
  setMusic(on) { this.musicOn = on; if (this.mus) this.mus.gain.setTargetAtTime(on ? 0.32 : 0, this.ctx.currentTime, 0.1); }

  // continuous sounds for the player's kart
  drive(s01, gas, boosting, drift, heat, offroad, active) {
    if (!this.ctx) return; const t = this.ctx.currentTime, gear = (s01 * 3.4) % 1, f = 52 + s01 * 95 + gear * 26 + (boosting ? 38 : 0);
    this.o1.frequency.setTargetAtTime(f, t, 0.04); this.o2.frequency.setTargetAtTime(f * 0.5, t, 0.04);
    this.engF.frequency.setTargetAtTime(380 + s01 * 1500 + (gas ? 500 : 0), t, 0.06);
    this.eng.gain.setTargetAtTime(active ? 0.05 + (gas ? 0.05 : 0) + (boosting ? 0.04 : 0) : 0, t, 0.08);
    this.screech.g.gain.setTargetAtTime(active && drift ? 0.035 + heat * 0.03 : 0, t, 0.05); this.screech.fl.frequency.setTargetAtTime(1500 + heat * 1400, t, 0.1);
    this.wind.g.gain.setTargetAtTime(active ? s01 * 0.07 + (offroad ? 0.06 : 0) : 0, t, 0.1); this.wind.fl.frequency.setTargetAtTime(400 + s01 * 1400, t, 0.1);
  }

  tone(type, f0, f1, dur, vol = 0.2, delay = 0, dest) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.sfx); o.start(t); o.stop(t + dur + 0.02);
  }
  hiss(type, f0, f1, dur, vol = 0.2, delay = 0, q = 1, dest) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + delay, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; fl.type = type; fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(dest || this.sfx); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  play(name, v = 1, p = 1) {
    if (!this.ctx || v <= 0.02) return;
    switch (name) {
      case 'count': this.tone('square', 440, 440, 0.14, 0.12 * v); break;
      case 'go': this.tone('square', 880, 880, 0.5, 0.14 * v); this.tone('sawtooth', 440, 440, 0.5, 0.07 * v); break;
      case 'boost': this.hiss('bandpass', 400, 3200, 0.55, 0.3 * v, 0, 1.2); this.tone('sawtooth', 110, 380, 0.45, 0.12 * v); break;
      case 'hop': this.tone('sine', 260, 520, 0.09, 0.12 * v); break;
      case 'trick': this.tone('triangle', 520, 1040, 0.16, 0.14 * v); this.tone('triangle', 780, 1560, 0.16, 0.1 * v, 0.07); break;
      case 'land': this.tone('sine', 130, 48, 0.14, 0.3 * v); this.hiss('lowpass', 900, 200, 0.1, 0.12 * v); break;
      case 'hit': this.hiss('lowpass', 2200, 300, 0.2, 0.42 * v); this.tone('sine', 110, 42, 0.2, 0.4 * v); break;
      case 'ramhit': this.hiss('lowpass', 3200, 200, 0.32, 0.55 * v); this.tone('sawtooth', 160, 36, 0.3, 0.3 * v); this.tone('sine', 90, 30, 0.35, 0.5 * v); break;
      case 'wall': this.hiss('lowpass', 1100, 200, 0.14, 0.3 * v); this.tone('sine', 85, 40, 0.12, 0.25 * v); break;
      case 'swipe': this.hiss('bandpass', 900, 2600, 0.14, 0.2 * v, 0, 2); break;
      case 'ram': this.tone('sawtooth', 90, 300, 0.3, 0.2 * v); this.hiss('bandpass', 600, 2400, 0.3, 0.25 * v, 0, 1.5); break;
      case 'tier': this.tone('triangle', 500 * p, 1000 * p, 0.12, 0.13 * v); this.tone('triangle', 750 * p, 1500 * p, 0.14, 0.1 * v, 0.06); break;
      case 'spin': for (let i = 0; i < 5; i++) this.tone('square', 700 - i * 90, 500 - i * 80, 0.09, 0.08 * v, i * 0.09); break;
      case 'itemGet': [660, 880, 1100, 1320].forEach((f, i) => this.tone('square', f, f, 0.07, 0.08 * v, i * 0.06)); break;
      case 'itemUse': this.hiss('bandpass', 1800, 500, 0.22, 0.2 * v, 0, 2); this.tone('triangle', 900, 300, 0.18, 0.1 * v); break;
      case 'cone': this.hiss('bandpass', 700, 300, 0.12, 0.3 * v, 0, 3); this.tone('square', 220, 110, 0.1, 0.1 * v); break;
      case 'splat': this.hiss('lowpass', 1500, 150, 0.3, 0.4 * v); this.tone('sine', 300, 60, 0.25, 0.2 * v); break;
      case 'pulse': this.tone('sawtooth', 1200, 80, 0.5, 0.18 * v); this.hiss('bandpass', 3000, 300, 0.5, 0.2 * v, 0, 3); break;
      case 'lap': [784, 1047].forEach((f, i) => this.tone('square', f, f, 0.14, 0.1 * v, i * 0.13)); break;
      case 'final': [784, 988, 1175, 1568].forEach((f, i) => this.tone('square', f, f, 0.12, 0.1 * v, i * 0.1)); break;
      case 'finish': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone('square', f, f, i === 5 ? 0.5 : 0.14, 0.11 * v, i * 0.14)); break;
      case 'pip': this.tone('square', 300, 150, 0.18, 0.12 * v); break;
      case 'ui': this.tone('sine', 620, 620, 0.04, 0.1 * v); break;
      case 'select': this.tone('sine', 520, 520, 0.06, 0.1 * v); this.tone('sine', 780, 780, 0.09, 0.1 * v, 0.06); break;
      case 'back': this.tone('sine', 520, 390, 0.08, 0.09 * v); break;
    }
  }

  // tiny step sequencer; call every frame
  music(theme, intensity = 1) {
    const c = this.ctx; if (!c || !this.musicOn) return;
    if (theme !== this.theme || !this.playing) { this.theme = theme; this.playing = true; this.step = 0; this.nextT = c.currentTime + 0.1; }
    const bpm = theme === 'snow' ? 118 : theme === 'canal' ? 126 : 132, sp = 60 / bpm / 4, roots = KEYS[theme] || KEYS.highway;
    while (this.nextT < c.currentTime + 0.12) {
      const s = this.step, bar = Math.floor(s / 16) % 4, st = s % 16, t = this.nextT - c.currentTime, root = roots[bar], minor = bar === 0 || (theme !== 'canal' && bar === 3) ? 3 : 4, M = this.mus;
      if (st % 4 === 0) { this.tone('sine', 150, 42, 0.16, 0.5, t, M); }
      if (st % 4 === 2) this.hiss('highpass', 7000, 9000, 0.04, 0.09, t, 1, M);
      if (st === 4 || st === 12) this.hiss('bandpass', 1800, 900, 0.12, 0.22 * intensity, t, 1, M);
      if ([0, 3, 6, 8, 11, 14].includes(st)) this.tone('sawtooth', hz(root - 12), hz(root - 12), sp * 1.6, 0.16, t, M);
      if (intensity > 0.5 && st % 2 === 0) { const arp = [0, minor, 7, 12, 7, minor, 12, 7][st / 2]; this.tone('square', hz(root + 12 + arp), hz(root + 12 + arp), sp * 0.9, 0.035, t, M); }
      if (st === 0) for (const iv of [0, minor, 7]) this.tone('triangle', hz(root + iv), hz(root + iv), sp * 14, 0.035, t, M);
      this.step++; this.nextT += sp;
    }
  }
  stopMusic() { this.playing = false; }
}
