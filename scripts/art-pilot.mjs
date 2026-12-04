// Reproducible production screenshots/recordings for ART-01C. No gameplay changes.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, rename, readdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import assert from 'node:assert/strict';

const out = path.resolve('artifacts/art-01c');
await mkdir(path.join(out, 'screenshots'), {recursive:true});
await mkdir(path.join(out, 'recordings'), {recursive:true});
const html = await readFile('dist/index.html');
const server = createServer((req, res) => { res.setHeader('content-type','text/html'); res.end(html); });
await new Promise((resolve, reject) => { server.once('error',reject); server.listen(0,'127.0.0.1',resolve); });
const url = `http://127.0.0.1:${server.address().port}/?debug=1`;
const browser = await chromium.launch();
const report = { build:{before:377466, after:html.length, gzip:gzipSync(html).length}, scenes:[], performance:[], errors:[] };

async function profileRaf(page) {
  return page.evaluate(async () => {
    const g=window.__game; cancelAnimationFrame(g.raf);
    g.startPlaytest({level:10,seed:42,mode:'boss'}); g.world.invincible=true;
    for(let i=0;i<900;i++) g.update(1/60);
    g.ui.clearBanner(); g.world.shake=0;
    const result={scene:'L10 phase 1 after 900 fixed steps',warmup:20,samples:80,renderOnly:true};
    for(const mode of ['procedural','sprites']) {
      g.renderer.art.setMode(mode); let prev=0; const frames=[],cpu=[];
      for(let i=0;i<100;i++) {
        const now=await new Promise(resolve=>requestAnimationFrame(resolve));
        const start=performance.now(); g.draw(); const dt=performance.now()-start;
        if(i>=20){frames.push(now-prev);cpu.push(dt);} prev=now;
      }
      frames.sort((a,b)=>a-b); cpu.sort((a,b)=>a-b);
      result[mode]={intervalP50:frames[40],intervalP95:frames[76],fps:1000/(frames.reduce((a,b)=>a+b)/80),drawP50:cpu[40],drawP95:cpu[76]};
    }
    return result;
  });
}

async function prepare(page, scene) {
  return page.evaluate(scene => {
    const g = window.__game;
    cancelAnimationFrame(g.raf); g.renderer.art.setMode('sprites');
    g.clock = 2;
    const step = () => { g.clock += 1/60; g.update(1/60); };
    if (scene === 'menu') g.goMenu();
    else if (scene === 'party') { g.debugAction('victory'); for(let i=0;i<90;i++) step(); }
    else if (scene === 'level1' || scene === 'defeat') {
      g.startPlaytest({level:1,seed:42}); g.world.invincible = scene !== 'defeat';
      if(scene === 'defeat') g.world.player.hp = 1;
      for(let i=0;i<(scene === 'defeat' ? 3600 : 300);i++) {
        if (scene === 'level1') { g.input.dirs.left = i<75 ? 1:0; g.input.dirs.right=i>=75&&i<150?1:0; }
        step(); if (g.state === 'DEFEAT') break;
      }
      if(scene === 'defeat' && g.state !== 'DEFEAT') throw new Error('defeat scene not reached');
      g.input.reset();
    } else {
      const first = scene === 'boss1';
      const phase = ['jump','wall','phase3'].includes(scene) ? 2 : ['spiral','armor','armor-break','dash','phase2'].includes(scene) ? 1 : 0;
      g.startPlaytest({level:first?1:10, seed:42, mode:'boss'}); g.world.invincible = true;
      let found = false;
      for(let i=0;i<60*180;i++) {
        const b = g.world.boss;
        if(b && b.mode !== 'phase' && !b.entering) {
          if(b.phaseIdx < phase) b.hp = b.nextThr;
          else b.hp = b.maxHp * b.phases[b.phaseIdx].at;
        }
        step();
        const e = g.world.boss, a = e?.ab;
        if (!e || e.entering) continue;
        found = (scene === 'boss1' || scene === 'final') ? e.mode === 'fill' :
          scene === 'phase2' || scene === 'phase3' ? e.mode === 'phase' && e.phaseIdx === phase && e.phaseT > 0.3 :
          scene === 'spiral' ? a?.id === 'spiral' && a.stage === 'exec' && a.t > 0.3 :
          scene === 'armor' ? !!e.armor && a?.id === 'spiral' && a.t > 0.3 :
          scene === 'armor-break' ? e.armorBreakT > 0 && e.armorBreakT < 0.5 && !e.armor :
          scene === 'dash' ? a?.id === 'dash' && a.stage === 'exec' && a.sub === 'run' :
          scene === 'jump' ? e.airborne && e.z > 130 && e.z < 300 :
          scene === 'wall' ? a?.id === 'wall' && a.stage === 'prep' && a.t > 0.5 : false;
        if(found) break;
      }
      if(!found) throw new Error(`scene not reached: ${scene}`);
    }
    g.ui.clearBanner(); g.layout(); if(g.world) g.world.shake = 0;
    for (const animation of document.getAnimations()) { try { animation.finish(); } catch {} }
    g.renderer.lastT = g.clock; g.draw();
    const w=g.world, b=w?.boss;
    return {scene,seed:scene==='menu'||scene==='party'?null:42,state:g.state,time:w?.time??null,phase:b?b.phaseIdx+1:null,ability:b?.ab?.id??null,stage:b?.ab?.stage??null,armor:b?.armor??false,z:b?.z??0,scale:g.renderer.scale,boost:g.renderer.boost,
      neutralCombatCSS:scene==='menu'||scene==='party'?null:{player:68*1.25*g.renderer.boost*g.renderer.scale,red:96*g.renderer.boost*g.renderer.scale,boss:96*2.2*(1+(g.renderer.boost-1)*0.35)*g.renderer.scale}};
  }, scene);
}

try {
  const compositor = await browser.newPage({viewport:{width:1280,height:760},deviceScaleFactor:1});
  for (const [width,height] of [[1920,1080],[1280,720],[390,844],[360,640],[844,390]]) {
    const mobile = width === 390 || width === 360 || width === 844;
    const ctx = await browser.newContext({viewport:{width,height},deviceScaleFactor:mobile?3:1,isMobile:mobile,hasTouch:mobile});
    try {
      const page = await ctx.newPage();
      page.on('pageerror', e => report.errors.push(e.message));
      page.on('console', m => { if(m.type()==='error') report.errors.push(m.text()); });
      await page.goto(url); await page.waitForFunction(()=>window.__game?.renderer.art.status==='ready');
      await page.addStyleTag({content:'.sv-debug { visibility:hidden !important; }'});
      const scenes = ['menu','level1','final'];
      if(width === 1280 || width === 390) scenes.push('boss1','spiral','armor','armor-break','dash','jump','phase2','phase3','wall','defeat','party');
      for(const scene of scenes) {
        const metadata = await prepare(page,scene);
        const before = await page.evaluate(()=>JSON.stringify({p:window.__game.world?.player,e:window.__game.world?.enemies,c:window.__game.world?.candies,t:window.__game.world?.time}));
        const shots = [];
        for(const mode of ['procedural','sprites']) {
          await page.evaluate(mode=>{const g=window.__game;g.debugAction('art',0,{art:mode});g.renderer.lastT=g.clock;g.draw();},mode);
          shots.push(await page.screenshot({scale:'css'}));
        }
        assert.equal(await page.evaluate(()=>JSON.stringify({p:window.__game.world?.player,e:window.__game.world?.enemies,c:window.__game.world?.candies,t:window.__game.world?.time})),before);
        const file = `${scene}-${width}x${height}.png`;
        const css = `body{margin:0;background:#142742;color:white;font:16px Arial}.pair{display:flex;gap:8px}figure{margin:0}figcaption{height:30px;display:grid;place-items:center}img{display:block;width:${width}px;height:${height}px}`;
        await compositor.setViewportSize({width:width*2+8,height:height+30});
        await compositor.setContent(`<style>${css}</style><div class="pair">${shots.map((s,i)=>`<figure><figcaption>${i?'ART-01C':'Procedural'} · ${scene} · ${width}×${height}</figcaption><img src="data:image/png;base64,${s.toString('base64')}"></figure>`).join('')}</div>`);
        await compositor.locator('img').evaluateAll(async images=>{await Promise.all(images.map(img=>img.decode()));});
        await compositor.screenshot({path:path.join(out,'screenshots',file)});
        report.scenes.push({...metadata,width,height,dpr:mobile?3:1,file:`screenshots/${file}`,identicalWorld:true});
        console.log(`Captured ${scene} ${width}x${height}`);
      }
      await prepare(page,'spiral');
      const perf = await page.evaluate(()=>{
        const g=window.__game, modes={};
        for(const mode of ['procedural','sprites']) {
          g.renderer.art.setMode(mode);
          for(let i=0;i<30;i++) g.draw();
          const values=[];
          for(let i=0;i<180;i++){const start=performance.now();g.draw();values.push(performance.now()-start);}
          values.sort((a,b)=>a-b);
          modes[mode]={mean:values.reduce((a,b)=>a+b)/values.length,p50:values[90],p95:values[171]};
        }
        return modes;
      });
      report.performance.push({width,height,dpr:mobile?3:1,scene:'spiral',...perf,rafProfile:await profileRaf(page)});
    } finally { await ctx.close(); }
  }
  await compositor.close();

  for(const kind of ['movement','boss']) {
    const ctx = await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:2,
      recordVideo:{dir:path.join(out,'recordings'),size:{width:844,height:390}}});
    let video;
    try {
      const page = await ctx.newPage(); video=page.video();
      page.on('pageerror',e=>report.errors.push(e.message));
      await page.goto(url);await page.waitForFunction(()=>window.__game?.renderer.art.status==='ready');
      await page.addStyleTag({content:'.sv-debug {visibility:hidden !important}'});
      await prepare(page,kind==='movement'?'level1':'spiral');
      await page.evaluate(()=>{const g=window.__game;g.renderer.art.setMode('sprites');g.lastTs=0;g.raf=requestAnimationFrame(g.frame);});
      if(kind==='movement') {
        const cdp=await ctx.newCDPSession(page);
        for(const x of [140,40,140,40]) {
          await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:80,y:290}]});
          await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:280}]});
          await page.waitForTimeout(1000); // intentional real-time video observation
          await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        }
        await page.waitForTimeout(1500);
      } else {
        await page.waitForTimeout(3500);
        await prepare(page,'dash');await page.evaluate(()=>{const g=window.__game;g.lastTs=0;g.raf=requestAnimationFrame(g.frame);});
        await page.waitForTimeout(2000);
        await prepare(page,'jump');await page.evaluate(()=>{const g=window.__game;g.lastTs=0;g.raf=requestAnimationFrame(g.frame);});
        await page.waitForTimeout(2000);
      }
    } finally { await ctx.close(); }
    await rename(await video.path(),path.join(out,'recordings',`${kind}.webm`));
  }
  assert.deepEqual(report.errors,[]);
  assert.deepEqual(await readdir('dist'),['index.html']);
  assert.equal((html.toString().match(/data:image\/png;base64,/g)||[]).length,3);
  await writeFile(path.join(out,'measurements.json'),JSON.stringify(report,null,2)+'\n');
  const options = report.scenes.map(s=>`<option value="${s.file}">${s.scene} · ${s.width}×${s.height}</option>`).join('');
  await writeFile(path.join(out,'index.html'),`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ART-01C — сравнение</title><style>body{margin:20px;background:#10243a;color:#e9f6ff;font:16px system-ui}a{color:#86d9ff}select{font:inherit;padding:8px;max-width:100%}img{display:block;max-width:100%;height:auto;margin:16px 0;background:#20354b}video{display:block;max-width:100%;margin:16px 0}p{max-width:900px}button{font:inherit;margin-left:12px;padding:8px}</style><h1>ART-01C — пилот</h1><p>Слева процедурная графика, справа утверждённые спрайты. Мир, время и seed в каждой паре одинаковы; камера без тряски. Это диагностические сценарии DBG с бессмертием, не живой тест баланса. На телефонах — эмуляция Chromium с DPR 3; PNG сохранены в CSS-размере.</p><label>Сцена <select id="scene">${options}</select></label><button id="size">Натуральный размер</button><a id="open" href="${report.scenes[0].file}" target="_blank">Открыть PNG</a><img id="view" src="${report.scenes[0].file}" alt="Сравнение одной сцены до и после"><p>Запись движения с настоящими событиями CDP touch; запись босса содержит три отдельных фрагмента — спираль/броня, рывок и прыжок.</p><video controls preload="metadata" src="recordings/movement.webm"></video><video controls preload="metadata" src="recordings/boss.webm"></video><p><a href="README.md">Отчёт</a> · <a href="measurements.json">Измерения</a></p><script>const scene=document.querySelector('#scene'),view=document.querySelector('#view');scene.onchange=()=>{view.src=scene.value;document.querySelector('#open').href=scene.value};document.querySelector('#size').onclick=()=>{view.style.maxWidth=view.style.maxWidth==='none'?'100%':'none'}</script></html>`);
  console.log(`ART-01C: ${report.scenes.length} pairs, 2 recordings, no browser errors; ${html.length} bytes HTML.`);
} finally {
  try { await browser.close(); } finally { await new Promise(resolve=>server.close(resolve)); }
}
