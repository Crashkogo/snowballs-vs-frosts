// Сквозной тест в браузере. Нужен Playwright: npm i -D playwright && npx playwright install chromium
// Запуск: npm run build && node scripts/e2e-flow.mjs
import { chromium } from 'playwright';
import { auditBrowser } from './e2e-audit.mjs';
import { auditCharacterArt } from './e2e-art.mjs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist/index.html');
const artifacts = path.resolve('test-artifacts');
await mkdir(artifacts, { recursive: true });
const html = await readFile(dist);
const server = createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html);
});
await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
const url = 'http://127.0.0.1:' + server.address().port + '/?debug=1';
let browser;
let passed = 0, failed = 0;
try {
const driveSrc = `(g)=>{ const w=g.world; if(!w||!w.player) return; let best=null,bd=1e9; for(const e of w.enemies){ if(e.defeated||e.entering) continue; const d=Math.hypot(e.x-w.player.x,e.y-w.player.y); if(d<bd){bd=d;best=e;} } const k=g.input.dirs; k.left=k.right=k.up=k.down=0; if(best && bd>200){ const dx=best.x-w.player.x, dy=best.y-w.player.y; k.right=dx>30?1:0; k.left=dx<-30?1:0; k.down=dy>30?1:0; k.up=dy<-30?1:0; } }`; // «игрок» подходит к врагам, как это делает человек
browser = await chromium.launch();
const errors = []; const log = (...a)=>console.log(...a);
const ctx = await browser.newContext({ viewport:{width:1000,height:700} });
const page = await ctx.newPage();
page.on('console', m => { if (m.type()==='error' || m.type()==='warning') errors.push('console.'+m.type()+': '+m.text()); });
page.on('pageerror', e => errors.push('pageerror: '+e.message));
const ok = (name, cond, extra='') => { cond ? passed++ : failed++; log((cond?'PASS':'FAIL')+' — '+name+(extra?' '+extra:'')); };
const shot = name => page.screenshot({path:path.join(artifacts,name+'.png')});
await page.goto(url); await page.evaluate(()=>sessionStorage.clear()); await page.reload(); await page.waitForTimeout(400);
ok('menu shown, no continue', await page.evaluate(()=>getComputedStyle(document.querySelector('#btn-continue')).display==='none'));
await shot('menu');
await page.click('[data-action=play]'); await page.waitForTimeout(300);
ok('tutorial state', await page.evaluate(()=>window.__game.state)==='TUTORIAL');
// pause by Escape + visibility
await page.keyboard.press('Escape'); await page.waitForTimeout(200);
ok('Esc pauses', await page.evaluate(()=>window.__game.state)==='PAUSED');
const t0 = await page.evaluate(()=>window.__game.world.time); await page.waitForTimeout(700);
ok('world frozen on pause', (await page.evaluate(()=>window.__game.world.time))===t0);
await page.keyboard.press('Escape'); await page.waitForTimeout(200);
ok('Esc resumes', await page.evaluate(()=>window.__game.state)==='TUTORIAL');
await page.evaluate(()=>{ Object.defineProperty(document,'visibilityState',{value:'hidden',configurable:true}); document.dispatchEvent(new Event('visibilitychange')); });
ok('hidden tab auto-pauses', await page.evaluate(()=>window.__game.state)==='PAUSED');
await page.evaluate(()=>{ Object.defineProperty(document,'visibilityState',{value:'visible',configurable:true}); document.dispatchEvent(new Event('visibilitychange')); });
ok('still paused after return', await page.evaluate(()=>window.__game.state)==='PAUSED');
await page.click('[data-action=resume]');
// tutorial run-through (real input): move, then fast-forward
await page.keyboard.down('KeyW'); await page.waitForTimeout(1800); await page.keyboard.up('KeyW');
ok('tutorial step 1 reached', (await page.evaluate(()=>window.__game.tutStep))>=1, 'step='+await page.evaluate(()=>window.__game.tutStep));
await page.evaluate(()=>{ const g=window.__game; for(let i=0;i<60*20 && g.tutStep<3;i++) g.update(1/60); });
ok('tutorial reaches final step by itself', (await page.evaluate(()=>window.__game.tutStep))===3);
await page.evaluate(()=>{ const g=window.__game; for(let i=0;i<60*3 && g.state==='TUTORIAL';i++) g.update(1/60); });
ok('tutorial -> level 1', await page.evaluate(()=>window.__game.state==='PLAYING' && window.__game.world.levelNumber===1 && window.__game.save.tutorialSeen===true));
ok('natural debug campaign automatically records manual strategy and seed', await page.evaluate(()=>window.__game.playtest.options.strategy==='manual'&&Number.isInteger(window.__game.playtest.options.seed)));
// defeat & retry: stand still until death
await page.evaluate(()=>{ const g=window.__game; g.world.player.hp=1; for(let i=0;i<60*300 && g.state!=='DEFEAT';i++) g.update(1/60); });
ok('defeat state reached', await page.evaluate(()=>window.__game.state)==='DEFEAT');
ok('defeat screen visible', await page.evaluate(()=>document.querySelector('#defeat').classList.contains('show')));
await page.click('[data-action=retry]'); await page.waitForTimeout(200);
const r = await page.evaluate(()=>{const g=window.__game; return {s:g.state, hp:g.world.player.hp, max:g.world.player.maxHp, ph:g.world.phase, en:g.world.enemies.length, retries:g.save.stats.retries, up:JSON.stringify(g.save.upgrades), lvl:g.world.levelNumber}});
ok('retry restarts level 1 with full hp & clean enemies', r.s==='PLAYING' && r.hp===r.max && r.ph==='intro' && r.en===0 && r.lvl===1, JSON.stringify(r));
ok('retry counted', r.retries===1);
// full playthrough with god mode
await page.evaluate(()=>window.__game.debugAction('god'));
let upgradesChecked = false;
for (let L=1; L<=10; L++) {
  await page.evaluate((src)=>{ const drive=(0,eval)(src); const g=window.__game; for(let i=0;i<60*600;i++){ drive(g); g.update(1/60); if(g.world && g.world.hold) break; if(g.transitioning) break; if(g.state==='VICTORY') break; } g.input.reset(); }, driveSrc);
  if (await page.evaluate(()=>window.__game.world && window.__game.world.hold)) {
    if (L===1) { ok('first boss tip shown', await page.evaluate(()=>document.querySelector('#bosstip').classList.contains('show'))); }
    await page.click('[data-action=bosstip-ok]');
    await page.evaluate((src)=>{ const drive=(0,eval)(src); const g=window.__game; for(let i=0;i<60*600;i++){ drive(g); g.update(1/60); if(g.transitioning) break; } g.input.reset(); }, driveSrc);
  }
  await page.waitForTimeout(80);
  const st = await page.evaluate(()=>{const g=window.__game; return {state:g.state, level:g.save.level, points:g.save.points, screen:g.save.screen, kills:g.save.stats.kills, completed:g.save.completed}});
  if (L<10) {
    ok(`level ${L} cleared -> upgrades with 2 points`, st.state==='UPGRADES' && st.points===2 && st.level===L+1 && st.screen==='upgrades', JSON.stringify(st));
    if (L===3) { // reload on the upgrades screen: points must not be duplicated
      await page.reload(); await page.waitForTimeout(400);
      ok('after reload: continue visible', await page.evaluate(()=>getComputedStyle(document.querySelector('#btn-continue')).display!=='none'));
      await page.click('[data-action=continue]'); await page.waitForTimeout(200);
      const s2 = await page.evaluate(()=>{const g=window.__game; return {state:g.state, points:g.save.points, level:g.save.level, left:g.upModel().left}});
      ok('reload keeps upgrade screen with exactly 2 points (no double award)', s2.state==='UPGRADES' && s2.points===2 && s2.left===2, JSON.stringify(s2));
      await page.evaluate(()=>window.__game.debugAction('god'));
    }
    ok(`level ${L}: confirm disabled before spending`, await page.evaluate(()=>document.querySelector('#up-confirm').disabled));
    // spend 2 points: pick the first enabled '+' twice (rotating start)
    const order = ['speed','health','power'];
    for (let k=0;k<2;k++){ for (let j=0;j<3;j++){ const id = order[(L+k+j)%3]; const dis = await page.evaluate((id)=>document.querySelector(`[data-action=up-add][data-stat=${id}]`).disabled, id); if(!dis){ await page.click(`[data-action=up-add][data-stat=${id}]`); break; } } }
    if (L===5) { // try to cheat: third point must be impossible, and reset should work
      ok('no extra points possible', await page.evaluate(()=>[...document.querySelectorAll('[data-action=up-add]')].every(b=>b.disabled)));
      await page.click('[data-action=up-reset]');
      ok('reset returns draft points', await page.evaluate(()=>window.__game.upModel().left===2));
      await page.click('[data-action=up-add][data-stat=power]'); await page.click('[data-action=up-add][data-stat=speed]');
    }
    ok(`level ${L}: confirm enabled after spending`, !(await page.evaluate(()=>document.querySelector('#up-confirm').disabled)));
    const before = await page.evaluate(()=>JSON.stringify(window.__game.save.upgrades));
    await page.click('[data-action=up-confirm]'); await page.waitForTimeout(150);
    const after = await page.evaluate(()=>{const g=window.__game; return {state:g.state, up:g.save.upgrades, pts:g.save.points, hp:g.world.player.hp, max:g.world.player.maxHp, lvl:g.world.levelNumber, screen:g.save.screen}});
    const sum = after.up.speed+after.up.health+after.up.power;
    ok(`level ${L}: upgrades applied (sum=${sum}), next level ${L+1} starts with full hp`, sum===2*L && after.state==='PLAYING' && after.hp===after.max && after.lvl===L+1 && after.pts===0, JSON.stringify(after));
    if (L===9) {
      const f = await page.evaluate(()=>{const g=window.__game; const p=g.world.player; return {speed:p.speed,hp:p.maxHp,dmg:p.damage,range:p.range,up:g.save.upgrades}});
      ok('level 10 starts fully upgraded (252 / 190 / 36 / 430)', f.speed===252 && f.hp===190 && f.dmg===36 && f.range===430 && f.up.speed===6 && f.up.health===6 && f.up.power===6, JSON.stringify(f));
    }
  } else {
    ok('level 10 cleared -> VICTORY', st.state==='VICTORY' && st.completed===true, JSON.stringify(st));
  }
}
await page.waitForTimeout(300);
ok('victory screen visible', await page.evaluate(()=>document.querySelector('#victory').classList.contains('show')));
log('victory stats text:', await page.evaluate(()=>document.querySelector('#victory-stats').innerText.replace(/\n/g,' | ')));
await shot('victory');
const saved = await page.evaluate(()=>sessionStorage.getItem('snezhki-vs-morozy.save.debug'));
log('save:', saved);
await page.reload(); await page.waitForTimeout(400);
ok('after finishing: no continue button, badge shown', await page.evaluate(()=>getComputedStyle(document.querySelector('#btn-continue')).display==='none' && getComputedStyle(document.querySelector('#badge-done')).display!=='none'));
// corrupted save
await page.evaluate(()=>sessionStorage.setItem('snezhki-vs-morozy.save.debug','{broken json'));
await page.reload(); await page.waitForTimeout(400);
ok('corrupted save handled', await page.evaluate(()=>window.__game.state==='MENU' && window.__game.save.level===1));
await page.evaluate(()=>sessionStorage.setItem('snezhki-vs-morozy.save.debug', JSON.stringify({version:1, level:99, upgrades:{speed:50,health:-3,power:'x'}, points:77, screen:'upgrades', stats:{kills:'abc'}})));
await page.reload(); await page.waitForTimeout(400);
log('sanitized save:', await page.evaluate(()=>JSON.stringify({l:window.__game.save.level,u:window.__game.save.upgrades,p:window.__game.save.points,s:window.__game.save.screen})));
// new game confirm
await page.evaluate(()=>{ const g=window.__game; g.save.started=true; g.save.level=4; g.save.upgrades={speed:2,health:2,power:2}; g.persist(); g.goMenu(); });
await page.click('[data-action=play]');
ok('confirm shown for unfinished game', await page.evaluate(()=>document.querySelector('#confirm').classList.contains('show')));
await page.click('[data-action=confirm-cancel]');
ok('cancel keeps progress', await page.evaluate(()=>window.__game.save.level===4));
await page.click('[data-action=play]'); await page.click('[data-action=confirm-new]'); await page.waitForTimeout(200);
ok('new game resets progress', await page.evaluate(()=>window.__game.save.level===1 && window.__game.save.upgrades.speed===0));
// resize keeps progress
const before = await page.evaluate(()=>({lvl:window.__game.world && window.__game.world.levelNumber, t:window.__game.world && window.__game.world.time}));
await page.setViewportSize({width:420,height:800}); await page.waitForTimeout(300);
await page.setViewportSize({width:900,height:420}); await page.waitForTimeout(300);
const after = await page.evaluate(()=>({lvl:window.__game.world && window.__game.world.levelNumber, t:window.__game.world && window.__game.world.time, st:window.__game.state}));
ok('resize does not reset game', after.lvl===before.lvl && after.t>=before.t, JSON.stringify([before,after]));
await shot('landscape');
await auditBrowser(browser, url, artifacts, ok, errors);
await auditCharacterArt(browser, url, artifacts, ok, errors);
log('ERRORS:\n'+errors.join('\n'));
ok('no unexpected browser errors', errors.length===0, errors.join('\n'));
console.log(`Browser assertions: ${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
} catch (error) { console.error(error); process.exitCode = 1; } finally {
  try { await browser?.close(); } finally { await new Promise(resolve => server.close(resolve)); }
}
