// Общая инфраструктура способностей боссов.
//   Каждая способность — объект { id, hold, anchor?, start, prepTick?, exec?, tick, finish? }:
//     start(w,e,P)  → создаёт состояние ab (makeAb): подготовка (prep) начинается сразу, узор ФИКСИРУЕТСЯ здесь;
//     exec(w,e,ab)  → однократно в начале исполнения;
//     tick(w,e,dt,ab) → покадровое исполнение, true — исполнение завершено;
//     finish(w,e,ab)  → однократно при переходе к восстановлению (rec).
//   Жизненный цикл (runAb): prep → exec → rec → done. Предупреждение рисуется по ab.preview/ab.lane/опасным зонам.
import { ABILITY, BOSS_COMMON, CANDY, ENEMY_TYPES } from '../../config.js';
import { TAU } from '../../util.js';

const CANDY_KEYS = Object.keys(CANDY);
let uid = 0;

export const params = (id, entry) => Object.assign({}, ABILITY[id], entry);

export function candyKindOf(e, i = 0) {
  return e.type === 'grand' ? CANDY_KEYS[i % CANDY_KEYS.length] : ENEMY_TYPES[e.type].candy;
}

export function makeAb(id, P, extra) {
  return Object.assign(
    { id, kind: id, uid: ++uid, P, t: 0, age: 0, stage: 'prep', prep: P.prep, rec: P.rec, label: P.label, armor: !!P.armor, done: false, preview: null, lane: null },
    extra,
  );
}

export function runAb(w, e, dt, ab, mod) {
  ab.t += dt;
  ab.age += dt;
  if (ab.stage === 'prep') {
    if (mod.prepTick) mod.prepTick(w, e, dt, ab);
    if (ab.t >= ab.prep) {
      ab.stage = 'exec';
      ab.t = 0;
      if (mod.exec) mod.exec(w, e, ab);
    }
  } else if (ab.stage === 'exec') {
    if (mod.tick(w, e, dt, ab)) {
      ab.stage = 'rec';
      ab.t = 0;
      if (mod.finish) mod.finish(w, e, ab);
    }
  } else if (ab.t >= ab.rec) {
    ab.done = true;
  }
}

/** Длина полосы от точки вдоль направления до границы арены (босс не вылетает за арену). */
export function rayLen(arena, x, y, dx, dy, r, maxLen) {
  let t = maxLen;
  const lo = r;
  const hi = arena - r;
  if (dx > 1e-6) t = Math.min(t, (hi - x) / dx);
  else if (dx < -1e-6) t = Math.min(t, (lo - x) / dx);
  if (dy > 1e-6) t = Math.min(t, (hi - y) / dy);
  else if (dy < -1e-6) t = Math.min(t, (lo - y) / dy);
  return Math.max(0, t);
}

/**
 * Одна волна кольца: slots направлений с шагом TAU/slots; gaps групп по gapSlots пропущенных направлений.
 * Ширина прохода (между крайними лучами) = (gapSlots+1)·шаг. Возвращает { rays, gaps:[{c,half}] }.
 */
export function ringWave(P, off, j) {
  const S = P.slots;
  const d = TAU / S;
  const shift = (P.waveShift || 0) * d * (j % 2);
  const gs = P.gaps ? Math.round(j * (P.gapShift || 0)) : 0;
  const skip = new Set();
  const gaps = [];
  for (let k = 0; k < (P.gaps || 0); k++) {
    const start = Math.round((k * S) / P.gaps) + gs;
    for (let s = 0; s < P.gapSlots; s++) skip.add((((start + s) % S) + S) % S);
    gaps.push({ c: off + shift + (start - 1 + (P.gapSlots + 1) / 2) * d, half: ((P.gapSlots + 1) / 2) * d });
  }
  const rays = [];
  for (let i = 0; i < S; i++) if (!skip.has(i)) rays.push(off + shift + i * d);
  return { rays, gaps };
}

export const R_CANDY = 14.3; // радиус конфеты босса (для оценки проходов)
export const candyR = () => 11 * BOSS_COMMON.candyScale;
