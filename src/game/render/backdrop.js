// Статичный фон арены: снег, ёлки, сугробы, ограда-леденцы, гирлянды, подарки.
// Рисуется один раз в кэш-канвас (при смене размера окна или уровня).
import { ARENA } from '../config.js';
import { mulberry32, TAU } from '../util.js';
import { drawFirTree, drawGiftBox } from './sprites.js';

function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
const ell = (c, x, y, rx, ry) => {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
};

function drawSnowman(c, x, y, s, winter) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.fillStyle = 'rgba(40,80,120,0.2)';
  ell(c, 0, 2, 30, 8);
  c.fill();
  if (!winter) {
    c.fillStyle = '#dbe9f6';
    ell(c, 2, -14, 27, 24);
    c.fill();
    ell(c, 0, -46, 20, 18);
    c.fill();
    c.fillStyle = '#ffffff';
    ell(c, -2, -16, 25, 22);
    c.fill();
    ell(c, -1, -48, 18.5, 16.5);
    c.fill();
    ell(c, 0, -72, 14, 13);
    c.fillStyle = '#dbe9f6';
    c.fill();
    c.fillStyle = '#ffffff';
    ell(c, -1, -73, 13, 12);
    c.fill();
  } else {
    for (const [y, r] of [[-14, 27], [-46, 20], [-72, 14]]) {
      c.drawImage(winter.image, 36, 290, 184, 184, -r, y-r, 2*r, 2*r);
    }
  }
  c.strokeStyle = '#6b4a2f';
  c.lineWidth = 3;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-17, -48);
  c.lineTo(-38, -62);
  c.moveTo(16, -48);
  c.lineTo(37, -58);
  c.stroke();
  c.fillStyle = '#2b2434';
  c.beginPath();
  c.arc(-5, -75, 1.7, 0, TAU);
  c.arc(4, -75, 1.7, 0, TAU);
  c.fill();
  c.fillStyle = '#ff8a3d';
  c.beginPath();
  c.moveTo(0, -72);
  c.lineTo(13, -70);
  c.lineTo(0, -68);
  c.closePath();
  c.fill();
  // шарф и шапка
  c.fillStyle = '#e8384f';
  rr(c, -14, -62, 28, 7, 3);
  c.fill();
  rr(c, 4, -58, 7, 17, 3);
  c.fill();
  c.fillStyle = '#2b2434';
  rr(c, -10, -95, 20, 18, 3);
  c.fill();
  rr(c, -15, -85, 30, 6, 3);
  c.fill();
  c.fillStyle = '#e8384f';
  c.fillRect(-10, -84, 20, 4);
  c.fillStyle = '#2b2434';
  for (const yy of [-38, -26]) {
    c.beginPath();
    c.arc(-1, yy, 2.2, 0, TAU);
    c.fill();
  }
  c.restore();
}

/**
 * @param {HTMLCanvasElement} canvas  кэш-канвас (размер уже выставлен в устройстве пикселей)
 * @param {{W:number,H:number,dpr:number,scale:number,ox:number,oy:number}} view
 */
export function buildBackdrop(canvas, view, theme, levelIdx, winter) {
  const c = canvas.getContext('2d');
  const { W, H, dpr, scale, ox, oy } = view;
  const rng = mulberry32(1000 + levelIdx * 7);
  const S = ARENA;

  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, W, H);
  const og = c.createLinearGradient(0, 0, 0, H);
  og.addColorStop(0, theme.outerTop);
  og.addColorStop(1, theme.outerBottom);
  c.fillStyle = og;
  c.fillRect(0, 0, W, H);

  c.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
  const x0 = -ox / scale;
  const x1 = (W - ox) / scale;
  const y0 = -oy / scale;
  const y1 = (H - oy) / scale;

  // мягкие сугробы вдали
  c.fillStyle = 'rgba(255,255,255,0.55)';
  for (let i = 0; i < 60; i++) {
    const x = x0 + rng() * (x1 - x0);
    const y = y0 + rng() * (y1 - y0);
    ell(c, x, y, 50 + rng() * 90, 14 + rng() * 26);
    c.fill();
  }

  // лес за границами арены
  const trees = [];
  const nearRect = { l: -74, r: S + 74, t: -74, b: S + 98 };
  for (let y = y0 - 90; y < y1 + 130; y += 64) {
    for (let x = x0 - 70; x < x1 + 70; x += 72) {
      const tx = x + (rng() - 0.5) * 40;
      const ty = y + (rng() - 0.5) * 30;
      if (tx > nearRect.l && tx < nearRect.r && ty > nearRect.t && ty < nearRect.b) continue;
      const dx = Math.max(-tx, 0, tx - S);
      const dy = Math.max(-ty, 0, ty - S);
      const d = Math.hypot(dx, dy);
      trees.push({ x: tx, y: ty, s: 0.75 + rng() * 0.55, d, r: rng() });
    }
  }
  trees.sort((a, b) => a.y - b.y);
  for (const t of trees) {
    const orn = t.d < 340 && t.r < 0.35 + theme.orn * 0.55 ? theme.orn * 0.9 + 0.1 : 0;
    drawFirTree(c, t.x, t.y, t.s, { orn, winter });
  }
  // снеговики
  drawSnowman(c, -66, S * 0.42, 0.9, winter);
  drawSnowman(c, S + 68, S * 0.62, 0.85, winter);
  drawSnowman(c, -64, S * 0.82, 0.8, winter);
  drawSnowman(c, S + 66, S * 0.2, 0.82, winter);

  // площадка арены
  c.save();
  c.shadowColor = 'rgba(40,85,140,0.38)';
  c.shadowBlur = 28 * dpr * scale;
  c.shadowOffsetY = 10 * dpr * scale;
  const fg = c.createLinearGradient(0, 0, 0, S);
  fg.addColorStop(0, theme.snowTop);
  fg.addColorStop(1, theme.snowBottom);
  c.fillStyle = fg;
  rr(c, 0, 0, S, S, 46);
  c.fill();
  c.restore();
  c.save();
  rr(c, 0, 0, S, S, 46);
  c.clip();
  // мягкие тени и неровности снега
  for (let i = 0; i < 120; i++) {
    const x = rng() * S;
    const y = rng() * S;
    c.fillStyle = `rgba(150,190,230,${0.06 + rng() * 0.07})`;
    ell(c, x, y, 26 + rng() * 60, 8 + rng() * 16);
    c.fill();
  }
  for (let i = 0; i < 70; i++) {
    const x = rng() * S;
    const y = rng() * S;
    c.fillStyle = 'rgba(255,255,255,0.9)';
    ell(c, x, y - 3, 14 + rng() * 26, 5 + rng() * 7);
    c.fill();
  }
  // тонкая «сетка» утоптанного снега для читаемости расстояний
  c.strokeStyle = 'rgba(150,190,230,0.10)';
  c.lineWidth = 2;
  c.setLineDash([2, 14]);
  c.beginPath();
  c.arc(S / 2, S / 2, S * 0.22, 0, TAU);
  c.stroke();
  c.beginPath();
  c.arc(S / 2, S / 2, S * 0.4, 0, TAU);
  c.stroke();
  c.setLineDash([]);
  c.restore();
  // кромка
  c.strokeStyle = 'rgba(255,255,255,0.95)';
  c.lineWidth = 12;
  rr(c, 6, 6, S - 12, S - 12, 42);
  c.stroke();
  c.strokeStyle = 'rgba(120,165,210,0.25)';
  c.lineWidth = 3;
  rr(c, 14, 14, S - 28, S - 28, 36);
  c.stroke();

  // сугробы вдоль границы
  const drift = (x, y, rx, ry) => {
    c.fillStyle = 'rgba(130,170,215,0.45)';
    ell(c, x, y + 6, rx, ry);
    c.fill();
    c.fillStyle = '#ffffff';
    ell(c, x, y, rx, ry);
    c.fill();
  };
  for (let p = 0; p <= S; p += 40) {
    drift(p + rng() * 10, -4, 26 + rng() * 14, 11 + rng() * 6);
    drift(p + rng() * 10, S + 10, 26 + rng() * 14, 11 + rng() * 6);
  }
  for (let p = 20; p < S; p += 40) {
    drift(-4, p + rng() * 10, 12 + rng() * 6, 24 + rng() * 12);
    drift(S + 4, p + rng() * 10, 12 + rng() * 6, 24 + rng() * 12);
  }

  // ограда из леденцов + гирлянды
  const bulbs = [];
  const bulbCols = ['#ff4d6d', '#ffd23f', '#4cc9f0', '#3ddc97', '#b388ff', '#ff9f43'];
  const sides = [];
  const N = 10;
  for (let i = 0; i <= N; i++) {
    const u = (i * S) / N;
    sides.push({ side: 0, x: u, y: -22 });
  }
  const topRow = sides.slice();
  const bottomRow = topRow.map((p) => ({ side: 1, x: p.x, y: S + 30 }));
  const leftCol = [];
  const rightCol = [];
  for (let i = 1; i < N; i++) {
    leftCol.push({ side: 2, x: -22, y: (i * S) / N + 8 });
    rightCol.push({ side: 3, x: S + 22, y: (i * S) / N + 8 });
  }
  const drawPost = (p) => {
    c.save();
    c.translate(p.x, p.y);
    c.fillStyle = 'rgba(40,80,120,0.2)';
    ell(c, 0, 1, 8, 3);
    c.fill();
    rr(c, -4.2, -30, 8.4, 31, 4);
    c.fillStyle = '#ffffff';
    c.fill();
    c.save();
    rr(c, -4.2, -30, 8.4, 31, 4);
    c.clip();
    c.fillStyle = '#ff4d6d';
    for (let k = -2; k < 5; k++) {
      c.beginPath();
      c.moveTo(-6, -30 + k * 9);
      c.lineTo(6, -30 + k * 9 - 6);
      c.lineTo(6, -30 + k * 9 - 0.5);
      c.lineTo(-6, -30 + k * 9 + 5.5);
      c.closePath();
      c.fill();
    }
    c.restore();
    c.fillStyle = '#ffd23f';
    c.beginPath();
    c.arc(0, -31, 3.4, 0, TAU);
    c.fill();
    c.restore();
  };
  const garland = (a, b, sag, out) => {
    const ax = a.x;
    const ay = a.y - 28;
    const bx = b.x;
    const by = b.y - 28;
    const mx = (ax + bx) / 2 + out.x;
    const my = (ay + by) / 2 + sag + out.y;
    c.strokeStyle = '#1f8a4f';
    c.lineWidth = 3.4;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(ax, ay);
    c.quadraticCurveTo(mx, my, bx, by);
    c.stroke();
    c.strokeStyle = '#38c06f';
    c.lineWidth = 1.4;
    c.setLineDash([3, 5]);
    c.stroke();
    c.setLineDash([]);
    const cnt = 5;
    for (let i = 1; i <= cnt; i++) {
      const t = i / (cnt + 1);
      const px = (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * mx + t * t * bx;
      const py = (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * my + t * t * by;
      bulbs.push({ x: px, y: py + 3, c: bulbCols[bulbs.length % bulbCols.length], ph: rng() * TAU, lit: rng() < theme.lit });
    }
  };
  // верх: сначала гирлянда и столбики
  for (let i = 0; i < topRow.length; i++) drawPost(topRow[i]);
  for (let i = 0; i < topRow.length - 1; i++) garland(topRow[i], topRow[i + 1], 12, { x: 0, y: 0 });
  for (const p of leftCol) drawPost(p);
  for (const p of rightCol) drawPost(p);
  for (let i = 0; i < leftCol.length - 1; i++) {
    garland(leftCol[i], leftCol[i + 1], 6, { x: -5, y: 0 });
    garland(rightCol[i], rightCol[i + 1], 6, { x: 5, y: 0 });
  }
  for (let i = 0; i < bottomRow.length; i++) drawPost(bottomRow[i]);
  for (let i = 0; i < bottomRow.length - 1; i++) garland(bottomRow[i], bottomRow[i + 1], 12, { x: 0, y: 0 });

  // подарочные коробки по краям
  const gifts = [
    [S * 0.14, -46, 30, 24, '#ffd23f', '#ff4d6d'], [S * 0.86, -44, 32, 26, '#3ddc97', '#ffffff'],
    [-38, S * 0.22, 28, 22, '#ff9f43', '#4cc9f0'], [S + 40, S * 0.8, 28, 22, '#ff4d6d', '#ffe27a'],
    [-36, S * 0.8, 30, 24, '#4c7dff', '#ffd23f'], [S + 38, S * 0.3, 28, 22, '#b388ff', '#ffffff'],
    [S * 0.5 + 120, S + 52, 30, 24, '#ff4d6d', '#ffe27a'], [S * 0.5 - 130, S + 50, 28, 22, '#3ddc97', '#ffffff'],
    [-40, 34, 40, 32, '#ff4d6d', '#ffe27a'], [-36, 74, 28, 22, '#4cc9f0', '#ffffff'],
    [S + 42, 30, 38, 30, '#ffd23f', '#ff4d6d'], [S + 36, 70, 26, 22, '#8e5cff', '#ffe27a'],
    [-42, S + 24, 44, 34, '#3ddc97', '#ffffff'], [S + 44, S + 22, 46, 36, '#ff9f43', '#4cc9f0'],
    [S * 0.27, S + 50, 34, 26, '#ff6a5c', '#ffffff'], [S * 0.72, S + 54, 30, 24, '#4c7dff', '#ffd23f'],
    [S * 0.5, -44, 30, 24, '#ff4d6d', '#ffffff'], [-34, S * 0.5 + 70, 26, 20, '#b388ff', '#ffe27a'],
    [S + 38, S * 0.5 - 40, 26, 20, '#3ddc97', '#ffffff'],
  ];
  for (const g of gifts) drawGiftBox(c, g[0], g[1], g[2], g[3], g[4], g[5]);
  if (winter) {
    for (const x of [-84, S + 10]) {
      for (const y of [.19, .45, .72, .94]) {
        c.drawImage(winter.image, 256, 64, 248, 152, x, S*y, 74, 45);
      }
    }
  }
  // нарядные ёлочки по углам
  drawFirTree(c, -62, -4, 1.1, { orn: theme.orn, winter });
  drawFirTree(c, S + 62, -6, 1.1, { orn: theme.orn, winter });
  drawFirTree(c, -64, S + 70, 1.15, { orn: theme.orn, winter });
  drawFirTree(c, S + 64, S + 72, 1.15, { orn: theme.orn, winter });

  // оттенок времени суток (только на фон — враги и снаряды остаются яркими)
  if (theme.tint) {
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = theme.tint;
    c.fillRect(0, 0, W, H);
  }

  // искорки на снегу (анимируются отдельно)
  const sparkles = [];
  for (let i = 0; i < 34; i++) sparkles.push({ x: 30 + rng() * (S - 60), y: 30 + rng() * (S - 60), ph: rng() * TAU, sp: 1.5 + rng() * 2, sz: 3 + rng() * 3 });
  return { bulbs, sparkles };
}
