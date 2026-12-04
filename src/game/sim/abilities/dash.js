// Морозный рывок (одиночный и двойной). Направление фиксируется в начале предупреждения; зона урона —
// ровно та полоса, что показана на земле (ширина = радиус босса·0.95 + радиус попадания игрока).
import { ARENA } from '../../config.js';
import { clamp, rand } from '../../util.js';
import { emit, hurtPlayer } from '../combat.js';
import { makeAb, rayLen } from './common.js';

function laneFrom(w, e, P, towardCenter) {
  const p = w.player;
  let dx = (towardCenter ? ARENA / 2 : p.x) - e.x;
  let dy = (towardCenter ? ARENA / 2 : p.y) - e.y;
  const l = Math.hypot(dx, dy) || 1;
  dx /= l;
  dy /= l;
  const len = rayLen(ARENA, e.x, e.y, dx, dy, e.radius, P.len);
  return { sx: e.x, sy: e.y, dx, dy, len, hw: P.halfWidth, show: true };
}

export const dash = {
  id: 'dash',
  hold: false,
  /** Занимает позицию, из которой полоса к игроку достаточно длинная и не упирается сразу в стену. */
  anchor(w, e, P) {
    const p = w.player;
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < 28; i++) {
      const a = rand(0, Math.PI * 2);
      const d = rand(330, 450);
      const x = clamp(p.x + Math.cos(a) * d, 90, ARENA - 90);
      const y = clamp(p.y + Math.sin(a) * d, 90, ARENA - 90);
      const dx = p.x - x;
      const dy = p.y - y;
      const l = Math.hypot(dx, dy) || 1;
      if (l < 260) continue;
      if (rayLen(ARENA, x, y, dx / l, dy / l, e.radius, P.len) < P.minLen) continue;
      const m = Math.hypot(x - e.x, y - e.y);
      if (m < bestD) { bestD = m; best = { x, y }; }
    }
    return best;
  },
  start(w, e, P) {
    const ab = makeAb('dash', P, { n: 0, total: P.double ? 2 : 1, sub: 'wind', st: 0, traveled: 0, hit: false });
    ab.lane = laneFrom(w, e, P, false);
    e.face = ab.lane.dx >= 0 ? 1 : -1;
    return ab;
  },
  exec(w, e, ab) {
    ab.sub = 'run';
    ab.traveled = 0;
    ab.hit = false;
    emit(w, 'bossDash');
  },
  tick(w, e, dt, ab) {
    const P = ab.P;
    const L = ab.lane;
    if (ab.sub === 'run') {
      const step = Math.min(P.speed * dt, L.len - ab.traveled);
      e.x += L.dx * step;
      e.y += L.dy * step;
      ab.traveled += step;
      e.walk += step * 0.1;
      if (Math.random() < 0.8) w.fx.puff(e.x - L.dx * 30, e.y - 4, 1, { size: 8, spread: 40, life: 0.8 });
      const p = w.player;
      if (!ab.hit && !p.down && Math.hypot(p.x - e.x, p.y - e.y) < e.radius * 0.95 + p.hit) {
        if (hurtPlayer(w, e.dmg * P.dmgMul, 'dash')) ab.hit = true;
      }
      if (ab.traveled >= L.len - 0.01) {
        ab.n++;
        L.show = false;
        e.squash = 1;
        w.fx.puff(e.x, e.y - 6, 14, { size: 10, spread: 120, life: 0.9 });
        if (ab.n >= ab.total) return true;
        ab.sub = 'turn'; // резкий разворот — без мгновенной смены направления
        ab.st = 0;
      }
    } else if (ab.sub === 'turn') {
      ab.st += dt;
      e.spin = (ab.st / P.turn) * Math.PI * 2;
      if (ab.st >= P.turn) {
        ab.lane = laneFrom(w, e, P, false);
        if (ab.lane.len < 260) ab.lane = laneFrom(w, e, P, true);
        e.face = ab.lane.dx >= 0 ? 1 : -1;
        ab.sub = 'wind2'; // отдельное предупреждение второго рывка
        ab.st = 0;
        emit(w, 'bossAttack', { kind: 'dash2' });
      }
    } else {
      ab.st += dt;
      if (ab.st >= P.prep2) {
        ab.sub = 'run';
        ab.traveled = 0;
        ab.hit = false;
        emit(w, 'bossDash');
      }
    }
    return false;
  },
  finish(w, e, ab) {
    e.exposed = Math.max(e.exposed, ab.P.exposed);
    w.shake = Math.max(w.shake, 8);
    emit(w, 'bossTired');
  },
};
