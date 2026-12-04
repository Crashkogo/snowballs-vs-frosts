// Морозный прыжок: босс подпрыгивает, на земле сразу виден большой круг приземления (фиксируется при старте).
// В момент приземления: удар по зоне, облако снега, тряска, звук; в старшем варианте — ударная волна из конфет
// с широкими проходами (проходы показаны заранее зелёными секторами).
import { ARENA, BOSS_COMMON, SHOCK_DEFAULT } from '../../config.js';
import { clamp, easeInOutQuad } from '../../util.js';
import { emit } from '../combat.js';
import { spawnSnowHazard } from '../combat.js';
import { fireWave, buildRing } from './ring.js';
import { makeAb } from './common.js';

const PEAK = 260;

export const jump = {
  id: 'jump',
  hold: true, // перемещением управляет сама способность
  start(w, e, P) {
    const p = w.player;
    const R = P.radius;
    const tx = clamp(p.x, R * 0.6, ARENA - R * 0.6);
    const ty = clamp(p.y, R * 0.6, ARENA - R * 0.6);
    const ab = makeAb('jump', P, { sx: e.x, sy: e.y, tx, ty, landed: false, shock: null });
    if (P.shock) {
      const SP = Object.assign({}, SHOCK_DEFAULT, P.shock === true ? {} : P.shock);
      SP.prep = P.prep + P.air;
      ab.shock = buildRing(SP, tx, ty, R * 0.5);
      ab.shockP = SP;
      ab.preview = { ring: ab.shock, shots: ab.shock.shots.map((s) => ({ ...s, at: P.prep + P.air + s.wait })), landing: { x: tx, y: ty, r: R } };
    } else {
      ab.preview = { landing: { x: tx, y: ty, r: R } };
    }
    // круг приземления виден с первой секунды; удар — ровно в момент приземления
    spawnSnowHazard(w, tx, ty, R, P.prep + P.air, e.dmg * P.dmgMul, {
      kind: 'jump', src: 'jump', owner: ab.uid, fallTime: 0,
      onImpact: (ww) => {
        ab.landed = true;
        e.x = tx;
        e.y = ty;
        e.z = 0;
        e.airborne = false;
        e.squash = 1;
        e.exposed = Math.max(e.exposed, P.exposed);
        ww.shake = Math.max(ww.shake, 16);
        ww.fx.puff(tx, ty - 6, 40, { size: 15, spread: 240, life: 1.3, up: 30 });
        ww.fx.ring(tx, ty, R * 1.6, '#ffffff', 0.6);
        ww.fx.sparkles(tx, ty - 30, 12, ['#ffffff', '#cfeeff'], 160);
        emit(ww, 'bossSlam');
        if (ab.shock) {
          for (let j = 0; j < ab.shock.waves.length; j++) fireWave(ww, e, ab.shock, j, ab.shockP, 'shock');
        }
      },
    });
    return ab;
  },
  exec(w, e) {
    e.airborne = true;
    w.fx.puff(e.x, e.y - 6, 14, { size: 10, spread: 120, life: 0.9 });
  },
  tick(w, e, dt, ab) {
    const P = ab.P;
    if (!ab.landed) {
      const u = clamp(ab.t / P.air, 0, 1);
      const k = easeInOutQuad(u);
      e.x = ab.sx + (ab.tx - ab.sx) * k;
      e.y = ab.sy + (ab.ty - ab.sy) * k;
      e.z = 4 * PEAK * u * (1 - u);
    }
    void BOSS_COMMON;
    return ab.landed || ab.t > P.air + 0.6;
  },
  finish(w, e, ab) {
    e.airborne = false;
    e.z = 0;
    e.x = ab.tx;
    e.y = ab.ty;
  },
};
