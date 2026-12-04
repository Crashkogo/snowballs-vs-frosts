// Конфетная стена: линия конфет пересекает всю арену; в стене есть проходы (зелёные коридоры на земле).
// Стены разных направлений запускаются последовательно (между ними ≥ P.between с), коридоры показаны заранее.
import { ARENA, BOSS_COMMON } from '../../config.js';
import { clamp, rand } from '../../util.js';
import { spawnCandy } from '../combat.js';
import { candyKindOf, makeAb } from './common.js';

// 0: слева направо, 1: справа налево, 2: сверху вниз, 3: снизу вверх
const VEL = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const START = [-20, ARENA + 20, -20, ARENA + 20];

/** Центры проходов: по одному в каждой из G равных долей линии (с ограниченным разбросом) — проходы всегда рядом. */
export function wallGaps(P) {
  const G = P.gaps;
  const cell = ARENA / G;
  const jit = Math.max(0, (cell - P.gapWidth) / 2) * 0.7;
  const out = [];
  for (let k = 0; k < G; k++) out.push({ c: (k + 0.5) * cell + rand(-jit, jit), w: P.gapWidth });
  return out;
}

export function buildWall(dirIdx, P) {
  const [dx, dy] = VEL[dirIdx];
  const horizontal = dirIdx < 2; // стена едет по X → сама она вертикальная линия
  const gaps = wallGaps(P);
  const pts = [];
  for (let s = 0; s <= ARENA + 1; s += P.spacing) {
    if (gaps.some((g) => Math.abs(s - g.c) < g.w / 2)) continue;
    pts.push(horizontal ? { x: START[dirIdx], y: s } : { x: s, y: START[dirIdx] });
  }
  return { dirIdx, vx: dx * P.speed, vy: dy * P.speed, pts, gaps, horizontal, speed: P.speed };
}

export const wall = {
  id: 'wall',
  hold: true,
  /** Выбор края запуска заранее: ближайший к боссу (со случайностью); босс подходит к этому краю. */
  anchor(w, e, P) {
    const d = [e.x, ARENA - e.x, e.y, ARENA - e.y];
    const order = [0, 1, 2, 3].sort((a, b) => d[a] - d[b]);
    const dirIdx = Math.random() < 0.3 ? order[1] : order[0];
    e.plan = { dirIdx };
    const inset = 170;
    if (dirIdx === 0) return { x: inset, y: clamp(e.y, 150, ARENA - 150) };
    if (dirIdx === 1) return { x: ARENA - inset, y: clamp(e.y, 150, ARENA - 150) };
    if (dirIdx === 2) return { x: clamp(e.x, 150, ARENA - 150), y: inset };
    return { x: clamp(e.x, 150, ARENA - 150), y: ARENA - inset };
  },
  start(w, e, P) {
    const first = e.plan && e.plan.dirIdx !== undefined ? e.plan.dirIdx : 0;
    e.plan = null;
    const walls = [];
    for (let j = 0; j < P.count; j++) {
      // следующая стена едет с перпендикулярного направления
      const idx = j === 0 ? first : (first < 2 ? 2 : 0) + ((Math.random() * 2) | 0);
      const wl = buildWall(idx, P);
      wl.launchAt = P.prep + j * P.between;
      wl.showFrom = j === 0 ? 0 : wl.launchAt - P.warn2;
      wl.launched = false;
      walls.push(wl);
    }
    const shots = [];
    for (const wl of walls) for (const p of wl.pts) shots.push({ x: p.x, y: p.y, vx: wl.vx, vy: wl.vy, at: wl.launchAt, show: wl.showFrom });
    const ab = makeAb('wall', P, { walls });
    ab.preview = { walls, shots };
    return ab;
  },
  tick(w, e, dt, ab) {
    const P = ab.P;
    const kind = (i) => candyKindOf(e, i);
    for (const wl of ab.walls) {
      if (wl.launched || ab.age < wl.launchAt) continue;
      wl.launched = true;
      wl.pts.forEach((p, i) => spawnCandy(w, p.x, p.y, Math.atan2(wl.vy, wl.vx), wl.speed * w.cfg.candyMul, e.dmg * P.dmgMul, kind(i), 1.1, 'wall'));
      w.stats.candies += wl.pts.length;
      w.shake = Math.max(w.shake, 3);
      w.events.push({ type: 'wallLaunch' });
    }
    void BOSS_COMMON;
    return ab.walls.every((x) => x.launched) && ab.t >= (ab.walls.length - 1) * P.between + 0.5;
  },
};
