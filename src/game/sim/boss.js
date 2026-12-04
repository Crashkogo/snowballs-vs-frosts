// Ядро босса: сценарий атак, цикл «подготовка → исполнение → восстановление → филлер», перемещение, фазы,
// ледяная броня и окна уязвимости, безопасные аптечки. Сами способности — в sim/abilities/*.
//   Режимы: entry → fill ⇄ (move →) attack;  phase — короткая неуязвимая смена фазы;  defeated.
//   fill — «филлер»: активные прицельные очереди/веера + постоянная смена позиции вокруг игрока.
import { ARENA, BOSS_COMMON, ENEMY_TYPES } from '../config.js';
import { clamp, rand, shuffle, TAU } from '../util.js';
import { clearCandies, emit, hurtPlayer, spawnPickup } from './combat.js';
import { aimAt, beginThrow, updateThrow } from './attack.js';
import { ABILITIES, params, runAb } from './abilities/index.js';

const CENTER_IDS = { ring: 1, spiral: 1 }; // эти способности лучше выполнять ближе к центру арены
const angDiff = (a, b) => {
  let d = b - a;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
};

export function createBoss(w) {
  const bc = w.cfg.boss;
  const phases = bc.phases || [{ at: 1, speedMul: 1, throws: bc.throws, fill: bc.fill, script: bc.script, glow: null, snow: 1 }];
  return {
    id: ++w.uid, type: bc.type, isBoss: true, deco: bc.deco,
    x: ARENA / 2, y: ARENA * 0.3, vx: 0, vy: 0, kx: 0, ky: 0,
    hp: bc.hp, maxHp: bc.hp, dmg: bc.candyDmg, speed: bc.speed * phases[0].speedMul,
    radius: bc.radius, scale: bc.scale, height: 84 * bc.scale,
    face: 1, age: 0, born: w.time, flash: 0, squash: 0, tilt: 0, walk: 0,
    defeated: false, defT: 0, landed: false, entering: true, entryT: 0, z: 620,
    mode: 'entry', phases, phaseIdx: 0, phaseT: 0,
    ab: null, mod: null, P: null, entry: null, plan: null, anchor: null, moveT: 0,
    atk: null, aimX: 0, aimY: 1,
    fillT: 0, thrQ: null, thrWait: 0, thrI: 0,
    seq: { script: null, list: [], i: 0, lastId: null },
    slot: rand(0, TAU), slotSpeed: rand(0.25, 0.5) * (Math.random() < 0.5 ? -1 : 1), reT: rand(1.5, 2.5),
    pref: rand(BOSS_COMMON.prefDist[0], BOSS_COMMON.prefDist[1]),
    armor: false, exposed: 0, invuln: 0, airborne: false, spin: 0, armorBreakT: 0,
    contactCd: 0, gifts: (bc.gifts || []).slice(), nextThr: phases[1] ? phases[1].at * bc.hp : 0,
  };
}

const phaseOf = (e) => e.phases[e.phaseIdx];

// ----------------------------- сценарий -----------------------------
function nextEntry(e) {
  const sc = phaseOf(e).script;
  const s = e.seq;
  if (s.script !== sc) {
    s.script = sc;
    s.list = sc.slice();
    s.i = 0;
  }
  if (s.i >= s.list.length) {
    // следующие проходы: порядок перемешан, но та же способность подряд не повторяется
    const distinct = new Set(sc.map((x) => x.id)).size > 1;
    let tries = 0;
    do {
      s.list = shuffle(sc.slice());
      tries++;
    } while (distinct && tries < 10 && s.list[0].id === s.lastId);
    s.i = 0;
  }
  const entry = s.list[s.i++];
  s.lastId = entry.id;
  return entry;
}

function startFill(w, e, short) {
  const ph = phaseOf(e);
  e.mode = 'fill';
  e.fillT = short ? 0.25 : rand(ph.fill[0], ph.fill[1]);
  e.thrQ = null;
  e.thrWait = short ? 99 : 0.15;
}

function beginAbility(w, e) {
  const entry = nextEntry(e);
  const mod = ABILITIES[entry.id];
  const P = params(entry.id, entry);
  e.entry = entry;
  e.mod = mod;
  e.P = P;
  let anchor = mod.anchor ? mod.anchor(w, e, P) : null;
  if (!anchor && CENTER_IDS[entry.id]) {
    const nx = clamp(e.x, 260, ARENA - 260);
    const ny = clamp(e.y, 260, ARENA - 260);
    if (Math.hypot(nx - e.x, ny - e.y) > 30) anchor = { x: nx, y: ny };
  }
  e.anchor = anchor && Math.hypot(anchor.x - e.x, anchor.y - e.y) > 40 ? anchor : null;
  if (e.anchor) {
    e.mode = 'move';
    e.moveT = 0;
  } else startAttack(w, e);
}

function startAttack(w, e) {
  const ab = e.mod.start(w, e, e.P);
  e.ab = ab;
  e.mode = 'attack';
  e.vx = 0;
  e.vy = 0;
  e.airborne = false; // каждая способность начинается «с земли»
  e.z = 0;
  if (ab.armor) {
    e.armor = true; // ледяная броня на время подготовки и исполнения мощной способности
    w.fx.sparkles(e.x, e.y - 60, 14, ['#bfe8ff', '#ffffff', '#7fd0ff'], 150);
    emit(w, 'armorOn');
  }
  w.stats.uses[ab.id] = (w.stats.uses[ab.id] || 0) + 1;
  emit(w, 'bossAttack', { kind: ab.id, label: ab.label });
}

function breakArmor(w, e) {
  e.armor = false;
  e.exposed = Math.max(e.exposed, BOSS_COMMON.armorExposed);
  e.armorBreakT = 0.7;
  e.flash = 1;
  w.fx.sparkles(e.x, e.y - 60, 26, ['#bfe8ff', '#ffffff', '#7fd0ff', '#e8f7ff'], 240);
  w.fx.puff(e.x, e.y - 50, 14, { size: 9, spread: 140, color: '#dff3ff', life: 0.9 });
  w.fx.ring(e.x, e.y, 120, '#9fe3ff', 0.5);
  w.shake = Math.max(w.shake, 6);
  emit(w, 'armorBreak');
}

// ----------------------------- аптечки -----------------------------
function safeSpot(w, e, x, y) {
  for (const h of w.hazards) {
    if (h.shape === 'rect') {
      if (x > h.x - 50 && x < h.x + h.w + 50 && y > h.y - 50 && y < h.y + h.h + 50) return false;
    } else if (Math.hypot(x - h.x, y - h.y) < h.r + 55) return false;
  }
  const ab = e.ab;
  if (ab) {
    const L = ab.lane;
    if (L) {
      const rx = x - L.sx;
      const ry = y - L.sy;
      const along = rx * L.dx + ry * L.dy;
      if (along > -80 && along < L.len + 80 && Math.abs(-rx * L.dy + ry * L.dx) < L.hw + 70) return false;
    }
    const D = ab.preview && ab.preview.disk;
    if (D && Math.hypot(x - D.x, y - D.y) < D.r + 60) return false;
    const R = ab.preview && ab.preview.ring;
    if (R && Math.hypot(x - R.ox, y - R.oy) < 330) return false;
  }
  return true;
}

function spawnGift(w, e) {
  if (w.pickups.length >= 2) return;
  const p = w.player;
  let best = null;
  for (let i = 0; i < 80 && !best; i++) {
    const x = rand(110, ARENA - 110);
    const y = rand(110, ARENA - 110);
    const dp = Math.hypot(x - p.x, y - p.y);
    if (dp < 90 || dp > 380 || Math.hypot(x - e.x, y - e.y) < 200) continue;
    if (safeSpot(w, e, x, y)) best = { x, y };
  }
  if (!best) best = { x: clamp(p.x + rand(-160, 160), 110, ARENA - 110), y: clamp(p.y + rand(-160, 160), 110, ARENA - 110) };
  spawnPickup(w, best.x, best.y, true);
}

// ----------------------------- фазы -----------------------------
function startPhase(w, e, idx) {
  const ph = e.phases[idx];
  e.phaseIdx = idx;
  e.mode = 'phase';
  e.phaseT = BOSS_COMMON.phaseTransition;
  e.invuln = e.phaseT; // короткая неуязвимость на время «роликa» смены фазы
  e.ab = null;
  e.atk = null;
  e.entry = null;
  e.armor = false;
  e.airborne = false;
  e.z = 0;
  e.vx = 0;
  e.vy = 0;
  e.speed = w.cfg.boss.speed * ph.speedMul;
  e.nextThr = e.phases[idx + 1] ? e.phases[idx + 1].at * e.maxHp : 0;
  e.seq.script = null;
  clearCandies(w, true); // смена фазы «сдувает» все конфеты и зоны — после неё честный старт
  w.hazards.length = 0;
  e.flash = 1;
  w.shake = 12;
  w.fx.ring(e.x, e.y, 220, ph.glow || '#ffd23f', 0.8);
  w.fx.sparkles(e.x, e.y - 70, 22, [ph.glow || '#ffd23f', '#ffffff'], 220);
  w.fx.puff(e.x, e.y - 40, 20, { size: 12, spread: 200, life: 1.1 });
  emit(w, 'bossPhase', { idx });
  if (ph.gift) spawnGift(w, e);
}

// ----------------------------- движение -----------------------------
function steer(e, tx, ty, sp, dt, p) {
  const dx = tx - e.x;
  const dy = ty - e.y;
  const d = Math.hypot(dx, dy) || 1;
  const v = Math.min(sp, d * 4);
  const k = Math.min(1, dt * 8);
  let dvx = (dx / d) * v;
  let dvy = (dy / d) * v;
  if (p) {
    // босс обходит игрока стороной и не «наезжает» на него на пути к позиции
    const ox = e.x - p.x;
    const oy = e.y - p.y;
    const od = Math.hypot(ox, oy) || 1;
    if (od < 170) {
      const push = (170 - od) / 170;
      dvx += (ox / od) * sp * 1.4 * push;
      dvy += (oy / od) * sp * 1.4 * push;
    }
  }
  e.vx += (dvx - e.vx) * k;
  e.vy += (dvy - e.vy) * k;
  const ox = e.x;
  const oy = e.y;
  e.x += e.vx * dt;
  e.y += e.vy * dt;
  e.walk += Math.hypot(e.x - ox, e.y - oy) * 0.1;
}

function fillMove(w, e, dt) {
  const p = w.player;
  e.slot += e.slotSpeed * dt;
  e.reT -= dt;
  if (e.reT <= 0) {
    // регулярно меняет позицию: не стоит на одном месте и не ходит по одному кругу
    e.reT = rand(2.0, 3.4);
    e.slot += (Math.random() < 0.5 ? -1 : 1) * rand(0.9, 2.2);
    e.slotSpeed = (Math.random() < 0.5 ? -1 : 1) * rand(0.25, 0.6);
    e.pref = rand(BOSS_COMMON.prefDist[0], BOSS_COMMON.prefDist[1]);
  }
  let tx = p.x + Math.cos(e.slot) * e.pref;
  let ty = p.y + Math.sin(e.slot) * e.pref;
  const m = 130;
  if (tx < m || tx > ARENA - m || ty < m || ty > ARENA - m) {
    // игрок у края: босс не лезет в угол, а выбирает позицию ближе к центру
    const ac = Math.atan2(ARENA / 2 - p.y, ARENA / 2 - p.x) + rand(-0.8, 0.8);
    e.slot += angDiff(e.slot, ac) * Math.min(1, dt * 2.5);
    tx = clamp(tx, m, ARENA - m);
    ty = clamp(ty, m, ARENA - m);
  }
  let sp = e.speed;
  if (e.atk) sp *= e.atk.t < e.atk.wind ? 0.4 : 0.7;
  steer(e, tx, ty, sp, dt, p);
}

function startBossThrow(w, e, q) {
  const bc = w.cfg.boss;
  q.left--;
  const spd = bc.throwSpeed * w.cfg.candyMul;
  const aim = aimAt(w, e, spd, bc.throwLead); // прицельный бросок с упреждением: направление фиксируется в начале замаха, самонаведения нет
  beginThrow(w, e, {
    windup: bc.throwWindup, rec: 0.12, ax: aim.x, ay: aim.y, speed: spd, dmg: e.dmg,
    kind: ENEMY_TYPES[e.type].candy, fan: q.fan, spread: 0.3, scale: BOSS_COMMON.candyScale, src: 'throw',
  });
}

// ----------------------------- обновление -----------------------------
export function updateBoss(w, e, dt) {
  const p = w.player;
  e.age += dt;
  e.flash = Math.max(0, e.flash - dt * 6);
  e.squash = Math.max(0, e.squash - dt * 5);
  e.tilt *= Math.exp(-dt * 10);
  e.contactCd = Math.max(0, e.contactCd - dt);
  e.exposed = Math.max(0, e.exposed - dt);
  e.invuln = Math.max(0, e.invuln - dt);
  e.armorBreakT = Math.max(0, e.armorBreakT - dt);
  e.kx = 0;
  e.ky = 0; // босса не отбрасывает

  if (e.defeated) {
    e.defT += dt;
    if (!e.landed && e.defT > 0.42 * 2.4) {
      e.landed = true;
      w.fx.puff(e.x, e.y - 6, 30, { size: 14, spread: 220, life: 1.2 });
      w.fx.ring(e.x, e.y, 140, '#ffffff', 0.6);
      w.fx.confetti(e.x, e.y - 40, 40, 260, 260);
      w.shake = Math.max(w.shake, 10);
    }
    return;
  }

  if (e.mode === 'entry') {
    e.entryT += dt;
    const u = Math.min(1, e.entryT / BOSS_COMMON.entryDuration);
    e.z = (1 - u) * (1 - u) * 620;
    if (u >= 1) {
      e.entering = false;
      e.z = 0;
      e.squash = 1;
      w.shake = 16;
      w.fx.puff(e.x, e.y - 6, 30, { size: 14, spread: 220, life: 1.3, up: 30 });
      w.fx.ring(e.x, e.y, 150, '#ffffff', 0.6);
      w.fx.sparkles(e.x, e.y - 40, 14, ['#ffffff', '#bfe8ff', '#ffe27a'], 160);
      w.setPhase('boss');
      w.stats.bossStart = w.time;
      startFill(w, e, false);
      emit(w, 'bossLanded');
    }
    return;
  }

  // переход в следующую фазу по здоровью (урон при этом не отнимается и здоровье не восстанавливается)
  if (e.nextThr > 0 && e.hp <= e.nextThr + 0.5 && e.mode !== 'phase') {
    e.hp = e.nextThr;
    startPhase(w, e, e.phaseIdx + 1);
  }
  // подарки-аптечки по здоровью
  while (e.gifts.length && e.hp <= e.maxHp * e.gifts[0]) {
    e.gifts.shift();
    spawnGift(w, e);
  }
  // статистика боя
  if (e.mode === 'attack' || e.atk) w.stats.bossActive += dt;
  else w.stats.bossPassive += dt;
  if (e.armor) w.stats.armorT += dt;

  const dx = p.x - e.x;
  const dy = p.y - e.y;
  const d = Math.hypot(dx, dy) || 1;
  if (Math.abs(dx / d) > 0.25 && e.mode !== 'attack' && !e.atk) e.face = dx > 0 ? 1 : -1;

  if (e.mode === 'phase') {
    e.phaseT -= dt;
    e.spin = e.age * 9;
    if (e.phaseT <= 0) startFill(w, e, false);
  } else if (e.mode === 'fill') {
    fillMove(w, e, dt);
    e.fillT -= dt;
    if (e.atk) {
      if (updateThrow(w, e, dt)) {
        if (e.thrQ && e.thrQ.left <= 0) {
          e.thrQ = null;
          e.thrWait = rand(0.3, 0.6);
        }
      }
    } else if (e.thrQ && e.thrQ.left > 0) startBossThrow(w, e, e.thrQ);
    else if (e.fillT <= 0) beginAbility(w, e);
    else {
      e.thrWait -= dt;
      if (e.thrWait <= 0 && e.fillT > 0.5) {
        const ph = phaseOf(e);
        const pat = ph.throws[e.thrI++ % ph.throws.length];
        e.thrQ = { left: pat.count, fan: pat.fan };
        e.thrWait = 0.5;
      }
    }
  } else if (e.mode === 'move') {
    e.moveT += dt;
    steer(e, e.anchor.x, e.anchor.y, e.speed * 1.5, dt, p);
    if (Math.hypot(e.anchor.x - e.x, e.anchor.y - e.y) < 30 || e.moveT > 1.3) startAttack(w, e);
  } else if (e.mode === 'attack') {
    runAb(w, e, dt, e.ab, e.mod);
    if (e.armor && e.ab.stage === 'rec') breakArmor(w, e);
    if (e.ab.done) {
      const chain = e.entry && e.entry.chain;
      e.ab = null;
      e.entry = null;
      startFill(w, e, !!chain);
    }
  }

  // лёгкий урон при касании (во время рывка и прыжка — не действует)
  const dashing = e.ab && e.ab.id === 'dash' && e.ab.sub === 'run';
  if (!dashing && !e.airborne && d < e.radius * 0.85 + p.radius && e.contactCd <= 0 && e.mode !== 'phase' && e.mode !== 'move') {
    e.contactCd = 1.0;
    hurtPlayer(w, e.dmg * 0.35, 'contact');
  }
  const r = e.radius;
  e.x = clamp(e.x, r, ARENA - r);
  e.y = clamp(e.y, r, ARENA - r);
}

/** Босс побеждён: кувыркается в сугроб, фейерверк конфетти. */
export function defeatBoss(w, e) {
  e.defeated = true;
  e.defT = 0;
  e.mode = 'defeated';
  e.ab = null;
  e.atk = null;
  e.armor = false;
  e.airborne = false;
  e.z = 0;
  w.stats.kills++;
  w.stats.bossEnd = w.time;
  w.hazards.length = 0;
  clearCandies(w, true);
  w.setPhase('cleared');
  w.clearT = 0;
  w.shake = 12;
  w.fx.puff(e.x, e.y - 40, 40, { size: 16, spread: 260, life: 1.4 });
  w.fx.confetti(e.x, e.y - 60, 60, 300, 360);
  w.fx.sparkles(e.x, e.y - 60, 20, ['#ffffff', '#ffd23f', '#9be7ff'], 220);
  w.player.hp = w.player.maxHp;
  emit(w, 'bossDown');
}
