// Общая трёхфазная атака броском конфеты (враги и боссы):
//   1) замах (wind)  → 2) резкий бросок: конфета вылетает РОВНО в момент окончания замаха  → 3) возврат в стойку (rec).
// Направление броска фиксируется в начале замаха — снаряд не «доворачивается».
import { ENEMY_AI } from '../config.js';
import { clamp } from '../util.js';
import { emit, spawnCandy } from './combat.js';
import { ARENA } from '../config.js';

/** Единичный вектор прицела на игрока с частичным упреждением (lead 0..1). */
export function aimAt(w, e, speed, lead) {
  const p = w.player;
  const d = Math.hypot(p.x - e.x, p.y - e.y);
  const t = (d / speed) * lead;
  const tx = clamp(p.x + p.vx * t, 10, ARENA - 10);
  const ty = clamp(p.y + p.vy * t, 10, ARENA - 10);
  const ax = tx - e.x;
  const ay = ty - e.y;
  const l = Math.hypot(ax, ay) || 1;
  return { x: ax / l, y: ay / l };
}

export function beginThrow(w, e, o) {
  e.atk = {
    t: 0, wind: o.windup, rec: o.rec, released: false,
    ax: o.ax, ay: o.ay, speed: o.speed, dmg: o.dmg, kind: o.kind,
    fan: o.fan || 1, spread: o.spread || 0.3, scale: o.scale || 1, src: o.src || 'candy',
  };
  e.aimX = o.ax;
  e.aimY = o.ay;
  if (Math.abs(o.ax) > 0.1) e.face = o.ax > 0 ? 1 : -1; // поворот к игроку при атаке
}

function release(w, e, a) {
  const base = Math.atan2(a.ay, a.ax);
  const sc = e.scale || 1;
  const hx = e.x + e.face * 18 * sc; // конфета вылетает из руки
  const hy = e.y + 4 * sc;
  for (let i = 0; i < a.fan; i++) {
    const ang = base + (i - (a.fan - 1) / 2) * a.spread;
    spawnCandy(w, hx, hy, ang, a.speed, a.dmg, a.kind, a.scale, a.src);
  }
  e.attacked = true;
  w.stats.candies += a.fan;
  if (!e.firstDone) {
    e.firstDone = true;
    if (!e.dummy && !e.isBoss) {
      w.stats.firstAttackSum += w.time - e.born;
      w.stats.firstAttackN++;
      w.stats.firstInRangeSum += w.time - (e.inRangeAt === undefined ? w.time : e.inRangeAt);
    }
  }
  if (e.dummy && w.tutorial) w.tutorial.thrown++;
  emit(w, 'candyThrow');
}

/** Возвращает true в кадр, когда анимация атаки полностью закончена. */
export function updateThrow(w, e, dt) {
  const a = e.atk;
  if (!a) return false;
  a.t += dt;
  if (!a.released && a.t >= a.wind) {
    a.released = true;
    release(w, e, a);
  }
  if (a.t >= a.wind + a.rec) {
    e.atk = null;
    return true;
  }
  return false;
}

/** Поза для отрисовки: фаза и прогресс 0..1 внутри фазы. */
export function attackPose(e) {
  const a = e.atk;
  if (!a) return null;
  if (a.t < a.wind) return { ph: 'wind', u: a.t / a.wind, snap: ENEMY_AI.snapPart };
  return { ph: 'rec', u: clamp((a.t - a.wind) / a.rec, 0, 1), snap: ENEMY_AI.snapPart };
}
