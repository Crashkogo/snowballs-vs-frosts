// Управление: клавиатура (по физическим клавишам, не зависит от раскладки)
// и плавающий виртуальный джойстик для касаний.
const KEY_MAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

export class Input {
  /**
   * @param {HTMLCanvasElement} canvas  область, где появляется джойстик
   * @param {{onPause:()=>void, onAnyInput:(kind:string)=>void}} cb
   */
  constructor(canvas, cb) {
    this.canvas = canvas;
    this.cb = cb;
    this.dirs = { up: 0, down: 0, left: 0, right: 0 };
    this.keys = new Set();
    this.joy = { active: false, id: -1, bx: 0, by: 0, kx: 0, ky: 0, radius: 56, vx: 0, vy: 0 };
    this.enabled = true; // false — клавиши не перехватываются (меню)
    this.lastKind = 'unknown';
    this.ac = new AbortController();
    const sig = { signal: this.ac.signal };

    window.addEventListener('keydown', (e) => this.onKeyDown(e), sig);
    window.addEventListener('keyup', (e) => this.onKeyUp(e), sig);
    window.addEventListener('blur', () => this.reset(), sig);
    document.addEventListener('visibilitychange', () => this.reset(), sig);

    canvas.addEventListener('pointerdown', (e) => this.onDown(e), sig);
    canvas.addEventListener('pointermove', (e) => this.onMove(e), sig);
    canvas.addEventListener('pointerup', (e) => this.onUp(e), sig);
    canvas.addEventListener('pointercancel', (e) => this.onUp(e), sig);
    canvas.addEventListener('lostpointercapture', (e) => this.onUp(e), sig);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), sig);
    // iOS Safari: запрет масштабирования жестами
    for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { signal: this.ac.signal, passive: false });
  }

  onKeyDown(e) {
    const dir = KEY_MAP[e.code];
    if (dir) {
      if (!this.enabled) return;
      this.keys.add(e.code);
      this.dirs[dir] = 1;
      this.lastKind = 'keyboard';
      this.cb.onAnyInput('keyboard');
      if (this.enabled) e.preventDefault();
      return;
    }
    if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
      this.cb.onPause();
    }
    this.cb.onAnyInput('keyboard');
  }

  onKeyUp(e) {
    const dir = KEY_MAP[e.code];
    if (dir) {
      this.keys.delete(e.code);
      this.dirs[dir] = Number([...this.keys].some((code) => KEY_MAP[code] === dir));
    }
  }

  rel(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  onDown(e) {
    this.cb.onAnyInput(e.pointerType === 'mouse' ? 'mouse' : 'touch');
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!this.enabled || this.joy.active) return;
    e.preventDefault();
    const p = this.rel(e);
    const j = this.joy;
    const r = this.canvas.getBoundingClientRect();
    j.radius = Math.max(42, Math.min(70, Math.min(r.width, r.height) * 0.12));
    j.active = true;
    j.id = e.pointerId;
    j.bx = j.kx = p.x;
    j.by = j.ky = p.y;
    j.vx = j.vy = 0;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch (err) {
      /* ignore */
    }
  }

  onMove(e) {
    const j = this.joy;
    if (!j.active || e.pointerId !== j.id) return;
    e.preventDefault();
    const p = this.rel(e);
    let dx = p.x - j.bx;
    let dy = p.y - j.by;
    let d = Math.hypot(dx, dy);
    if (d > j.radius) {
      // основание «догоняет» палец — джойстик плавающий
      const k = (d - j.radius) / d;
      j.bx += dx * k;
      j.by += dy * k;
      dx = p.x - j.bx;
      dy = p.y - j.by;
      d = Math.hypot(dx, dy);
    }
    j.kx = j.bx + dx;
    j.ky = j.by + dy;
    const dead = 6;
    if (d < dead) {
      j.vx = j.vy = 0;
    } else {
      const m = Math.min(1, (d - dead) / (j.radius * 0.6 - dead));
      j.vx = (dx / d) * m;
      j.vy = (dy / d) * m;
    }
  }

  onUp(e) {
    const j = this.joy;
    if (!j.active || (e.pointerId !== undefined && e.pointerId !== j.id)) return;
    this.releaseJoy();
    try {
      this.canvas.releasePointerCapture(e.pointerId);
    } catch (err) {
      /* ignore */
    }
  }

  releaseJoy() {
    const j = this.joy;
    j.active = false;
    j.id = -1;
    j.vx = j.vy = 0;
  }

  /** Немедленно прекращает любое движение (потеря фокуса, пауза, смена экрана). */
  reset() {
    this.keys.clear();
    this.dirs.up = this.dirs.down = this.dirs.left = this.dirs.right = 0;
    this.releaseJoy();
  }

  get vector() {
    if (!this.enabled) return { x: 0, y: 0 };
    const j = this.joy;
    if (j.active && (j.vx !== 0 || j.vy !== 0)) return { x: j.vx, y: j.vy };
    let x = this.dirs.right - this.dirs.left;
    let y = this.dirs.down - this.dirs.up;
    const m = Math.hypot(x, y);
    if (m > 1) {
      x /= m; // диагональ не быстрее
      y /= m;
    }
    return { x, y };
  }

  destroy() {
    this.ac.abort();
    this.reset();
  }
}
