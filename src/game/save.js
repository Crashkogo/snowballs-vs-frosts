// Сохранения в localStorage с версионированием и защитой от повреждённых данных.
import { SAVE_KEY, SAVE_VERSION, TOTAL_LEVELS, PLAYER } from './config.js';
import { sanitizeUpgrades, totalUpgrades, MAX_POINTS_TOTAL } from './upgrades.js';

export function defaultSave() {
  return {
    version: SAVE_VERSION,
    level: 1, // уровень, который нужно проходить дальше
    upgrades: { speed: 0, health: 0, power: 0 }, // подтверждённые улучшения
    points: 0, // нераспределённые очки (если уровень пройден, а улучшения ещё не выбраны)
    screen: 'level', // 'level' | 'upgrades'
    completed: false, // игра пройдена
    started: false, // начато ли прохождение (для кнопки «Продолжить»)
    tutorialSeen: false,
    bossTipSeen: false,
    settings: { music: true, sfx: true },
    stats: { levels: 0, kills: 0, throws: 0, time: 0, retries: 0 },
  };
}

const num = (v, min, max, def) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def;
};

/** Приводит любые данные к корректному виду, либо возвращает null. */
export function sanitizeSave(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.version !== SAVE_VERSION) return null; // здесь же можно добавить миграции старых версий
  const d = defaultSave();
  d.level = num(raw.level, 1, TOTAL_LEVELS, 1);
  d.upgrades = sanitizeUpgrades(raw.upgrades);
  // level — следующий уровень, в том числе на экране улучшений.
  // При нехватке ячеек возвращаем заработанные очки на выбор игроку.
  const earned = (d.level - 1) * PLAYER.pointsPerLevel;
  let excess = totalUpgrades(d.upgrades) - earned;
  // Повреждённые лишние ячейки снимаем в обратном порядке кругового автораспределения.
  while (excess > 0) {
    for (const id of ['power', 'health', 'speed']) {
      if (excess > 0 && d.upgrades[id] > 0) { d.upgrades[id]--; excess--; }
    }
  }
  d.points = Math.min(MAX_POINTS_TOTAL, earned) - totalUpgrades(d.upgrades);
  d.screen = d.points > 0 ? 'upgrades' : 'level';
  d.completed = raw.completed === true && d.level === TOTAL_LEVELS && d.points === 0;
  d.started = raw.started === true || d.level > 1 || d.screen === 'upgrades';
  d.tutorialSeen = raw.tutorialSeen === true;
  d.bossTipSeen = raw.bossTipSeen === true;
  const s = raw.settings || {};
  d.settings = { music: s.music !== false, sfx: s.sfx !== false };
  const st = raw.stats || {};
  d.stats = {
    levels: num(st.levels, 0, 99, 0),
    kills: num(st.kills, 0, 99999, 0),
    throws: num(st.throws, 0, 999999, 0),
    time: num(st.time, 0, 99999999, 0),
    retries: num(st.retries, 0, 99999, 0),
  };
  return d;
}

export function loadSave(debug = false) {
  try {
    const txt = (debug ? window.sessionStorage : window.localStorage).getItem(SAVE_KEY + (debug ? '.debug' : ''));
    if (!txt) return defaultSave();
    const s = sanitizeSave(JSON.parse(txt));
    return s || defaultSave();
  } catch (e) {
    return defaultSave();
  }
}

export function writeSave(save, debug = false) {
  try {
    (debug ? window.sessionStorage : window.localStorage).setItem(SAVE_KEY + (debug ? '.debug' : ''), JSON.stringify(save));
    return true;
  } catch (e) {
    return false; // приватный режим / переполнение — игра продолжает работать без сохранения
  }
}

/** Новая игра: сбрасывает прогресс, но сохраняет настройки звука и факт прохождения обучения. */
export function freshGame(prev) {
  const d = defaultSave();
  if (prev) {
    d.settings = Object.assign({}, prev.settings);
    d.tutorialSeen = prev.tutorialSeen;
    d.bossTipSeen = prev.bossTipSeen;
  }
  return d;
}
