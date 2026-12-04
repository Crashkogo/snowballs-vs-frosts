// Конфетная спираль: босс вращается и по одной выпускает конфеты, угол вылета растёт с шагом π/m.
// Все лучи лежат на неподвижной решётке из 2m направлений: между соседними лучами за пределами safeR
// остаётся ≥ 72 ИЕ (можно стоять между ними). Внутри safeR стоять нельзя — игрок успевает выйти за время подготовки.
import { ARENA, BOSS_COMMON } from '../../config.js';
import { rand } from '../../util.js';
import { emit, spawnCandy } from '../combat.js';
import { candyKindOf, makeAb } from './common.js';

export const SPIRAL_GAP = 72;

export const spiral = {
  id: 'spiral',
  hold: true,
  start(w, e, P) {
    const step = Math.PI / P.m;
    const dir = Math.random() < 0.5 ? -1 : 1;
    const a0 = rand(0, Math.PI * 2);
    const per = P.arms === 1 ? 2 * P.m : P.m;
    const emits = [];
    for (let k = 0; k < per; k++) for (let arm = 0; arm < P.arms; arm++) emits.push({ at: k * P.interval, a: a0 + dir * k * step + arm * Math.PI, i: k * P.arms + arm });
    const safeR = Math.ceil(SPIRAL_GAP / step);
    const ab = makeAb('spiral', P, { ox: e.x, oy: e.y, step, dir, a0, emits, next: 0, safeR, total: per * P.interval });
    ab.preview = { disk: { x: e.x, y: e.y, r: safeR }, dir };
    return ab;
  },
  prepTick(w, e, dt, ab) {
    e.spin = ab.a0 + ab.dir * (ab.age * 3);
  },
  tick(w, e, dt, ab) {
    const P = ab.P;
    const R0 = e.radius * 0.7;
    while (ab.next < ab.emits.length && ab.t >= ab.emits[ab.next].at) {
      const m = ab.emits[ab.next++];
      spawnCandy(w, ab.ox + Math.cos(m.a) * R0, ab.oy + Math.sin(m.a) * R0, m.a, P.speed * w.cfg.candyMul, e.dmg * P.dmgMul, candyKindOf(e, m.i), BOSS_COMMON.candyScale * 0.9, 'spiral');
      w.stats.candies++;
      e.spin = m.a;
      e.face = Math.cos(m.a) >= 0 ? 1 : -1;
      if (ab.next % 3 === 1) emit(w, 'candyThrow');
    }
    void ARENA;
    return ab.next >= ab.emits.length && ab.t >= ab.total + 0.15;
  },
};
