// Система улучшений: 3 характеристики × 6 ячеек = 18 очков, по 2 очка после уровней 1–9.
import { PLAYER, TOTAL_LEVELS } from './config.js';

export const STAT_IDS = ['speed', 'health', 'power'];

export const STAT_INFO = {
  speed: { id: 'speed', title: 'Скорость', color: '#1fb6ff' },
  health: { id: 'health', title: 'Здоровье', color: '#ff4d6d' },
  power: { id: 'power', title: 'Сила броска', color: '#ffb02e' },
};

export const MAX_POINTS_TOTAL = STAT_IDS.length * PLAYER.maxUpgrades; // 18

export function emptyUpgrades() {
  return { speed: 0, health: 0, power: 0 };
}

export function sanitizeUpgrades(up) {
  const out = emptyUpgrades();
  if (up && typeof up === 'object') {
    for (const id of STAT_IDS) {
      const v = Math.floor(Number(up[id]));
      out[id] = Number.isFinite(v) ? Math.max(0, Math.min(PLAYER.maxUpgrades, v)) : 0;
    }
  }
  return out;
}

export function totalUpgrades(up) {
  return STAT_IDS.reduce((s, id) => s + (up[id] || 0), 0);
}

/** Числовые значения характеристик для заданного числа ячеек. */
export function statValues(id, n) {
  const { base, step } = PLAYER;
  switch (id) {
    case 'speed':
      return { main: base.speed + step.speed * n };
    case 'health':
      return { main: base.health + step.health * n };
    default:
      return { main: base.damage + step.damage * n, range: base.range + step.range * n };
  }
}

export function computePlayerStats(up) {
  const u = sanitizeUpgrades(up);
  const p = statValues('power', u.power);
  return {
    speed: statValues('speed', u.speed).main,
    maxHp: statValues('health', u.health).main,
    damage: p.main,
    range: p.range,
  };
}

/** Автораспределение очков (для отладки): по кругу между характеристиками. */
export function autoUpgradesForLevel(level) {
  const up = emptyUpgrades();
  let pts = Math.min(MAX_POINTS_TOTAL, Math.max(0, (level - 1) * PLAYER.pointsPerLevel));
  let i = 0;
  while (pts > 0) {
    const id = STAT_IDS[i % 3];
    if (up[id] < PLAYER.maxUpgrades) {
      up[id]++;
      pts--;
    }
    i++;
  }
  return up;
}

export function pointsAwardedAfter(level) {
  return level < TOTAL_LEVELS ? PLAYER.pointsPerLevel : 0;
}
