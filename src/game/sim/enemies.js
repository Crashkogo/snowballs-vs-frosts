// Обычные Деды Морозы: появление, активное поведение, броски конфет.
//   • каждый выбирает «свой угол» вокруг игрока и обходит его по кругу — враги атакуют с разных сторон;
//   • дистанция у каждого своя и периодически меняется;
//   • во время замаха двигаются медленнее (зависит от типа), после броска — быстро возвращаются в бой;
//   • первый бросок — через 0.4–0.9 с после появления, как только игрок в радиусе броска врага.
import { ARENA, ENEMY_AI, ENEMY_TYPES, LIMITS, TUTORIAL } from '../config.js';
import { clamp, rand, removeAt, TAU } from '../util.js';
import { hurtPlayer } from './combat.js';
import { updateBoss } from './boss.js';
import { aimAt, beginThrow, updateThrow } from './attack.js';

const angDiff = (a, b) => {
  let d = b - a;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
};

export function createEnemy(w, typeId, x, y) {
  const t = ENEMY_TYPES[typeId];
  const L = w.cfg;
  const hp = Math.round(t.hp * L.hpMul);
  const slot = Math.atan2(y - w.player.y, x - w.player.x) + rand(-1.1, 1.1); // приходит примерно оттуда, где появился, но у каждого свой угол
  return {
    id: ++w.uid, type: typeId, isBoss: false,
    x, y, vx: 0, vy: 0, kx: 0, ky: 0,
    hp, maxHp: hp, dmg: t.damage * L.dmgMul, speed: t.speed * L.speedMul,
    radius: t.radius, scale: 1, height: 84,
    face: x < ARENA / 2 ? 1 : -1,
    age: 0, born: w.time, attacked: false, firstDone: false,
    atk: null, aimX: 0, aimY: 1,
    first: true,
    throwT: rand(ENEMY_AI.firstDelay[0], ENEMY_AI.firstDelay[1]),
    slot, slotSpeed: rand(ENEMY_AI.slotSpeed[0], ENEMY_AI.slotSpeed[1]) * (Math.random() < 0.5 ? -1 : 1),
    bias: rand(-1.1, 1.1), reT: rand(1.2, 3),
    prefDist: rand(t.pref[0], t.pref[1]),
    flash: 0, squash: 0, tilt: 0, popT: 0,
    defeated: false, defT: 0, landed: false, poofed: false, entering: false, dummy: false,
    contactCd: 0, walk: Math.random() * 6,
  };
}

function startThrow(w, e) {
  const t = ENEMY_TYPES[e.type];
  const speed = e.dummy ? TUTORIAL.dummyCandySpeed : t.candySpeed * w.cfg.candyMul;
  const aim = aimAt(w, e, speed, e.dummy ? 0 : w.cfg.lead);
  beginThrow(w, e, {
    windup: t.windup, rec: t.recover, ax: aim.x, ay: aim.y, speed,
    dmg: e.dummy ? 0 : e.dmg, kind: t.candy, fan: 1, scale: 1,
  });
}

export function aliveRegular(w) {
  let n = 0;
  for (const e of w.enemies) if (!e.isBoss && !e.defeated) n++;
  return n;
}

export function updateEnemies(w, dt) {
  const p = w.player;
  const AI = ENEMY_AI;
  let wanting = null;
  for (let i = w.enemies.length - 1; i >= 0; i--) {
    const e = w.enemies[i];
    if (e.isBoss) {
      updateBoss(w, e, dt);
      continue;
    }
    if (e.defeated) {
      e.defT += dt;
      if (!e.landed && e.defT > 0.42) {
        e.landed = true; // приземление в сугроб
        w.fx.puff(e.x, e.y - 6, 14, { size: 9, spread: 100, life: 1 });
        w.fx.ring(e.x, e.y, 46, '#ffffff', 0.45);
      }
      if (!e.poofed && e.defT > 0.88) {
        e.poofed = true; // «пуф» — исчезает в облачке снега
        w.fx.puff(e.x, e.y - 10, 12, { size: 8, spread: 80, life: 0.9 });
        w.fx.sparkles(e.x, e.y - 18, 5, ['#ffffff', '#bfe8ff'], 60);
      }
      if (e.defT > 1.15) removeAt(w.enemies, i);
      continue;
    }
    e.age += dt;
    e.popT = Math.min(1, e.popT + dt / AI.popTime);
    e.flash = Math.max(0, e.flash - dt * 6);
    e.squash = Math.max(0, e.squash - dt * 5);
    e.tilt *= Math.exp(-dt * 10);
    e.contactCd = Math.max(0, e.contactCd - dt);
    const kk = Math.exp(-dt * 9); // отбрасывание быстро затухает — врага нельзя «запереть»
    e.kx *= kk;
    e.ky *= kk;

    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const nx = dx / d;
    const ny = dy / d;
    if (!e.atk && Math.abs(nx) > 0.2) e.face = nx > 0 ? 1 : -1;

    // ---------------- тренировочная мишень (обучение) ----------------
    if (e.dummy) {
      if (e.atk) {
        if (updateThrow(w, e, dt)) e.throwT = TUTORIAL.dummyThrowEvery;
      } else if (w.tutorial && w.tutorial.dummyThrow) {
        e.throwT -= dt;
        if (e.throwT <= 0) startThrow(w, e);
      }
      e.x = clamp(e.x + e.kx * dt, e.radius, ARENA - e.radius);
      e.y = clamp(e.y + e.ky * dt, e.radius, ARENA - e.radius);
      continue;
    }

    const type = ENEMY_TYPES[e.type];

    // ---------------- перемещение ----------------
    e.slot += e.slotSpeed * dt;
    e.reT -= dt;
    if (e.reT <= 0) {
      e.reT = rand(AI.repath[0], AI.repath[1]);
      e.prefDist = rand(type.pref[0], type.pref[1]);
      if (Math.random() < 0.5) e.slotSpeed = -e.slotSpeed;
      e.slotSpeed = Math.sign(e.slotSpeed) * rand(AI.slotSpeed[0], AI.slotSpeed[1]);
    }
    let tx = p.x + Math.cos(e.slot) * e.prefDist;
    let ty = p.y + Math.sin(e.slot) * e.prefDist;
    const m = AI.edgeMargin;
    if (tx < m || tx > ARENA - m || ty < m || ty > ARENA - m) {
      // цель за пределами арены (игрок у края): разворачиваем «свой угол» в сторону центра, у каждого — с разбросом
      const ac = Math.atan2(ARENA / 2 - p.y, ARENA / 2 - p.x) + e.bias;
      e.slot += angDiff(e.slot, ac) * Math.min(1, dt * 2.5);
      tx = clamp(tx, m, ARENA - m);
      ty = clamp(ty, m, ARENA - m);
    }
    let mvx = tx - e.x;
    let mvy = ty - e.y;
    const td = Math.hypot(mvx, mvy) || 1;
    const k = clamp(td / 70, 0.5, 1); // быстро подбегает, у цели плавно «танцует» вокруг игрока
    mvx = (mvx / td) * k;
    mvy = (mvy / td) * k;
    const retreatD = e.prefDist * AI.retreatBelow;
    if (d < retreatD) {
      const f = 1 - d / retreatD;
      mvx -= nx * f * 1.6;
      mvy -= ny * f * 1.6;
    }
    // не накладываться друг на друга
    for (const o of w.enemies) {
      if (o === e || o.defeated) continue;
      const ox = e.x - o.x;
      const oy = e.y - o.y;
      const od = Math.hypot(ox, oy);
      const minD = e.radius + o.radius + AI.separationPad;
      if (od < minD && od > 0.01) {
        const push = (minD - od) / minD;
        mvx += (ox / od) * push * 3.6;
        mvy += (oy / od) * push * 3.6;
      }
    }
    let sp = e.speed;
    if (e.atk) sp *= e.atk.t < e.atk.wind ? type.moveWind : AI.recoverMoveMul;
    const ml = Math.hypot(mvx, mvy);
    const kn = ml > 1 ? 1 / ml : 1;
    const acc = Math.min(1, dt * 10);
    e.vx += (mvx * kn * sp - e.vx) * acc;
    e.vy += (mvy * kn * sp - e.vy) * acc;
    const ox0 = e.x;
    const oy0 = e.y;
    e.x += (e.vx + e.kx) * dt;
    e.y += (e.vy + e.ky) * dt;
    const rr = e.radius;
    e.x = clamp(e.x, rr, ARENA - rr);
    e.y = clamp(e.y, rr, ARENA - rr);
    e.walk += Math.hypot(e.x - ox0, e.y - oy0) * 0.16; // частые шажки

    // враг не должен накладываться на игрока (лёгкий урон при касании)
    const minP = e.radius + p.radius + 6;
    if (d < minP) {
      e.x -= nx * (minP - d) * Math.min(1, dt * 10);
      e.y -= ny * (minP - d) * Math.min(1, dt * 10);
      if (e.contactCd <= 0 && e.popT >= 1) {
        e.contactCd = AI.contactCooldown;
        hurtPlayer(w, e.dmg * AI.contactDamageMul, 'contact');
      }
    }

    // ---------------- атака ----------------
    const inRange = d <= type.throwRange;
    if (inRange && e.inRangeAt === undefined) e.inRangeAt = w.time; // для статистики: когда игрок впервые оказался в радиусе
    if (e.atk) {
      if (updateThrow(w, e, dt)) e.throwT = rand(type.throwCd[0], type.throwCd[1]) * w.cfg.fireMul;
    } else if (e.popT >= 1) {
      // первую паузу «съедает» только время, пока игрок в радиусе броска
      if (!e.first || inRange) e.throwT -= dt;
      if (e.throwT <= 0 && inRange && w.candies.length < LIMITS.maxEnemyCandies) {
        // претендует на бросок: первый бросок врага идёт вне очереди, остальные — кто дольше ждёт
        if (!wanting || (e.first && !wanting.first) || (e.first === wanting.first && e.throwT < wanting.throwT)) wanting = e;
      }
    }
  }
  // Общий темп: следующий бросок начинается не раньше throwGap после предыдущего — залпов нет, но и простоя тоже
  if (wanting && (wanting.first || w.time >= w.nextThrowAt)) {
    startThrow(w, wanting);
    wanting.first = false;
    w.nextThrowAt = w.time + w.cfg.throwGap * rand(0.8, 1.25);
  }
}
