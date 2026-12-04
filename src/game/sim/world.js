// Мир уровня: хранит все сущности и управляет фазами уровня.
//   intro → wave → bossWarn → bossEntry → boss → cleared      (+ lost / party / tutorial)
import { ARENA, LEVELS, BOSS_COMMON, SCORING, PLAYER } from '../config.js';
import { Particles, Footprints } from '../particles.js';
import { rand, removeAt, TAU } from '../util.js';
import { createPlayer, updatePlayer } from './player.js';
import { createEnemy, updateEnemies } from './enemies.js';
import { createBoss, defeatBoss } from './boss.js';
import { Director } from './director.js';
import { clearCandies, defeatEnemy, emit, updateCandies, updateHazards, updatePickups, updateShots } from './combat.js';

export class World {
  /**
   * @param {{levelIndex:number, stats:{speed:number,maxHp:number,damage:number,range:number}, mode?:'level'|'tutorial'}} opts
   */
  constructor(opts) {
    this.mode = opts.mode || 'level';
    this.levelIndex = opts.levelIndex;
    this.cfg = LEVELS[opts.levelIndex];
    this.size = ARENA;
    this.uid = 0;
    this.time = 0;
    this.player = createPlayer(opts.stats);
    this.enemies = [];
    this.shots = [];
    this.candies = [];
    this.pickups = [];
    this.hazards = [];
    this.decals = [];
    this.portals = [];
    this.fx = new Particles();
    this.prints = new Footprints();
    this.events = [];
    this.stats = { kills: 0, throws: 0, damageTaken: 0, spawned: 0, diedNoAttack: 0, uses: {}, dmgBy: {}, bossActive: 0, bossPassive: 0, armorT: 0, bossStart: null, bossEnd: null, firstAttackSum: 0, firstAttackN: 0, firstInRangeSum: 0, candies: 0, heals: 0 };
    this.killsSinceDrop = 0;
    this.nextThrowAt = 0; // общий темп бросков обычных врагов (см. enemies.js)
    this.shake = 0;
    this.lostT = 0;
    this.clearT = 0;
    this.partyT = 0;
    this.done = false;
    this.hold = false; // игра ставит true, пока показывает подсказку
    this.invincible = false; // для отладки
    this.tutorial = null;
    this.phase = 'intro';
    this.phaseT = 0;
    this.director = null;
    if (this.mode === 'tutorial') {
      this.phase = 'tutorial';
      this.tutorial = { step: 0, hits: 0, thrown: 0, dummyThrow: false, dummy: null };
    } else {
      this.director = new Director(this);
    }
  }

  get levelNumber() {
    return this.cfg.n;
  }

  setPhase(name) {
    this.phase = name;
    this.phaseT = 0;
  }

  get boss() {
    for (const e of this.enemies) if (e.isBoss) return e;
    return null;
  }

  remainingEnemies() {
    return this.director ? this.director.remaining() : 0;
  }

  /** Побеждён любой противник (диспетчер для обычных и боссов). */
  defeat(e) {
    if (e.isBoss) defeatBoss(this, e);
    else defeatEnemy(this, e);
  }

  spawnDummy(x, y) {
    const e = createEnemy(this, 'red', x, y);
    e.dummy = true;
    e.hp = e.maxHp = 9999;
    e.popT = 0;
    e.throwT = 0.8;
    this.enemies.push(e);
    this.tutorial.dummy = e;
    this.fx.puff(x, y - 20, 14, { size: 9, spread: 90 });
    return e;
  }

  removeDummy() {
    const d = this.tutorial && this.tutorial.dummy;
    if (!d) return;
    this.fx.puff(d.x, d.y - 30, 18, { size: 10, spread: 100 });
    const i = this.enemies.indexOf(d);
    if (i >= 0) removeAt(this.enemies, i);
    this.tutorial.dummy = null;
    this.candies.length = 0;
  }

  /** Праздничная сцена после победы: Деды Морозы больше не воюют. */
  startParty() {
    this.enemies.length = 0;
    this.candies.length = 0;
    this.shots.length = 0;
    this.hazards.length = 0;
    this.portals.length = 0;
    this.pickups.length = 0;
    this.setPhase('party');
    this.partyT = 0;
  }

  update(dt, mv) {
    this.time += dt;
    this.fx.update(dt);
    this.shake = Math.max(0, this.shake - dt * 28);

    if (this.phase === 'party') {
      this.partyT += dt;
      this.prints.update(dt, PLAYER.footprintLife);
      if (Math.random() < dt * 14) this.fx.confetti(rand(0, ARENA), -60, 2, 40, -60);
      if (Math.random() < dt * 1.3) {
        const x = rand(80, ARENA - 80);
        const y = rand(60, ARENA * 0.5);
        this.fx.sparkles(x, y, 16, ['#ffd23f', '#ff4d6d', '#4cc9f0', '#ffffff', '#3ddc97'], 150);
        this.fx.ring(x, y, 70, '#ffd23f', 0.6);
      }
      return;
    }
    if (this.phase === 'lost') {
      this.lostT += dt;
      const p = this.player;
      p.downT += dt;
      if (!p.landed && p.downT > 0.4) {
        p.landed = true; // игрок плюхается в сугроб
        this.fx.puff(p.x, p.y - 4, 18, { size: 10, spread: 120, life: 1 });
        this.fx.ring(p.x, p.y, 50, '#ffffff', 0.5);
      }
      return;
    }
    if (this.hold) return;

    this.phaseT += dt;
    updatePlayer(this, dt, mv);
    this.prints.update(dt, PLAYER.footprintLife);

    if (this.director) this.director.update(dt);
    this.updatePortals(dt);
    updateEnemies(this, dt);
    updateShots(this, dt);
    updateCandies(this, dt);
    updateHazards(this, dt);
    updatePickups(this, dt);
    this.updatePhase(dt);
  }

  updatePortals(dt) {
    for (let i = this.portals.length - 1; i >= 0; i--) {
      const q = this.portals[i];
      q.t += dt;
      if (Math.random() < dt * 50) {
        const a = rand(0, TAU);
        const r = 30 * (1 - q.t / q.dur) + 8;
        this.fx.spawn({ kind: 5, x: q.x + Math.cos(a) * r, y: q.y + Math.sin(a) * r * 0.6 - 6, vx: -Math.sin(a) * 50, vy: Math.cos(a) * 30, life: 0.4, size: 3.5, size2: 1, color: '#ffffff', drag: 1, a: 0.9 });
      }
      if (q.t >= q.dur) {
        const e = createEnemy(this, q.type, q.x, q.y);
        this.stats.spawned++;
        this.enemies.push(e);
        this.fx.puff(q.x, q.y - 24, 12, { size: 8, spread: 80 });
        this.fx.sparkles(q.x, q.y - 30, 6, ['#ffffff', '#bfe8ff'], 70);
        removeAt(this.portals, i);
      }
    }
  }

  updatePhase() {
    switch (this.phase) {
      case 'intro':
        if (this.phaseT >= SCORING.introDuration) this.setPhase('wave');
        break;
      case 'wave':
        if (this.director.queue.length === 0 && this.director.alive() === 0) {
          // все обычные побеждены → предупреждение о боссе, вражеские конфеты исчезают
          clearCandies(this, true);
          this.stats.entryHealth = { before: this.player.hp, after: this.player.hp, max: this.player.maxHp };
          this.setPhase('bossWarn');
          emit(this, 'bossWarning');
          if (!this.noEntryHeal) {
            // передышка перед боссом: обычная волна могла оставить мало здоровья
            const p = this.player;
            const before = p.hp;
            p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * BOSS_COMMON.entryHeal));
            if (p.hp > before) {
              this.fx.floater(p.x, p.y - 62, '+' + Math.round(p.hp - before), '#35d27a', 22, 1.3);
              this.fx.hearts(p.x, p.y - 30, 6);
              emit(this, 'heal');
            }
          }
          this.stats.entryHealth.after = this.player.hp;
        }
        break;
      case 'bossWarn':
        if (this.phaseT >= BOSS_COMMON.warnDuration) {
          this.enemies.push(createBoss(this));
          this.setPhase('bossEntry');
          emit(this, 'bossSpawn');
        }
        break;
      case 'cleared':
        this.clearT = this.phaseT;
        if (this.phaseT >= BOSS_COMMON.clearDuration && !this.done) {
          this.done = true;
          emit(this, 'levelDone');
        }
        break;
      default:
        break;
    }
  }
}
