// Игрок: перемещение, следы, автоматическая атака.
import { ARENA, PLAYER } from '../config.js';
import { clamp } from '../util.js';
import { findTarget, throwSnowball } from './combat.js';

export function createPlayer(stats) {
  return {
    x: ARENA / 2, y: ARENA * 0.68, vx: 0, vy: 0,
    hp: stats.maxHp, maxHp: stats.maxHp, speed: stats.speed, damage: stats.damage, range: stats.range,
    radius: PLAYER.bodyRadius, hit: PLAYER.hitRadius,
    face: 1, aimX: 1, aimY: 0,
    atkTimer: 0.4, invuln: 0, throwAnim: 0, hurtFlash: 0,
    walkPhase: 0, moving: false, stepAcc: 0, stepSide: 1, travelled: 0,
    down: false, downT: 0,
  };
}

export function updatePlayer(w, dt, mv) {
  const p = w.player;
  if (p.down) {
    p.downT += dt;
    return;
  }
  let mx = mv ? mv.x : 0;
  let my = mv ? mv.y : 0;
  const m = Math.hypot(mx, my);
  if (m > 1) {
    mx /= m;
    my /= m;
  }
  const k = 1 - Math.exp(-dt * PLAYER.accel);
  p.vx += (mx * p.speed - p.vx) * k;
  p.vy += (my * p.speed - p.vy) * k;
  const pad = p.radius + 4;
  p.x = clamp(p.x + p.vx * dt, pad, ARENA - pad);
  p.y = clamp(p.y + p.vy * dt, pad, ARENA - pad);

  const sp = Math.hypot(p.vx, p.vy);
  p.moving = sp > 25;
  if (p.moving) {
    p.walkPhase += dt * (7 + sp / 28);
    p.travelled += sp * dt;
    if (Math.abs(p.vx) > 40) p.face = p.vx > 0 ? 1 : -1;
    p.stepAcc += sp * dt;
    if (p.stepAcc >= PLAYER.stepDistance) {
      p.stepAcc -= PLAYER.stepDistance;
      p.stepSide = -p.stepSide;
      const ang = Math.atan2(p.vy, p.vx);
      // смещаем след вбок от направления движения (левая / правая нога)
      const ox = -Math.sin(ang) * 5 * p.stepSide;
      const oy = Math.cos(ang) * 5 * p.stepSide;
      w.prints.add(p.x + ox, p.y + oy, ang);
      w.events.push({ type: 'step' });
    }
  } else {
    p.stepAcc = 0;
  }

  p.invuln = Math.max(0, p.invuln - dt);
  p.throwAnim = Math.max(0, p.throwAnim - dt * 3.6);
  p.hurtFlash = Math.max(0, p.hurtFlash - dt * 4);

  // автоматическая атака: ближайший противник в радиусе
  p.atkTimer -= dt;
  if (p.atkTimer <= 0) {
    const t = findTarget(w);
    if (t) {
      throwSnowball(w, t);
      p.atkTimer = PLAYER.attackInterval;
    } else {
      p.atkTimer = 0;
    }
  }
}
