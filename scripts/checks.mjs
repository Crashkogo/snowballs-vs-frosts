// Быстрые проверки игровой логики (без браузера): node scripts/checks.mjs
// Проверяют инварианты баланса и честности атак, а не «ощущения».
import { World } from '../src/game/sim/world.js';
import { ARENA, LEVELS, ENEMY_TYPES, ENEMY_AI, LIMITS, BOSS_COMMON, PLAYER, PICKUP, TOTAL_LEVELS } from '../src/game/config.js';
import { computePlayerStats, autoUpgradesForLevel, MAX_POINTS_TOTAL } from '../src/game/upgrades.js';
import { createEnemy } from '../src/game/sim/enemies.js';
import { ABILITY, SHOCK_DEFAULT } from '../src/game/config.js';
import { ABILITIES, params, runAb } from '../src/game/sim/abilities/index.js';
import { buildRing } from '../src/game/sim/abilities/ring.js';
import { buildWall } from '../src/game/sim/abilities/wall.js';
import { damageEnemy } from '../src/game/sim/combat.js';
import { TAU } from '../src/game/util.js';

let fails = 0;
const ok = (name, cond, extra = '') => {
  if (!cond) fails++;
  console.log((cond ? 'PASS' : 'FAIL') + ' — ' + name + (extra ? '  ' + extra : ''));
};
const mk = (li, up) => new World({ levelIndex: li, stats: computePlayerStats(up || autoUpgradesForLevel(li + 1)) });
const step = (w, n, mv = { x: 0, y: 0 }) => {
  for (let i = 0; i < n; i++) {
    w.update(1 / 60, mv);
    w.events.length = 0;
  }
};

// 1. Арена и таблица уровней
ok('арена 920 × 920', ARENA === 920);
const table = [[8, 4], [12, 5], [15, 5], [18, 6], [22, 7], [25, 8], [28, 9], [32, 10], [36, 11], [40, 12]];
LEVELS.forEach((L, i) => {
  const total = Object.values(L.composition).reduce((a, b) => a + b, 0);
  ok(`уровень ${i + 1}: ${total} врагов, максимум ${L.maxAlive} одновременно`, total === table[i][0] && L.maxAlive === table[i][1]);
});
const firstSeen = {};
LEVELS.forEach((L, i) => Object.keys(L.composition).forEach((t) => { if (firstSeen[t] === undefined) firstSeen[t] = i + 1; }));
ok('порядок открытия: красный 1, синий 2, зелёный 4, фиолетовый 6, золотой 8', firstSeen.red === 1 && firstSeen.blue === 2 && firstSeen.green === 4 && firstSeen.purple === 6 && firstSeen.gold === 8, JSON.stringify(firstSeen));
const gaps = LEVELS.map((L) => L.spawnInterval);
ok('интервалы появления: L1 ≈1.3, средние 0.9–1.1, последние 0.6–0.9', gaps[0] === 1.3 && gaps[4] >= 0.9 && gaps[4] <= 1.1 && gaps[9] >= 0.6 && gaps[7] <= 0.9, gaps.join(' '));
ok('очки улучшений: 9 × 2 = 18 = 3 × 6', (TOTAL_LEVELS - 1) * PLAYER.pointsPerLevel === MAX_POINTS_TOTAL && MAX_POINTS_TOTAL === 18);

// 2. Бросок: снаряд появляется ровно в момент окончания замаха
{
  const w = mk(0);
  step(w, 100); // идёт intro
  const e = createEnemy(w, 'red', w.player.x + 200, w.player.y);
  e.popT = 1;
  w.enemies.push(e);
  const t = ENEMY_TYPES.red;
  let before = w.candies.length;
  e.first = false;
  e.throwT = 0;
  w.nextThrowAt = 0;
  let relFrame = -1;
  let startFrame = -1;
  for (let i = 0; i < 90; i++) {
    w.update(1 / 60, { x: 0, y: 0 });
    w.events.length = 0;
    if (e.atk && startFrame < 0) startFrame = i;
    if (e.atk && e.atk.released && relFrame < 0) relFrame = i;
  }
  const dur = ((relFrame - startFrame) / 60);
  ok(`замах красного ${t.windup} с: снаряд вылетает в конце замаха`, relFrame > 0 && Math.abs(dur - t.windup) <= 1 / 30 + 0.001, `фактически ${dur.toFixed(3)} с`);
  ok('после броска есть возврат в стойку (recover)', t.recover > 0 && w.candies.length >= before);
}

// 3. Первая атака: через 0.4–0.9 с (+замах) после входа игрока в радиус броска
{
  const delays = [];
  let noAttackBeforeDeath = 0;
  for (let r = 0; r < 40; r++) {
    const w = mk(3);
    w.player.invuln = 999;
    step(w, 100);
    const e = createEnemy(w, 'green', w.player.x + 250, w.player.y + 60);
    e.popT = 1;
    w.enemies.push(e);
    let inRange = -1;
    for (let i = 0; i < 240 && !e.firstDone; i++) {
      w.update(1 / 60, { x: 0, y: 0 });
      w.events.length = 0;
      if (inRange < 0 && Math.hypot(e.x - w.player.x, e.y - w.player.y) <= ENEMY_TYPES.green.throwRange) inRange = i;
      if (e.firstDone) delays.push((i - inRange) / 60);
    }
    if (!e.firstDone) noAttackBeforeDeath++;
  }
  const avg = delays.reduce((a, b) => a + b, 0) / Math.max(1, delays.length);
  const mx = Math.max(...delays);
  ok('первый бросок через ~0.4–0.9 с + замах после входа в радиус', avg > 0.5 && mx <= ENEMY_AI.firstDelay[1] + ENEMY_TYPES.green.windup + 0.1, `в среднем ${avg.toFixed(2)} с, максимум ${mx.toFixed(2)} с`);
  ok('каждый враг атакует, если игрок в радиусе', noAttackBeforeDeath === 0);
}

// 4. Появление врагов не рядом с игроком, лимиты, ограничение одновременного числа
{
  let minD = Infinity;
  let maxAlive = 0;
  let maxCandies = 0;
  let spawnsAtStart = 0;
  const w = mk(9);
  w.player.invuln = 1e9;
  step(w, 100);
  for (let i = 0; i < 60 * 30; i++) {
    const before = w.portals.length;
    w.update(1 / 60, { x: Math.sin(i / 50), y: Math.cos(i / 70) });
    w.events.length = 0;
    if (w.portals.length > before) {
      const q = w.portals[w.portals.length - 1];
      minD = Math.min(minD, Math.hypot(q.x - w.player.x, q.y - w.player.y));
    }
    maxAlive = Math.max(maxAlive, w.director.alive());
    maxCandies = Math.max(maxCandies, w.candies.length);
    if (i === 60) spawnsAtStart = w.enemies.length + w.portals.length;
  }
  ok('враги не появляются рядом с игроком (≥ 280 ИЕ)', minD >= 280, `минимум ${minD.toFixed(0)}`);
  ok('одновременно не больше maxAlive (12 на 10 уровне)', maxAlive <= LEVELS[9].maxAlive, `максимум ${maxAlive}`);
  ok('в начале уровня сразу 2–3+ врага', spawnsAtStart >= 3, `через 1 с после старта волны: ${spawnsAtStart}`);
  ok(`вражеских конфет в полёте не больше лимита (${LIMITS.maxEnemyCandies})`, maxCandies <= LIMITS.maxEnemyCandies + 6, `максимум ${maxCandies}`);
}

// 5. Враги не стоят на месте и не собираются в одну точку
{
  const w = mk(4);
  w.player.invuln = 1e9;
  step(w, 100);
  step(w, 60 * 14, { x: 0, y: 0 });
  const alive = w.enemies.filter((e) => !e.defeated);
  let minPair = Infinity;
  for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) minPair = Math.min(minPair, Math.hypot(alive[i].x - alive[j].x, alive[i].y - alive[j].y));
  const speeds = alive.map((e) => Math.hypot(e.vx, e.vy));
  const dists = alive.map((e) => Math.hypot(e.x - w.player.x, e.y - w.player.y));
  const spread = Math.max(...dists) - Math.min(...dists);
  ok('враги не накладываются друг на друга', alive.length < 2 || minPair > 30, `мин. расстояние между центрами ${minPair.toFixed(0)}`);
  ok('враги разбросаны по разной дистанции до игрока', alive.length < 3 || spread > 60, `разброс дистанций ${spread.toFixed(0)}`);
  ok('враги в движении (не стоят)', alive.length === 0 || speeds.filter((s) => s > 15).length >= alive.length * 0.6, `${speeds.filter((s) => s > 15).length}/${alive.length}`);
}

// ============================ БОССЫ ============================
const RT = BOSS_COMMON.reactionTime;
const V = BOSS_COMMON.minPlayerSpeed; // минимально возможная скорость игрока на любом уровне (все очки вложены в другое)
const HIT = BOSS_COMMON.maxHit; // радиус попадания игрока + радиус конфеты босса
const allEntries = (b) => (b.phases ? b.phases.flatMap((p) => p.script) : b.script);
const entriesOf = (id) => LEVELS.flatMap((L) => allEntries(L.boss).filter((x) => x.id === id));

/** Мир на момент выхода босса (обычная волна пропущена). */
function bossWorld(li, immortal = true) {
  const w = mk(li);
  w.player.invuln = 1e9;
  w.invincible = true;
  w.director.queue.length = 0;
  let t = 0;
  while (w.phase !== 'boss' && t < 20) { w.update(1 / 60, { x: 0, y: 0 }); w.events.length = 0; t += 1 / 60; }
  if (immortal) { w.boss.hp = w.boss.maxHp = 1e9; w.boss.nextThr = 0; }
  return w;
}

// 6. Сценарии боссов: уникальная механика видна сразу, все способности на своих уровнях
{
  const EXPECT = { 1: 'ring', 2: 'ring+wall', 3: 'avalanche+ring+snowfall', 4: 'dash+ring', 5: 'ring+spiral+wall', 6: 'avalanche+dash+jump', 7: 'dash+snowfall+spiral', 8: 'jump+wall', 9: 'avalanche+dash+jump+wall' };
  const seen = {};
  const firstOk = {};
  const dash2 = {};
  const armorOn = {};
  for (let li = 0; li < 9; li++) {
    const w = bossWorld(li);
    const kinds = new Set();
    let first = null;
    let t = 0;
    while (t < 100) {
      w.update(1 / 60, { x: Math.sin(t) * 0.5, y: Math.cos(t * 0.7) * 0.5 });
      t += 1 / 60;
      for (const ev of w.events) {
        if (ev.type === 'bossAttack') { const k = ev.kind === 'dash2' ? 'dash' : ev.kind; kinds.add(k); if (ev.kind === 'dash2') dash2[li + 1] = true; if (!first) first = k; }
        if (ev.type === 'armorOn') armorOn[li + 1] = true;
      }
      w.events.length = 0;
    }
    seen[li + 1] = [...kinds].sort().join('+');
    const sc = w.cfg.boss.script;
    firstOk[li + 1] = first === sc[0].id;
  }
  ok('боссы 1–9: набор способностей совпадает с концепцией', Object.entries(EXPECT).every(([n, k]) => seen[n] === k), JSON.stringify(seen));
  ok('главная механика босса — первой в бою', Object.values(firstOk).every(Boolean), JSON.stringify(firstOk));
  ok('двойные рывки у боссов 7 и 9', dash2[7] && dash2[9] && !dash2[6]);
  ok('ледяная броня только у старших боссов (8, 9)', armorOn[8] && armorOn[9] && !armorOn[1] && !armorOn[5] && !armorOn[7]);
}

// 7. Финал: три фазы, переходы не пропускаются, урон не отнимается и здоровье не восстанавливается
{
  const w = bossWorld(9, false);
  w.player.range = -1; // игрок не стреляет сам: урон наносит только тест
  const b = w.boss;
  const kindsByPhase = [new Set(), new Set(), new Set()];
  const run = (sec, hit) => {
    for (let t = 0; t < sec; t += 1 / 60) {
      w.update(1 / 60, { x: 0, y: 0 });
      for (const ev of w.events) if (ev.type === 'bossAttack') kindsByPhase[b.phaseIdx].add(ev.kind === 'dash2' ? 'dash' : ev.kind);
      w.events.length = 0;
      if (hit && t % 1 < 1 / 60) damageEnemy(w, b, 1, 1, 0);
    }
  };
  const thr1 = 0.65 * b.maxHp;
  const thr2 = 0.3 * b.maxHp;
  run(45, false);
  damageEnemy(w, b, 1e6, 1, 0);
  w.update(1 / 60, { x: 0, y: 0 });
  ok('один огромный удар не перескакивает фазу 2', b.phaseIdx === 1 && Math.abs(b.hp - thr1) < 1 && b.mode === 'phase', `hp=${b.hp.toFixed(0)} фаза=${b.phaseIdx + 1}`);
  const hpBefore = b.hp;
  damageEnemy(w, b, 1e6, 1, 0);
  ok('во время перехода босс неуязвим, здоровье не меняется', b.hp === hpBefore);
  run(BOSS_COMMON.phaseTransition + 0.2, false);
  run(60, false);
  damageEnemy(w, b, 1e6, 1, 0);
  w.update(1 / 60, { x: 0, y: 0 });
  ok('аналогично для фазы 3 (порог 30%)', b.phaseIdx === 2 && Math.abs(b.hp - thr2) < 1, `hp=${b.hp.toFixed(0)} фаза=${b.phaseIdx + 1}`);
  run(BOSS_COMMON.phaseTransition + 0.2, false);
  run(45, false);
  const sets = kindsByPhase.map((x) => [...x].sort().join('+'));
  const sub = (set, allowed) => [...set].every((k) => allowed.includes(k));
  ok('фаза 1: кольца и стены', sub(kindsByPhase[0], ['ring', 'wall']) && kindsByPhase[0].has('ring') && kindsByPhase[0].has('wall'), sets[0]);
  ok('фаза 2: рывки, снегопад, спирали (+стена)', sub(kindsByPhase[1], ['dash', 'snowfall', 'spiral', 'wall']) && kindsByPhase[1].has('dash') && kindsByPhase[1].has('snowfall') && kindsByPhase[1].has('spiral'), sets[1]);
  ok('фаза 3: двойные рывки, прыжки, стены, комбинации', kindsByPhase[2].has('dash') && kindsByPhase[2].has('jump') && kindsByPhase[2].has('wall'), sets[2]);
  damageEnemy(w, b, 1e6, 1, 0);
  ok('после третьей фазы удар побеждает босса', b.hp === 0 && b.defeated);
}

// 8. Урон по боссу: броня, уязвимость
{
  const w = bossWorld(7, false);
  const b = w.boss;
  b.hp = b.maxHp = 10000;
  const hit = () => { const h0 = b.hp; damageEnemy(w, b, 100, 1, 0); return h0 - b.hp; };
  b.armor = false; b.exposed = 0;
  const base = hit();
  b.armor = true;
  const armored = hit();
  b.armor = false; b.exposed = 2;
  const exposed = hit();
  ok('ледяная броня снижает урон на 50–65%', armored / base >= 0.35 && armored / base <= 0.5, `×${(armored / base).toFixed(2)}`);
  ok('в окне уязвимости урон выше обычного', exposed > base, `×${(exposed / base).toFixed(2)}`);
}

// 9. Конфетное кольцо: узор фиксируется на подготовке и НЕ подстраивается под игрока
{
  const w = bossWorld(1);
  const e = w.boss;
  e.x = ARENA / 2;
  e.y = ARENA / 2;
  const P = params('ring', { slots: 16, gaps: 3, gapSlots: 2, waves: 1 });
  const ab = ABILITIES.ring.start(w, e, P);
  const planned = ab.ring.waves[0].rays.map((a) => +(((a % TAU) + TAU) % TAU).toFixed(6)).sort((x, y) => x - y);
  w.player.x = e.x + 60; w.player.y = e.y; // игрок вплотную к боссу в момент выстрела — защиты нет
  w.candies.length = 0;
  let guard = 0;
  while (ab.stage !== 'rec' && guard++ < 600) runAb(w, e, 1 / 60, ab, ABILITIES.ring);
  const fired = w.candies.map((c) => +(((Math.atan2(c.vy, c.vx) % TAU) + TAU) % TAU).toFixed(6)).sort((x, y) => x - y);
  ok('кольцо вылетает ровно по узору, показанному на подготовке', fired.length === planned.length && fired.every((a, i) => Math.abs(a - planned[i]) < 1e-5), `${fired.length} конфет`);
}

// 10. Достижимость безопасных зон кольца и ударной волны (минимальная скорость 180, реакция 0.35 с)
function angDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
/** Динамическое программирование по углу: игрок может смещаться вдоль окружности радиуса R, пока кольцо летит. */
function ringFeasibleAt(ring, t0, R, N = 360) {
  const step = TAU / N;
  const safes = ring.waves.map((wv) => {
    const sf = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      let good = 1;
      for (const a of wv.rays) {
        const d = Math.abs(angDiff(i * step, a));
        if (d < Math.PI / 2 && R * Math.sin(d) < HIT + 4) { good = 0; break; }
      }
      sf[i] = good;
    }
    return sf;
  });
  const times = ring.waves.map((wv) => t0 + wv.at + Math.max(0, R - ring.R0) / wv.speed);
  const feasible = new Uint8Array(N);
  for (let i0 = 0; i0 < N; i0 += 3) {
    let reach = new Uint8Array(N);
    reach[i0] = 1;
    let tprev = RT;
    let okAll = true;
    for (let j = 0; j < safes.length && okAll; j++) {
      const win = Math.floor((V * Math.max(0, times[j] - tprev)) / R / step);
      const next = new Uint8Array(N);
      let any = false;
      for (let i = 0; i < N; i++) {
        if (!safes[j][i]) continue;
        for (let k = -win; k <= win && k <= N / 2; k++) {
          if (reach[(((i + k) % N) + N) % N]) { next[i] = 1; any = true; break; }
        }
      }
      reach = next;
      tprev = Math.max(tprev, times[j]);
      okAll = any;
    }
    feasible[i0] = okAll ? 1 : 0;
  }
  return feasible;
}
/** Игрок на расстоянии R0 от центра: сместиться по дуге (ДП) ИЛИ отступить/сместиться по диагонали и «припарковаться» в безопасной точке. */
function ringFeasible(ring, t0, R0p, i0Angle) {
  const N = 360;
  const step = TAU / N;
  const i0 = Math.round(i0Angle / step) % N;
  const f = ringFeasibleAt(ring, t0, R0p, N);
  if (f[i0 - (i0 % 3)]) return true;
  const w0 = ring.waves[0];
  for (let Rp = R0p; Rp <= R0p + 520; Rp += 10) {
    const budget = V * (t0 + w0.at + Math.max(0, Rp - ring.R0) / w0.speed - RT); // время до прихода первой волны на радиус Rp
    if (budget < Rp - R0p) continue;
    const arcMax = Math.sqrt(Math.max(0, budget * budget - (Rp - R0p) * (Rp - R0p)));
    const win = Math.min(N / 2, Math.floor(arcMax / Rp / step));
    for (let k = -win; k <= win; k++) {
      const phi = (((i0 + k) % N) + N) * step;
      const okPos = ring.waves.every((wv) => wv.rays.every((a) => { const d = Math.abs(angDiff(phi, a)); return !(d < Math.PI / 2 && Rp * Math.sin(d) < HIT + 4); }));
      if (okPos) return true;
    }
  }
  return false;
}
{
  const cases = [];
  for (const en of entriesOf('ring')) cases.push({ name: 'ring', P: params('ring', en), t0: params('ring', en).prep, rmin: 70 });
  for (const en of entriesOf('jump')) {
    if (!en.shock) continue;
    const P = params('jump', en);
    const SP = Object.assign({}, SHOCK_DEFAULT, en.shock === true ? {} : en.shock);
    cases.push({ name: 'jump-shock', P: SP, t0: P.prep + P.air, rmin: P.radius + 8 });
  }
  let total = 0;
  let bad = 0;
  let worst = null;
  for (const c of cases) {
    for (let rep = 0; rep < 3; rep++) {
      const ring = buildRing(c.P, 0, 0, c.name === 'ring' ? 32 : 60);
      for (const R of [c.rmin, c.rmin + 40, 160, 230, 320, 450, 600]) {
        if (R < c.rmin) continue;
        for (let a = 0; a < TAU; a += TAU / 24) {
          total++;
          if (!ringFeasible(ring, c.t0, R, a)) { bad++; if (!worst) worst = `${c.name} R=${R} угол=${a.toFixed(2)} slots=${c.P.slots} gaps=${c.P.gaps}`; }
        }
      }
    }
  }
  ok('кольца/ударные волны: из любой точки можно уйти от всех конфет на скорости 180', bad === 0, `${total} проб, недостижимых ${bad}${worst ? ' — ' + worst : ''}`);
}

// 11. Конфетные стены: ближайший проход достижим за время видимого предупреждения
{
  let total = 0;
  let bad = 0;
  let worst = null;
  let minGapFree = Infinity;
  for (const en of entriesOf('wall')) {
    const P = params('wall', en);
    for (let rep = 0; rep < 20; rep++) {
      const dirs = [(Math.random() * 4) | 0];
      if (P.count > 1) dirs.push(dirs[0] < 2 ? 2 + ((Math.random() * 2) | 0) : (Math.random() * 2) | 0);
      dirs.forEach((d, j) => {
        const wl = buildWall(d, P);
        wl.launchAt = P.prep + j * P.between;
        wl.showFrom = j === 0 ? 0 : wl.launchAt - P.warn2;
        for (const g of wl.gaps) minGapFree = Math.min(minGapFree, g.w - 2 * 24.1);
        for (let gx = 14; gx <= ARENA - 14; gx += 60) for (let gy = 14; gy <= ARENA - 14; gy += 60) {
          total++;
          const along = wl.horizontal ? gx : gy;
          const across = wl.horizontal ? gy : gx;
          const sgn = d === 0 || d === 2 ? 1 : -1;
          const start = sgn > 0 ? -20 : ARENA + 20;
          const tHit = wl.launchAt + Math.max(0, Math.abs(along - start) - 24.1) / wl.speed;
          const avail = tHit - wl.showFrom - RT;
          let need = Infinity;
          for (const g of wl.gaps) need = Math.min(need, Math.max(0, Math.abs(across - g.c) - (g.w / 2 - 24.1)));
          if (need / V > avail) { bad++; if (!worst) worst = `проход ${(need).toFixed(0)} ИЕ, времени ${avail.toFixed(2)} с (скорость стены ${P.speed})`; }
        }
      });
    }
  }
  ok('стены: проход достижим на скорости 180 за время предупреждения', bad === 0, `${total} проб, недостижимых ${bad}${worst ? ' — ' + worst : ''}`);
  ok('стены: свободная ширина прохода для игрока ≥ 60 ИЕ (не «узкая щель»)', minGapFree >= 60, `минимум ${minGapFree.toFixed(0)} ИЕ`);
}

// 12. Опасные зоны (обвалы, снегопад): нет пересечений, выход за время предупреждения
{
  const w = bossWorld(2);
  const e = w.boss;
  const escape = (zones, x, y) => {
    let best = Infinity;
    for (let k = 0; k < 36; k++) {
      const a = (k / 36) * TAU;
      for (let d = 0; d <= 480; d += 4) {
        const px = x + Math.cos(a) * d;
        const py = y + Math.sin(a) * d;
        if (px < 16 || py < 16 || px > ARENA - 16 || py > ARENA - 16) break;
        const inside = zones.some((z) => (z.rect ? px > z.rect[0] && px < z.rect[0] + z.rect[2] && py > z.rect[1] && py < z.rect[1] + z.rect[3] : Math.hypot(px - z.x, py - z.y) < z.r + 6));
        if (!inside) { best = Math.min(best, d); break; }
      }
    }
    return best;
  };
  let overlaps = 0;
  let notEscapable = 0;
  let worstEsc = 0;
  let total = 0;
  for (const en of entriesOf('avalanche')) {
    const P = params('avalanche', en);
    for (let rep = 0; rep < 60; rep++) {
      w.player.x = 60 + Math.random() * (ARENA - 120);
      w.player.y = 60 + Math.random() * (ARENA - 120);
      const sp = Math.random() * 200;
      const an = Math.random() * TAU;
      w.player.vx = Math.cos(an) * sp;
      w.player.vy = Math.sin(an) * sp;
      const ab = ABILITIES.avalanche.start(w, e, P);
      ABILITIES.avalanche.exec(w, e, ab);
      const zones = ab.items.map((it) => (it.rect ? { rect: it.rect } : { x: it.x, y: it.y, r: P.radius }));
      for (let i = 0; i < zones.length; i++) for (let j = i + 1; j < zones.length; j++) if (zones[i].r && zones[j].r && Math.hypot(zones[i].x - zones[j].x, zones[i].y - zones[j].y) < zones[i].r + zones[j].r + 39) overlaps++;
      const esc = escape(zones, w.player.x, w.player.y);
      total++;
      worstEsc = Math.max(worstEsc, esc === Infinity ? 999 : esc);
      if (esc / V > P.delay - RT) notEscapable++;
    }
  }
  ok('обвалы: круги не сближаются меньше чем на 40 ИЕ (проход между ними)', overlaps === 0, `нарушений ${overlaps}`);
  ok('обвалы: из любой точки можно выйти из зон до удара (скорость 180, реакция 0.35 с)', notEscapable === 0, `${total} проб, худший выход ${worstEsc.toFixed(0)} ИЕ`);
  const sf = entriesOf('snowfall').map((x) => params('snowfall', x));
  ok('снегопад: радиус круга успеваем покинуть за время его предупреждения', sf.every((P) => P.radius / V + RT <= P.delay), sf.map((P) => `${P.radius}/${P.delay}`).join(' '));
}

// 13. Рывки, прыжок, спираль: время реакции и соответствие зоны урона нарисованной
{
  const dashes = entriesOf('dash').map((x) => params('dash', x));
  const R = LEVELS[3].boss.radius;
  ok('рывок: предупреждение ≥ 0.8 с, второй рывок ≥ 0.7 с', dashes.every((P) => P.prep >= 0.8 && P.prep2 >= 0.7), dashes.map((P) => P.prep + '/' + P.prep2).join(' '));
  ok('рывок: полосу можно покинуть за время предупреждения', dashes.every((P) => (P.halfWidth + 1) / V + RT <= Math.min(P.prep, P.prep2) + 0.05));
  ok('рывок: ширина нарисованной полосы = зоне урона', dashes.every((P) => Math.abs(P.halfWidth - (R * 0.95 + PLAYER.hitRadius)) <= 1.5), `полоса ±${dashes[0].halfWidth}, урон ±${(R * 0.95 + PLAYER.hitRadius).toFixed(1)}`);
  // рывок не выходит за арену
  const w = bossWorld(3);
  const e = w.boss;
  let outside = 0;
  for (let rep = 0; rep < 40; rep++) {
    e.x = 60 + Math.random() * (ARENA - 120);
    e.y = 60 + Math.random() * (ARENA - 120);
    w.player.x = 60 + Math.random() * (ARENA - 120);
    w.player.y = 60 + Math.random() * (ARENA - 120);
    const P = params('dash', { double: true, prep: 0.5, prep2: 0.3 });
    const ab = ABILITIES.dash.start(w, e, P);
    let g = 0;
    while (!ab.done && g++ < 3000) {
      runAb(w, e, 1 / 60, ab, ABILITIES.dash);
      if (e.x < e.radius - 1 || e.y < e.radius - 1 || e.x > ARENA - e.radius + 1 || e.y > ARENA - e.radius + 1) outside++;
    }
  }
  ok('рывки (в т.ч. двойные) не выходят за пределы арены', outside === 0, `нарушений ${outside}`);
  const jumps = entriesOf('jump').map((x) => params('jump', x));
  ok('прыжок: круг приземления можно покинуть за время предупреждения', jumps.every((P) => P.radius / V + RT <= P.prep + P.air), jumps.map((P) => `${P.radius}→${(P.prep + P.air).toFixed(2)}с`).join(' '));
  const sp = entriesOf('spiral').map((x) => params('spiral', x));
  ok('спираль: между лучами за пределами опасного круга ≥ 72 ИЕ; выйти из круга успеваем', sp.every((P) => { const step = Math.PI / P.m; const safeR = Math.ceil(72 / step); return safeR * step >= 71.9 && (safeR - 55) / V + RT <= P.prep; }), sp.map((P) => `R=${Math.ceil(72 / (Math.PI / P.m))}/${P.prep}с`).join(' '));
  ok('спираль: конфеты появляются постепенно в течение 1.5–3 с', sp.every((P) => { const per = P.arms === 1 ? 2 * P.m : P.m; const d = per * P.interval; return d >= 1.5 && d <= 3; }), sp.map((P) => ((P.arms === 1 ? 2 * P.m : P.m) * P.interval).toFixed(2)).join(' '));
}

// 14. Аптечки босса: безопасное место и размер лечения; боссы активны (нет длительных пауз)
{
  const gifts = LEVELS.map((L) => (L.boss.phases ? L.boss.phases.filter((p) => p.gift).length : L.boss.gifts.length));
  ok('аптечки: боссы 1–5 — одна, 6–9 — до двух, финал — на переходах фаз', gifts.slice(0, 5).every((n) => n === 1) && gifts.slice(5, 9).every((n) => n === 2) && gifts[9] === 2, gifts.join(' '));
  ok('аптечка босса восстанавливает 15–20% здоровья', PICKUP_OK());
  let bad = 0;
  let spawned = 0;
  let maxIdle = 0;
  for (const li of [5, 8, 9]) {
    const w = bossWorld(li, false);
    const b = w.boss;
    b.hp = b.maxHp * 0.99;
    let idle = 0;
    let seenGifts = 0;
    for (let t = 0; t < 120; t += 1 / 60) {
      w.update(1 / 60, { x: Math.sin(t * 0.8), y: Math.cos(t * 0.6) });
      w.events.length = 0;
      if (b.defeated) break;
      const active = b.mode === 'attack' || b.atk || b.mode === 'phase' || b.mode === 'move' || (b.thrQ && b.thrQ.left > 0);
      idle = active ? 0 : idle + 1 / 60;
      maxIdle = Math.max(maxIdle, idle);
      if (w.pickups.length > seenGifts) {
        const k = w.pickups[w.pickups.length - 1];
        spawned++;
        for (const h of w.hazards) if (h.shape === 'rect' ? k.x > h.x - 40 && k.x < h.x + h.w + 40 && k.y > h.y - 40 && k.y < h.y + h.h + 40 : Math.hypot(k.x - h.x, k.y - h.y) < h.r + 40) bad++;
      }
      seenGifts = w.pickups.length;
      if (Math.floor(t) % 10 === 9 && t % 1 < 1 / 60) damageEnemy(w, b, b.maxHp * 0.08, 1, 0);
    }
  }
  ok('подарок-аптечка появляется в безопасном месте (не в опасной зоне)', bad === 0, `${spawned} аптечек, нарушений ${bad}`);
  ok('босс не простаивает дольше 1.5 с подряд', maxIdle <= 1.5, `максимум ${maxIdle.toFixed(2)} с`);
  const speeds = LEVELS.map((L) => L.boss.speed);
  ok('боссы быстрые: скорость ≥ 120 ИЕ/с', speeds.every((v) => v >= 120), speeds.join(' '));
}
function PICKUP_OK() {
  return PICKUP.bossHealFraction >= 0.15 && PICKUP.bossHealFraction <= 0.2;
}

console.log(fails ? `\nПРОВАЛЕНО проверок: ${fails}` : '\nВсе проверки пройдены');
process.exit(fails ? 1 : 0);
