// Главный класс игры: машина состояний, игровой цикл, связывание систем.
//   MENU → TUTORIAL → PLAYING → BOSS_INTRO → BOSS_FIGHT → UPGRADES → ... → VICTORY
//   PAUSED — поверх любого игрового состояния; DEFEAT — после падения в сугроб.
import { LEVELS, LIMITS, PLAYER, TOTAL_LEVELS, TUTORIAL, ARENA } from './config.js';
import { World } from './sim/world.js';
import { Renderer } from './render/renderer.js';
import { AudioSystem } from './audio.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { loadSave, writeSave, freshGame, defaultSave } from './save.js';
import { computePlayerStats, emptyUpgrades, autoUpgradesForLevel, totalUpgrades } from './upgrades.js';
import { platform } from './platform.js';
import { Playtest, scenarioOptions, scenarioUpgrades, withRandom } from './playtest.js';

export const STATE = {
  MENU: 'MENU',
  TUTORIAL: 'TUTORIAL',
  PLAYING: 'PLAYING',
  BOSS_INTRO: 'BOSS_INTRO',
  BOSS_FIGHT: 'BOSS_FIGHT',
  UPGRADES: 'UPGRADES',
  PAUSED: 'PAUSED',
  DEFEAT: 'DEFEAT',
  VICTORY: 'VICTORY',
};

const GAMEPLAY_STATES = [STATE.PLAYING, STATE.BOSS_INTRO, STATE.BOSS_FIGHT, STATE.TUTORIAL];

export class Game {
  constructor(root) {
    this.debug = /[?&]debug\b/.test(window.location.search);
    this.save = loadSave(this.debug);
    this.playtest = null;
    this.lastPlaytestReport = null;
    this.state = STATE.MENU;
    this.prevState = STATE.MENU;
    this.world = null;
    this.running = false;
    this.raf = 0;
    this.lastTs = 0;
    this.clock = 0;
    this.levelTime = 0;
    this.currentLevel = 1;
    this.draft = emptyUpgrades();
    this.transitioning = false;
    this.god = false;
    this.touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    this.tutStep = 0;
    this.tutTimer = 0;

    this.ui = new UI(root, (a, d) => this.onAction(a, d));
    this.renderer = new Renderer(this.ui.canvas);
    this.audio = new AudioSystem(this.save.settings);
    this.input = new Input(this.ui.canvas, { onPause: () => this.togglePause(), onAnyInput: (k) => this.onAnyInput(k) });

    this.ac = new AbortController();
    const sig = { signal: this.ac.signal };
    window.addEventListener('resize', () => this.layout(), sig);
    window.addEventListener('orientationchange', () => this.layout(), sig);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', () => this.layout(), sig);
    document.addEventListener('visibilitychange', () => this.onVisibility(), sig);
    window.addEventListener('blur', () => this.autoPause(), sig);
    // звук запускается только после первого действия пользователя
    const unlock = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlock, { signal: this.ac.signal, capture: true });
    window.addEventListener('keydown', unlock, { signal: this.ac.signal, capture: true });
    // iOS Safari считает «жестом пользователя» только touchend/click — повторный unlock безопасен
    window.addEventListener('touchend', unlock, { signal: this.ac.signal, capture: true });
    window.addEventListener('click', unlock, { signal: this.ac.signal, capture: true });
  }

  // ============================== жизненный цикл ==============================
  start() {
    if (this.running) return;
    this.running = true;
    platform.init();
    if (this.debug) {
      this.ui.buildDebug((a, n, options) => this.debugAction(a, n, options));
      window.__game = this;
    }
    this.goMenu();
    this.lastTs = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy() {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.ac.abort();
    this.input.destroy();
    this.audio.destroy();
    this.renderer.destroy();
    this.ui.destroy();
    platform.gameplayStop();
    if (window.__game === this) delete window.__game;
  }

  frame = (ts) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);
    let dt = this.lastTs ? (ts - this.lastTs) / 1000 : 0;
    this.lastTs = ts;
    dt = Math.max(0, Math.min(dt, LIMITS.maxDelta)); // после возврата во вкладку время не «накапливается»
    this.clock += dt;
    this.update(dt);
    this.draw();
  };

  layout() {
    const W = window.innerWidth || document.documentElement.clientWidth;
    const H = window.innerHeight || document.documentElement.clientHeight;
    const hudOn = this.ui.hud.classList.contains('show');
    let top = hudOn ? this.ui.hudHeight() + 2 : 8;
    let bottom = 6;
    let right = 0;
    if (this.state === STATE.TUTORIAL) top = this.ui.tutorialHeight() + 8;
    if (this.state === STATE.VICTORY) {
      // панель итогов не должна закрывать праздничную сцену
      const r = this.ui.victorySize();
      if (W > H * 1.15) right = r.w + 28;
      else bottom = r.h + 14;
    }
    this.renderer.resize(W, H, window.devicePixelRatio || 1, top, bottom, right);
  }

  // ================================= обновление =================================
  update(dt) {
    switch (this.state) {
      case STATE.TUTORIAL:
        this.stepWorld(dt);
        this.updateTutorial(dt);
        break;
      case STATE.PLAYING:
      case STATE.BOSS_INTRO:
      case STATE.BOSS_FIGHT:
        this.stepWorld(dt);
        this.syncState();
        this.updateHud();
        break;
      case STATE.VICTORY:
        if (this.world) this.world.update(dt, null);
        break;
      default:
        break;
    }
  }

  stepWorld(dt) {
    const w = this.world;
    if (!w) return;
    const mv = this.input.vector;
    let rem = dt;
    while (rem > 1e-6) {
      const h = Math.min(rem, 1 / 30);
      if (this.playtest) this.playtest.update(w, h, mv);
      else w.update(h, mv);
      rem -= h;
    }
    if (w.phase !== 'lost' && !w.hold && w.mode !== 'tutorial') this.levelTime += dt;
    this.processEvents(w);
    if (w.phase === 'lost' && w.lostT > 1.5 && this.state !== STATE.DEFEAT) this.onDefeat();
  }

  processEvents(w) {
    const ev = w.events;
    for (let i = 0; i < ev.length; i++) {
      const e = ev[i];
      switch (e.type) {
        case 'throw': this.audio.play('throw'); break;
        case 'hit': this.audio.play(e.boss ? 'hitBoss' : 'hit'); break;
        case 'enemyDown': this.audio.play('enemyDown'); break;
        case 'playerHurt': this.audio.play('hurt'); break;
        case 'heal': this.audio.play('heal'); break;
        case 'step': this.audio.play('step'); break;
        case 'spawn': this.audio.play('spawn'); break;
        case 'candyThrow': this.audio.play('candyThrow'); break;
        case 'ringFire': this.audio.play('ring'); break;
        case 'wallLaunch': this.audio.play('wall'); break;
        case 'bossSlam': this.audio.play('bossLand'); break;
        case 'armorOn': this.audio.play('armor'); break;
        case 'armorBreak': this.audio.play('armorBreak'); break;
        case 'bossDash': this.audio.play('dash'); break;
        case 'avalancheImpact': this.audio.play('avalancheImpact'); break;
        case 'bossAttack': this.audio.play(e.kind === 'snowfall' ? 'snowfall' : 'attackWarn'); break;
        case 'bossWarning':
          this.audio.play('bossWarn');
          this.audio.setMode('boss');
          this.ui.banner('Приближается босс!', { kind: 'boss', ms: 2300 });
          break;
        case 'bossLanded':
          this.audio.play('bossLand');
          this.ui.banner(w.cfg.boss.name, { kind: 'small', ms: 2000 });
          if (!this.save.bossTipSeen) {
            w.hold = true;
            this.ui.showBossTip();
          }
          break;
        case 'bossPhase':
          this.audio.play('phase2');
          this.ui.banner(e.idx === 1 ? 'Мороз разозлился!' : 'Последний рывок!', { kind: 'boss', ms: 2000 });
          break;
        case 'bossDown': this.onBossDown(w); break;
        case 'levelDone': this.onLevelDone(w); break;
        case 'playerDown':
          this.audio.play('defeat');
          this.audio.setMode('calm');
          break;
        default: break;
      }
    }
    ev.length = 0;
  }

  /** Состояние игры выводится из фазы уровня. */
  syncState() {
    const w = this.world;
    if (!w) return;
    let s = this.state;
    if (w.phase === 'intro' || w.phase === 'wave') s = STATE.PLAYING;
    else if (w.phase === 'bossWarn' || w.phase === 'bossEntry' || w.hold) s = STATE.BOSS_INTRO;
    else if (w.phase === 'boss' || w.phase === 'cleared') s = STATE.BOSS_FIGHT;
    if (w.phase !== 'lost') this.state = s;
  }

  updateHud() {
    const w = this.world;
    if (!w) return;
    const p = w.player;
    const b = w.boss;
    const inBoss = w.phase === 'bossWarn' || w.phase === 'bossEntry' || w.phase === 'boss' || w.phase === 'cleared';
    this.ui.updateHud({
      level: w.levelNumber,
      enemies: inBoss ? '★' : w.remainingEnemies(),
      hp: p.hp,
      maxHp: p.maxHp,
      boss: b && !b.defeated ? {
        name: w.cfg.boss.name, hp: b.hp, maxHp: b.maxHp, phase2: b.phaseIdx > 0,
        // короткое название готовящейся атаки возле шкалы; броня / «уязвим» — цветом шкалы
        move: b.ab && b.ab.stage !== 'rec' ? b.ab.label : b.mode === 'phase' ? (b.phaseIdx === 1 ? 'Мороз разозлился!' : 'Последний рывок!') : '',
        armor: b.armor, exposed: b.exposed > 0 && !b.armor,
        marks: b.phases.length > 1 ? b.phases.slice(1).map((p) => p.at) : null,
      } : null,
    });
  }

  draw() {
    if (this.debug && this.playtest && this.world && this.clock >= (this.nextDebugUpdate || 0)) {
      this.nextDebugUpdate = this.clock + 0.25;
      const b = this.world.boss;
      this.ui.debugStatus(`Тест · seed ${this.playtest.options.seed} · ${this.playtest.result}\nСпособность: ${b?.ab?.id || '—'} · фаза ${(b?.phaseIdx ?? 0) + 1}\nУрон ${Math.round(this.world.stats.damageTaken)} · аптечки ${this.world.stats.heals} · ${this.world.time.toFixed(1)} с`);
    }
    const showWorld = this.state !== STATE.MENU && this.state !== STATE.UPGRADES;
    this.renderer.render(showWorld ? this.world : null, { time: this.clock, joystick: this.input.joy });
    if (this.state === STATE.MENU && this.ui.isShown('menu')) this.renderer.drawHero(this.ui.hero, this.clock);
  }

  // ================================== сохранение ==================================
  persist() {
    writeSave(this.save, this.debug);
  }
  unfinished() {
    return this.save.started && !this.save.completed;
  }

  // ===================================== меню =====================================
  goMenu() {
    this.playtest = null;
    this.audio.resume();
    this.state = STATE.MENU;
    this.world = null;
    this.transitioning = false;
    this.renderer.party = false;
    this.renderer.setTheme(0);
    this.input.reset();
    this.input.enabled = false;
    this.audio.setMode('calm');
    this.ui.hideAll();
    this.ui.clearBanner();
    this.ui.setHudVisible(false);
    this.ui.hideTutorial();
    this.layout();
    this.showMenu();
    platform.gameplayStop();
  }

  showMenu() {
    const s = this.save;
    this.ui.showMenu({
      canContinue: this.unfinished(),
      continueLabel: s.screen === 'upgrades' ? 'Продолжить: улучшения' : `Продолжить · уровень ${s.level}`,
      completed: s.completed,
      settings: s.settings,
    });
  }

  newGame() {
    this.save = freshGame(this.save);
    this.save.started = true;
    this.persist();
    this.ui.hideAll();
    if (!this.save.tutorialSeen) this.startTutorial();
    else this.startLevel(1);
  }

  continueGame() {
    this.ui.hideAll();
    if (this.save.screen === 'upgrades' && this.save.points > 0) this.openUpgrades();
    else this.startLevel(this.save.level);
  }

  // ================================== обучение ==================================
  startTutorial() {
    this.playtest = null;
    this.audio.resume();
    this.world = new World({ levelIndex: 0, stats: computePlayerStats(emptyUpgrades()), mode: 'tutorial' });
    this.renderer.setTheme(0);
    this.renderer.party = false;
    this.state = STATE.TUTORIAL;
    this.tutStep = 0;
    this.tutTimer = 0;
    this.ui.hideAll();
    this.ui.setHudVisible(false);
    this.ui.resetHudCache();
    this.layout();
    this.input.reset();
    this.input.enabled = true;
    this.audio.setMode('calm');
    this.ui.showTutorial(0, this.touch);
    this.layout(); // арена начинается ниже карточки обучения
    platform.gameplayStart();
  }

  updateTutorial(dt) {
    const w = this.world;
    if (!w || w.mode !== 'tutorial') return;
    const t = w.tutorial;
    if (this.tutStep === 0) {
      if (w.player.travelled > TUTORIAL.moveDistance) {
        this.tutStep = 1;
        w.spawnDummy(ARENA * TUTORIAL.dummyPos[0], ARENA * TUTORIAL.dummyPos[1]);
        this.ui.showTutorial(1, this.touch);
        this.layout();
        this.audio.play('pickup');
      }
    } else if (this.tutStep === 1) {
      if (t.hits >= TUTORIAL.hitsNeeded) {
        this.tutStep = 2;
        t.dummyThrow = true;
        t.thrown = 0;
        this.ui.showTutorial(2, this.touch);
        this.audio.play('pickup');
      }
    } else if (this.tutStep === 2) {
      if (t.thrown >= TUTORIAL.dodgeCandies) {
        this.tutStep = 3;
        t.dummyThrow = false;
        this.tutTimer = 0;
        this.ui.showTutorial(3, this.touch);
        this.audio.play('levelClear');
        w.fx.confetti(ARENA / 2, ARENA / 2, 40, 260, 300);
      }
    } else if (this.tutStep === 3) {
      this.tutTimer += dt;
      if (this.tutTimer > 1.4) this.endTutorial();
    }
  }

  endTutorial() {
    if (this.state !== STATE.TUTORIAL && this.state !== STATE.PAUSED) return;
    this.save.tutorialSeen = true;
    this.persist();
    this.ui.hideTutorial();
    this.startLevel(this.save.level || 1);
  }

  // ================================== уровни ==================================
  startLevel(n, playtest = null) {
    if (this.debug && !playtest) playtest = new Playtest({level:n, strategy:'manual', seed:crypto.getRandomValues(new Uint32Array(1))[0]});
    this.playtest = playtest;
    this.audio.resume();
    n = Math.max(1, Math.min(TOTAL_LEVELS, n));
    this.currentLevel = n;
    this.save.level = n;
    this.save.screen = 'level';
    this.save.started = true;
    this.persist();
    const stats = computePlayerStats(this.save.upgrades);
    this.world = withRandom(playtest?.random, () => new World({ levelIndex: n - 1, stats }));
    this.world.invincible = this.god;
    this.renderer.setTheme(n - 1);
    this.renderer.party = false;
    this.levelTime = 0;
    this.transitioning = false;
    this.state = STATE.PLAYING;
    this.ui.hideAll();
    this.ui.hideTutorial();
    this.ui.clearBanner();
    this.ui.resetHudCache();
    this.ui.setHudVisible(true);
    this.layout();
    this.input.reset();
    this.input.enabled = true;
    this.audio.setMode('calm');
    const sub = n === TOTAL_LEVELS ? 'Финальное испытание' : LEVELS[n - 1].theme.name;
    this.ui.banner(`Уровень ${n}`, { sub, ms: 2000 });
    this.updateHud();
    platform.gameplayStart();
  }

  commitStats(w, cleared) {
    const st = this.save.stats;
    st.throws += w.stats.throws;
    st.time += this.levelTime;
    if (cleared) {
      st.kills += w.stats.kills;
      st.levels = Math.max(st.levels, w.levelNumber);
    }
  }

  /** Босс побеждён: очки выдаются и сохраняются сразу — перезагрузка их не удвоит. */
  onBossDown(w) {
    if (w.progressCommitted) return;
    w.progressCommitted = true;
    if (this.playtest) this.lastPlaytestReport = this.playtest.finish(w, this.save.upgrades, 'cleared');
    const L = w.levelNumber;
    this.commitStats(w, true);
    this.levelTime = 0;
    if (L < TOTAL_LEVELS) {
      this.save.level = L + 1;
      this.save.points = PLAYER.pointsPerLevel;
      this.save.screen = 'upgrades';
    } else {
      this.save.completed = true;
      this.save.points = 0;
      this.save.screen = 'level';
      this.save.level = TOTAL_LEVELS;
    }
    this.persist();
    this.audio.play('levelClear');
    this.audio.setMode('calm');
    this.ui.banner(L < TOTAL_LEVELS ? 'Уровень пройден!' : 'Победа!', { kind: 'clear', ms: 3200 });
    platform.gameplayStop();
  }

  onLevelDone(w) {
    if (this.transitioning) return;
    this.transitioning = true;
    if (w.levelNumber < TOTAL_LEVELS) {
      Promise.resolve(platform.showInterstitial())
        .catch(() => false)
        .then(() => {
          if (this.running && this.transitioning && this.world === w) this.openUpgrades();
        });
    } else {
      this.startVictory();
    }
  }

  onDefeat() {
    const w = this.world;
    if (this.playtest) this.lastPlaytestReport = this.playtest.finish(w, this.save.upgrades, 'defeat');
    this.state = STATE.DEFEAT;
    this.commitStats(w, false);
    this.levelTime = 0;
    this.persist();
    this.input.reset();
    this.ui.setHudVisible(false);
    this.ui.clearBanner();
    this.ui.showDefeat(this.currentLevel);
    platform.gameplayStop();
  }

  retryLevel(countAsRetry) {
    if (this.playtest && this.playtest.options.strategy !== 'manual') { this.startPlaytest(this.playtest.options); return; }
    if (countAsRetry) {
      this.save.stats.retries++;
      this.persist();
    }
    this.startLevel(this.currentLevel);
  }

  // ================================== улучшения ==================================
  openUpgrades() {
    this.audio.resume();
    this.state = STATE.UPGRADES;
    this.transitioning = false;
    this.world = null;
    this.draft = emptyUpgrades();
    this.renderer.setTheme(Math.min(TOTAL_LEVELS, this.save.level) - 1);
    this.input.reset();
    this.input.enabled = false;
    this.ui.clearBanner();
    this.ui.hideTutorial();
    this.layout();
    this.audio.setMode('calm');
    this.ui.showUpgrades(this.upModel());
  }

  upModel() {
    const d = this.draft;
    const used = d.speed + d.health + d.power;
    return { cleared: this.save.level - 1, total: this.save.points, left: this.save.points - used, confirmed: this.save.upgrades, draft: d };
  }

  upAdd(id) {
    if (this.state !== STATE.UPGRADES || !Object.hasOwn(this.draft, id)) return;
    const m = this.upModel();
    if (m.left <= 0 || m.confirmed[id] + this.draft[id] >= PLAYER.maxUpgrades) return;
    this.draft[id]++;
    this.audio.play('pickup');
    this.ui.renderUpgrades(this.upModel());
  }

  upSub(id) {
    if (this.state !== STATE.UPGRADES || !Object.hasOwn(this.draft, id)) return;
    if (this.draft[id] <= 0) return;
    this.draft[id]--;
    this.audio.play('click');
    this.ui.renderUpgrades(this.upModel());
  }

  upConfirm() {
    if (this.state !== STATE.UPGRADES || this.save.points <= 0) return;
    const m = this.upModel();
    if (m.left > 0) return;
    for (const id of Object.keys(this.draft)) this.save.upgrades[id] = Math.min(PLAYER.maxUpgrades, this.save.upgrades[id] + this.draft[id]);
    this.save.points = 0;
    this.save.screen = 'level';
    this.draft = emptyUpgrades();
    this.persist();
    this.audio.play('upgrade');
    this.startLevel(this.save.level); // здоровье полностью восстанавливается с учётом нового максимума
  }

  // =================================== финал ===================================
  startVictory() {
    this.state = STATE.VICTORY;
    this.transitioning = false;
    const w = this.world;
    if (w) w.startParty();
    this.renderer.party = true;
    this.input.reset();
    this.input.enabled = false;
    this.ui.clearBanner();
    this.audio.play('victory');
    this.ui.showVictory({ ...this.save.stats, levels: TOTAL_LEVELS });
    this.layout();
  }

  // ================================ пауза и фокус ================================
  togglePause() {
    if (this.state === STATE.PAUSED) this.resume();
    else this.pause();
  }

  pause() {
    if (!GAMEPLAY_STATES.includes(this.state)) return;
    const w = this.world;
    if (w && (w.hold || w.phase === 'lost')) return;
    this.prevState = this.state;
    this.state = STATE.PAUSED;
    this.input.reset();
    this.input.enabled = false;
    this.audio.suspend();
    this.ui.show('pause');
    platform.gameplayStop();
  }

  resume() {
    if (this.state !== STATE.PAUSED) return;
    this.ui.hide('pause');
    this.ui.hide('settings');
    this.state = this.prevState;
    this.input.reset();
    this.input.enabled = true;
    this.audio.resume();
    this.lastTs = 0; // следующий кадр — dt = 0
    platform.gameplayStart();
  }

  /** Автопауза при сворачивании вкладки / потере фокуса. */
  autoPause() {
    this.input.reset();
    if (GAMEPLAY_STATES.includes(this.state)) this.pause();
  }

  onVisibility() {
    if (document.visibilityState === 'hidden') {
      this.autoPause();
      this.audio.suspend();
    } else {
      this.lastTs = 0;
      if (this.state !== STATE.PAUSED) this.audio.resume();
    }
  }

  // платформа (реклама и т. п.) может ставить игру на паузу через эти методы
  pauseForPlatform() {
    this.autoPause();
    this.audio.suspend();
  }
  resumeFromPlatform() {
    this.audio.resume();
  }

  onAnyInput(kind) {
    const touch = kind === 'touch';
    if ((kind === 'keyboard' || kind === 'mouse' || touch) && this.touch !== touch && kind !== 'mouse') {
      this.touch = touch;
      if (this.state === STATE.TUTORIAL && this.tutStep === 0) this.ui.showTutorial(0, this.touch);
    }
  }

  // ================================ действия UI ================================
  onAction(action, data) {
    this.audio.unlock();
    const ui = this.ui;
    switch (action) {
      case 'play':
        this.audio.play('click');
        if (this.unfinished()) ui.show('confirm');
        else this.newGame();
        break;
      case 'confirm-new':
        ui.hide('confirm');
        this.newGame();
        break;
      case 'confirm-cancel':
        this.audio.play('click');
        ui.hide('confirm');
        break;
      case 'continue':
        this.audio.play('click');
        this.continueGame();
        break;
      case 'play-again':
        this.audio.play('click');
        this.newGame();
        break;
      case 'settings':
        this.audio.play('click');
        ui.setSettings(this.save.settings);
        ui.show('settings');
        break;
      case 'settings-close':
        this.audio.play('click');
        ui.hide('settings');
        break;
      case 'toggle-music':
        this.save.settings.music = !this.save.settings.music;
        this.audio.setMusic(this.save.settings.music);
        this.persist();
        ui.setSettings(this.save.settings);
        this.audio.play('click');
        break;
      case 'toggle-sfx':
        this.save.settings.sfx = !this.save.settings.sfx;
        this.audio.setSfx(this.save.settings.sfx);
        this.persist();
        ui.setSettings(this.save.settings);
        this.audio.play('click');
        break;
      case 'pause':
        this.audio.play('click');
        this.pause();
        break;
      case 'resume':
        this.audio.play('click');
        this.resume();
        break;
      case 'restart-level':
        this.audio.play('click');
        if (this.state === STATE.PAUSED) {
          ui.hide('pause');
          if (this.prevState === STATE.TUTORIAL) this.startTutorial();
          else if (this.save.screen === 'upgrades') this.openUpgrades();
          else if (this.save.completed) this.startVictory();
          else if (this.playtest && this.playtest.options.strategy !== 'manual') this.startPlaytest(this.playtest.options);
          else this.startLevel(this.currentLevel);
        }
        break;
      case 'to-menu':
        this.audio.play('click');
        this.goMenu();
        break;
      case 'retry':
        this.audio.play('click');
        this.retryLevel(true);
        break;
      case 'tutorial-skip':
        this.audio.play('click');
        this.endTutorial();
        break;
      case 'bosstip-ok':
        this.audio.play('click');
        ui.hide('bosstip');
        this.save.bossTipSeen = true;
        this.persist();
        if (this.world) this.world.hold = false;
        this.lastTs = 0;
        break;
      case 'up-add':
        this.upAdd(data.stat);
        break;
      case 'up-sub':
        this.upSub(data.stat);
        break;
      case 'up-reset':
        this.draft = emptyUpgrades();
        this.audio.play('click');
        ui.renderUpgrades(this.upModel());
        break;
      case 'up-confirm':
        this.upConfirm();
        break;
      default:
        break;
    }
  }

  // ================================ отладка ================================
  startPlaytest(raw) {
    if (!this.debug) return;
    const options = scenarioOptions(raw);
    this.god = false;
    if (options.strategy === 'manual') {
      if (this.save.screen === 'upgrades' || this.save.completed) { this.ui.debugStatus('Награда уже выдана: выберите независимый сценарий через Запуск.'); return; }
      this.lastPlaytestReport = null;
      this.startLevel(options.level, new Playtest(options));
      return;
    }
    const playtest = new Playtest(options);
    this.lastPlaytestReport = null;
    this.save = freshGame(this.save);
    this.save.tutorialSeen = this.save.bossTipSeen = true;
    this.save.upgrades = scenarioUpgrades(options.strategy, options.level);
    this.startLevel(options.level, playtest);
    if (options.mode === 'boss') {
      this.world.director.queue.length = 0;
      this.world.noEntryHeal = true;
    }
    this.world.player.hp = Math.max(1, Math.round(this.world.player.maxHp * options.hp));
  }

  playtestReport() {
    return this.lastPlaytestReport || (this.playtest && this.world ? this.playtest.snapshot(this.world, this.save.upgrades) : null);
  }

  debugAction(action, n, options) {
    if (!this.debug) return;
    if (action === 'art') {
      this.renderer.art.setMode(options?.art);
      return;
    }
    if (action === 'level' && options) {
      try { this.startPlaytest({...options, level:n}); } catch (e) { this.ui.debugStatus(e.message); }
      return;
    }
    if (action === 'scenario-retry') {
      if (this.playtest) this.startPlaytest(this.playtest.options);
      return;
    }
    if (action === 'report') {
      this.ui.showDebugReport(this.playtestReport());
      return;
    }
    const w = this.world;
    switch (action) {
      case 'level':
        this.save.upgrades = autoUpgradesForLevel(n);
        this.save.points = 0;
        this.save.completed = false;
        this.startLevel(n);
        break;
      case 'boss':
        if (w && w.director) {
          w.director.queue.length = 0;
          w.portals.length = 0;
          for (const e of w.enemies) if (!e.isBoss) e.defeated = true;
        }
        break;
      case 'clear':
        if (w) for (const e of w.enemies) if (!e.isBoss) e.defeated = true;
        break;
      case 'upgrades':
        this.save.level = Math.max(2, n);
        this.save.upgrades = autoUpgradesForLevel(this.save.level - 1);
        this.save.points = PLAYER.pointsPerLevel;
        this.save.screen = 'upgrades';
        this.save.started = true;
        this.persist();
        this.ui.hideAll();
        this.openUpgrades();
        break;
      case 'max':
        this.save.upgrades = { speed: 6, health: 6, power: 6 };
        this.save.points = 0;
        this.persist();
        break;
      case 'victory':
        this.ui.hideAll();
        this.currentLevel = TOTAL_LEVELS;
        this.save.upgrades = { speed: 6, health: 6, power: 6 };
        this.world = new World({ levelIndex: TOTAL_LEVELS - 1, stats: computePlayerStats(this.save.upgrades) });
        this.save.completed = true;
        this.startVictory();
        break;
      case 'god':
        this.god = !this.god;
        if (w) w.invincible = this.god;
        break;
      case 'hurt':
        if (w) w.player.hp = Math.max(1, w.player.hp - 30);
        break;
      case 'wipe':
        this.save = defaultSave();
        this.persist();
        this.goMenu();
        break;
      default:
        break;
    }
  }

  get upgradeCount() {
    return totalUpgrades(this.save.upgrades);
  }
}
