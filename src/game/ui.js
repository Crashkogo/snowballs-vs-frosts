// Интерфейс на DOM поверх канваса: меню, HUD, обучение, экран улучшений, пауза, поражение, финал.
// Весь текст — на русском. Кнопки крупные, подходят для сенсорных экранов.
import { GAME_TITLE, PLAYER, TOTAL_LEVELS, LEVELS } from './config.js';
import { STAT_IDS, STAT_INFO, statValues } from './upgrades.js';
import { formatTime, plural } from './util.js';

const ICONS = {
  pause: '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4.6" height="14" rx="1.7"/><rect x="13.4" y="5" width="4.6" height="14" rx="1.7"/></svg>',
  heart: '<svg viewBox="0 0 32 32"><path d="M16 28.5C5 20.500 1.500 13.500 6 8.500 9.500 5 14 6 16 10.500 18 6 22.500 5 26 8.500c4.500 5 1 12-10 20z"/></svg>',
  hat: '<svg viewBox="0 0 32 32"><path d="M5 24C5.500 11 13 4.500 21 6c5.500 1 8 6 6 11l-1 7z" fill="#ff5a64"/><rect x="3" y="22" width="26" height="7" rx="3.500" fill="#fff"/><circle cx="27" cy="15" r="4" fill="#fff"/></svg>',
  soundOn: '<svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/><path d="M15 8.500c1.800 1.800 1.800 5.200 0 7M17.500 6c3 3 3 9 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/><path d="M15.500 9l5 6M20.500 9l-5 6" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 2.500l2.900 6 6.600.9-4.800 4.600 1.200 6.500L12 17.400 6.100 20.500l1.200-6.500L2.500 9.400l6.600-.9z"/></svg>',
  speed: '<svg viewBox="0 0 40 40"><path d="M14 5h10v14l8 4.500c2 1.200 3 2.800 3 5V33H10V5z" fill="#fff"/><rect x="10" y="29" width="25" height="5" rx="2.500" fill="#cfe9ff"/><path d="M15 11h7M15 16h7" stroke="#1fb6ff" stroke-width="2.200" stroke-linecap="round"/><path d="M2 14h6M0 20h8M3 26h5" stroke="#fff" stroke-width="2.400" stroke-linecap="round"/></svg>',
  health: '<svg viewBox="0 0 40 40"><path d="M20 35C6 25 2 16.500 7.500 10.500 12 6 17.500 7.500 20 12.500 22.500 7.500 28 6 32.500 10.500 38 16.500 34 25 20 35z" fill="#fff"/><path d="M20 15v11M14.500 20.500h11" stroke="#ff4d6d" stroke-width="3.400" stroke-linecap="round"/></svg>',
  power: '<svg viewBox="0 0 40 40"><circle cx="24" cy="21" r="12.500" fill="#fff"/><circle cx="27.500" cy="24.500" r="6" fill="#d6ecff"/><path d="M1 15h8M0 21h9M3 27h7" stroke="#fff" stroke-width="2.400" stroke-linecap="round"/><path d="M33 4l1.600 3.400L38 9l-3.400 1.600L33 14l-1.600-3.400L28 9l3.400-1.600z" fill="#ffe27a"/></svg>',
};

Object.assign(ICONS, {
  joy: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="#2a86f0" stroke-width="2.4"/><circle cx="12" cy="12" r="4.6" fill="#2a86f0"/></svg>',
  snow: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" fill="#fff" stroke="#4f9bf0" stroke-width="2.2"/><circle cx="15" cy="15" r="3" fill="#d6ecff"/><path d="M8 8.500l1.800 1" stroke="#4f9bf0" stroke-width="1.600" stroke-linecap="round"/></svg>',
  candy: '<svg viewBox="0 0 24 24"><path d="M2 6l5 6-5 6zM22 6l-5 6 5 6z" fill="#ff8aa0"/><ellipse cx="12" cy="12" rx="6.500" ry="5.500" fill="#e63950"/><path d="M9 7l3 10M13 6.500l3 10" stroke="#fff" stroke-width="1.800"/></svg>',
  note: '<svg viewBox="0 0 24 24"><path d="M9 18V6l10-2v12" fill="none" stroke="#2a86f0" stroke-width="2.200" stroke-linejoin="round"/><circle cx="6.500" cy="18" r="3" fill="#2a86f0"/><circle cx="16.500" cy="16" r="3" fill="#2a86f0"/></svg>',
  bell: '<svg viewBox="0 0 24 24"><path d="M12 3a6 6 0 0 0-6 6v4l-2 3h16l-2-3V9a6 6 0 0 0-6-6z" fill="#f3b62b"/><circle cx="12" cy="19.500" r="2" fill="#c98f0a"/></svg>',
  trophy: '<svg viewBox="0 0 24 24"><path d="M7 4h10v5a5 5 0 0 1-10 0z" fill="#f3b62b"/><path d="M7 6H4c0 3 1 4.500 3 5M17 6h3c0 3-1 4.500-3 5" fill="none" stroke="#f3b62b" stroke-width="1.800"/><rect x="10.500" y="13" width="3" height="4" fill="#c98f0a"/><rect x="7.500" y="17" width="9" height="3" rx="1.500" fill="#f3b62b"/></svg>',
  snowman: '<svg viewBox="0 0 24 24"><circle cx="12" cy="16.500" r="5.500" fill="#fff" stroke="#8fb4dd" stroke-width="1.400"/><circle cx="12" cy="8.500" r="4" fill="#fff" stroke="#8fb4dd" stroke-width="1.400"/><circle cx="10.800" cy="8" r=".7" fill="#233"/><circle cx="13.200" cy="8" r=".7" fill="#233"/><path d="M12 9l2.600.6L12 10z" fill="#ff8a3d"/><rect x="9" y="2" width="6" height="3" rx=".8" fill="#2b2434"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#fff" stroke="#4f9bf0" stroke-width="2.200"/><path d="M12 6.500V12l3.500 2" fill="none" stroke="#4f9bf0" stroke-width="2.200" stroke-linecap="round"/></svg>',
  retry: '<svg viewBox="0 0 24 24"><path d="M19 12a7 7 0 1 1-2.100-5" fill="none" stroke="#4f9bf0" stroke-width="2.400" stroke-linecap="round"/><path d="M19.500 3v5h-5z" fill="#4f9bf0"/></svg>',
});

const $ = (root, sel) => root.querySelector(sel);

export class UI {
  constructor(root, onAction) {
    this.root = root;
    this.onAction = onAction;
    this.ac = new AbortController();
    this.timers = new Set();
    this.hudCache = {};
    this.build();
    this.root.addEventListener(
      'click',
      (e) => {
        const el = e.target.closest('[data-action]');
        if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
        this.onAction(el.dataset.action, el.dataset);
      },
      { signal: this.ac.signal },
    );
  }

  build() {
    const lv = TOTAL_LEVELS;
    this.root.innerHTML = `
<div class="sv-root">
  <canvas class="sv-canvas"></canvas>

  <div class="sv-hud" id="hud">
    <div class="sv-hud-row">
      <button class="sv-round" data-action="pause" aria-label="Пауза">${ICONS.pause}</button>
      <div class="sv-pill sv-pill-level">Уровень <b id="hud-level">1</b> / ${lv}</div>
      <div class="sv-pill sv-pill-enemies" title="Осталось Морозов">${ICONS.hat}<b id="hud-enemies">0</b></div>
      <div class="sv-health" id="hud-health">
        <span class="sv-health-ico">${ICONS.heart}</span>
        <div class="sv-bar"><i id="hud-hpfill"></i><em id="hud-hptext"></em></div>
      </div>
    </div>
    <div class="sv-boss" id="hud-boss">
      <div class="sv-boss-name" id="hud-bossname"></div>
      <div class="sv-boss-bar"><i id="hud-bossghost"></i><i id="hud-bossfill"></i><span class="sv-bossmarks" id="hud-bossmarks"></span></div>
    </div>
  </div>

  <div class="sv-banner-wrap" id="banner-wrap"></div>

  <div class="sv-tutorial" id="tutorial">
    <div class="sv-tut-dots" id="tut-dots"></div>
    <div class="sv-tut-title" id="tut-title"></div>
    <div class="sv-tut-hint" id="tut-hint"></div>
    <button class="sv-btn sv-btn-ghost sv-btn-small" data-action="tutorial-skip">Пропустить</button>
  </div>

  <section class="sv-screen sv-menu" id="menu">
    <button class="sv-round sv-corner" data-action="settings" aria-label="Звук" id="menu-sound"></button>
    <div class="sv-menu-card">
      <div class="sv-menu-left">
        <h1 class="sv-title" aria-label="${GAME_TITLE}"><span class="t1">Снежки</span><span class="t2">против</span><span class="t3">Морозов</span></h1>
        <canvas class="sv-hero" id="hero"></canvas>
      </div>
      <div class="sv-menu-right">
        <div class="sv-menu-btns">
          <button class="sv-btn sv-btn-primary sv-btn-big" data-action="play">Играть</button>
          <button class="sv-btn sv-btn-blue" data-action="continue" id="btn-continue">Продолжить</button>
          <div class="sv-badge-done" id="badge-done">${ICONS.star} Новый год спасён!</div>
        </div>
        <ul class="sv-howto">
          <li><span class="sv-howto-ico">${ICONS.joy}</span><span><b>Двигайся</b> — WASD, стрелки или палец</span></li>
          <li><span class="sv-howto-ico">${ICONS.snow}</span><span><b>Снежки</b> летят сами в ближайшего Мороза</span></li>
          <li><span class="sv-howto-ico">${ICONS.candy}</span><span><b>Уклоняйся</b> от конфет и красных зон</span></li>
        </ul>
      </div>
    </div>
  </section>

  <section class="sv-screen sv-upgrades" id="upgrades">
    <div class="sv-card sv-up-card">
      <div class="sv-up-head">
        <div class="sv-up-sub" id="up-sub"></div>
        <h2 id="up-title">Уровень пройден!</h2>
        <div class="sv-points" id="up-points"></div>
      </div>
      <div id="up-rows"></div>
      <div class="sv-up-foot">
        <button class="sv-btn sv-btn-ghost" data-action="up-reset" id="up-reset">Сбросить</button>
        <button class="sv-btn sv-btn-green sv-btn-big" data-action="up-confirm" id="up-confirm" disabled>Следующий уровень</button>
      </div>
    </div>
  </section>

  <section class="sv-screen sv-modal" id="pause">
    <div class="sv-card sv-small-card">
      <h2>Пауза</h2>
      <div class="sv-stack">
        <button class="sv-btn sv-btn-primary sv-btn-big" data-action="resume">Продолжить</button>
        <button class="sv-btn sv-btn-blue" data-action="settings">Звук и музыка</button>
        <button class="sv-btn sv-btn-ghost" data-action="restart-level">Начать уровень заново</button>
        <button class="sv-btn sv-btn-ghost" data-action="to-menu">В главное меню</button>
      </div>
    </div>
  </section>

  <section class="sv-screen sv-modal" id="settings">
    <div class="sv-card sv-small-card">
      <h2>Звук</h2>
      <div class="sv-stack">
        <button class="sv-toggle" data-action="toggle-music" id="tg-music"></button>
        <button class="sv-toggle" data-action="toggle-sfx" id="tg-sfx"></button>
        <button class="sv-btn sv-btn-primary" data-action="settings-close">Готово</button>
      </div>
    </div>
  </section>

  <section class="sv-screen sv-modal" id="confirm">
    <div class="sv-card sv-small-card">
      <h2>Новая игра?</h2>
      <p class="sv-text">У тебя есть незавершённое прохождение. Если начать заново, весь прогресс и улучшения пропадут.</p>
      <div class="sv-stack">
        <button class="sv-btn sv-btn-primary" data-action="confirm-new">Да, начать заново</button>
        <button class="sv-btn sv-btn-blue" data-action="confirm-cancel">Отмена</button>
      </div>
    </div>
  </section>

  <section class="sv-screen sv-modal" id="bosstip">
    <div class="sv-card sv-small-card">
      <h2>Осторожно!</h2>
      <div class="sv-tip-demo"><i></i><span>!</span></div>
      <p class="sv-text"><b>Красные зоны и линии — опасность, зелёные коридоры — безопасный путь.</b> Пока зона заполняется, урона нет. Успей уйти до удара!</p>
      <div class="sv-stack"><button class="sv-btn sv-btn-primary sv-btn-big" data-action="bosstip-ok">Понятно!</button></div>
    </div>
  </section>

  <section class="sv-screen sv-modal" id="defeat">
    <div class="sv-card sv-small-card">
      <div class="sv-defeat-emoji">${ICONS.snowman}</div>
      <h2>Попробуем ещё раз?</h2>
      <p class="sv-text" id="defeat-text"></p>
      <div class="sv-stack">
        <button class="sv-btn sv-btn-primary sv-btn-big" data-action="retry">Повторить уровень</button>
        <button class="sv-btn sv-btn-ghost" data-action="to-menu">В главное меню</button>
      </div>
    </div>
  </section>

  <section class="sv-screen sv-victory" id="victory">
    <div class="sv-card sv-victory-card">
      <h2 class="sv-victory-title">Новый год спасён!</h2>
      <p class="sv-victory-sub">Ты прошёл все 10 морозных испытаний!</p>
      <div class="sv-stats" id="victory-stats"></div>
      <div class="sv-victory-btns">
        <button class="sv-btn sv-btn-primary sv-btn-big" data-action="play-again">Сыграть снова</button>
        <button class="sv-btn sv-btn-blue" data-action="to-menu">Главное меню</button>
      </div>
    </div>
  </section>

  <div class="sv-debug" id="debug" hidden></div>
</div>`;

    const r = this.root;
    this.canvas = $(r, '.sv-canvas');
    this.hud = $(r, '#hud');
    this.hero = $(r, '#hero');
    this.bannerWrap = $(r, '#banner-wrap');
    this.el = {
      level: $(r, '#hud-level'), enemies: $(r, '#hud-enemies'), hpFill: $(r, '#hud-hpfill'), hpText: $(r, '#hud-hptext'), health: $(r, '#hud-health'),
      boss: $(r, '#hud-boss'), bossName: $(r, '#hud-bossname'), bossFill: $(r, '#hud-bossfill'), bossGhost: $(r, '#hud-bossghost'), bossMarks: $(r, '#hud-bossmarks'),
      tutorial: $(r, '#tutorial'), tutDots: $(r, '#tut-dots'), tutTitle: $(r, '#tut-title'), tutHint: $(r, '#tut-hint'),
      btnContinue: $(r, '#btn-continue'), badgeDone: $(r, '#badge-done'),
      upSub: $(r, '#up-sub'), upTitle: $(r, '#up-title'), upPoints: $(r, '#up-points'), upRows: $(r, '#up-rows'), upConfirm: $(r, '#up-confirm'), upReset: $(r, '#up-reset'),
      defeatText: $(r, '#defeat-text'), victoryStats: $(r, '#victory-stats'),
      tgMusic: $(r, '#tg-music'), tgSfx: $(r, '#tg-sfx'), menuSound: $(r, '#menu-sound'), debug: $(r, '#debug'),
    };
    this.screens = ['menu', 'upgrades', 'pause', 'settings', 'confirm', 'bosstip', 'defeat', 'victory'];
  }

  // ------------------------------ базовое ------------------------------
  later(fn, ms) {
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
    return id;
  }

  show(id) {
    const el = $(this.root, '#' + id);
    if (el) el.classList.add('show');
  }
  hide(id) {
    const el = $(this.root, '#' + id);
    if (el) el.classList.remove('show');
  }
  hideAll() {
    for (const s of this.screens) this.hide(s);
  }
  isShown(id) {
    const el = $(this.root, '#' + id);
    return !!(el && el.classList.contains('show'));
  }

  setHudVisible(on) {
    this.hud.classList.toggle('show', on);
  }
  /** Высота, занятая карточкой обучения (и кнопкой «Пропустить», если она под карточкой). */
  tutorialHeight() {
    const t = this.el.tutorial;
    if (!t.classList.contains('show')) return 0;
    const btn = t.querySelector('.sv-btn-small');
    const cardBottom = t.offsetTop + t.offsetHeight;
    const btnBottom = t.offsetTop + btn.offsetTop + btn.offsetHeight;
    return Math.max(cardBottom, btnBottom) + 8;
  }
  victorySize() {
    const c = $(this.root, '.sv-victory-card');
    return { w: c.offsetWidth, h: c.offsetHeight };
  }
  hudHeight() {
    if (!this.hud.classList.contains('show')) return 0;
    // низкая альбомная ориентация: HUD переезжает в боковые колонки и не отнимает высоту у арены
    if (window.matchMedia('(max-height: 520px) and (min-aspect-ratio: 5/4)').matches) return 0;
    let h = this.hud.getBoundingClientRect().height;
    // на низких альбомных экранах шкала босса не должна закрывать арену — резервируем под неё место
    const b = this.el.boss;
    if (window.innerHeight < 680 && getComputedStyle(b).position === 'absolute') h += b.offsetHeight + 4;
    return h;
  }

  // ------------------------------- меню --------------------------------
  showMenu({ canContinue, continueLabel, completed, settings }) {
    this.hideAll();
    this.setHudVisible(false);
    this.hideTutorial();
    this.el.btnContinue.style.display = canContinue ? '' : 'none';
    this.el.btnContinue.textContent = continueLabel || 'Продолжить';
    this.el.badgeDone.style.display = completed ? '' : 'none';
    this.setSettings(settings);
    this.show('menu');
  }

  setSettings(s) {
    this.el.tgMusic.className = 'sv-toggle' + (s.music ? ' on' : '');
    this.el.tgMusic.innerHTML = `<span class="sv-toggle-ico">${ICONS.note}</span><span>Музыка</span><b>${s.music ? 'Вкл' : 'Выкл'}</b>`;
    this.el.tgSfx.className = 'sv-toggle' + (s.sfx ? ' on' : '');
    this.el.tgSfx.innerHTML = `<span class="sv-toggle-ico">${ICONS.bell}</span><span>Звуки</span><b>${s.sfx ? 'Вкл' : 'Выкл'}</b>`;
    this.el.menuSound.innerHTML = s.music || s.sfx ? ICONS.soundOn : ICONS.soundOff;
  }

  // -------------------------------- HUD --------------------------------
  updateHud(s) {
    const c = this.hudCache;
    if (c.level !== s.level) {
      c.level = s.level;
      this.el.level.textContent = s.level;
    }
    if (c.enemies !== s.enemies) {
      c.enemies = s.enemies;
      this.el.enemies.textContent = s.enemies;
    }
    const hp = Math.max(0, Math.round(s.hp));
    if (c.hp !== hp || c.maxHp !== s.maxHp) {
      c.hp = hp;
      c.maxHp = s.maxHp;
      const f = Math.max(0, Math.min(1, s.hp / s.maxHp));
      this.el.hpFill.style.width = f * 100 + '%';
      this.el.hpText.textContent = hp;
      this.el.health.classList.toggle('low', f < 0.3);
      this.el.hpFill.className = f > 0.5 ? 'ok' : f > 0.28 ? 'mid' : 'low';
    }
    const boss = s.boss;
    if (!!boss !== !!c.bossOn) {
      c.bossOn = !!boss;
      this.el.boss.classList.toggle('on', !!boss);
      if (boss) {
        this.el.bossName.textContent = boss.name;
        // метки переходов между фазами на шкале здоровья (финальный босс)
        this.el.bossMarks.innerHTML = (boss.marks || []).map((m) => `<b style="left:${m * 100}%"></b>`).join('');
      }
    }
    if (boss) {
      const txt = boss.move || boss.name;
      if (c.bossText !== txt) {
        c.bossText = txt;
        this.el.bossName.textContent = txt;
        this.el.bossName.classList.toggle('move', !!boss.move);
      }
      this.el.boss.classList.toggle('armor', !!boss.armor);
      this.el.boss.classList.toggle('exposed', !!boss.exposed);
      const f = Math.max(0, Math.min(1, boss.hp / boss.maxHp));
      if (c.bossF !== f) {
        c.bossF = f;
        this.el.bossFill.style.width = f * 100 + '%';
        this.el.bossGhost.style.width = f * 100 + '%';
        this.el.boss.classList.toggle('p2', !!boss.phase2);
      }
    } else {
      c.bossF = -1;
      c.bossText = null;
    }
  }
  resetHudCache() {
    this.hudCache = {};
  }

  // ------------------------------- баннеры -------------------------------
  banner(text, { sub = '', kind = 'level', ms = 2200 } = {}) {
    this.bannerWrap.innerHTML = `<div class="sv-banner ${kind}" style="animation-duration:${ms}ms"><div class="sv-banner-main">${text}</div>${sub ? `<div class="sv-banner-sub">${sub}</div>` : ''}</div>`;
    this.later(() => {
      this.bannerWrap.innerHTML = '';
    }, ms + 60);
  }
  clearBanner() {
    this.bannerWrap.innerHTML = '';
  }

  // ------------------------------ обучение ------------------------------
  showTutorial(step, touch) {
    const steps = [
      { t: 'Двигайся', hint: touch ? 'touch' : 'keys' },
      { t: 'Снежки летят сами', hint: 'auto' },
      { t: 'Уклоняйся от конфет!', hint: 'dodge' },
      { t: 'Отлично! Начинаем!', hint: 'done' },
    ];
    const s = steps[Math.min(step, steps.length - 1)];
    this.el.tutDots.innerHTML = [0, 1, 2].map((i) => `<i class="${i < step ? 'done' : i === step ? 'cur' : ''}"></i>`).join('');
    this.el.tutTitle.textContent = s.t;
    let hint = '';
    if (s.hint === 'keys') {
      hint = `<div class="sv-keys"><div class="sv-keys-grid"><span></span><kbd>W</kbd><span></span><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></div><i>или</i><div class="sv-keys-grid"><span></span><kbd>↑</kbd><span></span><kbd>←</kbd><kbd>↓</kbd><kbd>→</kbd></div></div>`;
    } else if (s.hint === 'touch') {
      hint = '<div class="sv-joy-demo"><div class="base"><div class="knob"></div></div><span>Води пальцем по экрану — появится джойстик</span></div>';
    } else if (s.hint === 'auto') {
      hint = '<div class="sv-hint-text">Подойди к Морозу поближе — бросать не нужно</div>';
    } else if (s.hint === 'dodge') {
      hint = '<div class="sv-hint-text">Конфеты летят по прямой — уйди с их пути</div>';
    }
    this.el.tutHint.innerHTML = hint;
    this.el.tutorial.classList.add('show');
  }
  hideTutorial() {
    this.el.tutorial.classList.remove('show');
  }

  showBossTip() {
    this.show('bosstip');
  }

  // ------------------------------- улучшения -------------------------------
  /**
   * model: { cleared, total (очков в этом раунде), left, confirmed:{}, draft:{} }
   */
  showUpgrades(model) {
    this.hideAll();
    this.setHudVisible(false);
    this.hideTutorial();
    this.renderUpgrades(model);
    this.show('upgrades');
  }

  renderUpgrades(m) {
    this.el.upSub.textContent = `Уровень ${m.cleared} из ${TOTAL_LEVELS}`;
    this.el.upTitle.textContent = `Уровень ${m.cleared} пройден!`;
    const stars = [];
    for (let i = 0; i < m.total; i++) stars.push(`<span class="${i < m.left ? 'on' : 'off'}">${ICONS.star}</span>`);
    this.el.upPoints.innerHTML = `<span class="lbl">${m.left > 0 ? 'Очков улучшения:' : 'Все очки распределены'}</span>${stars.join('')}`;
    const max = PLAYER.maxUpgrades;
    this.el.upRows.innerHTML = STAT_IDS.map((id) => {
      const info = STAT_INFO[id];
      const conf = m.confirmed[id];
      const dr = m.draft[id];
      const nowV = statValues(id, conf);
      const afterLevel = Math.min(max, conf + (dr > 0 ? dr : 1));
      const afterV = statValues(id, afterLevel);
      const maxed = conf >= max;
      const preview = dr === 0;
      let vals;
      const arrow = maxed ? '<i class="max">МАКС</i>' : `<i class="arr">→</i><em class="${preview ? 'prev' : 'next'}">`;
      if (id === 'power') {
        vals = `<div class="sv-up-vals"><span>Урон: <b>${nowV.main}</b>${maxed ? arrow : `${arrow}${afterV.main}</em>`}</span><span>Дальность: <b>${nowV.range}</b>${maxed ? '' : `${arrow}${afterV.range}</em>`}</span></div>`;
      } else {
        vals = `<div class="sv-up-vals"><span><b>${nowV.main}</b>${maxed ? arrow : `${arrow}${afterV.main}</em>`}</span></div>`;
      }
      const cells = [];
      for (let i = 0; i < max; i++) {
        const cls = i < conf ? 'on' : i < conf + dr ? 'new' : 'off';
        cells.push(`<span class="cell ${cls}"></span>`);
      }
      const canAdd = m.left > 0 && conf + dr < max;
      return `<div class="sv-up-row" style="--c:${info.color}">
        <div class="sv-up-icon">${ICONS[id]}</div>
        <div class="sv-up-main">
          <div class="sv-up-name">${info.title}</div>
          ${vals}
          <div class="sv-up-cells">${cells.join('')}</div>
        </div>
        <div class="sv-up-btns">
          <button class="sv-plus" data-action="up-add" data-stat="${id}" ${canAdd ? '' : 'disabled'} aria-label="Улучшить: ${info.title}">+</button>
          <button class="sv-minus" data-action="up-sub" data-stat="${id}" ${dr > 0 ? '' : 'disabled'} aria-label="Отменить">−</button>
        </div>
      </div>`;
    }).join('');
    this.el.upConfirm.disabled = m.left > 0;
    this.el.upReset.disabled = m.left === m.total;
  }

  // ------------------------------ поражение / финал ------------------------------
  showDefeat(level) {
    this.setHudVisible(false);
    this.el.defeatText.textContent = `Ты добрался до уровня ${level} из ${TOTAL_LEVELS}. Улучшения сохранены — снежки ещё полетят!`;
    this.show('defeat');
  }

  showVictory(stats) {
    this.setHudVisible(false);
    this.hideTutorial();
    const items = [
      [ICONS.trophy, 'Пройдено уровней', `${stats.levels}`],
      [ICONS.snowman, 'Побеждено Морозов', `${stats.kills}`],
      [ICONS.snow, 'Снежков брошено', `${stats.throws}`],
      [ICONS.clock, 'Время', formatTime(stats.time)],
      [ICONS.retry, 'Повторных попыток', `${stats.retries}`],
    ];
    this.el.victoryStats.innerHTML = items.map((i) => `<div class="sv-stat"><span class="ico">${i[0]}</span><span class="lbl">${i[1]}</span><b>${i[2]}</b></div>`).join('');
    this.show('victory');
  }

  // ----------------------------- отладка -----------------------------
  buildDebug(actions) {
    const d = this.el.debug;
    d.hidden = false;
    d.innerHTML = `<button class="dbg-toggle" data-dbg="toggle">DBG</button><div class="dbg-body" hidden>
      <label>Графика <select id="dbg-art"><option value="sprites">Художественные спрайты</option><option value="procedural">Процедурная графика</option></select></label>
      <label>Уровень <select id="dbg-level">${LEVELS.map((l) => `<option value="${l.n}">${l.n}</option>`).join('')}</select></label>
      <label>Прокачка <select id="dbg-strategy"><option>balanced</option><option>speed</option><option>health</option><option>power</option></select></label>
      <label>Сценарий <select id="dbg-mode"><option value="level">Весь уровень</option><option value="boss">Только босс</option></select></label>
      <label>Здоровье <select id="dbg-hp"><option value="1">100%</option><option value="0.75">75%</option><option value="0.5">50%</option><option value="0.25">25%</option></select></label>
      <label>Seed <input id="dbg-seed" type="number" min="0" max="4294967295" value="42"></label>
      <button data-dbg="level">Запуск</button><button data-dbg="boss">К боссу</button>
      <button data-dbg="scenario-retry">Повтор сценария</button><button data-dbg="report">Отчёт / копировать</button>
      <pre id="dbg-status">Тестовые сохранения изолированы в этой вкладке.</pre>
      <textarea id="dbg-report" aria-label="Диагностический отчёт" readonly hidden></textarea>
      <button data-dbg="upgrades">Улучшения</button><button data-dbg="max">Макс. прокачка</button>
      <button data-dbg="victory">Финал</button><button data-dbg="clear">Убрать врагов</button>
      <button data-dbg="god">Бессмертие</button><button data-dbg="hurt">-30 HP</button><button data-dbg="wipe">Сброс тестового сохранения</button></div>`;
    d.addEventListener(
      'click',
      (e) => {
        e.stopPropagation();
        const b = e.target.closest('[data-dbg]');
        if (!b) return;
        if (b.dataset.dbg === 'toggle') {
          const body = d.querySelector('.dbg-body');
          body.hidden = !body.hidden;
          return;
        }
        const sel = d.querySelector('#dbg-level');
        actions(b.dataset.dbg, Number(sel.value), {
          strategy:d.querySelector('#dbg-strategy').value,
          mode:d.querySelector('#dbg-mode').value,
          hp:Number(d.querySelector('#dbg-hp').value), seed:Number(d.querySelector('#dbg-seed').value),
        });
      },
      { signal: this.ac.signal },
    );
    d.querySelector('#dbg-art').addEventListener('change', e => {
      e.stopPropagation();
      actions('art', 0, { art: e.target.value });
    }, { signal: this.ac.signal });
  }

  debugStatus(text) {
    const el = this.el.debug.querySelector('#dbg-status');
    if (el) el.textContent = text;
  }

  showDebugReport(report) {
    const field = this.el.debug.querySelector('#dbg-report');
    if (!field) return;
    field.value = report ? JSON.stringify(report,null,2) : 'Сначала запустите сценарий через DBG → Запуск.';
    field.hidden = false;
    field.focus(); field.select();
    if (report && navigator.clipboard?.writeText) navigator.clipboard.writeText(field.value).catch(() => {
      this.debugStatus('Автокопирование недоступно: выделите отчёт и скопируйте вручную.');
    });
  }

  // ----------------------------- жизненный цикл -----------------------------
  destroy() {
    this.ac.abort();
    for (const id of this.timers) window.clearTimeout(id);
    this.timers.clear();
    this.root.innerHTML = '';
  }
}

export { ICONS, plural };
