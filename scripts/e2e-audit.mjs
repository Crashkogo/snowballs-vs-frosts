import path from 'node:path';

export async function auditBrowser(browser, url, artifacts, ok, errors) {
  for (const [width,height] of [[1920,1080],[1280,720],[390,844],[844,390],[360,640]]) {
    const mobile = width === 390 || width === 844 || width === 360;
    const ctx = await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?3:1});
    try {
      const page = await ctx.newPage();
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => { if (m.type()==='error') errors.push(m.text()); });
      await page.goto(url); await page.waitForFunction(()=>window.__game);
      ok(`${width}x${height}: menu fits viewport`, await page.locator('[data-action=play]').evaluate(el=>{
        const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;
      }));
      await page.click('[data-action=play]');
      await page.click('[data-action=tutorial-skip]');
      await page.evaluate(()=>{window.__game.world.invincible=true;});
      const x = await page.evaluate(()=>window.__game.world.player.x);
      if (mobile) {
        const cdp=await ctx.newCDPSession(page);
        const y=Math.round(height*0.7);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:60,y}]});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:130,y}]});
        await page.waitForTimeout(300);
        ok(`${width}x${height}: trusted touch moves player`, await page.evaluate(x=>window.__game.world.player.x>x+15,x));
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        ok(`${width}x${height}: release stops joystick`, await page.evaluate(()=>!window.__game.input.joy.active&&window.__game.input.vector.x===0));
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:60,y}]});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
        ok(`${width}x${height}: touch cancel resets input`,await page.evaluate(()=>!window.__game.input.joy.active));
      } else {
        await page.keyboard.down('KeyD');await page.waitForTimeout(300);await page.keyboard.up('KeyD');
        ok(`${width}x${height}: keyboard moves player`,await page.evaluate(x=>window.__game.world.player.x>x+15,x));
        await page.keyboard.down('KeyW'); await page.keyboard.down('ArrowUp'); await page.keyboard.up('KeyW');
        ok('holding ArrowUp after releasing W keeps moving',await page.evaluate(()=>window.__game.input.vector.y===-1));
        await page.keyboard.up('ArrowUp');
      }
      await page.evaluate(()=>{const g=window.__game;for(let i=0;i<180;i++)g.update(1/60);g.ui.clearBanner();g.draw();});
      await page.screenshot({path:path.join(artifacts,`game-${width}x${height}.png`)});
      await page.keyboard.press('Escape');
      ok(`${width}x${height}: pause disables input and suspends audio`,await page.evaluate(()=>window.__game.state==='PAUSED'&&!window.__game.input.enabled&&window.__game.audio.paused));
      await page.keyboard.down('KeyD'); await page.keyboard.press('Escape'); await page.keyboard.up('KeyD');
      ok(`${width}x${height}: resume clears held inputs`,await page.evaluate(()=>window.__game.input.vector.x===0));
      ok(`${width}x${height}: canvas DPR and scale valid`,await page.evaluate(()=>{
        const g=window.__game;return g.ui.canvas.width===Math.round(innerWidth*Math.min(devicePixelRatio,3))&&g.renderer.scale>0;
      }));
      if (mobile) {
        const warning=await page.evaluate(width=>{
          const g=window.__game;g.startPlaytest({level:10,seed:42,mode:'boss'});g.god=true;g.world.invincible=true;
          for(let i=0;i<60*90;i++){
            const b=g.world.boss;
            if(width===844&&b&&b.phaseIdx<2&&b.mode!=='phase')b.hp=b.nextThr;
            g.update(1/60);
            if(b?.ab?.id==='wall'&&b.ab.stage==='prep'&&(width!==844||b.phaseIdx===2)){g.ui.clearBanner();g.draw();cancelAnimationFrame(g.raf);return true;}
          }
          return false;
        },width);
        ok(`${width}x${height}: final boss wall preview renders`,warning);
        await page.waitForTimeout(350); // дать DOM-шкале закончить CSS-появление
        await page.screenshot({path:path.join(artifacts,`game01-final-${width}x${height}.png`)});
      }
    } finally { await ctx.close(); }
  }
  const ctx=await browser.newContext({viewport:{width:1280,height:720}});
  try {
    const page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.goto(url);await page.waitForFunction(()=>window.__game);
    const seen=new Set();
    for(let n=1;n<=10;n++) {
      const found=await page.evaluate(n=>{
        const g=window.__game;g.debugAction('level',n);g.god=true;g.world.invincible=true;g.save.bossTipSeen=true;g.debugAction('boss');
        const found=[];
        for(let i=0;i<60*90;i++){
          g.update(1/60);const b=g.world.boss;
          if(b){ b.hp=b.maxHp; if(b.ab&&b.ab.stage==='prep'&&!found.includes(b.ab.kind))found.push(b.ab.kind); }
        }
        return {found,throws:g.world.stats.throws,uses:g.world.stats.uses};
      },n);
      for(const kind of Object.keys(found.uses))seen.add(kind);
      ok(`boss ${n}: abilities execute without deadlock`,Object.keys(found.uses).length>0);
      if(n===8) {
        await page.evaluate(()=>{
          const g=window.__game;
          for(let i=0;i<60*40;i++){g.update(1/60);if(g.world.boss?.ab?.stage==='prep')break;}
          g.draw();
        });
        await page.screenshot({path:path.join(artifacts,'boss-warning.png')});
      }
    }
    ok('all seven ability kinds executed', ['ring','wall','spiral','avalanche','snowfall','dash','jump'].every(k=>seen.has(k)),[...seen].join(','));
    ok('boss reward is idempotent and restart after reward opens upgrades',await page.evaluate(()=>{
      const g=window.__game;g.debugAction('level',1);g.onBossDown(g.world);
      const stats=JSON.stringify(g.save.stats);g.onBossDown(g.world);
      const once=JSON.stringify(g.save.stats)===stats&&g.save.points===2;
      g.pause();g.onAction('restart-level');return once&&g.state==='UPGRADES'&&g.save.level===2;
    }));
    await page.evaluate(()=>{
      sessionStorage.setItem('snezhki-vs-morozy.save.debug',JSON.stringify({version:1,level:10,upgrades:{speed:0,health:0,power:0},completed:true}));
    });
    await page.reload();await page.waitForFunction(()=>window.__game);
    await page.click('[data-action=continue]');
    ok('corrupt final save recovers to 18 selectable points',await page.evaluate(()=>window.__game.state==='UPGRADES'&&window.__game.save.points===18));
    await page.screenshot({path:path.join(artifacts,'upgrades.png')});
    const repaired=await page.evaluate(()=>{
      const g=window.__game;for(const id of ['speed','health','power'])for(let i=0;i<6;i++)g.upAdd(id);
      g.upConfirm();const w=g.world;g.upConfirm();return g.world===w&&g.upgradeCount===18&&g.world.levelNumber===10&&g.save.points===0;
    });
    ok('recovery confirms full upgrades; double confirm does not restart',repaired);
    const lifecycle=await page.evaluate(()=>{
      const old=window.__game, Game=old.constructor,root=old.ui.root;
      old.destroy();const g=new Game(root);g.start();const raf=g.raf;g.start();
      return !old.running&&old.raf===0&&old.ac.signal.aborted&&old.audio.ctx===null&&g.raf===raf&&root.querySelectorAll('canvas.sv-canvas').length===1;
    });
    ok('destroy/remount cleans resources; start is idempotent',lifecycle);
    const sentinel=await page.evaluate(()=>{
      const save=JSON.stringify({version:1,level:4,upgrades:{speed:2,health:2,power:2},started:true});
      localStorage.setItem('snezhki-vs-morozy.save',save);return save;
    });
    await page.click('[data-dbg=toggle]');
    await page.selectOption('#dbg-level','10');await page.selectOption('#dbg-mode','boss');
    await page.selectOption('#dbg-strategy','health');await page.selectOption('#dbg-hp','0.25');
    await page.fill('#dbg-seed','123');await page.click('[data-dbg=level]');
    ok('debug UI launches boss with correct upgrades, HP, seed',await page.evaluate(()=>{
      const g=window.__game;return g.world.levelNumber===10&&g.upgradeCount===18&&g.world.player.hp===48&&g.playtest.options.seed===123&&g.world.noEntryHeal===true;
    }));
    const reproducible=await page.evaluate(()=>{
      const g=window.__game;cancelAnimationFrame(g.raf);
      function sample(){for(let i=0;i<180;i++)g.update(1/60);return JSON.stringify({p:g.world.player,b:g.world.boss,c:g.world.candies,s:g.world.stats});}
      g.debugAction('scenario-retry');const a=sample();g.debugAction('scenario-retry');return a===sample();
    });
    ok('browser seeded restart repeats world at same timestep/input',reproducible);
    await page.click('[data-dbg=report]');
    ok('report available as selectable JSON',await page.locator('#dbg-report').evaluate(el=>{
      const report=JSON.parse(el.value);return !el.hidden&&report.scenario.seed===123&&report.scenario.mode==='boss'&&report.result==='running';
    }));
    await page.evaluate(()=>{window.__game.debugAction('wipe');});
    ok('debug start/retry/wipe preserve real localStorage byte for byte',await page.evaluate(value=>localStorage.getItem('snezhki-vs-morozy.save')===value,sentinel));
    const normal=await ctx.newPage();await normal.goto(url.replace('?debug=1',''));
    await normal.waitForSelector('#btn-continue');
    ok('ordinary session restores real level and hides debug',await normal.evaluate(()=>!window.__game&&document.querySelector('#btn-continue').textContent.includes('4')&&document.querySelector('.sv-debug').hidden));
    await normal.close();
  } finally { await ctx.close(); }
}
