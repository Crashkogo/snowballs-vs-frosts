// Рендерер: камера, слои мира, телеграфы атак, частицы, снегопад, джойстик.
import { ARENA, ENEMY_TYPES, LEVELS, PLAYER, SPAWNABLE, VIEW } from '../config.js';
import { TAU, clamp, easeOutBack, easeOutCubic, lerp, mulberry32 } from '../util.js';
import { PK } from '../particles.js';
import { buildBackdrop } from './backdrop.js';
import { findTarget } from '../sim/combat.js';
import { attackPose } from '../sim/attack.js';
import { applyBossPose, drawBossOverlays, drawBossTelegraphs, drawHazards } from './bossfx.js';
import { drawCandySprite, drawHeartGift, drawHeartSmall, drawPlayer, drawSanta, drawSnowball, drawSparkle } from './sprites.js';
import { CharacterAssets } from './character-assets.js';
import { PILOT_ASSETS } from '../assets/pilot.js';

const SANTA_S = 1.0; // базовый масштаб спрайта Деда Мороза
const PLAYER_S = 1.25;

export class Renderer {
  constructor(canvas) {
    this.art = new CharacterAssets(PILOT_ASSETS);
    this.turns = new WeakMap();
    this.art.load().then(() => { this.dirty = true; });
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.bg = document.createElement('canvas');
    this.W = 300;
    this.H = 300;
    this.dpr = 1;
    this.scale = 1;
    this.ox = 0;
    this.oy = 0;
    this.topInset = 90;
    this.rightInset = 0;
    this.boost = 1; // увеличение спрайтов на маленьких экранах (логика и хитбоксы не меняются)
    this.bottomInset = 6;
    this.theme = LEVELS[0].theme;
    this.levelIdx = 0;
    this.dirty = true;
    this.decor = { bulbs: [], sparkles: [] };
    this.lastT = 0;
    this.party = false;
    this.flakes = [];
    const r = mulberry32(77);
    for (let i = 0; i < 380; i++) this.flakes.push({ x: r(), y: r(), sp: 20 + r() * 40, rad: 1 + r() * 2.4, ph: r() * TAU, sw: 8 + r() * 18 });
  }

  destroy() {
    this.art.destroy();
    this.bg.width = this.bg.height = 0;
  }

  /** Подстраивает размеры под окно и devicePixelRatio. Состояние игры не затрагивается. */
  resize(W, H, dpr, topInset, bottomInset = 6, rightInset = 0) {
    this.W = Math.max(100, W);
    this.H = Math.max(100, H);
    this.dpr = Math.min(3, Math.max(1, dpr || 1));
    if (topInset !== undefined) this.topInset = topInset;
    this.bottomInset = bottomInset;
    this.rightInset = rightInset;
    const cw = Math.round(this.W * this.dpr);
    const ch = Math.round(this.H * this.dpr);
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
      this.bg.width = cw;
      this.bg.height = ch;
    }
    // Арена целиком всегда в кадре (ничего значимого не обрезается); лишнее место занимает лес.
    const availW = this.W - this.rightInset;
    const availH = this.H - this.topInset - this.bottomInset;
    const totW = ARENA + VIEW.side * 2;
    const totH = ARENA + VIEW.top + VIEW.bottom;
    this.scale = Math.min(availW / totW, availH / totH, VIEW.maxScale);
    this.ox = (availW - ARENA * this.scale) / 2;
    this.oy = this.topInset + (availH - totH * this.scale) / 2 + VIEW.top * this.scale;
    // на маленьких экранах персонажи и конфеты рисуются крупнее — читаемость важнее точного масштаба
    this.boost = clamp(VIEW.spriteBoostRef / this.scale, 1, VIEW.spriteBoostMax);
    this.dirty = true;
  }

  setTheme(levelIdx) {
    this.levelIdx = clamp(levelIdx, 0, LEVELS.length - 1);
    this.theme = LEVELS[this.levelIdx].theme;
    this.dirty = true;
  }

  rebuild() {
    this.decor = buildBackdrop(this.bg, { W: this.W, H: this.H, dpr: this.dpr, scale: this.scale, ox: this.ox, oy: this.oy }, this.theme, this.levelIdx, this.art.get('winter'));
    this.dirty = false;
  }

  // ------------------------------------------------------------------
  render(world, o) {
    const c = this.ctx;
    const dpr = this.dpr;
    const t = o.time;
    const dt = this.lastT ? Math.min(0.05, t - this.lastT) : 0;
    this.lastT = t;
    if (this.dirty) this.rebuild();
    const wb = world && world.boss;
    const sb = wb && !wb.defeated ? wb.phases[wb.phaseIdx].snow || 1 : 1;
    this.snowBoost = (this.snowBoost || 1) + (sb - (this.snowBoost || 1)) * Math.min(1, dt * 1.5); // снегопад плавно усиливается с фазами финала
    const shake = world ? world.shake : 0;
    const sx = shake > 0 ? (Math.random() * 2 - 1) * shake * this.scale * dpr * 0.6 : 0;
    const sy = shake > 0 ? (Math.random() * 2 - 1) * shake * this.scale * dpr * 0.6 : 0;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.bg, sx, sy);
    c.setTransform(dpr * this.scale, 0, 0, dpr * this.scale, dpr * this.ox + sx, dpr * this.oy + sy);
    this.drawDecorAnim(c, t, world && world.phase === 'party');
    if (world) this.drawWorld(c, world, t);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawSnowfall(c, t, dt);
    if (o.joystick && o.joystick.active) this.drawJoystick(c, o.joystick);
  }

  drawDecorAnim(c, t, party) {
    for (const b of this.decor.bulbs) {
      const on = party || b.lit;
      if (!on) {
        c.globalAlpha = 0.55;
        c.fillStyle = '#b9c4d2';
        c.beginPath();
        c.arc(b.x, b.y, 2.4, 0, TAU);
        c.fill();
        c.globalAlpha = 1;
        continue;
      }
      const a = 0.6 + 0.4 * Math.sin(t * (party ? 6 : 3.2) + b.ph);
      c.globalAlpha = a * (party ? 0.4 : 0.28);
      c.fillStyle = b.c;
      c.beginPath();
      c.arc(b.x, b.y, party ? 9 : 7.5, 0, TAU);
      c.fill();
      c.globalAlpha = 1;
      c.fillStyle = b.c;
      c.beginPath();
      c.arc(b.x, b.y, 2.8, 0, TAU);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.8)';
      c.beginPath();
      c.arc(b.x - 0.8, b.y - 0.8, 0.9, 0, TAU);
      c.fill();
    }
    for (const s of this.decor.sparkles) {
      const a = Math.max(0, Math.sin(t * s.sp + s.ph));
      if (a > 0.05) drawSparkle(c, s.x, s.y, s.sz * (0.5 + a * 0.6), '#ffffff', 0, a * 0.9);
    }
  }

  // ------------------------------------------------------------------
  drawWorld(c, w, t) {
    const p = w.player;
    // следы
    for (const f of w.prints.items) {
      if (!f.on) continue;
      const a = 1 - f.age / PLAYER.footprintLife;
      c.save();
      c.translate(f.x, f.y);
      c.rotate(f.ang);
      c.fillStyle = `rgba(110,150,195,${(a * 0.4).toFixed(3)})`;
      c.beginPath();
      c.ellipse(1.5, 0, 6, 3.2, 0, 0, TAU);
      c.fill();
      c.beginPath();
      c.arc(-5.5, 0, 2.3, 0, TAU);
      c.fill();
      c.restore();
    }
    // следы от обвалов
    for (const d of w.decals) {
      const a = 1 - d.age / d.life;
      c.globalAlpha = Math.min(1, a * 1.6) * 0.95;
      c.fillStyle = 'rgba(150,185,225,0.6)';
      c.beginPath();
      c.ellipse(d.x, d.y + 5, d.r * 0.95, d.r * 0.55, 0, 0, TAU);
      c.fill();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.ellipse(d.x, d.y, d.r * 0.9, d.r * 0.52, 0, 0, TAU);
      c.fill();
      c.globalAlpha = 1;
    }
    if (w.phase === 'party') {
      this.drawParty(c, w, t);
      this.drawParticles(c, w);
      return;
    }
    // радиус атаки (очень бледный)
    if (!p.down && w.phase !== 'cleared') {
      c.strokeStyle = 'rgba(70,140,200,0.17)';
      c.lineWidth = 2;
      c.setLineDash([7, 11]);
      c.lineDashOffset = -t * 6;
      c.beginPath();
      c.arc(p.x, p.y, p.range, 0, TAU);
      c.stroke();
      c.setLineDash([]);
    }
    this.drawTelegraphs(c, w, t);
    // порталы появления
    for (const q of w.portals) this.drawPortal(c, q, t);

    // сущности по глубине
    const list = [];
    list.push({ y: p.y, k: 0 });
    for (const e of w.enemies) list.push({ y: e.y, k: 1, e });
    for (const k of w.pickups) list.push({ y: k.y, k: 2, pk: k });
    list.sort((a, b) => a.y - b.y);
    for (const it of list) {
      if (it.k === 0) this.drawPlayerEntity(c, w, t);
      else if (it.k === 1) this.drawEnemyEntity(c, it.e, w, t);
      else this.drawPickup(c, it.pk, t);
    }

    // конфеты и снежки (поверх персонажей — всегда читаемы)
    for (const k of w.candies) {
      c.fillStyle = 'rgba(40,80,120,0.2)';
      c.beginPath();
      c.ellipse(k.x, k.y + 2, k.r * 0.9, k.r * 0.4, 0, 0, TAU);
      c.fill();
    }
    const cb = 1 + (this.boost - 1) * 0.6;
    for (const k of w.candies) {
      c.strokeStyle = 'rgba(217,26,52,.84)';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(k.x, k.y - 30, k.r * cb + 1, 0, TAU);
      c.stroke();
      drawCandySprite(c, k.kind, k.x, k.y - 30, k.rot, k.scale * cb);
    }
    for (const s of w.shots) {
      c.fillStyle = 'rgba(40,80,120,0.18)';
      c.beginPath();
      c.ellipse(s.x, s.y + 2, 6, 2.5, 0, 0, TAU);
      c.fill();
      drawSnowball(c, s.x, s.y - 24, s.r * (1 + (this.boost - 1) * 0.5), this.art.get('winter'));
    }
    // падающие снежные комья
    for (const h of w.hazards) {
      const rem = h.dur - h.t;
      if (h.kind === 'snow' && h.shape !== 'rect' && rem < h.fallTime) {
        const u = 1 - rem / h.fallTime;
        const yy = h.y - 18 - (1 - u) * (1 - u) * 480;
        c.globalAlpha = 0.92;
        drawSnowball(c, h.x, yy, h.r * 0.62, this.art.get('winter'));
        c.globalAlpha = 1;
      }
    }
    this.drawParticles(c, w);
  }

  drawTelegraphs(c, w, t) {
    drawHazards(c, w, t);
    drawBossTelegraphs(c, w, t);
  }

  drawPortal(c, q, t) {
    const u = clamp(q.t / q.dur, 0, 1);
    const R = 12 + 20 * (0.4 + 0.6 * u);
    c.fillStyle = `rgba(190,225,250,${(0.35 * u + 0.1).toFixed(3)})`;
    c.beginPath();
    c.ellipse(q.x, q.y, R * 1.15, R * 0.62, 0, 0, TAU);
    c.fill();
    c.lineCap = 'round';
    c.strokeStyle = '#ffffff';
    for (let k = 0; k < 3; k++) {
      c.lineWidth = 3.4;
      c.globalAlpha = 0.5 + 0.5 * u;
      c.beginPath();
      for (let i = 0; i <= 14; i++) {
        const r = (i / 14) * R;
        const a = t * 9 + k * 2.094 + i * 0.26;
        const px = q.x + Math.cos(a) * r;
        const py = q.y - i * 1.2 + Math.sin(a) * r * 0.55;
        if (i === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      c.stroke();
    }
    c.globalAlpha = 1;
    drawSparkle(c, q.x, q.y - 22 * u - 6, 5 + 3 * u, '#dff3ff', t * 3, 0.9);
  }

  drawPickup(c, k, t) {
    let lift = 0;
    let alpha = 1;
    if (k.fall > 0) {
      const u = clamp(k.fall / 0.7, 0, 1);
      lift = u * u * 260;
      alpha = 1 - u * 0.4;
    }
    if (k.age > k.life - 3 && Math.floor(k.age * 8) % 2) alpha *= 0.35;
    drawHeartGift(c, k.x, k.y - lift, t + k.phase, alpha, 1.05);
  }

  // Visual interpolation only. Repainting the same simulation tick is idempotent.
  turn(entity, time, face = entity.face || 1) {
    const prev = this.turns.get(entity);
    const delta = prev ? Math.max(0, time - prev.time) * 20 : 2;
    const value = prev ? prev.value + clamp(face - prev.value, -delta, delta) : face;
    this.turns.set(entity, { time, value });
    return value;
  }

  drawPlayerEntity(c, w, t) {
    const p = w.player;
    let alpha = 1;
    if (p.invuln > 0 && !p.down) alpha = Math.floor(t * 16) % 2 ? 0.42 : 1;
    // кольцо под ногами — игрока легко найти среди врагов
    if (!p.down) {
      c.strokeStyle = 'rgba(40,200,255,0.75)';
      c.lineWidth = 3;
      c.beginPath();
      c.ellipse(p.x, p.y + 1, 22 * this.boost, 9 * this.boost, 0, 0, TAU);
      c.stroke();
      c.fillStyle = 'rgba(80,220,255,0.16)';
      c.fill();
    }
    let rot = 0;
    let sink = 0;
    let shadow = 1;
    const o = { x: p.x, y: p.y, s: PLAYER_S * this.boost, face: p.face, t, moving: p.moving, walk: p.walkPhase, throwU: p.throwAnim, alpha, hurt: p.hurtFlash > 0.4, look: p.aimX * 1.2 };
    if (p.down) {
      const u = Math.min(1, p.downT / 0.9);
      // подлетает от удара, кувыркается и плюхается в сугроб
      const hop = u < 0.4 ? Math.sin((u / 0.4) * Math.PI) : 0;
      rot = easeOutBack(Math.min(1, u / 0.7)) * 1.45 * (p.face || 1);
      sink = -hop * 34 + easeOutCubic(u) * 10;
      shadow = 1 - u * 0.5;
      o.alpha = 1 - u * 0.25;
      o.hurt = true;
      o.moving = false;
    }
    o.rot = rot;
    o.sink = sink;
    o.shadow = shadow;
    const target = !p.down && p.atkTimer > 0 && p.atkTimer < .24 && findTarget(w);
    if (target) {
      o.wind = 1 - p.atkTimer / .24;
      if (p.atkTimer < .1 && Math.abs(target.x - p.x) > 10) o.face = Math.sign(target.x - p.x);
    }
    o.turn = this.turn(p, w.time, o.face);
    drawPlayer(c, { ...o, art: this.art });
    if (p.down) {
      const u = Math.min(1, p.downT / 0.9);
      c.fillStyle = 'rgba(150,185,225,0.55)';
      c.beginPath();
      c.ellipse(p.x, p.y + 6, 8 + 34 * u, 3 + 14 * u, 0, 0, TAU);
      c.fill();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.ellipse(p.x, p.y + 3, 6 + 32 * u, 2.5 + 13 * u, 0, 0, TAU);
      c.fill();
      if (u > 0.7) {
        for (let i = 0; i < 3; i++) {
          const a = t * 5 + i * 2.1;
          drawSparkle(c, p.x + Math.cos(a) * 20, p.y - 38 + Math.sin(a) * 5, 5, '#ffd23f', a, 1);
        }
      }
    }
  }

  drawEnemyEntity(c, e, w, t) {
    const type = ENEMY_TYPES[e.type];
    const B = this.boost;
    const bs = e.isBoss ? 1 + (B - 1) * 0.35 : B;
    const baseS = SANTA_S * e.scale * bs;
    const o = {
      x: e.x, y: e.y, s: baseS, face: e.face, t, type: e.type, walk: e.walk,
      moving: Math.hypot(e.vx, e.vy) > 8, flash: e.flash, deco: e.deco || 0, seed: e.id,
      candy: type.candy, sx: 1 + e.squash * 0.14, sy: 1 - e.squash * 0.17, mood: 'angry', phase2: e.phase === 2,
      rot: e.tilt || 0, atk: attackPose(e), turn: this.turn(e, w.time),
    };
    if (e.defeated) return this.drawDefeated(c, e, o, t, baseS);

    if (e.isBoss) {
      applyBossPose(o, e, t);
    } else if (e.popT < 1) {
      o.s *= Math.max(0.05, easeOutBack(e.popT)); // появление «выскакиванием»
    }
    drawSanta(c, { ...o, art: this.art });
    const winter = this.art.get('winter');
    if (winter && e.flash > 0) {
      const radius = (14 + 19*(1-e.flash))*bs;
      c.save();
      c.globalAlpha = Math.sqrt(e.flash);
      c.drawImage(winter.image, 256, 256, 256, 256, e.x-radius, e.y-24-radius, 2*radius, 2*radius);
      c.restore();
    }
    if (e.isBoss) drawBossOverlays(c, e, baseS, t);

    // линия броска (направление уже зафиксировано) и «!» — враг сейчас бросит конфету
    const pose = o.atk;
    if (pose && pose.ph === 'wind' && !e.dummy && e.atk) {
      const top = e.y - 96 * baseS;
      const pulse = 1 + 0.15 * Math.sin(t * 28);
      const len = e.isBoss ? 190 : 120;
      c.save();
      c.strokeStyle = 'rgba(230,40,60,0.28)';
      c.lineWidth = e.isBoss ? 5 : 3.5;
      c.lineCap = 'round';
      c.setLineDash([8, 9]);
      c.beginPath();
      c.moveTo(e.x + e.atk.ax * 26, e.y - 8 + e.atk.ay * 26);
      c.lineTo(e.x + e.atk.ax * len, e.y - 8 + e.atk.ay * len);
      c.stroke();
      c.setLineDash([]);
      c.translate(e.x, top - 6);
      c.scale(pulse, pulse);
      c.fillStyle = '#ff3b3b';
      c.beginPath();
      c.arc(0, 0, e.isBoss ? 13 : 10, 0, TAU);
      c.fill();
      c.fillStyle = '#fff';
      c.font = `900 ${e.isBoss ? 18 : 14}px system-ui, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('!', 0, 1);
      c.restore();
    }
    // подпись обучающей мишени
    if (e.dummy) {
      c.fillStyle = 'rgba(255,255,255,0.9)';
      c.font = '800 13px system-ui, sans-serif';
      c.textAlign = 'center';
      c.fillText('Тренировочный Мороз', e.x, e.y - 98 * bs);
    }
  }

  /** Поражение Деда Мороза: подпрыгивает, кувыркается, плюхается в сугроб вверх тормашками и исчезает облачком. */
  drawDefeated(c, e, o, t, baseS) {
    const T = e.isBoss ? 2.4 : 1.1;
    const K = e.isBoss ? 2.2 : 1;
    const u = Math.min(1, e.defT / T);
    const dir = e.id % 2 ? 1 : -1;
    const air = u < 0.42 ? u / 0.42 : 1;
    o.lift = Math.sin(Math.PI * air) * 70 * K * (u < 0.42 ? 1 : 0);
    o.rot = dir * easeOutCubic(air) * (Math.PI + 0.3);
    o.pivot = -34 * baseS;
    const sunk = u > 0.42 ? easeOutCubic((u - 0.42) / 0.5) : 0;
    o.sink = sunk * 66 * baseS;
    o.alpha = u > 0.85 ? 1 - (u - 0.85) / 0.15 : 1;
    o.shadowA = u < 0.42 ? 1 : 1 - sunk;
    o.moving = false;
    o.atk = null;
    o.mood = 'happy';
    o.cheeks = true;
    o.flash = Math.max(0, 0.6 - e.defT * 2);
    // всё, что ниже линии земли, скрыто — персонаж «тонет» в сугробе
    c.save();
    c.beginPath();
    c.rect(e.x - 220 * K, e.y - 520 * K, 440 * K, 520 * K + 8);
    c.clip();
    drawSanta(c, { ...o, art: this.art });
    c.restore();
    if (u > 0.36) {
      const m = Math.min(1, (u - 0.36) / 0.2);
      const fade = u < 0.85 ? 1 : 1 - (u - 0.85) / 0.15;
      const R = 34 * K * m;
      c.globalAlpha = fade;
      c.fillStyle = 'rgba(150,185,225,0.55)';
      c.beginPath();
      c.ellipse(e.x, e.y + 7, R * 1.2, R * 0.5, 0, 0, TAU);
      c.fill();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.ellipse(e.x, e.y + 3, R, R * 0.44, 0, 0, TAU);
      c.fill();
      c.beginPath();
      c.ellipse(e.x - R * 0.35, e.y - 1, R * 0.5, R * 0.3, 0, 0, TAU);
      c.ellipse(e.x + R * 0.4, e.y, R * 0.45, R * 0.28, 0, 0, TAU);
      c.fill();
      c.globalAlpha = 1;
      if (u > 0.5 && u < 0.9) {
        for (let i = 0; i < 3; i++) {
          const a = t * 6 + i * 2.1;
          drawSparkle(c, e.x + Math.cos(a) * 18 * K, e.y - 64 * K * (1 - sunk * 0.5) + Math.sin(a) * 5, 5 * K, '#ffd23f', a, fade);
        }
      }
    }
  }

  drawParty(c, w, t) {
    const cx = ARENA / 2;
    const cy = ARENA * 0.5;
    const types = SPAWNABLE;
    const list = [];
    list.push({ y: cy + 20, k: 'p' });
    types.forEach((ty, i) => {
      const a = Math.PI * (0.18 + (0.64 * i) / (types.length - 1));
      list.push({ y: cy + 40 + Math.sin(a) * 220, k: 's', type: ty, i, a });
    });
    list.push({ y: cy - 170, k: 'g' });
    list.sort((a, b) => a.y - b.y);
    for (const it of list) {
      if (it.k === 'p') {
        const j = Math.abs(Math.sin(t * 4)) * 14;
        drawPlayer(c, { art: this.art, x: cx, y: cy + 20 - j, s: 1.5, face: 1, t, moving: false, walk: t * 8, throwU: Math.abs(Math.sin(t * 2)) > 0.9 ? 1 : 0, shadow: 1 - j / 40, look: 0 });
        c.fillStyle = 'rgba(40,80,120,0.0)';
      } else if (it.k === 's') {
        const x = cx + Math.cos(it.a) * 330 * (it.i < 2 ? 1 : it.i > 2 ? 1 : 0.9);
        const y = it.y;
        const j = Math.abs(Math.sin(t * 3.4 + it.i * 1.1)) * 20;
        drawSanta(c, { art: this.art, x: cx + (x - cx) * 0.95, y: y - j, s: 1.2, face: x < cx ? 1 : -1, t, type: it.type, walk: 0, mood: 'happy', cheeks: true, seed: it.i, shadowA: 1 - j / 50 });
      } else {
        const j = Math.abs(Math.sin(t * 2.6)) * 12;
        drawSanta(c, { art: this.art, x: cx, y: cy - 170 - j, s: 2.3, face: 1, t, type: 'grand', walk: 0, mood: 'happy', cheeks: true, deco: 3, seed: 2, shadowA: 1 - j / 40 });
      }
    }
  }

  drawParticles(c, w) {
    const fx = w.fx;
    for (let i = 0; i < fx.max; i++) {
      const p = fx.list[i];
      if (!p.on) continue;
      const u = 1 - p.life / p.max;
      const size = lerp(p.size, p.size2, u);
      switch (p.kind) {
        case PK.PUFF:
          c.globalAlpha = p.a * Math.pow(1 - u, 0.8);
          c.fillStyle = p.color;
          c.beginPath();
          c.arc(p.x, p.y, size, 0, TAU);
          c.fill();
          break;
        case PK.DOT:
          c.globalAlpha = p.a * (1 - u);
          c.fillStyle = p.color;
          c.beginPath();
          c.arc(p.x, p.y, size, 0, TAU);
          c.fill();
          break;
        case PK.SPARK:
          drawSparkle(c, p.x, p.y, size * (1 - u * 0.4), p.color, p.rot, p.a * (1 - u * u));
          break;
        case PK.CONFETTI: {
          c.save();
          c.translate(p.x, p.y);
          c.rotate(p.rot);
          c.globalAlpha = Math.min(1, p.life / 0.5);
          c.fillStyle = p.color;
          c.fillRect(-size / 2, (-size * 0.28) * Math.cos(p.rot * 2), size, size * 0.56 * Math.abs(Math.cos(p.rot * 2)) + 1);
          c.restore();
          break;
        }
        case PK.RING:
          c.globalAlpha = p.a * (1 - u);
          c.strokeStyle = p.color;
          c.lineWidth = 3.5 * (1 - u) + 1;
          c.beginPath();
          c.arc(p.x, p.y, lerp(p.size, p.size2, easeOutCubic(u)), 0, TAU);
          c.stroke();
          break;
        case PK.HEART:
          drawHeartSmall(c, p.x, p.y, size, p.color, 1 - u);
          break;
        default:
          break;
      }
    }
    c.globalAlpha = 1;
    // всплывающие числа
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    for (const f of fx.floaters) {
      if (!f.on) continue;
      const u = 1 - f.life / f.max;
      const sc = 1 + 0.45 * Math.pow(1 - Math.min(1, u * 5), 2);
      c.globalAlpha = u > 0.65 ? 1 - (u - 0.65) / 0.35 : 1;
      c.font = `900 ${Math.round(f.size * sc)}px "Trebuchet MS", system-ui, sans-serif`;
      c.lineWidth = 4.5;
      c.strokeStyle = 'rgba(25,45,90,0.85)';
      c.strokeText(f.text, f.x, f.y);
      c.fillStyle = f.color;
      c.fillText(f.text, f.x, f.y);
    }
    c.globalAlpha = 1;
  }

  drawSnowfall(c, t, dt) {
    const n = Math.min(this.flakes.length, Math.round(this.theme.snowfall * (this.snowBoost || 1)) + (this.party ? 60 : 0));
    c.fillStyle = '#ffffff';
    for (let i = 0; i < n; i++) {
      const f = this.flakes[i];
      f.y += (f.sp * dt) / this.H;
      f.x += (Math.sin(t * 0.9 + f.ph) * f.sw * dt) / this.W;
      if (f.y > 1.02) {
        f.y = -0.02;
        f.x = (f.x * 7.31 + 0.13) % 1;
      }
      if (f.x < -0.02) f.x += 1.04;
      if (f.x > 1.02) f.x -= 1.04;
      c.globalAlpha = 0.55 + 0.35 * Math.sin(f.ph + t);
      c.beginPath();
      c.arc(f.x * this.W, f.y * this.H, f.rad, 0, TAU);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  drawJoystick(c, j) {
    c.save();
    c.globalAlpha = 0.9;
    c.fillStyle = 'rgba(255,255,255,0.26)';
    c.strokeStyle = 'rgba(40,120,190,0.65)';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(j.bx, j.by, j.radius, 0, TAU);
    c.fill();
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.92)';
    c.strokeStyle = 'rgba(40,120,190,0.8)';
    c.beginPath();
    c.arc(j.kx, j.ky, j.radius * 0.46, 0, TAU);
    c.fill();
    c.stroke();
    c.restore();
  }

  // ------------------------------------------------------------------
  /** Анимированная «витрина» персонажей для главного меню (рисуется в отдельный маленький канвас). */
  drawHero(canvas, t) {
    const c = canvas.getContext('2d');
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const cssW = canvas.clientWidth || 360;
    const cssH = canvas.clientHeight || 150;
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, cssW, cssH);
    const f = Math.min(cssW / 420, cssH / 150);
    const gy = cssH - 18;
    // сугроб-сцена
    c.fillStyle = 'rgba(120,165,215,0.35)';
    c.beginPath();
    c.ellipse(cssW / 2, gy + 6, cssW * 0.48, 16, 0, 0, TAU);
    c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.ellipse(cssW / 2, gy + 2, cssW * 0.47, 14, 0, 0, TAU);
    c.fill();
    const cast = [
      { type: 'red', x: 0.1, face: 1, s: 0.78, ph: 0 },
      { type: 'blue', x: 0.24, face: 1, s: 0.74, ph: 1.3 },
      { type: 'gold', x: 0.9, face: -1, s: 0.8, ph: 2.1 },
      { type: 'purple', x: 0.76, face: -1, s: 0.74, ph: 0.7 },
    ];
    const px = cssW * 0.5;
    for (const m of cast) {
      const hop = Math.abs(Math.sin(t * 2.2 + m.ph)) * 6 * f;
      const wind = clamp(Math.sin(t * 1.4 + m.ph * 2) * 1.6 - 0.6, 0, 1);
      drawSanta(c, { art: this.art, x: cssW * m.x, y: gy - hop, s: m.s * f * 1.35, face: m.face, t, type: m.type, walk: 0, atk: wind > 0 ? { ph: 'wind', u: wind, snap: 0.28 } : null, candy: ENEMY_TYPES[m.type].candy, seed: m.ph, shadowA: 1 - hop / 20 });
    }
    const ph = (t % 2.4) / 2.4;
    const throwU = ph < 0.3 ? 1 - ph / 0.3 : 0;
    drawPlayer(c, { art: this.art, x: px, y: gy - Math.abs(Math.sin(t * 3)) * 5 * f, s: 1.75 * f, face: -1, t, moving: false, walk: t * 8, throwU });
    // летящий снежок и конфета
    const sb = clamp((ph - 0.12) / 0.5, 0, 1);
    if (sb > 0 && sb < 1) {
      const sxp = lerp(px - 30 * f, cssW * 0.27, sb);
      const syp = gy - 60 * f - Math.sin(sb * Math.PI) * 28 * f;
      drawSnowball(c, sxp, syp, 6.5 * f);
    }
    const cd = (t % 3.2) / 3.2;
    if (cd < 0.7) {
      const u = cd / 0.7;
      drawCandySprite(c, 'peppermint', lerp(cssW * 0.86, px + 24 * f, u), gy - 60 * f - Math.sin(u * Math.PI) * 30 * f, t * 6, 0.85 * f * 1.2);
    }
    for (let i = 0; i < 5; i++) {
      const a = Math.max(0, Math.sin(t * 2 + i * 1.7));
      drawSparkle(c, cssW * (0.15 + i * 0.18), 14 + ((i * 29) % 40), 5 * a + 1, '#ffffff', t + i, a * 0.9);
    }
  }
}

