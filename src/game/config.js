// =====================================================================
//  ЦЕНТРАЛИЗОВАННЫЙ КОНФИГ БАЛАНСА «Снежки против Морозов»
//  Все числа игрока, врагов, боссов, уровней, аптечек и обучения — здесь.
//  Единицы: «игровые единицы» (ИЕ), время — секунды.
// =====================================================================

export const GAME_TITLE = 'Снежки против Морозов';
export const SAVE_VERSION = 1;
export const SAVE_KEY = 'snezhki-vs-morozy.save';
export const TOTAL_LEVELS = 10;

// Логическая арена — квадрат ARENA × ARENA. Размеры персонажей и дальность атак от неё не зависят.
export const ARENA = 920;
export const DECOR_MARGIN = 46;
// Сколько декора вокруг арены обязательно остаётся на экране (ИЕ): сверху — гирлянда и шкала босса,
// снизу — подарки и ёлки, по бокам — ограда. Остальное пространство экрана занимает лес.
export const VIEW = { top: 52, bottom: 40, side: 24, maxScale: 2.2, spriteBoostRef: 0.62, spriteBoostMax: 1.35 };

export const LIMITS = {
  maxEnemyCandies: 44, // максимум конфет в полёте, пока их запускают обычные Деды Морозы
  maxParticles: 560,
  maxFloaters: 36,
  maxFootprints: 70,
  maxDelta: 1 / 20, // ограничение dt на кадр (защита после возврата во вкладку)
};

// ------------------------------- ИГРОК -------------------------------
export const PLAYER = {
  bodyRadius: 14, // радиус «тела» (для столкновений с врагами)
  hitRadius: 12, // радиус попадания конфет (чуть меньше визуального — честнее)
  base: { speed: 180, health: 100, damage: 18, range: 280 },
  step: { speed: 12, health: 15, damage: 3, range: 25 },
  maxUpgrades: 6, // ячеек у каждой характеристики
  pointsPerLevel: 2, // очков улучшения после уровней 1–9
  attackInterval: 0.7, // секунд между бросками
  snowball: { speed: 560, radius: 9, rangePad: 30, leadFactor: 0.75 },
  invulnTime: 0.7, // неуязвимость после попадания
  accel: 20, // плавность разгона
  stepDistance: 26, // расстояние между следами
  footprintLife: 2.5, // секунд жизни следа
};

// ------------------------------ АПТЕЧКИ ------------------------------
//  Шанс падения после победы над обычным врагом. Босс дополнительно «роняет» подарки при потере HP.
export const PICKUP = {
  baseChance: 0.04,
  healFraction: 0.2,
  bossHealFraction: 0.18, // подарки, которые босс «роняет» во время боя (15–20%)
  lowHp: [
    [0.55, 0.05], // если HP < 55% — +5%
    [0.3, 0.08], // если HP < 30% — ещё +8%
  ],
  pityPerKill: 0.008, // «защита от невезения» — +0.8% за каждого врага без аптечки
  pityMax: 0.1,
  guaranteeAfter: 20, // после 20 побед без аптечки и при HP < 60% — гарантированно
  guaranteeBelow: 0.6,
  life: 14,
  magnetRadius: 64,
  pickupRadius: 24,
  maxOnField: 1,
};

// --------------------------- ОБУЧЕНИЕ ---------------------------------
export const TUTORIAL = {
  moveDistance: 230,
  hitsNeeded: 3,
  dodgeCandies: 5,
  dummyCandySpeed: 170,
  dummyThrowEvery: 2.1,
  dummyPos: [0.5, 0.3], // доли арены
};

// ---------------------- КОНФЕТЫ (ЦВЕТА ДЛЯ ЭФФЕКТОВ) --------------------
export const CANDY = {
  peppermint: { fx: ['#ff3b4e', '#ffffff'], radius: 11 },
  wrapped: { fx: ['#3d8bff', '#ffffff'], radius: 11 },
  cane: { fx: ['#27b35a', '#ffffff'], radius: 10 },
  star: { fx: ['#a259ff', '#ffe27a'], radius: 11 },
  gold: { fx: ['#ffc933', '#fff2b0'], radius: 11 },
};

// -------------------- ОБЩЕЕ ПОВЕДЕНИЕ ОБЫЧНЫХ ВРАГОВ --------------------
export const ENEMY_AI = {
  firstDelay: [0.4, 0.9], // пауза до первого броска: считается, только пока игрок в радиусе броска врага
  popTime: 0.33, // «выскакивание» из вихря; атаковать можно только после него
  portalTime: 0.7, // снежный вихрь перед появлением
  snapPart: 0.28, // последняя доля замаха — быстрый резкий бросок
  recoverMoveMul: 0.55, // скорость при возвращении в стойку
  repath: [2.5, 4.5], // как часто враг выбирает новую дистанцию / направление обхода
  slotSpeed: [0.2, 0.5], // рад/с: враг обходит игрока по кругу, а не стоит на месте
  separationPad: 36, // зазор между врагами: не слипаются в кучку
  retreatBelow: 0.5, // отходит назад, только если ближе этой доли своей дистанции
  edgeMargin: 56,
  contactDamageMul: 0.5,
  contactCooldown: 1.0,
};

// ------------------------ ТИПЫ ДЕДОВ МОРОЗОВ -------------------------
//  hp / damage / speed — значения до модификаторов уровня (hpMul, dmgMul, speedMul).
//  windup — время от начала замаха до вылета конфеты; recover — возврат в стойку;
//  throwCd — пауза между бросками (умножается на fireMul уровня);
//  throwRange — дальность броска (может быть больше радиуса снежков игрока);
//  pref — желаемая дистанция до игрока; moveWind — доля скорости во время замаха.
export const SPAWNABLE = ['red', 'blue', 'green', 'purple', 'gold'];

export const ENEMY_TYPES = {
  red: {
    name: 'Красный',
    hp: 54, damage: 10, speed: 95, radius: 21,
    throwCd: [1.5, 2.2], windup: 0.3, recover: 0.18, candySpeed: 260, candy: 'peppermint',
    throwRange: 340, pref: [190, 280], moveWind: 0.35,
    palette: { coat: '#e0323c', dark: '#a81c2c', light: '#ff6f6a' },
  },
  blue: {
    name: 'Синий',
    hp: 72, damage: 12, speed: 105, radius: 22,
    throwCd: [1.4, 2.0], windup: 0.3, recover: 0.18, candySpeed: 280, candy: 'wrapped',
    throwRange: 350, pref: [200, 290], moveWind: 0.3,
    palette: { coat: '#2f7de1', dark: '#1d56b0', light: '#6fb0ff' },
  },
  green: {
    name: 'Зелёный',
    hp: 90, damage: 14, speed: 135, radius: 21,
    throwCd: [1.1, 1.7], windup: 0.24, recover: 0.16, candySpeed: 300, candy: 'cane',
    throwRange: 330, pref: [170, 250], moveWind: 0.5,
    palette: { coat: '#27a85a', dark: '#177a3e', light: '#6fdc8c' },
  },
  purple: {
    name: 'Фиолетовый',
    hp: 112, damage: 15, speed: 110, radius: 23,
    throwCd: [1.4, 2.0], windup: 0.35, recover: 0.2, candySpeed: 310, candy: 'star',
    throwRange: 420, pref: [250, 340], moveWind: 0.15,
    palette: { coat: '#8c4ed6', dark: '#6228a6', light: '#bd88f5' },
  },
  gold: {
    name: 'Золотой',
    hp: 150, damage: 17, speed: 125, radius: 23,
    throwCd: [1.2, 1.8], windup: 0.3, recover: 0.18, candySpeed: 330, candy: 'gold',
    throwRange: 430, pref: [250, 350], moveWind: 0.3,
    palette: { coat: '#f0ae1c', dark: '#bf7b06', light: '#ffd965' },
  },
  // Только для финального босса (в обычный пул не входит)
  grand: {
    name: 'Великий',
    hp: 0, damage: 0, speed: 0, radius: 23,
    throwCd: [1, 1], windup: 0.3, recover: 0.2, candySpeed: 300, candy: 'gold',
    throwRange: 400, pref: [230, 290], moveWind: 0.3,
    palette: { coat: '#4f63f2', dark: '#3342c4', light: '#8f9dff' },
  },
};

// ----------------------------- БОССЫ ---------------------------------
//  Бой с боссом — цикл: специальная атака (подготовка → исполнение → восстановление) → «филлер»
//  (активные прицельные броски + смена позиции) → следующая атака из СЦЕНАРИЯ босса (script).
//  Сценарий проигрывается по кругу: первый проход — строго по порядку (уникальная механика видна сразу),
//  дальше порядок перемешивается, но одна и та же атака подряд не повторяется.
const BOSS_BASE = { radius: 46, scale: 2.2 };

// Параметры способностей по умолчанию; в записи сценария любое поле можно переопределить.
// prep — предупреждение до исполнения (с); rec — короткое восстановление после.
export const ABILITY = {
  // Конфетное кольцо: узор (смещение, проходы) фиксируется в начале подготовки и показывается лучами на земле.
  ring: { label: 'Конфетное кольцо!', prep: 1.0, rec: 0.4, slots: 14, gaps: 0, gapSlots: 2, speed: 170, waves: 1, waveGap: 0.8, waveShift: 0.5, gapShift: 0, speeds: null, dmgMul: 1 },
  // Конфетная стена: линия конфет пересекает арену; проходы показаны зелёными коридорами.
  wall: { label: 'Конфетная стена!', prep: 1.3, rec: 0.4, speed: 100, gaps: 2, gapWidth: 170, spacing: 34, count: 1, between: 2.0, warn2: 1.2, dmgMul: 1 },
  // Конфетная спираль: решётка лучей, которые появляются по одному; rays ≥ 72 ИЕ друг от друга за пределами safeR.
  spiral: { label: 'Конфетная буря!', prep: 1.2, rec: 0.5, arms: 1, m: 8, interval: 0.13, speed: 180, dmgMul: 1 },
  // Снежный обвал: variant = scatter | around | block | line | sectors
  avalanche: { label: 'Снежный обвал!', prep: 0.55, rec: 0.35, variant: 'scatter', count: 4, radius: 64, delay: 1.5, dmgMul: 1.4, cells: 3 },
  // Преследующий снегопад: круги по очереди там, где игрок (с ограниченным упреждением), у каждого свой таймер.
  snowfall: { label: 'Преследующий снегопад!', prep: 0.6, rec: 0.3, count: 5, interval: 0.42, radius: 60, delay: 1.15, lead: 0.35, dmgMul: 1.3 },
  // Морозный рывок (double — двойной: после первого босс разворачивается и показывает новую полосу).
  dash: { label: 'Морозный рывок!', prep: 0.95, rec: 0.3, exposed: 1.0, len: 680, speed: 740, halfWidth: 56, minLen: 380, dmgMul: 1.5, double: false, turn: 0.3, prep2: 0.75 },
  // Морозный прыжок: большой круг приземления фиксируется заранее; shock — ударная волна из конфет с широкими проходами.
  jump: { label: 'Морозный прыжок!', prep: 0.4, air: 1.0, rec: 0.4, exposed: 1.3, radius: 115, dmgMul: 1.5, shock: null },
};
export const SHOCK_DEFAULT = { slots: 18, gaps: 3, gapSlots: 2, speed: 185, waves: 1, waveGap: 0.8, waveShift: 0.5, gapShift: 0, dmgMul: 1 };

const BOSSES = [
  // 1. Красный: прицельные очереди и одиночное кольцо
  { type: 'red', deco: 1, name: 'Красный Морозище', hp: 560, candyDmg: 13, speed: 125,
    throwWindup: 0.34, throwSpeed: 235, throwLead: 0.8, throws: [{ count: 2, fan: 1 }, { count: 3, fan: 1 }], fill: [1.3, 1.9], gifts: [0.5],
    script: [{ id: 'ring', slots: 14, speed: 165, prep: 1.05 }] },
  // 2. Синий: конфетная стена, веерные броски, кольцо
  { type: 'blue', deco: 1, name: 'Синий Морозище', hp: 620, candyDmg: 14, speed: 135,
    throwWindup: 0.33, throwSpeed: 245, throwLead: 0.85, throws: [{ count: 1, fan: 3 }, { count: 2, fan: 1 }], fill: [1.2, 1.8], gifts: [0.5],
    script: [{ id: 'wall', speed: 95, gaps: 2, gapWidth: 190, prep: 1.7 }, { id: 'ring', slots: 14, speed: 175 }, { id: 'wall', speed: 100, gaps: 2, gapWidth: 190, prep: 1.7 }] },
  // 3. Ледяной: преследующий снегопад, обвал, кольцо
  { type: 'blue', deco: 2, name: 'Ледяной Морозище', hp: 800, candyDmg: 20, speed: 140,
    throwWindup: 0.32, throwSpeed: 255, throwLead: 0.9, throws: [{ count: 2, fan: 3 }, { count: 3, fan: 2 }], fill: [0.9, 1.3], gifts: [0.5],
    script: [{ id: 'snowfall', count: 4 }, { id: 'avalanche', variant: 'around', count: 5, radius: 62, delay: 1.5 }, { id: 'ring', slots: 14, speed: 180 }, { id: 'snowfall', count: 5, interval: 0.4 }] },
  // 4. Зелёный: быстрое перемещение, рывки, активные очереди
  { type: 'green', deco: 1, name: 'Зелёный Морозище', hp: 850, candyDmg: 24, speed: 175,
    throwWindup: 0.28, throwSpeed: 270, throwLead: 1.0, throws: [{ count: 3, fan: 3 }, { count: 3, fan: 2 }], fill: [0.7, 1.1], gifts: [0.5],
    script: [{ id: 'dash', prep: 0.95 }, { id: 'dash', prep: 0.9 }, { id: 'ring', slots: 14, speed: 185 }, { id: 'dash', prep: 0.9 }] },
  // 5. Могучий Зелёный: спираль, двойное кольцо, стены
  { type: 'green', deco: 2, name: 'Могучий Зелёный Морозище', hp: 1000, candyDmg: 27, speed: 150,
    throwWindup: 0.3, throwSpeed: 275, throwLead: 1.0, throws: [{ count: 3, fan: 3 }, { count: 4, fan: 2 }], fill: [0.8, 1.2], gifts: [0.5],
    script: [{ id: 'spiral', arms: 1, speed: 175 }, { id: 'ring', slots: 16, gaps: 3, gapSlots: 2, waves: 2, speeds: [1, 0.85], gapShift: 1, speed: 180 }, { id: 'wall', speed: 115, gaps: 3, gapWidth: 150 }] },
  // 6. Фиолетовый: прыжок, обвал по секторам, рывок
  { type: 'purple', deco: 1, name: 'Фиолетовый Морозище', hp: 1300, candyDmg: 27, speed: 150,
    throwWindup: 0.3, throwSpeed: 285, throwLead: 1.0, throws: [{ count: 3, fan: 3 }, { count: 3, fan: 2 }], fill: [0.8, 1.2], gifts: [0.66, 0.33],
    script: [{ id: 'jump', radius: 115 }, { id: 'avalanche', variant: 'sectors', cells: 3, delay: 1.7 }, { id: 'dash', prep: 0.9 }, { id: 'jump', radius: 120 }] },
  // 7. Могучий Фиолетовый: двойной рывок, преследующий снегопад, спирали
  { type: 'purple', deco: 2, name: 'Могучий Фиолетовый Морозище', hp: 1500, candyDmg: 29, speed: 160,
    throwWindup: 0.3, throwSpeed: 290, throwLead: 1.0, throws: [{ count: 3, fan: 3 }, { count: 3, fan: 2 }], fill: [0.8, 1.2], gifts: [0.66, 0.33],
    script: [{ id: 'dash', double: true, prep: 0.9 }, { id: 'snowfall', count: 6, interval: 0.4 }, { id: 'spiral', arms: 2, interval: 0.2, speed: 185 }, { id: 'dash', double: true, prep: 0.9 }] },
  // 8. Золотой: ледяная броня, стены, прыжок
  { type: 'gold', deco: 1, name: 'Золотой Морозище', hp: 1650, candyDmg: 31, speed: 155,
    throwWindup: 0.34, throwSpeed: 300, throwLead: 1.0, throws: [{ count: 3, fan: 3 }, { count: 3, fan: 2 }], fill: [0.8, 1.3], gifts: [0.66, 0.33],
    script: [{ id: 'wall', armor: true, speed: 125, gaps: 3, gapWidth: 140, prep: 1.3 }, { id: 'jump', radius: 120 }, { id: 'wall', speed: 130, gaps: 3, gapWidth: 140 }, { id: 'jump', armor: true, radius: 120 }] },
  // 9. Могучий Золотой: комбинации — последовательные стены, двойные рывки, усиленные обвалы
  { type: 'gold', deco: 2, name: 'Могучий Золотой Морозище', hp: 1800, candyDmg: 30, speed: 165,
    throwWindup: 0.34, throwSpeed: 310, throwLead: 1.0, throws: [{ count: 3, fan: 3 }, { count: 4, fan: 2 }], fill: [0.7, 1.1], gifts: [0.66, 0.33],
    script: [{ id: 'wall', count: 2, speed: 130, gaps: 3, gapWidth: 135 }, { id: 'dash', double: true, prep: 0.9 }, { id: 'avalanche', variant: 'around', count: 7, radius: 68, delay: 1.45 },
      { id: 'jump', shock: true, radius: 120 }, { id: 'dash', double: true, armor: true, prep: 0.9 }] },
  // 10. Великий Дед Мороз: три фазы (100–65%, 65–30%, <30%)
  { type: 'grand', deco: 3, name: 'Великий Дед Мороз', hp: 2700, candyDmg: 33, speed: 170,
    throwWindup: 0.36, throwSpeed: 325, throwLead: 1.0,
    phases: [
      { at: 1, speedMul: 1, throws: [{ count: 2, fan: 3 }, { count: 3, fan: 1 }], fill: [1.0, 1.4], glow: '#9fd8ff', snow: 1,
        script: [{ id: 'ring', slots: 20, gaps: 3, gapSlots: 3, speed: 190, prep: 0.95 }, { id: 'wall', speed: 120, gaps: 3, gapWidth: 150 },
          { id: 'ring', slots: 20, gaps: 3, gapSlots: 3, waves: 2, speeds: [1, 0.85], gapShift: 1, speed: 190 }] },
      { at: 0.65, speedMul: 1.12, throws: [{ count: 2, fan: 3 }, { count: 3, fan: 2 }], fill: [0.8, 1.2], glow: '#ffd23f', snow: 1.5, gift: true,
        script: [{ id: 'dash', prep: 0.9 }, { id: 'snowfall', count: 6, interval: 0.38 }, { id: 'spiral', arms: 2, interval: 0.2, armor: true },
          { id: 'dash', double: true, prep: 0.9 }, { id: 'wall', speed: 130, gaps: 3, gapWidth: 140 }] },
      { at: 0.3, speedMul: 1.22, throws: [{ count: 2, fan: 3 }, { count: 3, fan: 2 }], fill: [0.7, 1.0], glow: '#ff6a5c', snow: 2, gift: true,
        script: [{ id: 'dash', double: true, prep: 0.85 }, { id: 'jump', shock: true, radius: 120 }, { id: 'wall', count: 2, speed: 140, gaps: 3, gapWidth: 130, chain: true },
          { id: 'spiral', arms: 2, interval: 0.2, armor: true }, { id: 'avalanche', variant: 'sectors', cells: 4, delay: 1.6 }, { id: 'jump', shock: true, armor: true, radius: 120 }] },
    ] },
];

// Общие множители боссов (для быстрой подстройки): hp — здоровье, candyDmg — урон.
export const BOSS_TUNE = { hp: 1, candyDmg: 1 };
const buildBoss = (b) => ({ ...BOSS_BASE, ...b, hp: Math.round((b.hp * BOSS_TUNE.hp) / 10) * 10, candyDmg: Math.round(b.candyDmg * BOSS_TUNE.candyDmg) });

// ------------------------- ОФОРМЛЕНИЕ УРОВНЕЙ -------------------------
//  lit — доля горящих лампочек гирлянд, snowfall — число снежинок,
//  tint — лёгкий цветной оттенок фона (на врагов и снаряды не накладывается).
const THEMES = [
  { name: 'Ясное утро', outerTop: '#cfe9fb', outerBottom: '#e8f5fd', snowTop: '#fbfeff', snowBottom: '#e0f0fb', tint: null, snowfall: 40, lit: 0.3, orn: 0.2 },
  { name: 'Лёгкий морозец', outerTop: '#c6e3f8', outerBottom: '#e3f1fb', snowTop: '#f7fcff', snowBottom: '#d9ebf8', tint: 'rgba(120,180,255,0.06)', snowfall: 55, lit: 0.4, orn: 0.3 },
  { name: 'Розовый рассвет', outerTop: '#f4d9ea', outerBottom: '#f6e8f4', snowTop: '#fffafd', snowBottom: '#f3e1f0', tint: 'rgba(255,150,190,0.08)', snowfall: 65, lit: 0.5, orn: 0.4 },
  { name: 'Голубой день', outerTop: '#bfe0f7', outerBottom: '#dcedfb', snowTop: '#f5fbff', snowBottom: '#d3e8f8', tint: 'rgba(80,170,255,0.08)', snowfall: 80, lit: 0.55, orn: 0.5 },
  { name: 'Золотой закат', outerTop: '#f7dcb4', outerBottom: '#fbeed7', snowTop: '#fffaf0', snowBottom: '#f6e4cb', tint: 'rgba(255,170,80,0.12)', snowfall: 95, lit: 0.65, orn: 0.6 },
  { name: 'Фиолетовые сумерки', outerTop: '#b9aee6', outerBottom: '#d9d0f2', snowTop: '#f1ecfd', snowBottom: '#d3caf0', tint: 'rgba(120,80,210,0.14)', snowfall: 110, lit: 0.75, orn: 0.7 },
  { name: 'Синий вечер', outerTop: '#9fb0e6', outerBottom: '#c6d1f3', snowTop: '#e8eefc', snowBottom: '#c3cff0', tint: 'rgba(60,80,190,0.18)', snowfall: 125, lit: 0.82, orn: 0.8 },
  { name: 'Звёздная ночь', outerTop: '#7f94d6', outerBottom: '#aebde9', snowTop: '#dfe7fb', snowBottom: '#b3c2ea', tint: 'rgba(30,50,150,0.22)', snowfall: 140, lit: 0.9, orn: 0.9 },
  { name: 'Глубокая ночь', outerTop: '#6f86cc', outerBottom: '#9fb1e3', snowTop: '#d6e0f8', snowBottom: '#a6b7e6', tint: 'rgba(20,50,140,0.25)', snowfall: 155, lit: 0.95, orn: 1 },
  { name: 'Новогодняя ночь', outerTop: '#6a7bd0', outerBottom: '#a6b0ea', snowTop: '#e2e6fb', snowBottom: '#b4bdee', tint: 'rgba(60,40,150,0.2)', snowfall: 175, lit: 1, orn: 1 },
];

// ------------------------------ УРОВНИ -------------------------------
//  composition — сколько врагов каждого типа; maxAlive — одновременно на арене;
//  spawnInterval — пауза между появлениями; opening — сколько врагов появляется почти разом в начале;
//  fireMul — множитель паузы между бросками (меньше = чаще); lead — упреждение прицела (0 = целится в игрока).
const COMPOSITIONS = [
  { red: 8 }, // 8
  { red: 7, blue: 5 }, // 12
  { red: 6, blue: 9 }, // 15
  { red: 5, blue: 6, green: 7 }, // 18
  { red: 5, blue: 7, green: 10 }, // 22
  { red: 5, blue: 7, green: 7, purple: 6 }, // 25
  { red: 4, blue: 7, green: 8, purple: 9 }, // 28
  { red: 5, blue: 6, green: 8, purple: 7, gold: 6 }, // 32
  { red: 4, blue: 6, green: 8, purple: 8, gold: 10 }, // 36
  { red: 4, blue: 7, green: 8, purple: 10, gold: 11 }, // 40
];
const MAX_ALIVE = [4, 5, 5, 6, 7, 8, 9, 10, 11, 12];
const SPAWN_INTERVAL = [1.3, 1.2, 1.1, 1.05, 1.0, 0.95, 0.9, 0.8, 0.7, 0.6];
const OPENING = [2, 3, 3, 3, 3, 3, 3, 3, 3, 3];
const FIRE_MUL = [0.9, 1.05, 1.05, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 0.9];
const LEAD = [0, 0, 0.1, 0.15, 0.2, 0.25, 0.25, 0.3, 0.3, 0.3];
// минимальная пауза между началами бросков ВСЕХ обычных врагов (с): враги не бросают залпом, но и не простаивают
// GAME-01B: на L8–10 чуть больше времени между обычными бросками; L1–7 сохранены.
const THROW_GAP = [0.4, 0.42, 0.4, 0.38, 0.36, 0.35, 0.35, 0.42, 0.44, 0.38];

export const LEVELS = COMPOSITIONS.map((composition, i) => ({
  n: i + 1,
  composition,
  maxAlive: MAX_ALIVE[i],
  spawnInterval: SPAWN_INTERVAL[i],
  opening: OPENING[i],
  hpMul: 1 + 0.01 * i,
  dmgMul: 1 + 0.012 * i,
  speedMul: 1 + 0.012 * i,
  candyMul: 1 + 0.006 * i, // скорость конфет
  throwGap: THROW_GAP[i],
  fireMul: FIRE_MUL[i],
  lead: LEAD[i],
  boss: buildBoss(BOSSES[i]),
  theme: THEMES[i],
}));

export const BOSS_COMMON = {
  entryDuration: 1.0,
  warnDuration: 2.3,
  clearDuration: 3.6,
  candyScale: 1.3,
  maxCandies: 150, // абсолютный предел конфет на экране во время боя с боссом
  prefDist: [250, 390], // желаемая дистанция до игрока в «филлере»: часто дальше радиуса базовых снежков — игроку нужно сближаться
  entryHeal: 0.5, // «передышка» перед боссом: при «Приближается босс!» восстанавливается 50% макс. здоровья
  phaseTransition: 1.5, // короткая неуязвимость при смене фазы (с)
  dmgMul: { armor: 0.4, exposed: 1.5 }, // урон по боссу: ледяная броня −60%, «уязвим» +50%
  armorExposed: 2.2, // «уязвим» после раскалывания брони (с)
  // допущения, по которым проектируются и проверяются атаки (scripts/checks.mjs):
  reactionTime: 0.35, // время реакции человека (с)
  minPlayerSpeed: 180, // минимально возможная скорость игрока на любом уровне
  maxHit: 12 + 14.3, // радиус попадания игрока + радиус конфеты (для оценки ширины проходов)
};

export const SCORING = { introDuration: 1.4 };
