// Пулы частиц, всплывающих чисел и следов. Размер всех пулов фиксирован —
// бесконечного накопления быть не может.
import { LIMITS } from './config.js';
import { rand, TAU } from './util.js';

// виды частиц
export const PK = { PUFF: 0, SPARK: 1, CONFETTI: 2, RING: 3, HEART: 4, DOT: 5 };

const CONFETTI_COLORS = ['#ff4d6d', '#ffd23f', '#3ddc97', '#4cc9f0', '#b388ff', '#ff9f43', '#ffffff'];

export class Particles {
  constructor(max = LIMITS.maxParticles) {
    this.max = max;
    this.list = [];
    for (let i = 0; i < max; i++) {
      this.list.push({ on: false, kind: 0, x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 0, life: 0, max: 1, size: 3, size2: 3, color: '#fff', rot: 0, vr: 0, a: 1 });
    }
    this.cur = 0;
    this.floaters = [];
    for (let i = 0; i < LIMITS.maxFloaters; i++) {
      this.floaters.push({ on: false, x: 0, y: 0, vy: 0, text: '', color: '#fff', size: 18, life: 0, max: 1 });
    }
    this.fcur = 0;
  }

  clear() {
    for (const p of this.list) p.on = false;
    for (const f of this.floaters) f.on = false;
  }

  spawn(o) {
    let q = null;
    for (let i = 0; i < this.max; i++) {
      const c = this.list[(this.cur + i) % this.max];
      if (!c.on) {
        q = c;
        this.cur = (this.cur + i + 1) % this.max;
        break;
      }
    }
    if (!q) {
      q = this.list[this.cur]; // пул полон — перезаписываем самую старую
      this.cur = (this.cur + 1) % this.max;
    }
    q.on = true;
    q.kind = o.kind || 0;
    q.x = o.x;
    q.y = o.y;
    q.vx = o.vx || 0;
    q.vy = o.vy || 0;
    q.g = o.g || 0;
    q.drag = o.drag === undefined ? 2 : o.drag;
    q.life = q.max = o.life || 0.5;
    q.size = o.size || 4;
    q.size2 = o.size2 === undefined ? q.size : o.size2;
    q.color = o.color || '#fff';
    q.rot = o.rot || 0;
    q.vr = o.vr || 0;
    q.a = o.a === undefined ? 1 : o.a;
    return q;
  }

  /** Облачко снега. */
  puff(x, y, n = 8, o = {}) {
    const spread = o.spread || 60;
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const s = rand(0.3, 1) * spread;
      this.spawn({
        kind: PK.PUFF, x: x + Math.cos(a) * 4, y: y + Math.sin(a) * 3,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7 - (o.up || 18),
        life: rand(0.35, 0.7) * (o.life || 1), size: (o.size || 6) * rand(0.7, 1.2), size2: (o.size || 6) * rand(1.4, 2),
        color: o.color || '#ffffff', drag: 3.2, a: o.a === undefined ? 0.9 : o.a,
      });
    }
  }

  sparkles(x, y, n = 6, colors = ['#fff'], spread = 70) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const s = rand(0.35, 1) * spread;
      this.spawn({
        kind: PK.SPARK, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20,
        life: rand(0.4, 0.8), size: rand(3, 6), size2: 0.5, color: colors[(Math.random() * colors.length) | 0],
        drag: 2.5, rot: rand(0, TAU), vr: rand(-4, 4),
      });
    }
  }

  confetti(x, y, n = 30, spread = 220, up = 260) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const s = rand(0.2, 1) * spread;
      this.spawn({
        kind: PK.CONFETTI, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - up * rand(0.3, 1),
        g: 260, life: rand(1.6, 2.8), size: rand(4, 7), color: CONFETTI_COLORS[(Math.random() * CONFETTI_COLORS.length) | 0],
        drag: 1.2, rot: rand(0, TAU), vr: rand(-9, 9),
      });
    }
  }

  ring(x, y, r, color = '#fff', life = 0.45) {
    this.spawn({ kind: PK.RING, x, y, life, size: 4, size2: r, color, drag: 0, a: 0.8 });
  }

  hearts(x, y, n = 5) {
    for (let i = 0; i < n; i++) {
      this.spawn({ kind: PK.HEART, x: x + rand(-12, 12), y, vx: rand(-20, 20), vy: -rand(40, 80), life: rand(0.7, 1.1), size: rand(5, 8), size2: 2, color: '#ff4d6d', drag: 1 });
    }
  }

  floater(x, y, text, color = '#fff', size = 18, life = 0.9) {
    const f = this.floaters[this.fcur];
    this.fcur = (this.fcur + 1) % this.floaters.length;
    f.on = true;
    f.x = x + rand(-6, 6);
    f.y = y;
    f.vy = -52;
    f.text = text;
    f.color = color;
    f.size = size;
    f.life = f.max = life;
  }

  update(dt) {
    for (let i = 0; i < this.max; i++) {
      const p = this.list[i];
      if (!p.on) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.on = false;
        continue;
      }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vy = p.vy * k + p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
    for (const f of this.floaters) {
      if (!f.on) continue;
      f.life -= dt;
      if (f.life <= 0) f.on = false;
      else {
        f.y += f.vy * dt;
        f.vy *= Math.exp(-2.2 * dt);
      }
    }
  }
}

/** Кольцевой буфер следов обуви. */
export class Footprints {
  constructor(max = LIMITS.maxFootprints) {
    this.max = max;
    this.items = [];
    for (let i = 0; i < max; i++) this.items.push({ on: false, x: 0, y: 0, ang: 0, age: 0 });
    this.cur = 0;
  }
  add(x, y, ang) {
    const f = this.items[this.cur];
    this.cur = (this.cur + 1) % this.max;
    f.on = true;
    f.x = x;
    f.y = y;
    f.ang = ang;
    f.age = 0;
  }
  clear() {
    for (const f of this.items) f.on = false;
  }
  update(dt, life) {
    for (const f of this.items) {
      if (!f.on) continue;
      f.age += dt;
      if (f.age >= life) f.on = false;
    }
  }
}
