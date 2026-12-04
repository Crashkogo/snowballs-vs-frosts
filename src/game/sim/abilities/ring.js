// Конфетное кольцо. Узор (смещение, проходы, число волн) фиксируется в начале подготовки и не подстраивается
// под игрока; проходы показываются зелёными секторами, лучи — красными линиями.
import { BOSS_COMMON } from '../../config.js';
import { TAU, rand } from '../../util.js';
import { emit, spawnCandy } from '../combat.js';
import { candyKindOf, makeAb, ringWave } from './common.js';

/** Строит волны кольца с центром (ox,oy); используется также ударной волной прыжка. */
export function buildRing(P, ox, oy, R0, offset) {
  const off = offset === undefined ? rand(0, TAU) : offset;
  const waves = [];
  const shots = [];
  for (let j = 0; j < (P.waves || 1); j++) {
    const wv = ringWave(P, off, j);
    wv.speed = P.speed * (P.speeds && P.speeds[j] ? P.speeds[j] : 1);
    wv.at = j * P.waveGap;
    waves.push(wv);
    for (const a of wv.rays) shots.push({ x: ox + Math.cos(a) * R0, y: oy + Math.sin(a) * R0, vx: Math.cos(a) * wv.speed, vy: Math.sin(a) * wv.speed, wave: j, wait: wv.at });
  }
  return { ox, oy, R0, waves, shots };
}

export function fireWave(w, e, ring, j, P, src) {
  const wv = ring.waves[j];
  const dmg = e.dmg * (P.dmgMul || 1);
  wv.rays.forEach((a, i) => {
    spawnCandy(w, ring.ox + Math.cos(a) * ring.R0, ring.oy + Math.sin(a) * ring.R0, a, wv.speed * w.cfg.candyMul, dmg, candyKindOf(e, i), BOSS_COMMON.candyScale, src);
  });
  w.stats.candies += wv.rays.length;
  w.fx.ring(ring.ox, ring.oy, 90, '#ffd23f', 0.5);
  w.shake = Math.max(w.shake, 4);
  emit(w, 'ringFire');
}

export const ring = {
  id: 'ring',
  hold: true,
  start(w, e, P) {
    const R0 = e.radius * 0.7;
    const r = buildRing(P, e.x, e.y, R0);
    const ab = makeAb('ring', P, { ring: r, fired: 0 });
    // предупреждение: лучи и проходы; shots[].at — момент вылета от начала способности (для проверок и ботов)
    ab.preview = { ring: r, shots: r.shots.map((s) => ({ ...s, at: P.prep + s.wait })) };
    return ab;
  },
  tick(w, e, dt, ab) {
    const r = ab.ring;
    while (ab.fired < r.waves.length && ab.t >= r.waves[ab.fired].at) {
      fireWave(w, e, r, ab.fired, ab.P, 'ring');
      ab.fired++;
    }
    return ab.fired >= r.waves.length && ab.t >= r.waves[r.waves.length - 1].at + 0.2;
  },
};
