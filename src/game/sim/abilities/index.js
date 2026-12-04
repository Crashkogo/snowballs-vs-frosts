// Реестр способностей боссов. Чтобы добавить новую: создать модуль по образцу ring.js и зарегистрировать здесь,
// параметры по умолчанию — в config.js (ABILITY), использование — в сценарии (script) нужного босса.
import { ring } from './ring.js';
import { wall } from './wall.js';
import { spiral } from './spiral.js';
import { avalanche, snowfall } from './zones.js';
import { dash } from './dash.js';
import { jump } from './jump.js';

export const ABILITIES = { ring, wall, spiral, avalanche, snowfall, dash, jump };
export { params, runAb } from './common.js';
