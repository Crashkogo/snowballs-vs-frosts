// Звуковая система на Web Audio API: оригинальная праздничная мелодия + процедурные эффекты.
// Контекст создаётся только после первого действия пользователя (unlock).

const NOTE_IDX = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function freq(name) {
  const m = /^([A-G])(#?)(\d)$/.exec(name);
  const midi = (Number(m[3]) + 1) * 12 + NOTE_IDX[m[1]] + (m[2] ? 1 : 0);
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Оригинальная мелодия (до мажор), 8 тактов по 8 восьмых; '-' — пауза/выдержка
const BARS = [
  { root: 'C3', chord: ['E4', 'G4', 'C5'] },
  { root: 'A2', chord: ['C4', 'E4', 'A4'] },
  { root: 'F2', chord: ['A3', 'C4', 'F4'] },
  { root: 'G2', chord: ['B3', 'D4', 'G4'] },
  { root: 'C3', chord: ['E4', 'G4', 'C5'] },
  { root: 'E2', chord: ['G3', 'B3', 'E4'] },
  { root: 'F2', chord: ['A3', 'C4', 'F4'] },
  { root: 'G2', chord: ['B3', 'D4', 'G4'] },
];
const MELODY = [
  'E5 - G5 E5 C5 - D5 E5',
  'A4 - C5 E5 A5 - G5 E5',
  'F5 - A5 F5 C5 - D5 F5',
  'G5 - D5 B4 D5 - G4 -',
  'E5 G5 C6 - B5 G5 E5 -',
  'G5 - E5 B4 E5 G5 B5 -',
  'A5 - F5 C5 F5 A5 C6 -',
  'B5 - A5 G5 D5 - G5 -',
].map((s) => s.split(' '));

const MIN_GAP = { hit: 0.04, hitBoss: 0.05, throw: 0.1, step: 0.11, candyThrow: 0.12, spawn: 0.15, click: 0.05 };

export class AudioSystem {
  constructor(settings) {
    this.musicOn = settings.music !== false;
    this.sfxOn = settings.sfx !== false;
    this.ctx = null;
    this.unlocked = false;
    this.mode = 'calm';
    this.step = 0;
    this.nextT = 0;
    this.timer = 0;
    this.last = {};
    this.running = false;
    this.paused = false;
  }

  unlock() {
    if (this.unlocked) {
      if (!this.paused && this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0.9;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 6;
      this.master.connect(comp);
      comp.connect(ctx.destination);
      this.musicGain = ctx.createGain();
      this.musicGain.gain.value = this.musicOn ? 0.5 : 0;
      this.musicGain.connect(this.master);
      this.sfxGain = ctx.createGain();
      this.sfxGain.gain.value = this.sfxOn ? 0.8 : 0;
      this.sfxGain.connect(this.master);
      // буфер белого шума
      const len = ctx.sampleRate * 1.2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      this.unlocked = true;
      if (ctx.state === 'suspended') ctx.resume();
      this.startMusic();
    } catch (e) {
      this.unlocked = false;
    }
  }

  setMusic(on) {
    this.musicOn = on;
    if (this.musicGain) this.musicGain.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.08);
  }
  setSfx(on) {
    this.sfxOn = on;
    if (this.sfxGain) this.sfxGain.gain.setTargetAtTime(on ? 0.8 : 0, this.ctx.currentTime, 0.05);
  }
  /** 'calm' — обычный уровень, 'boss' — бодрее. */
  setMode(mode) {
    this.mode = mode;
  }

  suspend() {
    this.paused = true;
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend();
  }
  resume() {
    this.paused = false;
    if (this.ctx && this.ctx.state === 'suspended' && document.visibilityState === 'visible') this.ctx.resume();
  }

  destroy() {
    this.stopMusic();
    if (this.ctx) {
      try {
        this.ctx.close();
      } catch (e) {
        /* ignore */
      }
    }
    this.ctx = null;
    this.unlocked = false;
  }

  // ------------------------------ музыка ------------------------------
  startMusic() {
    if (!this.ctx || this.running) return;
    this.running = true;
    this.nextT = this.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 90);
  }
  stopMusic() {
    this.running = false;
    if (this.timer) window.clearInterval(this.timer);
    this.timer = 0;
  }

  schedule() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (this.nextT < ctx.currentTime - 0.2) this.nextT = ctx.currentTime + 0.05;
    const boss = this.mode === 'boss';
    const stepDur = 60 / (boss ? 124 : 104) / 2;
    while (this.nextT < ctx.currentTime + 0.3) {
      this.playStep(this.step, this.nextT, boss, stepDur);
      this.nextT += stepDur;
      this.step = (this.step + 1) % 128;
    }
  }

  playStep(step, t, boss, stepDur) {
    const pass = step >= 64 ? 1 : 0;
    const s64 = step % 64;
    const barIdx = Math.floor(s64 / 8);
    const slot = s64 % 8;
    const bar = BARS[barIdx];
    const tok = MELODY[barIdx][slot];
    if (tok !== '-') this.bell(freq(tok), t, stepDur * 2.6, pass ? 0.16 : 0.2);
    if (slot === 0 || slot === 4) {
      this.bass(freq(bar.root), t, stepDur * 3.4, 0.28);
      if (slot === 0) bar.chord.forEach((n, i) => this.bell(freq(n), t + i * 0.035, stepDur * 3, 0.07));
    }
    if (boss && slot % 2 === 0 && slot !== 0 && slot !== 4) this.bass(freq(bar.root), t, stepDur * 0.9, 0.18);
    if (pass && slot % 2 === 1) this.bell(freq(bar.chord[(slot >> 1) % 3]) * 2, t, stepDur * 1.8, 0.07);
    if (boss) {
      if (slot % 2 === 0) this.kick(t);
      if (slot % 2 === 1) this.noiseHit(t, 0.03, 0.06, 7000, 'highpass');
    } else if (slot % 4 === 2) {
      this.noiseHit(t, 0.025, 0.035, 8000, 'highpass'); // колокольчики саней
    }
  }

  bell(f, t, dur, vol) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.musicGain);
    const parts = [[1, 1], [2, 0.3], [3.01, 0.1]];
    for (const [m, a] of parts) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f * m;
      const og = ctx.createGain();
      og.gain.value = a;
      o.connect(og);
      og.connect(g);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }

  bass(f, t, dur, vol) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = f;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp);
    lp.connect(g);
    g.connect(this.musicGain);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  kick(t) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(130, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g);
    g.connect(this.musicGain);
    o.start(t);
    o.stop(t + 0.2);
  }

  noiseHit(t, dur, vol, f, type = 'bandpass', dest) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const fl = ctx.createBiquadFilter();
    fl.type = type;
    fl.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl);
    fl.connect(g);
    g.connect(dest || this.musicGain);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  // ------------------------------ эффекты -----------------------------
  tone(f, dur, o = {}) {
    const ctx = this.ctx;
    const t = ctx.currentTime + (o.delay || 0);
    const osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    const g = ctx.createGain();
    const vol = o.vol || 0.2;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + (o.attack || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    let out = g;
    if (o.lp) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = o.lp;
      g.connect(lp);
      out = lp;
    }
    out.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  noise(dur, o = {}) {
    const ctx = this.ctx;
    const t = ctx.currentTime + (o.delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const fl = ctx.createBiquadFilter();
    fl.type = o.type || 'bandpass';
    fl.frequency.setValueAtTime(o.f0 || 1500, t);
    if (o.f1) fl.frequency.exponentialRampToValueAtTime(o.f1, t + dur);
    fl.Q.value = o.q || 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.vol || 0.2, t + (o.attack || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl);
    fl.connect(g);
    g.connect(this.sfxGain);
    src.start(t, Math.random() * 0.4);
    src.stop(t + dur + 0.03);
  }

  play(name, arg) {
    if (!this.unlocked || !this.ctx || this.ctx.state !== 'running' || !this.sfxOn) return;
    const now = this.ctx.currentTime;
    const gap = MIN_GAP[name];
    if (gap) {
      if (this.last[name] && now - this.last[name] < gap) return;
      this.last[name] = now;
    }
    switch (name) {
      case 'throw':
        this.noise(0.13, { f0: 1400, f1: 500, vol: 0.2, q: 0.8 });
        this.tone(520, 0.08, { to: 300, vol: 0.05, type: 'triangle' });
        break;
      case 'candyThrow':
        this.tone(420, 0.1, { to: 760, vol: 0.09, type: 'triangle' });
        break;
      case 'hit':
        this.noise(0.1, { f0: 2200, f1: 700, vol: 0.28, type: 'lowpass' });
        this.tone(170, 0.09, { to: 80, vol: 0.18 });
        break;
      case 'hitBoss':
        this.noise(0.12, { f0: 1800, f1: 400, vol: 0.3, type: 'lowpass' });
        this.tone(120, 0.14, { to: 55, vol: 0.28 });
        break;
      case 'enemyDown':
        this.noise(0.4, { f0: 3000, f1: 400, vol: 0.2, type: 'lowpass' });
        this.tone(700, 0.35, { to: 180, vol: 0.12, type: 'triangle' });
        this.tone(900, 0.12, { vol: 0.07, delay: 0.05 });
        break;
      case 'step':
        this.noise(0.055, { f0: 2400 + Math.random() * 900, vol: 0.07, q: 1.2, attack: 0.004 });
        break;
      case 'hurt':
        this.tone(360, 0.28, { to: 150, vol: 0.28, type: 'triangle' });
        this.noise(0.12, { f0: 900, vol: 0.12, type: 'lowpass' });
        break;
      case 'heal':
      case 'pickup':
        [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.22, { vol: 0.13, delay: i * 0.07 }));
        break;
      case 'upgrade':
        [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.28, { vol: 0.12, delay: i * 0.06, type: 'triangle' }));
        this.noise(0.5, { f0: 6000, vol: 0.05, type: 'highpass', delay: 0.15 });
        break;
      case 'bossWarn':
        for (let i = 0; i < 3; i++) {
          this.tone(196, 0.32, { vol: 0.2, delay: i * 0.45, type: 'sawtooth', lp: 900 });
          this.tone(147, 0.32, { vol: 0.2, delay: i * 0.45 + 0.16, type: 'sawtooth', lp: 900 });
        }
        break;
      case 'bossLand':
        this.tone(95, 0.5, { to: 32, vol: 0.5 });
        this.noise(0.6, { f0: 900, f1: 120, vol: 0.4, type: 'lowpass' });
        break;
      case 'ring':
        this.tone(220, 0.4, { to: 660, vol: 0.18, type: 'triangle' });
        [1319, 1568, 1976].forEach((f, i) => this.tone(f, 0.25, { vol: 0.07, delay: 0.05 + i * 0.05 }));
        break;
      case 'attackWarn':
        this.tone(480, 0.12, { vol: 0.12, type: 'square', lp: 1200 });
        this.tone(480, 0.12, { vol: 0.12, type: 'square', lp: 1200, delay: 0.18 });
        break;
      case 'avalancheImpact':
        this.tone(80, 0.4, { to: 30, vol: 0.45 });
        this.noise(0.5, { f0: 1200, f1: 150, vol: 0.35, type: 'lowpass' });
        break;
      case 'dash':
        this.noise(0.55, { f0: 400, f1: 3200, vol: 0.3, q: 0.6 });
        this.tone(200, 0.5, { to: 90, vol: 0.2, type: 'sawtooth', lp: 700 });
        break;
      case 'wall':
        this.noise(0.5, { f0: 300, f1: 1800, vol: 0.28, q: 0.7 });
        this.tone(140, 0.45, { to: 260, vol: 0.2, type: 'sawtooth', lp: 800 });
        break;
      case 'snowfall':
        [880, 1175, 1568].forEach((f, i) => this.tone(f, 0.18, { vol: 0.09, delay: i * 0.09, type: 'triangle' }));
        break;
      case 'armor':
        this.tone(1568, 0.3, { to: 2093, vol: 0.12 });
        this.noise(0.25, { f0: 6000, vol: 0.08, type: 'highpass' });
        break;
      case 'armorBreak':
        this.noise(0.35, { f0: 5000, f1: 2000, vol: 0.3, type: 'highpass' });
        this.tone(880, 0.25, { to: 330, vol: 0.18, type: 'triangle' });
        break;
      case 'phase2':
        [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.3, { vol: 0.16, delay: i * 0.08, type: 'sawtooth', lp: 1600 }));
        break;
      case 'spawn':
        this.noise(0.5, { f0: 500, f1: 2400, vol: 0.1, q: 1.5, attack: 0.1 });
        break;
      case 'levelClear':
      case 'victory': {
        const seq = name === 'victory' ? [523, 659, 784, 1047, 784, 1047, 1319, 1568] : [523, 659, 784, 1047];
        seq.forEach((f, i) => {
          this.tone(f, 0.45, { vol: 0.17, delay: i * 0.12, type: 'triangle' });
          this.tone(f * 2, 0.3, { vol: 0.05, delay: i * 0.12 });
        });
        if (name === 'victory') [523, 659, 784].forEach((f) => this.tone(f, 1.4, { vol: 0.09, delay: 0.95, type: 'triangle' }));
        this.noise(0.9, { f0: 7000, vol: 0.05, type: 'highpass', delay: 0.3 });
        break;
      }
      case 'defeat':
        [392, 349, 330, 262].forEach((f, i) => this.tone(f, 0.4, { to: f * 0.94, vol: 0.18, delay: i * 0.22, type: 'triangle', lp: 1500 }));
        break;
      case 'click':
        this.tone(660, 0.06, { vol: 0.1, type: 'triangle' });
        break;
      default:
        break;
    }
    void arg;
  }
}
