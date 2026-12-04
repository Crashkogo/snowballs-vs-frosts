// Режиссёр уровня: быстрое, но постепенное появление врагов с ограничением на одновременное число.
// В начале уровня 2–3 врага появляются почти разом с разных сторон — игроку не приходится ждать боя.
import { ARENA, ENEMY_AI } from '../config.js';
import { rand, shuffle } from '../util.js';
import { aliveRegular } from './enemies.js';

const TIER = { red: 0, blue: 1, green: 2, purple: 3, gold: 4 };
const OPENING_GAP = 0.22;
const MIN_PLAYER_DIST = 330; // враги не появляются рядом с игроком

export class Director {
  constructor(w) {
    this.w = w;
    let list = [];
    for (const [type, n] of Object.entries(w.cfg.composition)) for (let i = 0; i < n; i++) list.push(type);
    shuffle(list);
    // слабые чаще в начале, сильные — ближе к концу волны
    list = list
      .map((t) => ({ t, k: TIER[t] + Math.random() * 2.4 }))
      .sort((a, b) => a.k - b.k)
      .map((o) => o.t);
    this.queue = list;
    this.total = list.length;
    this.openLeft = w.cfg.opening;
    this.timer = 0;
  }

  alive() {
    return aliveRegular(this.w) + this.w.portals.length;
  }

  /** Сколько обычных противников осталось победить (включая ещё не появившихся). */
  remaining() {
    return this.queue.length + this.alive();
  }

  update(dt) {
    const w = this.w;
    if (w.phase !== 'wave') return;
    this.timer -= dt;
    if (this.queue.length && this.timer <= 0 && this.alive() < w.cfg.maxAlive) {
      const type = this.queue.shift();
      const pos = this.pickSpawn();
      w.portals.push({ x: pos.x, y: pos.y, type, t: 0, dur: ENEMY_AI.portalTime });
      w.events.push({ type: 'spawn' });
      if (this.openLeft > 0) {
        this.openLeft--;
        this.timer = OPENING_GAP;
      } else {
        this.timer = w.cfg.spawnInterval * rand(0.85, 1.15);
      }
    }
  }

  /** Точка на краю арены: не рядом с игроком, далеко от других врагов и порталов, с разных сторон. */
  pickSpawn() {
    const w = this.w;
    const p = w.player;
    const inset = 42;
    let best = { x: inset, y: inset };
    let bestScore = -Infinity;
    for (let i = 0; i < 26; i++) {
      const side = (Math.random() * 4) | 0;
      const u = rand(inset, ARENA - inset);
      let x;
      let y;
      if (side === 0) { x = u; y = inset; }
      else if (side === 1) { x = ARENA - inset; y = u; }
      else if (side === 2) { x = u; y = ARENA - inset; }
      else { x = inset; y = u; }
      const dp = Math.hypot(x - p.x, y - p.y);
      let dm = Infinity;
      for (const o of w.enemies) if (!o.defeated) dm = Math.min(dm, Math.hypot(x - o.x, y - o.y));
      for (const q of w.portals) dm = Math.min(dm, Math.hypot(x - q.x, y - q.y));
      const score = Math.min(dp, 420) + Math.min(dm, 320) * 0.7 - (dp < MIN_PLAYER_DIST ? 900 : 0) - (dm < 160 ? 400 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
    return best;
  }
}
