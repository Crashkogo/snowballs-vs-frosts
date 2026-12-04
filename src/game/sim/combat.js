// Бой: урон, снаряды, столкновения, аптечки, снежные обвалы.
import { ARENA, PLAYER, PICKUP, CANDY, BOSS_COMMON } from '../config.js';
import { clamp, rand, removeAt, TAU } from '../util.js';

export function emit(w, type, data) {
  if (w.events.length > 300) w.events.length = 0; // страховка от бесконечного накопления
  w.events.push(data ? Object.assign({ type }, data) : { type });
}

// ---------------------------- урон игроку ----------------------------
export function hurtPlayer(w, dmg, tag) {
  const p = w.player;
  if (p.down || p.invuln > 0 || w.invincible) return false;
  if (w.phase === 'cleared' || w.phase === 'party' || w.phase === 'lost') return false;
  if (w.mode === 'tutorial' || dmg <= 0) {
    p.invuln = 0.35;
    w.fx.floater(p.x, p.y - 62, 'Ой! Уклоняйся!', '#ff7a45', 18, 1.1);
    emit(w, 'practiceHit');
    return false;
  }
  p.hp = Math.max(0, p.hp - dmg);
  p.invuln = PLAYER.invulnTime;
  p.hurtFlash = 1;
  w.stats.damageTaken += dmg;
  const srcTag = tag || 'candy';
  w.stats.lastDamageSource = srcTag;
  w.stats.dmgBy[srcTag] = (w.stats.dmgBy[srcTag] || 0) + dmg;
  w.fx.floater(p.x, p.y - 62, '-' + Math.round(dmg), '#ff3b55', 22, 1.1);
  w.fx.puff(p.x, p.y - 22, 8, { size: 5, spread: 70, color: '#eaf6ff' });
  w.shake = Math.max(w.shake, 5);
  emit(w, 'playerHurt', { dmg, tag });
  if (p.hp <= 0) {
    w.stats.playerDownAt = w.time;
    p.down = true;
    p.downT = 0;
    w.lostT = 0;
    w.setPhase('lost');
    w.fx.puff(p.x, p.y - 10, 18, { size: 9, spread: 110 });
    emit(w, 'playerDown');
  }
  return true;
}

// ------------------------- вражеские конфеты --------------------------
export function spawnCandy(w, x, y, ang, speed, dmg, kind, scale = 1, src = 'candy') {
  const c = {
    x, y,
    vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
    dmg, kind, scale, src,
    r: (CANDY[kind] ? CANDY[kind].radius : 10) * scale,
    rot: rand(0, TAU), vr: rand(3.5, 6) * (Math.random() < 0.5 ? -1 : 1),
    age: 0,
  };
  w.candies.push(c);
  return c;
}

export function updateCandies(w, dt) {
  const p = w.player;
  const m = 70;
  for (let i = w.candies.length - 1; i >= 0; i--) {
    const c = w.candies[i];
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.rot += c.vr * dt;
    c.age += dt;
    if (c.x < -m || c.x > ARENA + m || c.y < -m || c.y > ARENA + m || c.age > 12) {
      removeAt(w.candies, i);
      continue;
    }
    if (p.down || p.invuln > 0) continue;
    const dx = c.x - p.x;
    const dy = c.y - p.y;
    const rr = c.r + p.hit;
    if (dx * dx + dy * dy < rr * rr) {
      hurtPlayer(w, c.dmg, c.src);
      const fxc = CANDY[c.kind] ? CANDY[c.kind].fx : ['#fff'];
      w.fx.sparkles(c.x, c.y - 24, 7, fxc, 80);
      removeAt(w.candies, i);
    }
  }
}

/** Убирает все вражеские конфеты (с красивым «пуфом»). */
export function clearCandies(w, withFx = true) {
  if (withFx) {
    for (let i = 0; i < w.candies.length; i += 2) {
      const c = w.candies[i];
      w.fx.puff(c.x, c.y - 24, 2, { size: 4, spread: 30, a: 0.8 });
    }
  }
  w.candies.length = 0;
}

// ------------------------- снежки игрока ------------------------------
export function isTargetable(e) {
  return !e.defeated && !e.entering && !e.airborne && !(e.invuln > 0);
}

export function findTarget(w) {
  const p = w.player;
  let best = null;
  let bestD = Infinity;
  for (const e of w.enemies) {
    if (!isTargetable(e)) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y) - e.radius;
    if (d <= p.range && d < bestD) {
      best = e;
      bestD = d;
    }
  }
  return best;
}

export function throwSnowball(w, t) {
  const p = w.player;
  const S = PLAYER.snowball;
  const d0 = Math.hypot(t.x - p.x, t.y - p.y);
  const tt = d0 / S.speed;
  const tx = t.x + (t.vx || 0) * tt * S.leadFactor;
  const ty = t.y + (t.vy || 0) * tt * S.leadFactor;
  const ang = Math.atan2(ty - p.y, tx - p.x);
  const cx = Math.cos(ang);
  const sy = Math.sin(ang);
  p.aimX = cx;
  p.aimY = sy;
  if (Math.abs(cx) > 0.12) p.face = cx > 0 ? 1 : -1;
  p.throwAnim = 1;
  w.shots.push({ x: p.x + cx * 14, y: p.y + sy * 14, vx: cx * S.speed, vy: sy * S.speed, dmg: p.damage, r: S.radius, travel: 0, maxDist: p.range + S.rangePad, trailT: 0 });
  w.stats.throws++;
  emit(w, 'throw');
}

export function updateShots(w, dt) {
  for (let i = w.shots.length - 1; i >= 0; i--) {
    const s = w.shots[i];
    const step = Math.hypot(s.vx, s.vy) * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.travel += step;
    s.trailT -= dt;
    if (s.trailT <= 0) {
      s.trailT = 0.04;
      w.fx.spawn({ kind: 5, x: s.x - s.vx * 0.012, y: s.y - 24 + rand(-2, 2), vx: rand(-8, 8), vy: rand(-8, 8), life: 0.25, size: 3, size2: 0.6, color: '#ffffff', drag: 3, a: 0.7 });
    }
    let hit = null;
    for (const e of w.enemies) {
      if (!isTargetable(e)) continue;
      const dx = s.x - e.x;
      const dy = s.y - e.y;
      const rr = e.radius + s.r;
      if (dx * dx + dy * dy < rr * rr) {
        hit = e;
        break;
      }
    }
    if (hit) {
      const l = Math.hypot(s.vx, s.vy) || 1;
      w.fx.puff(s.x, s.y - 24, 7, { size: 5, spread: 70, up: 10 });
      damageEnemy(w, hit, s.dmg, s.vx / l, s.vy / l);
      removeAt(w.shots, i);
    } else if (s.travel > s.maxDist || s.x < -40 || s.x > ARENA + 40 || s.y < -40 || s.y > ARENA + 40) {
      w.fx.puff(s.x, s.y - 24, 3, { size: 4, spread: 35, up: 5 });
      removeAt(w.shots, i);
    }
  }
}

export function damageEnemy(w, e, dmg, dx, dy) {
  if (e.defeated) return;
  e.flash = 1;
  e.squash = 1;
  emit(w, 'hit', { boss: !!e.isBoss });
  if (e.dummy) {
    if (w.tutorial) w.tutorial.hits++;
    w.fx.floater(e.x, e.y - 90, 'Попал!', '#2fb3ff', 20, 0.9);
    e.kx += dx * 80;
    e.ky += dy * 80;
    return;
  }
  if (e.isBoss) {
    // ледяная броня снижает урон, после раскалывания и в окнах восстановления босс уязвимее
    const M = BOSS_COMMON.dmgMul;
    dmg *= e.invuln > 0 ? 0 : e.armor ? M.armor : e.exposed > 0 ? M.exposed : 1;
  }
  e.hp -= dmg;
  if (e.isBoss && e.nextThr > 0) e.hp = Math.max(e.hp, e.nextThr); // фаза не пропускается, нанесённый урон не отнимается
  const kb = e.isBoss ? 0 : 120;
  e.tilt = (dx >= 0 ? 1 : -1) * (e.isBoss ? 0.05 : 0.3); // голова «мотается» от попадания
  e.kx = clamp(e.kx + dx * kb, -150, 150);
  e.ky = clamp(e.ky + dy * kb, -150, 150);
  w.fx.floater(e.x, e.y - (e.isBoss ? 190 : 82), String(Math.round(dmg)), e.isBoss ? (e.armor ? '#9fd8ff' : e.exposed > 0 ? '#ffd23f' : '#ffffff') : '#ffffff', e.isBoss ? (e.exposed > 0 ? 28 : 24) : 19, 0.8);
  if (e.hp <= 0) {
    e.hp = 0;
    w.defeat(e);
  }
}

/** Обычный Дед Мороз побеждён: падает в сугроб в облаке снега. */
export function defeatEnemy(w, e) {
  e.defeated = true;
  e.defT = 0;
  w.stats.kills++;
  if (!e.dummy && !e.attacked) w.stats.diedNoAttack++; // враг побеждён, не успев атаковать
  w.fx.puff(e.x, e.y - 30, 12, { size: 10, spread: 90, life: 0.8 });
  w.fx.sparkles(e.x, e.y - 40, 6, ['#ffffff', '#bfe8ff'], 90);
  emit(w, 'enemyDown', { x: e.x, y: e.y });
  if (!e.dummy) maybeDropHeart(w, e.x, e.y);
}

// ----------------------------- аптечки --------------------------------
export function maybeDropHeart(w, x, y) {
  if (w.mode === 'tutorial') return;
  const p = w.player;
  const hpF = p.hp / p.maxHp;
  let c = PICKUP.baseChance;
  for (const [thr, add] of PICKUP.lowHp) if (hpF < thr) c += add;
  c += Math.min(PICKUP.pityMax, w.killsSinceDrop * PICKUP.pityPerKill);
  if (w.killsSinceDrop >= PICKUP.guaranteeAfter && hpF < PICKUP.guaranteeBelow) c = 1;
  if (Math.random() < c && w.pickups.length < PICKUP.maxOnField) {
    spawnPickup(w, x, y, false);
    w.killsSinceDrop = 0;
  } else {
    w.killsSinceDrop++;
  }
}

export function spawnPickup(w, x, y, fromSky) {
  w.pickups.push({ x: clamp(x, 30, ARENA - 30), y: clamp(y, 30, ARENA - 30), age: 0, life: fromSky ? PICKUP.life + 6 : PICKUP.life, fall: fromSky ? 0.7 : 0.35, phase: rand(0, TAU), frac: fromSky ? PICKUP.bossHealFraction : PICKUP.healFraction });
  emit(w, 'pickupDrop');
}

export function updatePickups(w, dt) {
  const p = w.player;
  for (let i = w.pickups.length - 1; i >= 0; i--) {
    const k = w.pickups[i];
    k.age += dt;
    if (k.fall > 0) k.fall -= dt;
    if (k.age > k.life) {
      w.fx.puff(k.x, k.y - 10, 4, { size: 4, spread: 40 });
      removeAt(w.pickups, i);
      continue;
    }
    if (p.down || k.fall > 0) continue;
    const dx = p.x - k.x;
    const dy = p.y - k.y;
    const d = Math.hypot(dx, dy);
    const canUse = p.hp < p.maxHp;
    if (canUse && d < PICKUP.magnetRadius && d > 1) {
      const sp = 300;
      k.x += (dx / d) * sp * dt;
      k.y += (dy / d) * sp * dt;
    }
    if (canUse && d < PICKUP.pickupRadius + p.radius) {
      const amount = Math.round(p.maxHp * (k.frac || PICKUP.healFraction));
      const before = p.hp;
      p.hp = Math.min(p.maxHp, p.hp + amount);
      w.fx.floater(p.x, p.y - 62, '+' + Math.round(p.hp - before), '#35d27a', 22, 1.1);
      w.fx.hearts(p.x, p.y - 30, 6);
      w.stats.heals++;
      w.fx.sparkles(p.x, p.y - 28, 8, ['#ff7a8a', '#ffffff', '#ffd23f'], 80);
      emit(w, 'heal');
      removeAt(w.pickups, i);
    }
  }
}

// --------------------------- снежные обвалы ---------------------------
export function spawnSnowHazard(w, x, y, r, delay, dmg, extra) {
  const h = { shape: 'circle', x, y, r, t: 0, dur: delay, dmg, fallTime: 0.38, kind: 'snow', src: 'avalanche' };
  if (extra) Object.assign(h, extra);
  w.hazards.push(h);
  return h;
}

/** Прямоугольная зона (крупный сектор арены): урон в момент удара тем, кто внутри. */
export function spawnRectZone(w, x, y, wd, ht, delay, dmg, extra) {
  const h = { shape: 'rect', x, y, w: wd, h: ht, r: 0, t: 0, dur: delay, dmg, fallTime: 0.4, kind: 'sector', src: 'avalanche' };
  if (extra) Object.assign(h, extra);
  w.hazards.push(h);
  return h;
}

export function updateHazards(w, dt) {
  const p = w.player;
  for (let i = w.hazards.length - 1; i >= 0; i--) {
    const h = w.hazards[i];
    h.t += dt;
    if (h.t < h.dur) continue;
    // момент удара — урон только сейчас; зона поражения = ровно нарисованная область
    const inside = h.shape === 'rect' ? p.x > h.x && p.x < h.x + h.w && p.y > h.y && p.y < h.y + h.h : Math.hypot(p.x - h.x, p.y - h.y) < h.r;
    if (!p.down && inside) hurtPlayer(w, h.dmg, h.src || 'avalanche');
    if (h.shape === 'rect') {
      for (let k = 0; k < 7; k++) w.fx.puff(h.x + Math.random() * h.w, h.y + Math.random() * h.h, 4, { size: 11, spread: 70, life: 1.1, up: 28 });
      w.shake = Math.max(w.shake, 9);
      emit(w, 'avalancheImpact');
    } else if (h.kind !== 'jump') {
      w.fx.puff(h.x, h.y - 6, 22, { size: 12, spread: h.r * 2.2, life: 1.2, up: 30 });
      w.fx.sparkles(h.x, h.y - 20, 8, ['#ffffff', '#cfeeff'], h.r * 1.4);
      w.fx.ring(h.x, h.y, h.r * 1.15, '#ffffff', 0.5);
      w.shake = Math.max(w.shake, 8);
      emit(w, 'avalancheImpact');
    }
    if (h.shape !== 'rect') {
      if (w.decals.length >= 14) w.decals.shift();
      w.decals.push({ x: h.x, y: h.y, r: h.r * 0.95, age: 0, life: 4 });
    }
    if (h.onImpact) h.onImpact(w, h);
    removeAt(w.hazards, i);
  }
  for (let i = w.decals.length - 1; i >= 0; i--) {
    w.decals[i].age += dt;
    if (w.decals[i].age > w.decals[i].life) removeAt(w.decals, i);
  }
}
