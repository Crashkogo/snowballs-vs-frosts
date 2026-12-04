// Визуальные предупреждения и анимации боссов. Предупреждение рисуется ровно по тем данным, по которым
// игра считает попадания: опасные зоны (w.hazards), полоса рывка (ab.lane), лучи/проходы кольца и стен (ab.preview).
import { ARENA, BOSS_COMMON } from '../config.js';
import { TAU, clamp, easeOutCubic } from '../util.js';
import { drawStar } from './sprites.js';

const red = (a) => `rgba(230,40,60,${a.toFixed(3)})`;
const green = (a) => `rgba(40,190,105,${a.toFixed(3)})`;

function arenaClip(c) {
  c.beginPath();
  c.rect(0, 0, ARENA, ARENA);
  c.clip();
}

// ------------------------------ опасные зоны ------------------------------
export function drawHazards(c, w, t) {
  for (const h of w.hazards) {
    const pr = clamp(h.t / h.dur, 0, 1);
    if (h.shape === 'rect') {
      c.fillStyle = 'rgba(255,70,70,0.14)';
      c.fillRect(h.x, h.y, h.w, h.h);
      c.fillStyle = `rgba(255,50,50,${(0.2 + 0.22 * pr).toFixed(3)})`;
      c.fillRect(h.x, h.y + h.h * (1 - pr), h.w, h.h * pr);
      c.strokeStyle = red(0.75 + 0.25 * Math.sin(t * 12));
      c.lineWidth = 4;
      c.setLineDash([14, 9]);
      c.lineDashOffset = -t * 30;
      c.strokeRect(h.x, h.y, h.w, h.h);
      c.setLineDash([]);
      continue;
    }
    const jump = h.kind === 'jump';
    c.fillStyle = 'rgba(255,70,70,0.15)';
    c.beginPath();
    c.arc(h.x, h.y, h.r, 0, TAU);
    c.fill();
    c.fillStyle = `rgba(255,50,50,${(0.24 + 0.2 * pr).toFixed(3)})`;
    c.beginPath();
    c.arc(h.x, h.y, Math.max(2, h.r * pr), 0, TAU);
    c.fill();
    c.strokeStyle = red(0.7 + 0.3 * Math.sin(t * 12));
    c.lineWidth = jump ? 5 : 3.2;
    c.setLineDash([9, 7]);
    c.lineDashOffset = -t * 30;
    c.beginPath();
    c.arc(h.x, h.y, h.r, 0, TAU);
    c.stroke();
    c.setLineDash([]);
    if (jump) {
      // прицел места приземления
      c.strokeStyle = red(0.6);
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(h.x - h.r * 0.45, h.y);
      c.lineTo(h.x + h.r * 0.45, h.y);
      c.moveTo(h.x, h.y - h.r * 0.45);
      c.lineTo(h.x, h.y + h.r * 0.45);
      c.stroke();
    }
  }
}

// ------------------------------ предупреждения способностей ------------------------------
function drawRing(c, ring, u, t, dangerR) {
  c.save();
  arenaClip(c);
  const L = 560;
  // проходы — зелёные секторы с шевронами
  ring.waves.forEach((wv, j) => {
    for (const g of wv.gaps) {
      c.beginPath();
      c.moveTo(ring.ox, ring.oy);
      c.arc(ring.ox, ring.oy, L, g.c - g.half, g.c + g.half);
      c.closePath();
      if (j === 0) {
        c.fillStyle = green(0.1 + 0.12 * u);
        c.fill();
      }
      c.strokeStyle = green(j === 0 ? 0.55 : 0.3);
      c.lineWidth = 2.5;
      c.setLineDash(j === 0 ? [] : [8, 8]);
      c.stroke();
      c.setLineDash([]);
    }
  });
  // лучи будущих конфет
  ring.waves.forEach((wv, j) => {
    c.strokeStyle = red((j === 0 ? 0.2 : 0.1) + 0.28 * u);
    c.lineWidth = j === 0 ? 3 : 2;
    c.setLineDash([10, 10]);
    c.lineDashOffset = -t * 40;
    for (const a of wv.rays) {
      c.beginPath();
      c.moveTo(ring.ox + Math.cos(a) * 50, ring.oy + Math.sin(a) * 50);
      c.lineTo(ring.ox + Math.cos(a) * L, ring.oy + Math.sin(a) * L);
      c.stroke();
    }
  });
  c.setLineDash([]);
  if (dangerR) {
    c.strokeStyle = red(0.55 + 0.3 * Math.sin(t * 14));
    c.fillStyle = red(0.09 + 0.1 * u);
    c.lineWidth = 3.5;
    c.setLineDash([10, 8]);
    c.beginPath();
    c.arc(ring.ox, ring.oy, dangerR, 0, TAU);
    c.fill();
    c.stroke();
    c.setLineDash([]);
  }
  c.restore();
}

function drawWall(c, ab, t) {
  c.save();
  arenaClip(c);
  for (const wl of ab.walls) {
    const travel = (ARENA + 40) / wl.speed;
    if (ab.age < wl.showFrom || ab.age > wl.launchAt + travel) continue;
    const pre = ab.age < wl.launchAt;
    const u = pre ? clamp((ab.age - wl.showFrom) / (wl.launchAt - wl.showFrom), 0, 1) : 1;
    const dir = wl.dirIdx;
    const sgn = dir === 0 || dir === 2 ? 1 : -1;
    const hor = wl.horizontal; // стена едет по X
    c.save();
    // координаты: u вдоль движения, v поперёк линии
    if (hor) {
      c.translate(sgn > 0 ? 0 : ARENA, 0);
      c.scale(sgn, 1);
    } else {
      c.translate(0, sgn > 0 ? 0 : ARENA);
      c.scale(1, sgn);
    }
    const rect = (a, b, len, wd) => (hor ? c.fillRect(a, b, len, wd) : c.fillRect(b, a, wd, len));
    // зелёные коридоры проходов через всю арену
    for (const g of wl.gaps) {
      c.fillStyle = green((pre ? 0.1 + 0.1 * u : 0.08));
      rect(0, g.c - g.w / 2 + 12, ARENA, g.w - 24);
      c.strokeStyle = green(0.55);
      c.lineWidth = 2.5;
      c.setLineDash([12, 9]);
      c.lineDashOffset = -t * 30;
      c.beginPath();
      for (const s of [g.c - g.w / 2 + 12, g.c + g.w / 2 - 12]) {
        if (hor) { c.moveTo(0, s); c.lineTo(ARENA, s); } else { c.moveTo(s, 0); c.lineTo(s, ARENA); }
      }
      c.stroke();
      c.setLineDash([]);
      // стрелки по ходу движения
      c.strokeStyle = green(0.8);
      c.lineWidth = 4;
      c.lineCap = 'round';
      for (let k = 0; k < 5; k++) {
        const a = ((k * 190 + t * 90) % 950) - 20;
        c.beginPath();
        if (hor) { c.moveTo(a - 10, g.c - 16); c.lineTo(a + 6, g.c); c.lineTo(a - 10, g.c + 16); } else { c.moveTo(g.c - 16, a - 10); c.lineTo(g.c, a + 6); c.lineTo(g.c + 16, a - 10); }
        c.stroke();
      }
    }
    if (pre) {
      // стартовая линия стены (красные участки) — откуда и куда она поедет
      c.fillStyle = red(0.18 + 0.4 * u);
      let prev = 0;
      const gs = [...wl.gaps].sort((a, b) => a.c - b.c);
      for (const g of gs) {
        rect(0, prev, 34, Math.max(0, g.c - g.w / 2 - prev));
        prev = g.c + g.w / 2;
      }
      rect(0, prev, 34, Math.max(0, ARENA - prev));
      c.strokeStyle = red(0.6 + 0.3 * Math.sin(t * 14));
      c.lineWidth = 3;
      c.beginPath();
      if (hor) { c.moveTo(34, 0); c.lineTo(34, ARENA); } else { c.moveTo(0, 34); c.lineTo(ARENA, 34); }
      c.stroke();
    }
    c.restore();
  }
  c.restore();
}

function drawLane(c, ab, t) {
  const L = ab.lane;
  const run = ab.stage === 'exec' && ab.sub === 'run';
  let pr = 1;
  if (ab.stage === 'prep') pr = clamp(ab.t / ab.prep, 0, 1);
  else if (ab.sub === 'wind2') pr = clamp(ab.st / ab.P.prep2, 0, 1);
  c.save();
  c.translate(L.sx, L.sy);
  c.rotate(Math.atan2(L.dy, L.dx));
  c.fillStyle = run ? 'rgba(255,70,70,0.1)' : 'rgba(255,70,70,0.15)';
  c.fillRect(0, -L.hw, L.len, L.hw * 2);
  c.fillStyle = `rgba(255,50,50,${run ? 0.2 : 0.34})`;
  c.fillRect(0, -L.hw, L.len * pr, L.hw * 2);
  c.strokeStyle = red(0.75 + 0.25 * Math.sin(t * 14));
  c.lineWidth = 3.2;
  c.setLineDash([12, 8]);
  c.lineDashOffset = -t * 40;
  c.strokeRect(0, -L.hw, L.len, L.hw * 2);
  c.setLineDash([]);
  c.strokeStyle = 'rgba(230,30,40,0.55)';
  c.lineWidth = 4;
  c.lineCap = 'round';
  for (let x = 60; x < L.len; x += 70) {
    const xx = x + ((t * 60) % 70);
    if (xx > L.len - 10) continue;
    c.beginPath();
    c.moveTo(xx - 8, -14);
    c.lineTo(xx + 6, 0);
    c.lineTo(xx - 8, 14);
    c.stroke();
  }
  c.restore();
}

function drawSpiral(c, ab, e, t) {
  const D = ab.preview.disk;
  const prep = ab.stage === 'prep';
  const u = prep ? clamp(ab.t / ab.prep, 0, 1) : 1;
  c.save();
  c.strokeStyle = red(0.5 + 0.3 * Math.sin(t * 12));
  c.fillStyle = red(prep ? 0.07 + 0.1 * u : 0.07);
  c.lineWidth = 3.5;
  c.setLineDash([12, 9]);
  c.lineDashOffset = -t * 36;
  c.beginPath();
  c.arc(D.x, D.y, D.r, 0, TAU);
  c.fill();
  c.stroke();
  c.setLineDash([]);
  // стрелка направления вращения
  const a = ab.a0 + ab.dir * t * 3;
  c.translate(D.x + Math.cos(a) * D.r, D.y + Math.sin(a) * D.r);
  c.rotate(a + (ab.dir > 0 ? Math.PI / 2 : -Math.PI / 2));
  c.fillStyle = red(0.8);
  c.beginPath();
  c.moveTo(0, -12);
  c.lineTo(9, 8);
  c.lineTo(-9, 8);
  c.closePath();
  c.fill();
  c.restore();
}

export function drawBossTelegraphs(c, w, t) {
  const b = w.boss;
  if (!b || b.defeated || !b.ab) return;
  const ab = b.ab;
  const pv = ab.preview;
  if (ab.id === 'ring' && pv && pv.ring) {
    if (ab.stage === 'prep') {
      const r = pv.ring;
      const noGap = !r.waves[0].gaps.length;
      drawRing(c, r, clamp(ab.t / ab.prep, 0, 1), t, noGap ? Math.ceil(72 / (TAU / ab.P.slots)) : 0);
    }
  } else if (ab.id === 'jump' && pv && pv.ring && !ab.landed) {
    drawRing(c, pv.ring, clamp(ab.age / (ab.P.prep + ab.P.air), 0, 1), t, 0);
  } else if (ab.id === 'wall') drawWall(c, ab, t);
  else if (ab.id === 'spiral' && pv && pv.disk) drawSpiral(c, ab, b, t);
  else if (ab.id === 'dash' && ab.lane && ab.lane.show) drawLane(c, ab, t);
}

// ------------------------------ позы и анимации босса ------------------------------
const lerp = (a, b, k) => a + (b - a) * k;

/** Дополняет параметры drawSanta позой босса: подготовка и исполнение способностей, смена фазы, прыжок, вращение. */
export function applyBossPose(o, e, t) {
  const ph = e.phases[e.phaseIdx];
  o.auraColor = ph.glow || '#9fd8ff';
  o.phase2 = e.phaseIdx > 0;
  if (e.mode === 'entry') {
    o.lift = e.z;
    o.shadowA = 0.3 + 0.7 * (1 - e.z / 620);
    o.sy = 0.92 + 0.12 * Math.sin(t * 20);
    return;
  }
  if (e.mode === 'phase') {
    // реакция на переход в следующую фазу: рёв, вскинутые руки, свечение новым цветом
    o.raise = 1;
    o.shout = true;
    o.glow = 1;
    o.glowColor = ph.glow || '#ffd23f';
    o.shake = true;
    o.sx = 1 + Math.sin(t * 34) * 0.04;
    o.sy = 1.07;
    o.moving = false;
  }
  const ab = e.ab;
  if (ab) {
    o.moving = false;
    const prep = ab.stage === 'prep';
    const u = prep ? clamp(ab.t / Math.max(0.01, ab.prep), 0, 1) : 1;
    switch (ab.id) {
      case 'ring': {
        // накачивается, трясётся, вскидывает руки; после выстрела — выдох
        o.raise = prep ? easeOutCubic(Math.min(1, ab.t / (ab.prep * 0.4))) : ab.stage === 'exec' ? 1 : clamp(1 - ab.t / 0.4, 0, 1);
        o.sx = 1 + (prep ? Math.sin(t * 30) * 0.03 * u + u * 0.06 : -0.05);
        o.sy = 1 + (prep ? u * 0.08 : -0.08 * clamp(1 - ab.t / 0.4, 0, 1));
        o.glow = prep ? u : 0;
        o.glowColor = '#ffd23f';
        o.shout = prep;
        o.shake = prep && u > 0.55;
        break;
      }
      case 'wall': {
        // замах обеими руками — и толчок вперёд, запускающий стену
        o.raise = prep ? easeOutCubic(Math.min(1, ab.t / (ab.prep * 0.7))) : clamp(0.8 - ab.t * 1.2, 0, 0.8);
        o.sy = prep ? 1 - 0.08 * u : 1.06;
        o.sx = prep ? 1 + 0.06 * u : 0.96;
        o.glow = prep ? u * 0.8 : 0;
        o.glowColor = '#ffb02e';
        o.shout = true;
        o.shake = prep && u > 0.6;
        break;
      }
      case 'spiral': {
        // вращается вокруг оси: разворот лицом/спиной, руки в стороны
        o.spin = e.spin;
        o.raise = 0.55;
        o.glow = 0.6;
        o.glowColor = '#c9a0ff';
        o.shout = true;
        break;
      }
      case 'avalanche':
      case 'snowfall': {
        // топает и поднимает обе руки к небу
        o.raise = easeOutCubic(Math.min(1, ab.age / 0.45));
        o.lift = Math.max(0, Math.sin(t * 9)) * 8 * e.scale;
        o.glow = 0.7;
        o.glowColor = ab.id === 'snowfall' ? '#9fd8ff' : '#ff6a6a';
        o.shout = true;
        break;
      }
      case 'dash': {
        const dir = ab.lane.dx >= 0 ? 1 : -1;
        o.shout = true;
        if (ab.stage === 'exec' && ab.sub === 'run') {
          o.sx = 1.22;
          o.sy = 0.9;
          o.rot = dir * 0.36;
          o.moving = true;
          o.face = dir;
        } else if (ab.stage === 'exec' && ab.sub === 'turn') {
          o.spin = e.spin;
          o.sy = 0.95;
        } else {
          const k = ab.stage === 'prep' ? u : clamp(ab.st / ab.P.prep2, 0, 1);
          o.shake = true;
          o.sy = 0.9 - 0.12 * k;
          o.sx = 1.06 + 0.1 * k;
          o.rot = -dir * 0.32 * easeOutCubic(k);
          o.glow = k;
          o.glowColor = '#ff6a6a';
          o.face = dir;
        }
        break;
      }
      case 'jump': {
        o.shout = true;
        o.raise = 0.9;
        if (prep) {
          o.sy = 0.72 + 0.1 * Math.sin(t * 24);
          o.sx = 1.2;
          o.glow = u;
          o.glowColor = '#ffffff';
        } else if (e.airborne) {
          o.lift = e.z;
          const k = clamp(ab.t / ab.P.air, 0, 1);
          o.sy = k < 0.5 ? 1.15 : 1.0;
          o.sx = k < 0.5 ? 0.9 : 1.05;
          o.shadowA = 1 - clamp(e.z / 300, 0, 0.7);
          o.glow = 0.5;
          o.glowColor = '#ffffff';
        }
        break;
      }
      default:
        break;
    }
  }
  if (e.exposed > 0 && !e.armor) o.tired = true; // «оглушён»: звёздочки над головой, босс уязвим
  if (e.spin !== undefined && o.spin !== undefined) {
    const cs = Math.cos(o.spin);
    o.sx = (o.sx || 1) * Math.max(0.14, Math.abs(cs));
    if (cs < 0) o.face = -(o.face || e.face || 1);
  }
}

// ------------------------------ ледяная броня и уязвимость ------------------------------
export function drawBossOverlays(c, e, s, t) {
  const lift = e.airborne ? e.z : 0;
  if (e.armor) {
    c.save();
    c.translate(e.x, e.y - lift);
    const cy = -50 * s;
    const rx = 44 * s;
    const ry = 60 * s;
    const g = c.createRadialGradient(-rx * 0.3, cy - ry * 0.3, 4, 0, cy, ry * 1.1);
    g.addColorStop(0, 'rgba(235,248,255,0.55)');
    g.addColorStop(0.7, 'rgba(160,220,255,0.38)');
    g.addColorStop(1, 'rgba(110,190,245,0.62)');
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(0, cy, rx, ry, 0, 0, TAU);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.9)';
    c.lineWidth = 3.5;
    c.stroke();
    // грани льда и трещины
    c.strokeStyle = 'rgba(255,255,255,0.55)';
    c.lineWidth = 2;
    c.beginPath();
    for (const [x1, y1, x2, y2] of [[-0.6, -0.5, -0.1, -0.1], [0.5, -0.6, 0.15, -0.15], [-0.3, 0.5, 0.1, 0.1], [0.6, 0.35, 0.2, 0.05], [0, -0.95, 0.05, -0.4]]) {
      c.moveTo(x1 * rx, cy + y1 * ry);
      c.lineTo(x2 * rx, cy + y2 * ry);
    }
    c.stroke();
    // блик
    c.fillStyle = 'rgba(255,255,255,0.7)';
    c.beginPath();
    c.ellipse(-rx * 0.45, cy - ry * 0.45, rx * 0.12, ry * 0.25, -0.5, 0, TAU);
    c.fill();
    c.restore();
  }
  if (e.armorBreakT > 0) {
    // вспышка раскола
    const k = 1 - e.armorBreakT / 0.7;
    c.save();
    c.globalAlpha = 1 - k;
    c.strokeStyle = '#cfefff';
    c.lineWidth = 5 * (1 - k) + 1;
    c.beginPath();
    c.ellipse(e.x, e.y - lift - 50 * s, 44 * s * (1 + k * 0.8), 60 * s * (1 + k * 0.8), 0, 0, TAU);
    c.stroke();
    c.restore();
  }
  if (e.exposed > 0 && !e.armor && e.mode !== 'defeated') {
    // уязвим: золотые звёзды вокруг головы и пульсирующий жёлтый контур
    c.save();
    c.translate(e.x, e.y - lift);
    c.globalAlpha = 0.55 + 0.25 * Math.sin(t * 12);
    c.strokeStyle = '#ffd23f';
    c.lineWidth = 4;
    c.beginPath();
    c.ellipse(0, -50 * s, 46 * s, 62 * s, 0, 0, TAU);
    c.stroke();
    c.restore();
  }
  void BOSS_COMMON;
  void lerp;
}
