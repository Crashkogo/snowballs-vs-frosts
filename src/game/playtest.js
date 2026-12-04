// Локальная диагностика. Не импортирует DOM, не пишет в хранилища и не меняет баланс.
import { mulberry32 } from './util.js';
import { autoUpgradesForLevel, emptyUpgrades } from './upgrades.js';

export function scenarioOptions(raw = {}) {
  const level = Number(raw.level ?? 1), seed = Number(raw.seed ?? 42), hp = Number(raw.hp ?? 1);
  const strategy = raw.strategy ?? 'balanced', mode = raw.mode ?? 'level';
  if (!Number.isInteger(level) || level < 1 || level > 10 || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff ||
      ![1, 0.75, 0.5, 0.25].includes(hp) || !['balanced','speed','health','power','manual'].includes(strategy) || !['level','boss'].includes(mode)) {
    throw new Error('Проверьте уровень, seed (0…4294967295), здоровье и стратегию');
  }
  return { level, seed, hp, strategy, mode };
}

export function scenarioUpgrades(strategy, level) {
  if (strategy === 'balanced') return autoUpgradesForLevel(level);
  const order = { speed:['speed','health','power'], health:['health','power','speed'], power:['power','speed','health'] }[strategy];
  if (!order) throw new Error('Неизвестная стратегия');
  const up = emptyUpgrades();
  let left = Math.max(0, Math.min(18, (level - 1) * 2));
  for (const id of order) { up[id] = Math.min(6,left); left -= up[id]; }
  return up;
}

// Только синхронный вызов мира: восстановление RNG гарантировано и при исключении.
export function withRandom(random, action) {
  if (!random) return action();
  const previous = Math.random;
  Math.random = random;
  try { return action(); } finally { Math.random = previous; }
}

export class Playtest {
  constructor(options) {
    this.options = scenarioOptions(options);
    this.random = mulberry32(this.options.seed);
    this.waveTime = 0;
    this.phases = {};
    this.result = 'running';
    this.report = null;
  }
  update(world, dt, movement) {
    this.usedGod ||= world.invincible;
    const phase = world.phase, boss = world.boss;
    const phaseIdx = boss?.phaseIdx ?? null;
    const damage = world.stats.damageTaken;
    withRandom(this.random, () => world.update(dt, movement));
    if (phase === 'wave' && !world.hold) this.waveTime += dt;
    if (phase === 'boss' && phaseIdx !== null && !world.hold) {
      const p = this.phases[phaseIdx + 1] ||= { seconds:0, damage:0 };
      p.seconds += dt; p.damage += world.stats.damageTaken - damage;
    }
  }
  snapshot(world, upgrades) {
    const s = world.stats, p = world.player, b = world.boss;
    return {
      schema:1, scenario:{...this.options}, upgrades:{...upgrades},
      player:{speed:p.speed,maxHp:p.maxHp,damage:p.damage,range:p.range},
      result:this.result, invincible:world.invincible, usedInvincibility:!!this.usedGod,
      seconds:s.playerDownAt ?? s.bossEnd ?? world.time, waveSeconds:this.waveTime,
      bossSeconds:s.bossStart === null ? 0 : (s.bossEnd ?? s.playerDownAt ?? world.time) - s.bossStart,
      entryHealth:s.entryHealth ?? null,
      damage:s.damageTaken, damageBy:{...s.dmgBy}, heals:s.heals,
      abilityUses:{...s.uses}, bossActive:s.bossActive, bossPassive:s.bossPassive,
      armorSeconds:s.armorT, phases:structuredClone(this.phases),
      activeAbility:b?.ab?.id ?? null,
      defeatCause:p.down ? (s.lastDamageSource ?? 'unknown') : null,
      note:'Seed воспроизводит RNG при одинаковых шагах времени и вводе; это не запись управления. seconds включают вход/выход, waveSeconds — только wave.',
    };
  }
  finish(world, upgrades, result) {
    if (this.report) return this.report;
    this.result = result;
    this.report = this.snapshot(world, upgrades);
    return this.report;
  }
}
