// Симулятор баланса: боты проходят уровни / бои с боссами без графики и звука (чистая логика из src/game/sim).
//
//   Обычный режим (уровни целиком):
//     node scripts/simulate.mjs [--runs=20] [--levels=1,2,...] [--bots=still,circle,poor,casual,expert]
//                               [--upg=balanced,speed,health,power] [--jobs=N] [--out=result.json]
//   Режим боссов (только бой с боссом, без обычной волны):
//     node scripts/simulate.mjs --boss [--levels=1..10] [--bots=casual] [--hp=1,0.75,0.5]
//                               [--start=center,corner,random] [--upg=balanced,speed,health,power] [--runs=30]
//
// Профили поведения:
//   still   — полностью неподвижный игрок
//   circle  — постоянно бежит по кругу вдоль границ арены, не глядя на угрозы
//   poor    — неопытный: медленная реакция, замечает угрозы поздно и вблизи
//   casual  — обычный казуальный игрок
//   expert  — опытный игрок
//   oracle  — проверка честности: минимальная скорость (180), реакция человека 0.35 с, горизонт 1.2 с;
//             видит только то, что показано игроку (зоны, полосы, лучи кольца/стен, уже летящие конфеты)
// Боты НЕ знают будущих атак сверх визуальных предупреждений (ab.preview / ab.lane / опасные зоны).
// Для сравнения со старой версией: SIM_SRC=/путь/к/старому/src node scripts/simulate.mjs ...
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { randomBytes } from 'node:crypto';
import { mulberry32 } from '../src/game/util.js';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = process.env.SIM_SRC ? path.resolve(process.env.SIM_SRC) : path.resolve(here, '../src');
const load = (p) => import(pathToFileURL(path.join(SRC, p)).href);

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const m = /^--([^=]+)=?([\s\S]*)$/.exec(a);
    return m ? [m[1], m[2] === '' ? true : m[2]] : [a, true];
  }),
);

const BOTS = {
  still: { kind: 'still' },
  circle: { kind: 'circle' },
  poor: { kind: 'ai', react: 0.5, notice: 0.45, sense: 230, noise: 30, horizon: 0.45 },
  casual: { kind: 'ai', react: 0.3, notice: 0.28, sense: 320, noise: 12, horizon: 0.55 },
  expert: { kind: 'ai', react: 0.1, notice: 0.1, sense: 470, noise: 2, horizon: 0.8 },
  oracle: { kind: 'ai', react: 0.08, notice: 0.35, sense: 900, noise: 0, horizon: 1.2 },
};

async function runTask(task) {
  const identity = JSON.stringify([task.boss || false, task.bot, task.upg, task.hp, task.start, task.level]);
  let hash = task.seed >>> 0;
  for (const c of identity) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0;
  let botRandom;
  const resetRandom = (run) => {
    Math.random = mulberry32((hash + Math.imul(run + 1, 0x9e3779b9)) >>> 0);
    botRandom = mulberry32((hash ^ Math.imul(run + 1, 0x85ebca6b)) >>> 0);
  };
  const { World } = await load('game/sim/world.js');
  const { computePlayerStats, autoUpgradesForLevel, emptyUpgrades } = await load('game/upgrades.js');
  const { ARENA, PLAYER } = await load('game/config.js');


  function observe(w) {
    if (!task.telemetry) return;
    const d = w.diagnostics ||= { waveSeconds:0, exposedSeconds:0, phases:{} };
    if (w.phase === 'wave') d.waveSeconds += 1/60;
    const b=w.boss;
    if (w.phase === 'boss' && b) {
      d.phases[b.phaseIdx+1] = (d.phases[b.phaseIdx+1] || 0) + 1/60;
      if (b.exposed > 0 && !b.armor) d.exposedSeconds += 1/60;
    }
  }
  function collect(R, diagnostics, stats) {
    if (!task.telemetry) return;
    const d = R.diagnostics ||= { waveSeconds:0, exposedSeconds:0, entryCount:0, entryBefore:0, entryAfter:0, entryBelow75:0, phases:{} };
    if (diagnostics) {
      d.waveSeconds += diagnostics.waveSeconds; d.exposedSeconds += diagnostics.exposedSeconds;
      for (const [phase,seconds] of Object.entries(diagnostics.phases)) d.phases[phase]=(d.phases[phase]||0)+seconds;
    }
    const hp=stats.entryHealth;
    if (hp) { d.entryCount++; d.entryBefore += hp.before/hp.max; d.entryAfter += hp.after/hp.max; if(hp.after/hp.max<0.75)d.entryBelow75++; }
  }

  function upgradesFor(strategy, level) {
    if (strategy === 'balanced') return autoUpgradesForLevel(level);
    if (strategy === 'none') return emptyUpgrades();
    const order = { speed: ['speed', 'health', 'power'], health: ['health', 'power', 'speed'], power: ['power', 'speed', 'health'] }[strategy];
    const up = emptyUpgrades();
    let left = (level - 1) * PLAYER.pointsPerLevel;
    for (const id of order) {
      const add = Math.min(6, left);
      up[id] = add;
      left -= add;
    }
    return up;
  }

  function makeAI(skill) {
    let dir = { x: 0, y: 0 };
    let timer = 0;
    const cands = [{ x: 0, y: 0 }];
    for (let i = 0; i < 16; i++) cands.push({ x: Math.cos((i / 16) * Math.PI * 2), y: Math.sin((i / 16) * Math.PI * 2) });
    const steps = [];
    for (let t = 0.1; t <= skill.horizon + 0.01; t += 0.1) steps.push(+t.toFixed(2));
    return function (w) {
      timer -= 1 / 60;
      if (timer > 0) return dir;
      timer = skill.react * (0.7 + 0.6 * botRandom());
      const p = w.player;
      let tgt = null;
      let td = Infinity;
      for (const e of w.enemies) {
        if (e.defeated || e.entering || e.airborne) continue;
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d < td) { td = d; tgt = e; }
      }
      const boss = w.boss;
      const ab = boss && boss.ab;
      const seen = w.candies.filter((k) => k.age >= skill.notice && Math.hypot(k.x - p.x, k.y - p.y) < skill.sense);
      const hz = w.hazards.filter((h) => h.t >= skill.notice * 0.6);
      // предупреждения, видимые игроку: лучи кольца/стен и ударной волны (показаны заранее), полоса рывка, зона спирали
      const abSeen = ab && ab.age >= skill.notice;
      const shots = abSeen && ab.preview && ab.preview.shots ? ab.preview.shots.filter((s) => ab.age >= (s.show || 0) + skill.notice * 0.5) : [];
      const lane = abSeen && ab.id === 'dash' && ab.lane && ab.lane.show ? ab.lane : null;
      const disk = abSeen && ab.preview && ab.preview.disk;
      const heart = p.hp < p.maxHp * 0.7 && w.pickups.length ? w.pickups[0] : null;
      let best = dir;
      let bestCost = Infinity;
      for (const c of cands) {
        let cost = botRandom() * skill.noise;
        let ex = p.x;
        let ey = p.y;
        for (const t of steps) {
          ex = Math.min(ARENA - 16, Math.max(16, p.x + c.x * p.speed * t));
          ey = Math.min(ARENA - 16, Math.max(16, p.y + c.y * p.speed * t));
          for (const k of seen) {
            const d = Math.hypot(k.x + k.vx * t - ex, k.y + k.vy * t - ey);
            const thr = k.r + p.hit + 14;
            if (d < thr) cost += 30 + (thr - d) * 6;
          }
          for (const s of shots) {
            const tt = ab.age + t - s.at;
            if (tt < 0) continue;
            const d = Math.hypot(s.x + s.vx * tt - ex, s.y + s.vy * tt - ey);
            if (d < 14.3 + p.hit + 10) cost += 40 + (36 - d) * 4;
          }
          for (const h of hz) {
            if (t < h.dur - h.t - 0.05) continue;
            const inside = h.shape === 'rect' ? ex > h.x - 14 && ex < h.x + h.w + 14 && ey > h.y - 14 && ey < h.y + h.h + 14 : Math.hypot(h.x - ex, h.y - ey) < h.r + 16;
            if (inside) cost += 200;
          }
          if (lane) {
            const rx = ex - lane.sx;
            const ry = ey - lane.sy;
            const along = rx * lane.dx + ry * lane.dy;
            const perp = Math.abs(-rx * lane.dy + ry * lane.dx);
            if (along > -50 && along < lane.len + 50 && perp < lane.hw + 22) cost += 60;
          }
          if (disk && Math.hypot(ex - disk.x, ey - disk.y) < disk.r) cost += 10;
        }
        for (const h of hz) {
          if (h.shape === 'rect') {
            if (ex > h.x && ex < h.x + h.w && ey > h.y && ey < h.y + h.h) cost += 60;
          } else {
            const d = Math.hypot(h.x - ex, h.y - ey);
            if (d < h.r + 30) cost += (h.r + 30 - d) * 3;
          }
        }
        if (lane) {
          const rx = ex - lane.sx;
          const ry = ey - lane.sy;
          const along = rx * lane.dx + ry * lane.dy;
          const perp = Math.abs(-rx * lane.dy + ry * lane.dx);
          if (along > -50 && along < lane.len + 50 && perp < lane.hw + 30) cost += 200 - perp;
        }
        const wall = Math.min(ex, ey, ARENA - ex, ARENA - ey);
        if (wall < 60) cost += (60 - wall) * 1.5;
        for (const e of w.enemies) {
          if (e.defeated) continue;
          const d = Math.hypot(e.x - ex, e.y - ey);
          const m = e.radius + (e.isBoss ? 110 : 70);
          if (d < m) cost += (m - d) * (e.isBoss ? 2.2 : 0.8); // тела боссов обходят шире: контакт — ошибка игрока
        }
        if (tgt) {
          const d = Math.hypot(tgt.x - ex, tgt.y - ey);
          const ideal = Math.min(p.range * 0.85, 240);
          if (d > ideal) cost += (d - ideal) * 0.25;
        }
        if (heart) cost += Math.hypot(heart.x - ex, heart.y - ey) * 0.3;
        if (cost < bestCost) { bestCost = cost; best = c; }
      }
      dir = best;
      return dir;
    };
  }

  function makeBot(name) {
    const b = BOTS[name];
    if (b.kind === 'still') return () => ({ x: 0, y: 0 });
    if (b.kind === 'circle') {
      let idx = 0;
      const pts = [[100, 100], [ARENA - 100, 100], [ARENA - 100, ARENA - 100], [100, ARENA - 100]];
      return (w) => {
        const p = w.player;
        let [tx, ty] = pts[idx];
        if (Math.hypot(tx - p.x, ty - p.y) < 40) { idx = (idx + 1) % 4; [tx, ty] = pts[idx]; }
        const d = Math.hypot(tx - p.x, ty - p.y) || 1;
        return { x: (tx - p.x) / d, y: (ty - p.y) / d };
      };
    }
    return makeAI(b);
  }

  // ------------------------------ обычный режим: уровень целиком ------------------------------
  function runLevel(li) {
    const w = new World({ levelIndex: li, stats: computePlayerStats(upgradesFor(task.upg, li + 1)) });
    const bot = makeBot(task.bot);
    const dt = 1 / 60;
    let t = 0;
    let bossT = null;
    let dmgAtBoss = 0;
    let maxCandies = 0;
    const out = (won, where) => ({ won, where, t, bossT, dmg: w.stats.damageTaken, maxCandies, bossDmg: bossT === null ? null : w.stats.damageTaken - dmgAtBoss, s: w.stats, diagnostics:w.diagnostics, regKills: w.stats.kills - (bossT !== null && w.boss && w.boss.defeated ? 1 : 0) });
    while (t < 480) {
      observe(w);
      w.update(dt, bot(w));
      w.events.length = 0;
      t += dt;
      if (w.candies.length > maxCandies) maxCandies = w.candies.length;
      if (w.phase === 'boss' && bossT === null) { bossT = t; dmgAtBoss = w.stats.damageTaken; }
      if (w.phase === 'lost' && w.lostT > 0.05) return out(false, bossT === null ? 'wave' : 'boss');
      if (w.done) return out(true, 'done');
    }
    return out(false, 'timeout');
  }

  // ------------------------------ режим боссов: только бой с боссом ------------------------------
  function runBoss(li) {
    const w = new World({ levelIndex: li, stats: computePlayerStats(upgradesFor(task.upg, li + 1)) });
    w.director.queue.length = 0; // обычной волны нет: сразу «Приближается босс!»
    w.noEntryHeal = true; // здоровье в начале боя — ровно заданное (без «передышки» перед боссом)
    const p = w.player;
    p.hp = Math.max(1, Math.round(p.maxHp * (task.hp || 1)));
    const pos = { center: [ARENA / 2, ARENA * 0.68], corner: [90, ARENA - 90], random: [100 + Math.random() * (ARENA - 200), 100 + Math.random() * (ARENA - 200)] }[task.start || 'center'];
    p.x = pos[0];
    p.y = pos[1];
    const bot = makeBot(task.bot);
    let t = 0;
    let stuck = 0;
    while (t < 360) {
      observe(w);
      w.update(1 / 60, bot(w));
      w.events.length = 0;
      t += 1 / 60;
      if (w.phase === 'lost' && w.lostT > 0.05) return { won: false, w, t };
      if (w.done) return { won: true, w, t };
      if (w.boss) stuck = 0; else stuck += 1 / 60;
    }
    return { won: false, w, t, timeout: true };
  }

  if (task.boss) {
    const R = { n: task.runs, wins: 0, durWin: 0, durAll: 0, dmg: 0, dmgBy: {}, uses: {}, heals: 0, active: 0, passive: 0, armorT: 0, timeouts: 0, hpLeft: 0 };
    for (let r = 0; r < task.runs; r++) {
      resetRandom(r);
      const o = runBoss(task.level - 1);
      const s = o.w.stats;
      collect(R,o.w.diagnostics,s);
      const dur = (s.bossEnd !== null ? s.bossEnd : o.w.time) - (s.bossStart !== null ? s.bossStart : o.w.time);
      if (o.won) { R.wins++; R.durWin += dur; }
      if (o.timeout) R.timeouts++;
      R.durAll += dur;
      R.dmg += s.damageTaken;
      R.heals += s.heals || 0;
      R.active += s.bossActive || 0;
      R.passive += s.bossPassive || 0;
      R.armorT += s.armorT || 0;
      for (const [k, v] of Object.entries(s.dmgBy || {})) R.dmgBy[k] = (R.dmgBy[k] || 0) + v;
      for (const [k, v] of Object.entries(s.uses || {})) R.uses[k] = (R.uses[k] || 0) + v;
    }
    return { task, R };
  }

  const R = { wins: 0, n: task.runs, tWin: 0, tAll: 0, dmgAll: 0, heals: 0, candies: 0, spawned: 0, diedNoAttack: 0, kills: 0, fSum: 0, fN: 0, fRange: 0, waveLoss: 0, bossLoss: 0, timeout: 0, maxCandies: 0, bossT: 0, bossN: 0, bossDmg: 0, bossReached: 0 };
  for (let r = 0; r < task.runs; r++) {
    resetRandom(r);
    const o = runLevel(task.level - 1);
    collect(R,o.diagnostics,o.s);
    R.dmgBy ||= {};
    for (const [k,v] of Object.entries(o.s.dmgBy)) R.dmgBy[k] = (R.dmgBy[k] || 0) + v;
    if (o.won) { R.wins++; R.tWin += o.t; }
    else if (o.where === 'wave') R.waveLoss++;
    else if (o.where === 'boss') R.bossLoss++;
    else R.timeout++;
    R.tAll += o.t;
    R.dmgAll += o.dmg;
    R.heals += o.s.heals || 0;
    R.candies += o.s.candies || 0;
    R.spawned += o.s.spawned || 0;
    R.diedNoAttack += o.s.diedNoAttack || 0;
    R.kills += o.regKills;
    R.fSum += o.s.firstAttackSum || 0;
    R.fN += o.s.firstAttackN || 0;
    R.fRange += o.s.firstInRangeSum || 0;
    R.maxCandies = Math.max(R.maxCandies, o.maxCandies);
    if (o.bossDmg !== null) { R.bossDmg += o.bossDmg; R.bossReached++; }
    if (o.bossT !== null) { R.bossT += (o.won ? o.t - o.bossT : 0); R.bossN += o.won ? 1 : 0; }
  }
  return { task, R };
}

// -------------------------------- запуск --------------------------------
if (args.child) {
  const res = await runTask(JSON.parse(args.child));
  process.stdout.write('@@' + JSON.stringify(res) + '\n');
  process.exit(0);
}

const bossMode = !!args.boss;
const runs = Number(args.runs || (bossMode ? 30 : 10));
const levels = (args.levels ? String(args.levels).split(',') : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]).map(Number);
const bots = String(args.bots || (bossMode ? 'casual' : 'still,circle,poor,casual,expert')).split(',');
const upgs = String(args.upg || 'balanced').split(',');
const hps = String(args.hp || '1').split(',').map(Number);
const starts = String(args.start || 'center').split(',');
const jobs = Number(args.jobs || os.cpus().length);
const seed = args.seed === undefined ? randomBytes(4).readUInt32LE() : Number(args.seed);
if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff ||
    !Number.isInteger(runs) || runs < 1 || !Number.isInteger(jobs) || jobs < 1 ||
    levels.some((n) => !Number.isInteger(n) || n < 1 || n > 10) ||
    bots.some((b) => !BOTS[b]) || upgs.some((u) => !['balanced','speed','health','power','none'].includes(u)) ||
    hps.some((hp) => !Number.isFinite(hp) || hp <= 0 || hp > 1) ||
    starts.some((s) => !['center','corner','random'].includes(s))) throw new Error('Некорректные параметры симуляции');
console.log(`seed=${seed}`);

const tasks = [];
if (bossMode) {
  for (const bot of bots) for (const upg of upgs) for (const hp of hps) for (const start of starts) for (const level of levels) tasks.push({ boss: true, bot, upg, hp, start, level, runs });
} else {
  for (const bot of bots) for (const upg of upgs) for (const level of levels) tasks.push({ bot, upg, level, runs });
}
const results = [];
for (const task of tasks) { task.seed = seed; if(args.telemetry)task.telemetry=true; }
let next = 0;
let active = 0;
await new Promise((resolve, reject) => {
  const pump = () => {
    while (active < jobs && next < tasks.length) {
      const task = tasks[next++];
      active++;
      const ch = spawn(process.execPath, [fileURLToPath(import.meta.url), '--child=' + JSON.stringify(task)], { env: process.env });
      let buf = '';
      ch.on('error', reject);
      ch.stdout.on('data', (d) => (buf += d));
      ch.stderr.on('data', (d) => process.stderr.write(d));
      ch.on('close', (code) => {
        active--;
        const line = buf.split('\n').find((l) => l.startsWith('@@'));
        if (code !== 0 || !line) { reject(new Error(`Worker failed: ${code}`)); return; }
        if (line) results.push(JSON.parse(line.slice(2)));
        if (next >= tasks.length && active === 0) resolve();
        else pump();
      });
    }
  };
  pump();
});

results.sort((a, b) => tasks.findIndex((t) => JSON.stringify(t) === JSON.stringify(a.task)) - tasks.findIndex((t) => JSON.stringify(t) === JSON.stringify(b.task)));
if (args.out) fs.writeFileSync(String(args.out), JSON.stringify(results, null, 1));
const pct = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '-');

if (bossMode) {
  for (const bot of bots) for (const upg of upgs) for (const hp of hps) for (const start of starts) {
    console.log(`\n=== БОССЫ · бот: ${bot} · прокачка: ${upg} · здоровье в начале: ${Math.round(hp * 100)}% · старт: ${start} · боёв на босса: ${runs} ===`);
    console.log('ур | побед | бой(с) | урон/с | аптечки | активность | броня(с) | применения за бой | урон по источникам (за бой)');
    for (const level of levels) {
      const r = results.find((x) => x.task.bot === bot && x.task.upg === upg && x.task.hp === hp && x.task.start === start && x.task.level === level);
      if (!r) continue;
      const R = r.R;
      const dur = R.wins ? R.durWin / R.wins : R.durAll / R.n;
      const dps = R.durAll ? R.dmg / R.durAll : 0;
      const act = R.active + R.passive ? R.active / (R.active + R.passive) : 0;
      const uses = Object.entries(R.uses).map(([k, v]) => `${k}:${(v / R.n).toFixed(1)}`).join(' ');
      const by = Object.entries(R.dmgBy).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${(v / R.n).toFixed(0)}`).join(' ');
      console.log([String(level).padStart(2), pct(R.wins, R.n).padStart(5), dur.toFixed(0).padStart(6), dps.toFixed(1).padStart(6), (R.heals / R.n).toFixed(1).padStart(7), (act * 100).toFixed(0).padStart(9) + '%', (R.armorT / R.n).toFixed(1).padStart(8), uses, '| ' + by + (R.timeouts ? ` (таймаутов ${R.timeouts})` : '')].join(' | '));
    }
  }
} else {
  for (const bot of bots) {
    for (const upg of upgs) {
      console.log(`\n=== бот: ${bot} · прокачка: ${upg} · прогонов на уровень: ${runs} ===`);
      console.log('ур | победы | время(с) | урон | аптечки | конфет | атаковали | 1-я атака(с) от спавна / от входа в радиус | пораж.волна/босс | босс: время(с)/урон | до босса | побед|достигших | макс.конфет');
      let total = 0;
      for (const level of levels) {
        const r = results.find((x) => x.task.bot === bot && x.task.upg === upg && x.task.level === level);
        if (!r) continue;
        const R = r.R;
        const tWin = R.wins ? R.tWin / R.wins : NaN;
        if (R.wins) total += tWin;
        console.log(
          [
            String(level).padStart(2),
            pct(R.wins, R.n).padStart(6),
            (R.wins ? tWin.toFixed(0) : '-').padStart(8),
            (R.dmgAll / R.n).toFixed(0).padStart(4),
            (R.heals / R.n).toFixed(1).padStart(7),
            (R.candies / R.n).toFixed(0).padStart(6),
            pct(R.kills - R.diedNoAttack, R.kills).padStart(9),
            (R.fN ? (R.fSum / R.fN).toFixed(2) + ' / ' + (R.fRange / R.fN).toFixed(2) : '-').padStart(12),
            `${R.waveLoss}/${R.bossLoss}${R.timeout ? ' (+' + R.timeout + ' таймаут)' : ''}`.padStart(16),
            ((R.bossN ? (R.bossT / R.bossN).toFixed(0) : '-') + '/' + (R.bossReached ? (R.bossDmg / R.bossReached).toFixed(0) : '-')).padStart(10),
            pct(R.n - R.waveLoss, R.n).padStart(8),
            pct(R.wins, R.bossLoss + R.wins).padStart(10),
            String(R.maxCandies).padStart(10),
          ].join(' | '),
        );
      }
      console.log(`сумма средних времён побед по уровням: ${(total / 60).toFixed(1)} мин (без экранов улучшений)`);
    }
  }
}
