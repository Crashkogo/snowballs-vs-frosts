// Способности на опасных зонах: снежный обвал (варианты) и преследующий снегопад.
// Каждая зона создаётся с собственным предупреждением (таймер заполнения), её положение фиксируется при появлении.
import { ARENA } from '../../config.js';
import { clamp, rand, shuffle, TAU } from '../../util.js';
import { spawnRectZone, spawnSnowHazard } from '../combat.js';
import { makeAb } from './common.js';

const sep = (r) => r * 2 + 40; // зазор между кругами ≥ 40 ИЕ (игрок 24 ИЕ) — между зонами всегда есть проход
const free = (pts, x, y, d) => pts.every((q) => Math.hypot(q.x - x, q.y - y) >= d);
const cl = (v, r) => clamp(v, r, ARENA - r);

function moveDir(w) {
  const p = w.player;
  let dx = p.vx;
  let dy = p.vy;
  if (Math.hypot(dx, dy) < 40) {
    dx = ARENA / 2 - p.x;
    dy = ARENA / 2 - p.y;
  }
  const l = Math.hypot(dx, dy) || 1;
  return { x: dx / l, y: dy / l };
}

const VARIANTS = {
  // случайные круги по арене + 1–2 рядом с игроком
  scatter(w, P) {
    const p = w.player;
    const r = P.radius;
    const pts = [];
    const near = Math.min(2, Math.max(1, Math.round(P.count / 4)));
    for (let i = 0; i < near; i++) {
      for (let t = 0; t < 16; t++) {
        const a = rand(0, TAU);
        const d = rand(0, 130);
        const x = cl(p.x + Math.cos(a) * d, r);
        const y = cl(p.y + Math.sin(a) * d, r);
        if (free(pts, x, y, sep(r))) { pts.push({ x, y, at: 0 }); break; }
      }
    }
    for (let g = 0; pts.length < P.count && g < 300; g++) {
      const x = rand(r + 10, ARENA - r - 10);
      const y = rand(r + 10, ARENA - r - 10);
      if (free(pts, x, y, sep(r))) pts.push({ x, y, at: 0 });
    }
    return pts;
  },
  // круг под игроком + кольцо кругов вокруг него: между ними остаётся безопасное «кольцо» шириной ≥ 40
  around(w, P) {
    const p = w.player;
    const r = P.radius;
    const cx = cl(p.x + rand(-25, 25), r);
    const cy = cl(p.y + rand(-25, 25), r);
    const pts = [{ x: cx, y: cy, at: 0 }];
    const n = Math.max(3, P.count - 1);
    const R = Math.max(r * 2.7, (sep(r) / (2 * Math.sin(Math.PI / n))) + 4);
    const off = rand(0, TAU);
    for (let k = 0; k < n; k++) {
      const a = off + (k * TAU) / n;
      const x = cl(cx + Math.cos(a) * R, r);
      const y = cl(cy + Math.sin(a) * R, r);
      if (free(pts, x, y, sep(r))) pts.push({ x, y, at: 0 });
    }
    return pts;
  },
  // круг под игроком + дуга кругов впереди по ходу его движения (закрывает привычное направление)
  block(w, P) {
    const p = w.player;
    const r = P.radius;
    const d = moveDir(w);
    const base = Math.atan2(d.y, d.x);
    const pts = [{ x: cl(p.x, r), y: cl(p.y, r), at: 0 }];
    const R = r * 3.2;
    const offs = [0, 0.7, -0.7, 1.4, -1.4];
    for (let k = 0; k < offs.length && pts.length < P.count; k++) {
      const x = cl(p.x + Math.cos(base + offs[k]) * R, r);
      const y = cl(p.y + Math.sin(base + offs[k]) * R, r);
      if (free(pts, x, y, sep(r))) pts.push({ x, y, at: 0 });
    }
    return pts;
  },
  // круги по очереди вдоль направления движения игрока
  line(w, P) {
    const p = w.player;
    const r = P.radius;
    const d = moveDir(w);
    const pts = [];
    for (let i = 0; i < P.count; i++) {
      const x = cl(p.x + d.x * (60 + i * (sep(r) + 10)), r);
      const y = cl(p.y + d.y * (60 + i * (sep(r) + 10)), r);
      if (free(pts, x, y, sep(r))) pts.push({ x, y, at: i * 0.28 });
    }
    return pts;
  },
  // крупные сектора арены (сетка 3×3): у каждого отмеченного сектора есть соседний свободный — выход близко
  sectors(w, P) {
    const cell = ARENA / 3;
    const ids = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    const chosen = new Set();
    for (const id of ids) {
      if (chosen.size >= P.cells) break;
      chosen.add(id);
      const ok = [...chosen].every((c) => {
        const cx = c % 3;
        const cy = (c / 3) | 0;
        return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
          const nx = cx + dx;
          const ny = cy + dy;
          return nx >= 0 && nx < 3 && ny >= 0 && ny < 3 && !chosen.has(ny * 3 + nx);
        });
      });
      if (!ok) chosen.delete(id);
    }
    return [...chosen].map((c) => ({ rect: [(c % 3) * cell + 6, ((c / 3) | 0) * cell + 6, cell - 12, cell - 12], at: 0 }));
  },
};

function hazardsLeft(w, ab) {
  for (const h of w.hazards) if (h.owner === ab.uid) return true;
  return false;
}

export const avalanche = {
  id: 'avalanche',
  hold: true,
  start(w, e, P) {
    return makeAb('avalanche', P, { items: null, next: 0 });
  },
  exec(w, e, ab) {
    // положение зон фиксируется в момент появления предупреждения
    ab.items = (VARIANTS[ab.P.variant] || VARIANTS.scatter)(w, ab.P);
    ab.items.sort((a, b) => a.at - b.at);
  },
  tick(w, e, dt, ab) {
    const P = ab.P;
    const dmg = e.dmg * P.dmgMul;
    while (ab.next < ab.items.length && ab.t >= ab.items[ab.next].at) {
      const it = ab.items[ab.next++];
      if (it.rect) spawnRectZone(w, it.rect[0], it.rect[1], it.rect[2], it.rect[3], P.delay, dmg, { owner: ab.uid, src: 'avalanche' });
      else spawnSnowHazard(w, it.x, it.y, P.radius, P.delay, dmg, { owner: ab.uid, src: 'avalanche' });
    }
    return ab.next >= ab.items.length && (!hazardsLeft(w, ab) || ab.t > P.delay + 5);
  },
};

export const snowfall = {
  id: 'snowfall',
  hold: true,
  start(w, e, P) {
    return makeAb('snowfall', P, { k: 0 });
  },
  tick(w, e, dt, ab) {
    const P = ab.P;
    const p = w.player;
    const r = P.radius;
    while (ab.k < P.count && ab.t >= ab.k * P.interval) {
      const k = ab.k++;
      // с ограниченным упреждением; каждый третий круг — «там, где игрок только что был»
      const lead = k % 3 === 2 ? -0.3 : P.lead;
      let x = cl(p.x + p.vx * lead, r);
      let y = cl(p.y + p.vy * lead, r);
      const others = w.hazards.filter((h) => h.owner === ab.uid);
      for (let t = 0; t < 6 && !free(others, x, y, r * 1.4); t++) {
        const a = rand(0, TAU);
        x = cl(p.x + Math.cos(a) * r * 1.6, r);
        y = cl(p.y + Math.sin(a) * r * 1.6, r);
      }
      if (free(others, x, y, r * 1.0)) spawnSnowHazard(w, x, y, r, P.delay, e.dmg * P.dmgMul, { owner: ab.uid, src: 'snowfall' });
    }
    return ab.k >= P.count && (!hazardsLeft(w, ab) || ab.t > P.count * P.interval + P.delay + 2);
  },
};
