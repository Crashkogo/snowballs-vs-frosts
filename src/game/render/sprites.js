// Процедурная многослойная мультяшная графика персонажей и предметов (Canvas 2D).
import { ENEMY_TYPES } from '../config.js';
import { TAU, easeOutCubic } from '../util.js';
import { paintLayeredCharacter } from './layered-pilot.js';

const ell = (c, x, y, rx, ry, rot = 0) => {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
};
const circ = (c, x, y, r) => {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
};
function rrect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

// кэш вертикальных градиентов: ключ → градиент (на каждый контекст отдельно)
const gradCache = new WeakMap();
function vgrad(c, key, y0, y1, c0, c1) {
  let m = gradCache.get(c);
  if (!m) {
    m = new Map();
    gradCache.set(c, m);
  }
  let g = m.get(key);
  if (!g) {
    g = c.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, c0);
    g.addColorStop(1, c1);
    m.set(key, g);
  }
  return g;
}

export function drawStar(c, x, y, r, inner, points = 5, rot = -Math.PI / 2) {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const rr = i % 2 === 0 ? r : inner;
    const a = rot + (i * Math.PI) / points;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.closePath();
}

export function drawHeartPath(c, x, y, s) {
  c.beginPath();
  c.moveTo(x, y + s * 0.9);
  c.bezierCurveTo(x - s * 1.5, y - s * 0.2, x - s * 0.7, y - s * 1.1, x, y - s * 0.35);
  c.bezierCurveTo(x + s * 0.7, y - s * 1.1, x + s * 1.5, y - s * 0.2, x, y + s * 0.9);
  c.closePath();
}

/** Четырёхконечная искорка. */
export function drawSparkle(c, x, y, size, color, rot = 0, alpha = 1) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.globalAlpha = alpha;
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, -size);
  c.quadraticCurveTo(size * 0.18, -size * 0.18, size, 0);
  c.quadraticCurveTo(size * 0.18, size * 0.18, 0, size);
  c.quadraticCurveTo(-size * 0.18, size * 0.18, -size, 0);
  c.quadraticCurveTo(-size * 0.18, -size * 0.18, 0, -size);
  c.fill();
  c.restore();
}

// Whole neutral images reuse the existing ground anchor and pose transforms.
// There are no procedural body parts in this branch; only independent effects/props.
function drawRasterCharacter(c, o, frame, player) {
  const s = o.s || 1, t = o.t || 0;
  const alpha = o.alpha === undefined ? 1 : o.alpha;
  const bob = o.moving ? Math.abs(Math.sin(o.walk || 0)) : 0;
  c.save();
  c.translate(o.x, o.y);
  if (o.shadow !== 0) {
    c.globalAlpha = alpha * (player ? (o.shadow ?? 1) : (o.shadowA ?? 1));
    c.save();
    c.scale((player ? 23 : 35)*s, (player ? 8 : 12)*s);
    const shade = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    shade.addColorStop(0, 'rgba(30,52,105,.43)');
    shade.addColorStop(.58, 'rgba(47,77,132,.24)');
    shade.addColorStop(1, 'rgba(65,90,155,0)');
    c.fillStyle = shade;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  c.globalAlpha = alpha;
  c.translate(0, -(o.lift || 0) + (o.sink || 0));
  if (o.rot) {
    const pivot = o.pivot || 0;
    c.translate(0, pivot); c.rotate(o.rot); c.translate(0, -pivot);
  }
  if (o.shake) c.translate(Math.sin(t * 70) * 1.8 * s, 0);
  const idle = Math.sin(t * (player ? 3.2 : 2.6) + (player ? 0 : o.seed || 0)) * (player ? 0.018 : 0.02);
  c.scale((o.face || 1) * s * (o.sx || 1) * (1 + bob * (player ? 0.03 : 0.04)), s * (o.sy || 1) * (1 - bob * (player ? 0.03 : 0.05) + idle));
  const wind = o.atk?.ph === 'wind' && !o.raise ? o.atk.u : 0;
  const lean = player ? (o.throwU || 0) * .1 - (o.wind || 0) * .08 : wind ? -0.12 * wind : o.atk?.ph === 'rec' ? 0.2 * (1 - o.atk.u) : 0;
  c.rotate(lean + (!player && o.moving ? 0.07 + Math.sin(o.walk || 0) * 0.05 : 0));

  if (o.glow > 0) {
    c.globalAlpha = alpha * (0.18 + 0.32 * o.glow + Math.sin(t * 24) * 0.05 * o.glow);
    c.fillStyle = o.glowColor || '#ffd23f';
    ell(c, 0, -42, 40 + 22 * o.glow, 48 + 22 * o.glow); c.fill();
  }
  if (!player && o.deco >= 3) {
    c.globalAlpha = alpha * (0.28 + Math.sin(t * 3) * 0.06);
    c.fillStyle = o.auraColor || (o.phase2 ? '#ffd23f' : '#9fd8ff');
    ell(c, 0, -42, 58, 62); c.fill();
  }
  c.globalAlpha = alpha;
  const hand = paintLayeredCharacter(c, o, frame);
  if (o.flash > 0 || o.hurt) {
    c.globalAlpha = alpha * (o.hurt ? 0.45 : Math.min(1, o.flash) * 0.62);
    paintLayeredCharacter(c, o, frame, true);
    c.globalAlpha = alpha;
  }
  // Rank accents for red bosses. The grand sprite already owns its crown and mantle.
  if (!player && o.type === 'red' && o.deco >= 1) {
    c.strokeStyle = '#2f9e55'; c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(-20, -48); c.quadraticCurveTo(0, -36, 20, -48); c.stroke();
    const cols = ['#ff4d6d', '#ffd23f', '#4cc9f0', '#ffffff', '#b388ff'];
    for (let i = 0; i < 5; i++) {
      const k = (i + 0.5) / 5;
      c.fillStyle = cols[i]; c.globalAlpha = alpha * (0.65 + 0.35 * Math.sin(t * 4 + i * 1.7));
      circ(c, -20 + 40 * k, -47 + (1 - (2 * k - 1) ** 2) * 6.5, 2.3); c.fill();
    }
    c.globalAlpha = alpha; c.fillStyle = '#ffd23f';
    drawStar(c, -3, -86, 5.6, 2.4); c.fill();
    if (o.deco >= 2) {
      c.fillStyle = '#f3c63a';
      ell(c, -21, -48, 7.5, 4.2, -0.5); c.fill();
      ell(c, 21, -48, 7.5, 4.2, 0.5); c.fill();
      c.strokeStyle = '#f3c63a'; c.lineWidth = 1.8;
      circ(c, -6.2, -71, 5.3); c.stroke(); circ(c, 6.2, -71, 5.3); c.stroke();
    }
  }
  if (player && o.wind) drawSnowball(c, hand.x, hand.y, 5.4, o.art.get('winter'));
  if (!player && wind > 0 && o.candy) drawCandySprite(c, o.candy, hand.x, hand.y, t * 9, .88);
  if (o.tired) {
    for (let i = 0; i < 3; i++) {
      const a = t * 4 + i * 2.1;
      c.fillStyle = '#ffd23f'; drawStar(c, Math.cos(a) * 20, -104 + Math.sin(a) * 5, 5, 2.2); c.fill();
    }
  }
  c.restore();
}

// ============================ ИГРОК =====================================
export function drawPlayer(c, o) {
  const frame = o.art?.get('player');
  if (frame) return drawRasterCharacter(c, o, frame, true);
  const s = o.s || 1;
  const t = o.t || 0;
  const moving = o.moving ? 1 : 0;
  const bob = moving ? Math.abs(Math.sin(o.walk)) : 0;
  const breathe = Math.sin(t * 3.2) * 0.018;
  c.save();
  c.translate(o.x, o.y);
  // тень
  c.globalAlpha = (o.alpha === undefined ? 1 : o.alpha) * (o.shadow === undefined ? 1 : o.shadow);
  c.fillStyle = 'rgba(35,70,115,0.24)';
  ell(c, 0, 1, 18 * s, 6.5 * s);
  c.fill();
  c.globalAlpha = o.alpha === undefined ? 1 : o.alpha;
  c.translate(0, o.sink ? o.sink : 0);
  if (o.rot) c.rotate(o.rot);
  c.scale((o.face || 1) * s * (1 + bob * 0.03), s * (1 - bob * 0.03 + breathe));
  c.translate(0, -bob * 2.4);

  const sw = moving ? Math.sin(o.walk) * 2.6 : 0;
  // ботинки
  c.fillStyle = '#6a4630';
  ell(c, -6.5, -2.2 + sw, 6.6, 4.6);
  c.fill();
  ell(c, 6.5, -2.2 - sw, 6.6, 4.6);
  c.fill();
  c.fillStyle = '#f4efe6';
  ell(c, -6.5, -0.4 + sw, 6.6, 2.2);
  c.fill();
  ell(c, 6.5, -0.4 - sw, 6.6, 2.2);
  c.fill();

  // задняя рука
  c.lineCap = 'round';
  c.strokeStyle = '#13a39e';
  c.lineWidth = 8.5;
  c.beginPath();
  c.moveTo(-13, -21);
  c.lineTo(-18.5, -10 + sw * 0.3);
  c.stroke();
  c.fillStyle = '#ff6a5c';
  circ(c, -19, -8.5 + sw * 0.3, 5.2);
  c.fill();

  // пухлая куртка
  c.fillStyle = vgrad(c, 'pl-coat', -32, 0, '#46dad0', '#12948f');
  ell(c, 0, -15, 17.5, 17);
  c.fill();
  c.strokeStyle = 'rgba(0,70,80,0.22)';
  c.lineWidth = 1.4;
  for (const yy of [-21, -14, -7]) {
    c.beginPath();
    c.arc(0, yy - 14, 17.5, 0.18 * Math.PI, 0.82 * Math.PI);
    c.stroke();
  }
  c.strokeStyle = '#eafcff';
  c.lineWidth = 1.8;
  c.beginPath();
  c.moveTo(0.5, -27);
  c.lineTo(0.5, -2);
  c.stroke();
  c.fillStyle = '#ffd54a';
  rrect(c, 1.6, -22, 2.4, 5, 1.2);
  c.fill();

  // шарф: полоса + хвост
  const tail = Math.sin(t * 6) * 0.12 + (moving ? 0.5 : 0.12);
  c.save();
  c.translate(-8, -27);
  c.rotate(0.35 + tail);
  c.fillStyle = '#ffd54a';
  rrect(c, -4, 0, 8, 16, 3.5);
  c.fill();
  c.fillStyle = '#ff6a5c';
  c.fillRect(-4, 4.5, 8, 2.8);
  c.fillRect(-4, 10.5, 8, 2.8);
  c.restore();
  c.strokeStyle = '#ffd54a';
  c.lineWidth = 7.5;
  c.beginPath();
  c.ellipse(0, -28.5, 12.5, 4.5, 0, 0.05 * Math.PI, 0.95 * Math.PI);
  c.stroke();
  c.strokeStyle = '#ff6a5c';
  c.lineWidth = 2.6;
  for (let i = 0; i < 5; i++) {
    const a = (0.2 + i * 0.15) * Math.PI;
    c.beginPath();
    c.moveTo(Math.cos(a) * 9.5, -28.5 + Math.sin(a) * 3.2);
    c.lineTo(Math.cos(a) * 15.5, -28.5 + Math.sin(a) * 6);
    c.stroke();
  }

  // передняя рука (бросает снежок)
  const u = o.throwU || 0;
  const raise = easeOutCubic(u);
  const hx = 18.5 + raise * 3;
  const hy = -10 - raise * 30;
  c.strokeStyle = '#17b0aa';
  c.lineWidth = 8.5;
  c.beginPath();
  c.moveTo(13, -22);
  c.lineTo(hx, hy);
  c.stroke();
  c.fillStyle = '#ff6a5c';
  circ(c, hx + 0.5, hy - 1, 5.4);
  c.fill();
  if (u > 0.55) {
    c.fillStyle = '#fff';
    circ(c, hx + 2, hy - 7, 5.4);
    c.fill();
  }

  // голова
  const lookX = o.look || 0;
  c.fillStyle = '#ffd9bd';
  circ(c, 0, -41, 16.5);
  c.fill();
  c.fillStyle = 'rgba(255,120,120,0.45)';
  ell(c, -9 + lookX, -37, 3.6, 2.6);
  c.fill();
  ell(c, 9 + lookX, -37, 3.6, 2.6);
  c.fill();
  c.fillStyle = '#2b2440';
  const ey = o.blink ? 0.5 : 3.1;
  ell(c, -5.4 + lookX * 1.4, -41.5, 2.3, ey);
  c.fill();
  ell(c, 5.4 + lookX * 1.4, -41.5, 2.3, ey);
  c.fill();
  c.fillStyle = '#fff';
  circ(c, -4.7 + lookX * 1.4, -42.7, 0.9);
  c.fill();
  circ(c, 6.1 + lookX * 1.4, -42.7, 0.9);
  c.fill();
  c.strokeStyle = '#a2453f';
  c.lineWidth = 1.7;
  c.lineCap = 'round';
  if (o.hurt) {
    c.beginPath();
    ell(c, lookX, -34, 3, 3.4);
    c.fillStyle = '#7a2b3a';
    c.fill();
  } else if (u > 0.3) {
    ell(c, lookX, -34.5, 3.2, 2.6);
    c.fillStyle = '#7a2b3a';
    c.fill();
  } else {
    c.beginPath();
    c.arc(lookX, -36.4, 3.8, 0.15 * Math.PI, 0.85 * Math.PI);
    c.stroke();
  }

  // шапка с помпоном
  c.fillStyle = '#ff6a5c';
  c.beginPath();
  c.arc(0, -43, 17.2, Math.PI, 0);
  c.lineTo(17.2, -46);
  c.lineTo(-17.2, -46);
  c.closePath();
  c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.55)';
  c.lineWidth = 3;
  c.beginPath();
  c.arc(0, -43, 12, Math.PI * 1.1, Math.PI * 1.9);
  c.stroke();
  c.fillStyle = '#fff3dc';
  rrect(c, -18.2, -48.5, 36.4, 9, 4.5);
  c.fill();
  c.strokeStyle = 'rgba(190,150,110,0.45)';
  c.lineWidth = 1.2;
  for (let x = -14; x <= 14; x += 4.6) {
    c.beginPath();
    c.moveTo(x, -47.5);
    c.lineTo(x, -41);
    c.stroke();
  }
  const pw = Math.sin(t * 5 + o.walk) * (moving ? 2 : 0.6);
  c.fillStyle = '#ffffff';
  circ(c, 1 + pw * 0.4, -62.5, 6);
  c.fill();
  c.fillStyle = '#dff1ff';
  circ(c, 2.5 + pw * 0.4, -61, 3.2);
  c.fill();
  c.restore();
}

// ========================== ДЕД МОРОЗ ===================================
export function drawSanta(c, o) {
  const frame = o.art?.get(o.type);
  if (frame) return drawRasterCharacter(c, o, frame, false);
  const pal = ENEMY_TYPES[o.type].palette;
  const s = o.s || 1;
  const t = o.t || 0;
  const moving = o.moving ? 1 : 0;
  const happy = o.mood === 'happy';
  const deco = o.deco || 0;
  const bob = moving ? Math.abs(Math.sin(o.walk)) : 0;
  const idle = Math.sin(t * 2.6 + (o.seed || 0)) * 0.02;
  const raise = o.raise || 0;
  // Поза броска из трёх фаз: замах → резкий бросок → возврат в стойку (синхронно с логикой, см. sim/attack.js)
  const atk = o.atk || null;
  let wind = 0; // 0..1 — «напряжение» (рот, шапка)
  let throwHand = null; // положение руки с конфетой
  let lean = 0; // наклон корпуса
  let held = false; // конфета в руке
  if (atk && raise === 0) {
    const sn = atk.snap || 0.28;
    if (atk.ph === 'wind') {
      wind = 0.35 + 0.65 * atk.u;
      if (atk.u < 1 - sn) {
        const k = easeOutCubic(atk.u / (1 - sn)); // быстрый замах: рука вверх и назад
        throwHand = { x: 30 + 8 * k, y: -19 - 52 * k };
        lean = -0.12 * k;
      } else {
        const k = (atk.u - (1 - sn)) / sn; // резкий бросок вперёд-вниз
        throwHand = { x: 38 - 15 * k, y: -71 + 39 * k };
        lean = -0.12 + 0.32 * k;
      }
      held = true;
    } else {
      const k = easeOutCubic(atk.u); // возврат в стойку (конфета уже улетела)
      wind = 0.5 * (1 - k);
      throwHand = { x: 23 + 7 * k, y: -32 + 13 * k };
      lean = 0.2 * (1 - k);
    }
  }
  const swing = moving ? Math.sin(o.walk) : 0;

  c.save();
  c.translate(o.x, o.y);
  if (o.shadow !== 0) {
    c.globalAlpha = (o.alpha === undefined ? 1 : o.alpha) * (o.shadowA === undefined ? 1 : o.shadowA);
    c.fillStyle = 'rgba(35,70,115,0.26)';
    ell(c, 0, 2 * s, 28 * s, 9.5 * s);
    c.fill();
  }
  c.globalAlpha = o.alpha === undefined ? 1 : o.alpha;
  c.translate(0, (o.lift ? -o.lift : 0) + (o.sink || 0));
  if (o.rot) {
    const pv = o.pivot || 0; // центр вращения (кувырок при поражении — вокруг тела)
    c.translate(0, pv);
    c.rotate(o.rot);
    c.translate(0, -pv);
  }
  const shakeX = o.shake ? Math.sin(t * 70) * 1.8 * s : 0;
  c.translate(shakeX, 0);
  c.scale((o.face || 1) * s * (o.sx || 1) * (1 + bob * 0.04), s * (o.sy || 1) * (1 - bob * 0.05 + idle));
  const runLean = moving ? 0.07 : 0;
  c.rotate(lean + runLean + swing * 0.05);
  c.translate(0, -bob * 4.2);

  // свечение подготовки способности (босс)
  if (o.glow > 0) {
    c.save();
    c.globalAlpha *= 0.18 + 0.32 * o.glow + Math.sin(t * 24) * 0.05 * o.glow;
    c.fillStyle = o.glowColor || '#ffd23f';
    ell(c, 0, -42, 40 + 22 * o.glow, 48 + 22 * o.glow);
    c.fill();
    c.restore();
  }

  // аура (великий босс)
  if (deco >= 3) {
    c.globalAlpha *= 0.28 + Math.sin(t * 3) * 0.06;
    c.fillStyle = o.auraColor || (o.phase2 ? '#ffd23f' : '#9fd8ff');
    ell(c, 0, -42, 58, 62);
    c.fill();
    c.globalAlpha = o.alpha === undefined ? 1 : o.alpha;
    // накидка
    c.fillStyle = '#e9f6ff';
    c.beginPath();
    c.moveTo(-22, -52);
    c.quadraticCurveTo(-46, -26, -38, 2);
    c.lineTo(38, 2);
    c.quadraticCurveTo(46, -26, 22, -52);
    c.closePath();
    c.fill();
    c.strokeStyle = '#f3c63a';
    c.lineWidth = 3;
    c.stroke();
  }

  // ботинки
  const so = moving ? Math.sin(o.walk) * 5.2 : 0;
  c.fillStyle = '#2b2434';
  ell(c, -10, -4 + so, 9.5, 6.3);
  c.fill();
  ell(c, 10, -4 - so, 9.5, 6.3);
  c.fill();

  // задняя рука
  const armBack = raise > 0 ? { x: -30 + raise * 4, y: -18 - raise * 54 } : { x: -30 - swing * 3, y: -19 + swing * 7 };
  arm(c, -21, -36, armBack.x, armBack.y, pal.coat, pal.dark);

  // тело
  c.fillStyle = vgrad(c, 'sa-' + o.type, -50, 0, pal.coat, pal.dark);
  ell(c, 0, -25, 25.5, 25);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.18)';
  ell(c, -10, -36, 8, 12, -0.4);
  c.fill();
  // меховая оторочка и полоса
  c.fillStyle = '#ffffff';
  ell(c, 0, -4.5, 24, 6.5);
  c.fill();
  rrect(c, -3.8, -49, 7.6, 44, 3.8);
  c.fill();
  c.fillStyle = '#dbe7f2';
  ell(c, 0, -2, 22, 3);
  c.fill();
  // ремень
  c.fillStyle = '#2a2430';
  rrect(c, -25, -27.5, 50, 8.5, 3);
  c.fill();
  c.fillStyle = '#ffd34d';
  rrect(c, -7, -30, 14, 13, 3);
  c.fill();
  c.fillStyle = '#2a2430';
  rrect(c, -3.2, -26.5, 6.4, 6.2, 1.5);
  c.fill();

  // гирлянда на груди (боссы)
  if (deco >= 1) {
    c.strokeStyle = '#2f9e55';
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(-20, -42);
    c.quadraticCurveTo(0, -30, 20, -42);
    c.stroke();
    const cols = ['#ff4d6d', '#ffd23f', '#4cc9f0', '#ffffff', '#b388ff'];
    for (let i = 0; i < 5; i++) {
      const u = (i + 0.5) / 5;
      const bx = -20 + 40 * u;
      const by = -42 + (1 - Math.pow(2 * u - 1, 2)) * 6.5 + 0.6;
      c.fillStyle = cols[i];
      c.globalAlpha = (o.alpha === undefined ? 1 : o.alpha) * (0.65 + 0.35 * Math.sin(t * 4 + i * 1.7));
      circ(c, bx, by + 2, 2.3);
      c.fill();
    }
    c.globalAlpha = o.alpha === undefined ? 1 : o.alpha;
  }
  if (deco >= 2) {
    c.fillStyle = '#f3c63a';
    ell(c, -21, -41, 7.5, 4.2, -0.5);
    c.fill();
    ell(c, 21, -41, 7.5, 4.2, 0.5);
    c.fill();
    c.fillStyle = '#fff2b0';
    circ(c, -21, -42, 1.6);
    c.fill();
    circ(c, 21, -42, 1.6);
    c.fill();
  }

  // передняя рука
  let fx;
  let fy;
  if (raise > 0) {
    fx = 30 - raise * 4;
    fy = -19 - raise * 54;
  } else if (throwHand) {
    fx = throwHand.x;
    fy = throwHand.y;
  } else {
    fx = 30 + swing * 3;
    fy = -19 - swing * 7;
  }
  arm(c, 21, -36, fx, fy, pal.coat, pal.dark);
  if (held && o.candy) {
    c.save();
    c.translate(fx + 1, fy - 11);
    drawCandySprite(c, o.candy, 0, 0, t * 9, 1.15);
    c.restore();
  }

  // голова
  const hy = o.tired ? 1.5 : 0;
  c.save();
  if (o.tired) {
    c.translate(0, -57);
    c.rotate(Math.sin(t * 3) * 0.16);
    c.translate(0, 57);
  }
  c.fillStyle = '#ffd2b6';
  circ(c, 0, -57 + hy, 15.8);
  c.fill();
  c.fillStyle = '#f5b9a0';
  circ(c, -15.4, -56, 3.6);
  c.fill();
  circ(c, 15.4, -56, 3.6);
  c.fill();
  if (happy || o.cheeks) {
    c.fillStyle = 'rgba(255,100,110,0.45)';
    ell(c, -10, -58, 3.6, 2.4);
    c.fill();
    ell(c, 10, -58, 3.6, 2.4);
    c.fill();
  }
  // глаза
  c.fillStyle = '#232338';
  const eyeH = happy ? 0.9 : 2.9;
  if (happy) {
    c.strokeStyle = '#232338';
    c.lineWidth = 2.2;
    c.lineCap = 'round';
    for (const ex of [-6.2, 6.2]) {
      c.beginPath();
      c.arc(ex, -60.5, 3, 1.15 * Math.PI, 1.85 * Math.PI);
      c.stroke();
    }
  } else {
    ell(c, -6.2, -61 + hy, 2.2, eyeH);
    c.fill();
    ell(c, 6.2, -61 + hy, 2.2, eyeH);
    c.fill();
    c.fillStyle = '#fff';
    circ(c, -5.5, -62 + hy, 0.85);
    c.fill();
    circ(c, 6.9, -62 + hy, 0.85);
    c.fill();
  }
  // борода
  const beard = [[0, -46, 14.8], [-11.5, -50.5, 9], [11.5, -50.5, 9], [-7.5, -41, 10], [7.5, -41, 10], [0, -37, 9.8]];
  c.fillStyle = '#d3e1f0';
  for (const b of beard) {
    circ(c, b[0], b[1] + 2, b[2]);
    c.fill();
  }
  c.fillStyle = '#ffffff';
  for (const b of beard) {
    circ(c, b[0], b[1], b[2]);
    c.fill();
  }
  // рот
  if (wind > 0.05 || o.shout) {
    c.fillStyle = '#5a1f2b';
    ell(c, 0, -44.5, 4.6, 2.2 + Math.max(wind, o.shout ? 1 : 0) * 2.8);
    c.fill();
    c.fillStyle = '#ff8fa0';
    ell(c, 0, -42.8, 2.6, 1.3);
    c.fill();
  } else if (happy) {
    c.fillStyle = '#6b2331';
    c.beginPath();
    c.arc(0, -46, 5.4, 0.05 * Math.PI, 0.95 * Math.PI);
    c.closePath();
    c.fill();
  }
  // нос и усы
  c.fillStyle = '#ff8f86';
  circ(c, 0, -54.5, 4.9);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.6)';
  circ(c, -1.4, -56, 1.5);
  c.fill();
  c.fillStyle = '#d3e1f0';
  ell(c, -7.8, -49.2, 8.6, 4.6, 0.38);
  c.fill();
  ell(c, 7.8, -49.2, 8.6, 4.6, -0.38);
  c.fill();
  c.fillStyle = '#ffffff';
  ell(c, -7.8, -50.2, 8.6, 4.6, 0.38);
  c.fill();
  ell(c, 7.8, -50.2, 8.6, 4.6, -0.38);
  c.fill();
  // брови
  c.lineCap = 'round';
  for (const sd of [-1, 1]) {
    c.beginPath();
    if (happy) {
      c.moveTo(sd * 11.5, -66.5);
      c.quadraticCurveTo(sd * 7.5, -70, sd * 3, -66.5);
    } else {
      c.moveTo(sd * 11.8, -68.6 + hy);
      c.lineTo(sd * 3, -64.4 + hy);
    }
    c.strokeStyle = '#b6cbe0';
    c.lineWidth = 6;
    c.stroke();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 3.8;
    c.stroke();
  }
  // очки (усиленные боссы)
  if (deco >= 2 && !happy) {
    c.strokeStyle = '#f3c63a';
    c.lineWidth = 1.8;
    circ(c, -6.2, -61, 5.3);
    c.stroke();
    circ(c, 6.2, -61, 5.3);
    c.stroke();
    c.beginPath();
    c.moveTo(-1, -61.5);
    c.lineTo(1, -61.5);
    c.stroke();
  }

  // шапка
  const sway = Math.sin(t * 3.2 + (o.seed || 0)) * 2.4 + (moving ? Math.sin(o.walk * 2) * 2 : 0) + (wind > 0 ? Math.sin(t * 40) * 1.2 : 0);
  c.fillStyle = pal.coat;
  c.beginPath();
  c.moveTo(-17, -64 + hy);
  c.quadraticCurveTo(-19, -92, 3, -94);
  c.quadraticCurveTo(26, -96, 31 + sway, -77);
  c.quadraticCurveTo(24 + sway * 0.4, -83, 17, -64 + hy);
  c.closePath();
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.18)';
  c.beginPath();
  c.moveTo(-13, -70);
  c.quadraticCurveTo(-13, -86, 0, -89);
  c.quadraticCurveTo(-7, -80, -7, -70);
  c.closePath();
  c.fill();
  // мех
  c.fillStyle = '#ffffff';
  rrect(c, -19.5, -70.5 + hy, 39, 10, 5);
  c.fill();
  c.strokeStyle = '#d3e1f0';
  c.lineWidth = 1.3;
  c.stroke();
  circ(c, 31.5 + sway, -75, 6.6);
  c.fill();
  c.stroke();
  // звезда на шапке
  if (deco >= 1) {
    c.fillStyle = '#ffd23f';
    drawStar(c, -3, -81, 5.6, 2.4);
    c.fill();
  }
  // корона (великий)
  if (deco >= 3) {
    c.fillStyle = '#ffd23f';
    c.beginPath();
    c.moveTo(-15, -69);
    c.lineTo(-17, -83);
    c.lineTo(-9, -76);
    c.lineTo(-3, -88);
    c.lineTo(3, -76);
    c.lineTo(10, -88);
    c.lineTo(14, -76);
    c.lineTo(18, -83);
    c.lineTo(16, -69);
    c.closePath();
    c.fill();
    c.strokeStyle = '#c98f0a';
    c.lineWidth = 1.4;
    c.stroke();
    c.fillStyle = '#8fe3ff';
    for (const [px, py] of [[-3, -88], [10, -88], [-17, -83], [18, -83]]) {
      circ(c, px, py - 1, 2.2);
      c.fill();
    }
  }
  c.restore();

  // вспышка при попадании
  if (o.flash > 0) {
    c.globalAlpha = Math.min(1, o.flash) * 0.62;
    c.fillStyle = '#ffffff';
    ell(c, 0, -25, 25.5, 25);
    c.fill();
    circ(c, 0, -57, 15.8);
    c.fill();
    c.beginPath();
    c.moveTo(-17, -64);
    c.quadraticCurveTo(-19, -92, 3, -94);
    c.quadraticCurveTo(26, -96, 31, -77);
    c.quadraticCurveTo(24, -83, 17, -64);
    c.fill();
    c.globalAlpha = 1;
  }

  // звёздочки над головой (босс устал после рывка)
  if (o.tired) {
    for (let i = 0; i < 3; i++) {
      const a = t * 4 + i * 2.1;
      drawStar(c, Math.cos(a) * 20, -104 + Math.sin(a) * 5, 5, 2.2);
      c.fillStyle = '#ffd23f';
      c.fill();
    }
  }
  c.restore();
}

function arm(c, sx, sy, hx, hy, coat, dark) {
  c.lineCap = 'round';
  c.strokeStyle = dark;
  c.lineWidth = 12.5;
  c.beginPath();
  c.moveTo(sx, sy);
  c.lineTo(hx, hy);
  c.stroke();
  c.strokeStyle = coat;
  c.lineWidth = 10.5;
  c.beginPath();
  c.moveTo(sx, sy);
  c.lineTo(hx, hy);
  c.stroke();
  const wx = hx - (hx - sx) * 0.12;
  const wy = hy - (hy - sy) * 0.12;
  c.fillStyle = '#ffffff';
  circ(c, wx, wy, 6.8);
  c.fill();
  c.fillStyle = '#2b2434';
  circ(c, hx + (hx - sx) * 0.04, hy + (hy - sy) * 0.06, 6);
  c.fill();
}

// =============================== КОНФЕТЫ ================================
const candyCache = {};
const CS = 96; // размер спрайта в пикселях

function paintCandy(c, kind) {
  c.lineJoin = 'round';
  c.lineCap = 'round';
  if (kind === 'peppermint') {
    c.fillStyle = '#ffffff';
    circ(c, 0, 0, 31);
    c.fill();
    for (let i = 0; i < 6; i++) {
      const a0 = (i * TAU) / 6;
      const a1 = a0 + TAU / 12;
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(Math.cos(a0 - 0.55) * 14, Math.sin(a0 - 0.55) * 14, Math.cos(a0) * 27, Math.sin(a0) * 27);
      c.arc(0, 0, 27, a0, a1);
      c.quadraticCurveTo(Math.cos(a1 - 0.55) * 14, Math.sin(a1 - 0.55) * 14, 0, 0);
      c.closePath();
      c.fillStyle = '#ff3b4e';
      c.fill();
    }
    c.strokeStyle = '#ffffff';
    c.lineWidth = 5;
    circ(c, 0, 0, 28.5);
    c.stroke();
    c.strokeStyle = '#e8aab4';
    c.lineWidth = 1.5;
    circ(c, 0, 0, 31);
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.7)';
    ell(c, -11, -13, 7, 4, -0.7);
    c.fill();
  } else if (kind === 'wrapped') {
    for (const sd of [-1, 1]) {
      c.fillStyle = '#a9d6ff';
      c.beginPath();
      c.moveTo(sd * 14, 0);
      c.lineTo(sd * 34, -15);
      c.quadraticCurveTo(sd * 29, 0, sd * 34, 15);
      c.closePath();
      c.fill();
      c.strokeStyle = '#6fb0f2';
      c.lineWidth = 1.6;
      c.stroke();
      c.beginPath();
      c.moveTo(sd * 17, 0);
      c.lineTo(sd * 31, -6);
      c.moveTo(sd * 17, 0);
      c.lineTo(sd * 31, 6);
      c.stroke();
    }
    c.fillStyle = '#3d8bff';
    ell(c, 0, 0, 20, 14.5);
    c.fill();
    c.save();
    ell(c, 0, 0, 20, 14.5);
    c.clip();
    c.fillStyle = '#ffffff';
    for (let i = -3; i <= 3; i++) {
      c.beginPath();
      c.moveTo(i * 11 - 4, -16);
      c.lineTo(i * 11 + 2, -16);
      c.lineTo(i * 11 + 10, 16);
      c.lineTo(i * 11 + 4, 16);
      c.closePath();
      c.fill();
    }
    c.restore();
    c.strokeStyle = '#2a63c4';
    c.lineWidth = 2;
    ell(c, 0, 0, 20, 14.5);
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.65)';
    ell(c, -7, -7, 6, 2.6, -0.3);
    c.fill();
  } else if (kind === 'cane') {
    const path = () => {
      c.beginPath();
      c.moveTo(-12, 31);
      c.lineTo(-12, -8);
      c.arc(4, -8, 16, Math.PI, 0.1 * Math.PI, false);
    };
    c.strokeStyle = '#1c8c46';
    c.lineWidth = 17;
    path();
    c.stroke();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 14;
    path();
    c.stroke();
    c.strokeStyle = '#27b35a';
    c.lineWidth = 14;
    c.lineCap = 'butt';
    c.setLineDash([7, 9]);
    path();
    c.stroke();
    c.setLineDash([]);
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(255,255,255,0.55)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(-15, 22);
    c.lineTo(-15, -6);
    c.stroke();
  } else if (kind === 'star') {
    c.fillStyle = '#7a3fd0';
    drawStar(c, 0, 2, 33, 16);
    c.fill();
    c.fillStyle = '#a259ff';
    c.strokeStyle = '#ffffff';
    c.lineWidth = 4.5;
    drawStar(c, 0, 0, 31, 15);
    c.fill();
    c.stroke();
    c.fillStyle = '#c9a0ff';
    drawStar(c, 0, 0, 17, 8);
    c.fill();
    c.fillStyle = '#ffe27a';
    circ(c, 0, 0, 4.2);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.7)';
    ell(c, -9, -12, 4.5, 2.5, -0.6);
    c.fill();
  } else {
    for (const sd of [-1, 1]) {
      c.fillStyle = '#ffdf6b';
      c.beginPath();
      c.moveTo(sd * 16, 0);
      c.lineTo(sd * 35, -14);
      c.quadraticCurveTo(sd * 30, 0, sd * 35, 14);
      c.closePath();
      c.fill();
      c.strokeStyle = '#c98f0a';
      c.lineWidth = 1.8;
      c.stroke();
    }
    const g = c.createRadialGradient(-7, -8, 3, 0, 0, 23);
    g.addColorStop(0, '#fff6c2');
    g.addColorStop(0.5, '#ffc933');
    g.addColorStop(1, '#d58b00');
    c.fillStyle = g;
    circ(c, 0, 0, 23);
    c.fill();
    c.strokeStyle = '#b87a00';
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = '#e63950';
    c.save();
    circ(c, 0, 0, 22.5);
    c.clip();
    rrect(c, -23, -4, 46, 8, 3);
    c.fill();
    c.restore();
    c.fillStyle = 'rgba(255,255,255,0.8)';
    ell(c, -9, -11, 6, 3, -0.6);
    c.fill();
  }
}

export function getCandyCanvas(kind) {
  let cv = candyCache[kind];
  if (!cv) {
    cv = document.createElement('canvas');
    cv.width = CS;
    cv.height = CS;
    const c = cv.getContext('2d');
    c.translate(CS / 2, CS / 2);
    c.shadowColor = '#bd183a';
    c.shadowBlur = 4;
    paintCandy(c, kind);
    c.shadowBlur = 0;
    c.globalCompositeOperation = 'source-atop';
    const gloss = c.createRadialGradient(-12, -14, 1, 0, 0, CS*.48);
    gloss.addColorStop(0, 'rgba(255,255,255,.55)');
    gloss.addColorStop(.46, 'rgba(255,255,255,0)');
    gloss.addColorStop(1, 'rgba(88,5,50,.46)');
    c.fillStyle = gloss;
    c.fillRect(-CS/2, -CS/2, CS, CS);
    candyCache[kind] = cv;
  }
  return cv;
}

/** Рисует конфету; scale=1 → диаметр ≈ 30 игровых единиц. */
export function drawCandySprite(c, kind, x, y, rot, scale = 1) {
  const cv = getCandyCanvas(kind);
  const sz = 34 * scale;
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.drawImage(cv, -sz / 2, -sz / 2, sz, sz);
  c.restore();
}

// ============================ ПРОЧЕЕ ====================================
export function drawSnowball(c, x, y, r, atlas) {
  if (atlas) {
    c.drawImage(atlas.image, 36, 290, 184, 184, x-r, y-r, 2*r, 2*r);
    return;
  }
  c.fillStyle = '#a9c8e6';
  circ(c, x, y, r);
  c.fill();
  c.fillStyle = '#ffffff';
  circ(c, x - r * 0.12, y - r * 0.14, r * 0.86);
  c.fill();
  c.fillStyle = 'rgba(190,220,250,0.7)';
  circ(c, x + r * 0.28, y + r * 0.3, r * 0.3);
  c.fill();
}

/** Подарочная коробочка-аптечка с сердцем. */
export function drawHeartGift(c, x, y, t, alpha = 1, scale = 1) {
  const bob = Math.sin(t * 4) * 2.2;
  c.save();
  c.translate(x, y);
  c.globalAlpha = alpha * 0.9;
  c.fillStyle = 'rgba(40,80,120,0.22)';
  ell(c, 0, 2, 17 * scale, 5.5 * scale);
  c.fill();
  c.globalAlpha = alpha * (0.35 + 0.15 * Math.sin(t * 5));
  c.strokeStyle = '#ff7a96';
  c.lineWidth = 3;
  ell(c, 0, 0, 22 * scale, 8 * scale);
  c.stroke();
  c.globalAlpha = alpha;
  c.translate(0, -3 + bob);
  c.scale(scale, scale);
  c.fillStyle = '#ff4d6d';
  rrect(c, -14, -20, 28, 20, 3.5);
  c.fill();
  c.fillStyle = '#e03a5a';
  c.fillRect(-14, -6, 28, 6);
  c.fillStyle = '#ff7d93';
  rrect(c, -16.5, -27, 33, 9, 3.5);
  c.fill();
  c.fillStyle = '#ffe27a';
  c.fillRect(-3, -27, 6, 27);
  c.beginPath();
  c.ellipse(-6, -30, 6.5, 4, -0.4, 0, TAU);
  c.ellipse(6, -30, 6.5, 4, 0.4, 0, TAU);
  c.fill();
  c.fillStyle = '#f3b62b';
  circ(c, 0, -28.5, 2.6);
  c.fill();
  c.fillStyle = '#ffffff';
  drawHeartPath(c, 9.5, -11, 3.6);
  c.fill();
  c.restore();
}

export function drawHeartSmall(c, x, y, s, color, alpha) {
  c.globalAlpha = alpha;
  c.fillStyle = color;
  drawHeartPath(c, x, y, s);
  c.fill();
  c.globalAlpha = 1;
}

/** Кусочек «новогодней» ёлки для декора. */
export function drawFirTree(c, x, y, s, o = {}) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.fillStyle = 'rgba(40,80,120,0.2)';
  ell(c, 0, 2, 30, 8);
  c.fill();
  if (o.winter) {
    c.drawImage(o.winter.image, 0, 0, 252, 252, -46, -88, 92, 92);
  } else drawTreeTiers(c);
  if (o.orn) drawOrnaments(c, o.orn);
  c.restore();
}

function drawTreeTiers(c) {
  c.fillStyle = '#7a4b2d';
  rrect(c, -5, -14, 10, 16, 2);
  c.fill();
  const tiers = [
    { y: -12, w: 34, h: 34 },
    { y: -34, w: 28, h: 30 },
    { y: -56, w: 21, h: 28 },
  ];
  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    c.fillStyle = i % 2 ? '#1f7a4d' : '#26905a';
    c.beginPath();
    c.moveTo(0, t.y - t.h);
    c.quadraticCurveTo(t.w * 0.45, t.y - t.h * 0.4, t.w, t.y);
    c.quadraticCurveTo(0, t.y + 7, -t.w, t.y);
    c.quadraticCurveTo(-t.w * 0.45, t.y - t.h * 0.4, 0, t.y - t.h);
    c.closePath();
    c.fill();
    // снежная шапка
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.moveTo(0, t.y - t.h);
    c.quadraticCurveTo(t.w * 0.28, t.y - t.h * 0.62, t.w * 0.5, t.y - t.h * 0.42);
    c.quadraticCurveTo(t.w * 0.25, t.y - t.h * 0.55, 0, t.y - t.h * 0.34);
    c.quadraticCurveTo(-t.w * 0.25, t.y - t.h * 0.55, -t.w * 0.5, t.y - t.h * 0.42);
    c.quadraticCurveTo(-t.w * 0.28, t.y - t.h * 0.62, 0, t.y - t.h);
    c.closePath();
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.95)';
    ell(c, -t.w * 0.55, t.y - 2, t.w * 0.3, 4);
    c.fill();
    ell(c, t.w * 0.45, t.y - 1, t.w * 0.28, 3.5);
    c.fill();
  }
}

function drawOrnaments(c, amount) {
  const cols = ['#ff4d6d', '#ffd23f', '#4cc9f0', '#b388ff', '#ff9f43'];
  const pts = [[-14, -22], [12, -26], [-4, -42], [10, -46], [-9, -58], [3, -68], [-18, -14], [17, -14]];
  for (let i = 0; i < pts.length; i++) {
    if (i / pts.length > amount + 0.1) break;
    c.fillStyle = cols[i % cols.length];
    circ(c, pts[i][0], pts[i][1], 3.1);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.8)';
    circ(c, pts[i][0] - 0.9, pts[i][1] - 1, 0.9);
    c.fill();
  }
  c.fillStyle = '#ffd23f';
  drawStar(c, 0, -88, 6.5, 2.8);
  c.fill();
}

export function drawGiftBox(c, x, y, w, h, main, ribbon, bow = true) {
  c.save();
  c.translate(x, y);
  c.fillStyle = 'rgba(40,80,120,0.22)';
  ell(c, 0, 2, w * 0.62, 6);
  c.fill();
  const wrap = c.createLinearGradient(-w/2, -h, w/2, 0);
  wrap.addColorStop(0, '#fff5e0');
  wrap.addColorStop(.24, main);
  wrap.addColorStop(.68, main);
  wrap.addColorStop(1, '#7f455e');
  c.fillStyle = wrap;
  rrect(c, -w / 2, -h, w, h, 4);
  c.fill();
  c.fillStyle = 'rgba(0,0,0,0.12)';
  c.fillRect(-w / 2, -h * 0.35, w, h * 0.35);
  c.fillStyle = main;
  rrect(c, -w / 2 - 3, -h - h * 0.24, w + 6, h * 0.3, 4);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.25)';
  rrect(c, -w / 2 - 3, -h - h * 0.24, w + 6, h * 0.12, 4);
  c.fill();
  c.fillStyle = ribbon;
  c.fillRect(-w * 0.09, -h - h * 0.24, w * 0.18, h * 1.24);
  if (bow) {
    c.beginPath();
    c.ellipse(-w * 0.16, -h - h * 0.4, w * 0.18, h * 0.16, -0.5, 0, TAU);
    c.ellipse(w * 0.16, -h - h * 0.4, w * 0.18, h * 0.16, 0.5, 0, TAU);
    c.fill();
    circ(c, 0, -h - h * 0.3, w * 0.07);
    c.fill();
  }
  c.restore();
}
