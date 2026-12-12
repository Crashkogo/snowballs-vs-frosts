import path from 'node:path';

export async function auditCharacterArt(browser, url, artifacts, ok, errors) {
  const ctx = await browser.newContext({ viewport: { width:1280, height:720 } });
  try {
    await ctx.addInitScript(() => {
      window.__artDecode = 0;
      const decode = HTMLImageElement.prototype.decode;
      HTMLImageElement.prototype.decode = function () { window.__artDecode++; return decode.call(this); };
    });
    const page = await ctx.newPage(), requests = [];
    page.on('request', req => { if (/^https?:/.test(req.url())) requests.push(req.url()); });
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(url);
    await page.waitForFunction(() => window.__game?.renderer.art.status === 'ready');
    ok('art: complete production pack decoded exactly once', await page.evaluate(() => {
      const a = window.__game.renderer.art;
      return window.__artDecode === 8 && a.frames.size === 8 && a.get('player').image.naturalWidth === 512 && a.get('grand').image.naturalHeight === 512 && ['player','red','blue','green','purple','gold','grand'].every(id => {
        const f = a.get(id);
        return f.left.near[0] !== f.right.near[0] && f.left.far[1] !== f.left.near[1];
      }) && !!a.get('winter');
    }));
    ok('art: inline images cause no extra HTTP requests', requests.length === 1, JSON.stringify(requests));
    await page.click('[data-dbg=toggle]');
    const unchanged = await page.evaluate(() => {
      const g = window.__game; cancelAnimationFrame(g.raf);
      g.startPlaytest({ level:1, seed:42, mode:'level' });
      const world = g.world;
      const snapshot = () => JSON.stringify({ player:world.player, enemies:world.enemies, queue:world.director?.queue, timer:world.director?.timer, stats:world.stats, save:g.save, time:world.time });
      const before = snapshot();
      const select = document.querySelector('#dbg-art');
      select.value = 'procedural'; select.dispatchEvent(new Event('change', { bubbles:true }));
      const old = g.renderer.art.mode === 'procedural'; g.draw();
      select.value = 'sprites'; select.dispatchEvent(new Event('change', { bubbles:true })); g.draw();
      return old && g.renderer.art.mode === 'sprites' && g.world === world && snapshot() === before;
    });
    ok('art: actual DBG selector changes drawing without restarting or mutating world/save', unchanged);
    // Ability UIDs are module-wide. Fresh documents give identical counters as well as seeds.
    const samples = [];
    for (const mode of ['procedural', 'sprites']) {
      const sample = await ctx.newPage();
      try {
        await sample.goto(url);
        await sample.waitForFunction(() => window.__game?.renderer.art.status === 'ready');
        samples.push(await sample.evaluate(mode => {
          const g = window.__game; cancelAnimationFrame(g.raf);
          g.renderer.art.setMode(mode); g.startPlaytest({ level:10, seed:42, mode:'boss' });
          g.world.invincible = true;
          for (let i=0; i<900; i++) { g.update(1/60); if (i%30 === 0) g.draw(); }
          const w = g.world;
          return JSON.stringify({ player:w.player, enemies:w.enemies, candies:w.candies, hazards:w.hazards, stats:w.stats, time:w.time });
        }, mode));
      } finally { await sample.close(); }
    }
    ok('art: seeded combat identical across graphics modes with rendering interleaved', samples[0] === samples[1]);
    ok('art: no extra decoding during frames/mode changes', await page.evaluate(() => window.__artDecode === 8));
    await page.screenshot({path:path.join(artifacts, 'art-pilot-production.png'),scale:'css'});
    const cleanup = await page.evaluate(() => {
      const g = window.__game, art = g.renderer.art, frames = [...art.frames.values()];
      g.destroy();
      return art.status === 'disposed' && !art.frames.size && !art.images.size && !art.pending.size && frames.every(f => f.image.getAttribute('src') === '' && f.flash.width === 0);
    });
    ok('art: renderer teardown releases images and cached flash masks', cleanup);
  } finally { await ctx.close(); }

  const broken = await browser.newContext();
  try {
    await broken.addInitScript(() => { HTMLImageElement.prototype.decode = () => Promise.reject(new Error('test corrupt PNG')); });
    const page = await broken.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(url);
    await page.waitForFunction(() => window.__game?.renderer.art.status === 'failed');
    const works = await page.evaluate(() => {
      const g = window.__game; cancelAnimationFrame(g.raf);
      g.startPlaytest({level:1, seed:42}); for (let i=0;i<180;i++) g.update(1/60); g.draw();
      return g.state === 'PLAYING' && g.world.time > 2 && !g.renderer.art.get('player') && !g.renderer.art.images.size;
    });
    ok('art: real browser decode failure falls back and combat continues', works);
  } finally { await broken.close(); }

  const offline = await browser.newContext();
  try {
    await offline.addInitScript(() => {
      window.__artDecoded = 0;
      const decode = HTMLImageElement.prototype.decode;
      HTMLImageElement.prototype.decode = async function () { await decode.call(this); window.__artDecoded++; };
    });
    const page = await offline.newPage(), external = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', req => { if (/^https?:/.test(req.url())) external.push(req.url()); });
    await page.goto(new URL(`file:///${path.resolve('dist/index.html').replaceAll('\\', '/')}`).href);
    await page.waitForFunction(() => window.__artDecoded === 8);
    ok('art: standalone file HTML decodes all sprites without HTTP', external.length === 0 && await page.locator('[data-action=play]').isVisible());
    ok('art: graphics selector absent outside debug', await page.locator('#dbg-art').count() === 0 && await page.evaluate(() => !window.__game));
  } finally { await offline.close(); }
}
