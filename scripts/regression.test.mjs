import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultSave, sanitizeSave, loadSave, writeSave } from '../src/game/save.js';
import { autoUpgradesForLevel, totalUpgrades } from '../src/game/upgrades.js';
import { Input } from '../src/game/input.js';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Playtest, scenarioOptions, scenarioUpgrades, withRandom } from '../src/game/playtest.js';
import { World } from '../src/game/sim/world.js';
import { computePlayerStats } from '../src/game/upgrades.js';
import { hurtPlayer } from '../src/game/sim/combat.js';

for (let level = 1; level <= 10; level++) {
  test(`valid v1 level ${level} is preserved`, () => {
    const s = { ...defaultSave(), level, upgrades: autoUpgradesForLevel(level), started: true };
    assert.deepEqual(sanitizeSave(s), s);
  });
  if (level > 1) test(`valid pending points level ${level} are preserved`, () => {
    const s = { ...defaultSave(), level, upgrades: autoUpgradesForLevel(level - 1), points: 2, screen: 'upgrades', started: true };
    assert.deepEqual(sanitizeSave(s), s);
  });
}
test('repair returns missing earned points to player; no arbitrary upgrades', () => {
  const s = sanitizeSave({ ...defaultSave(), level: 10, completed: true });
  assert.equal(s.points, 18); assert.equal(s.screen, 'upgrades'); assert.equal(s.completed, false);
  assert.equal(totalUpgrades(s.upgrades), 0);
  assert.deepEqual(sanitizeSave(s), s);
});
test('excess upgrades at level 1 removed', () => {
  const s = sanitizeSave({ ...defaultSave(), upgrades: { speed: 6, health: 6, power: 6 }, points: 2 });
  assert.equal(totalUpgrades(s.upgrades) + s.points, 0);
});
test('completed run preserved', () => {
  const s = { ...defaultSave(), level: 10, upgrades: autoUpgradesForLevel(10), started: true, completed: true };
  assert.deepEqual(sanitizeSave(s), s);
});
test('corrupt save invariant matrix and idempotence', () => {
  for (const level of [-2, 1, 2, 6, 10, 99, 'bad']) for (const value of [-1, 0, 3, 6, 99, 'bad']) {
    const s = sanitizeSave({ version: 1, level, upgrades: { speed: value, health: value, power: value }, points: 99, completed: true });
    assert.equal(totalUpgrades(s.upgrades) + s.points, (s.level - 1) * 2);
    assert.equal(s.screen === 'level', s.points === 0);
    assert.deepEqual(sanitizeSave(s), s);
  }
  for (const raw of [null, [], {}, { version: 99 }]) assert.equal(sanitizeSave(raw), null);
});
test('storage unavailable / invalid JSON never crashes', () => {
  const previous = globalThis.window;
  try {
    globalThis.window = { localStorage: { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('quota'); } } };
    assert.deepEqual(loadSave(), defaultSave()); assert.equal(writeSave(defaultSave()), false);
    window.localStorage.getItem = () => '{bad'; assert.deepEqual(loadSave(), defaultSave());
  } finally { globalThis.window = previous; }
});
test('keyboard aliases, diagonal and disabled input', () => {
  const input = Object.create(Input.prototype);
  Object.assign(input, { dirs: { left:0, right:0, up:0, down:0 }, keys: new Set(), enabled: true, joy: { active:false }, cb: { onAnyInput() {} } });
  const down = code => input.onKeyDown({ code, preventDefault() {} });
  down('KeyW'); down('ArrowUp'); input.onKeyUp({code:'KeyW'});
  assert.equal(input.vector.y, -1);
  down('KeyD'); assert.ok(Math.abs(Math.hypot(input.vector.x,input.vector.y)-1)<1e-10);
  input.reset(); input.enabled=false; down('KeyW'); assert.deepEqual(input.vector,{x:0,y:0});
});
test('seed reproduces reports independently of jobs; invalid CLI fails', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'snowballs-'));
  try {
    const run = (jobs, seed, file) => spawnSync(process.execPath, ['scripts/simulate.mjs','--runs=2','--levels=1,2','--bots=casual',`--seed=${seed}`,`--jobs=${jobs}`,`--out=${file}`], {encoding:'utf8'});
    const a=path.join(dir,'a.json'), b=path.join(dir,'b.json'), c=path.join(dir,'c.json');
    for (const result of [run(1,42,a), run(2,42,b), run(1,43,c)]) assert.equal(result.status,0,result.stderr);
    assert.equal(readFileSync(a,'utf8'),readFileSync(b,'utf8'));
    assert.notEqual(readFileSync(a,'utf8'),readFileSync(c,'utf8'));
    const invalid=spawnSync(process.execPath,['scripts/simulate.mjs','--jobs=0'],{encoding:'utf8'});
    assert.notEqual(invalid.status,0);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

test('debug save never reads or writes real progress', () => {
  const previous = globalThis.window;
  const real = new Map(), debug = new Map();
  const storage = map => ({getItem:key=>map.get(key),setItem:(key,value)=>map.set(key,value)});
  try {
    globalThis.window={localStorage:storage(real),sessionStorage:storage(debug)};
    const save={...defaultSave(),level:4,upgrades:autoUpgradesForLevel(4),started:true};
    writeSave(save); const before=JSON.stringify([...real]);
    assert.deepEqual(loadSave(true),defaultSave());
    writeSave({...defaultSave(),started:true},true);
    assert.equal(loadSave(true).level,1);assert.equal(loadSave().level,4);
    assert.equal(JSON.stringify([...real]),before);
  } finally {globalThis.window=previous;}
});

test('all playtest strategies have exactly earned upgrades', () => {
  for(let level=1;level<=10;level++)for(const strategy of ['balanced','speed','health','power']){
    const up=scenarioUpgrades(strategy,level);
    assert.equal(totalUpgrades(up),(level-1)*2);
    assert.ok(Object.values(up).every(n=>n>=0&&n<=6));
  }
  for(const raw of [{seed:-1},{seed:2**32},{level:0},{strategy:'invalid'},{hp:0},{mode:'invalid'}])assert.throws(()=>scenarioOptions(raw));
});

test('scoped RNG always restores Math.random, including errors', () => {
  const original=Math.random;
  assert.throws(()=>withRandom(()=>0.25,()=>{assert.equal(Math.random(),0.25);throw Error('test');}));
  assert.equal(Math.random,original);
});

test('seeded scenario reproduces same world for same timestep/input', () => {
  function run(){
    const p=new Playtest({level:8,seed:42});
    const w=withRandom(p.random,()=>new World({levelIndex:7,stats:computePlayerStats(scenarioUpgrades('balanced',8))}));
    for(let i=0;i<600;i++){p.update(w,1/60,{x:0,y:0});w.events.length=0;}
    return JSON.stringify({player:w.player,enemies:w.enemies,candies:w.candies,stats:w.stats});
  }
  assert.equal(run(),run());
});

test('report records entry healing, defeat cause and immutable result', () => {
  const p=new Playtest({level:1,seed:42});
  const w=new World({levelIndex:0,stats:computePlayerStats(emptyUpgradesForTest())});
  w.player.hp=20;w.director.queue.length=0;w.setPhase('wave');p.update(w,1/60,{x:0,y:0});
  assert.deepEqual(w.stats.entryHealth,{before:20,after:70,max:100});
  hurtPlayer(w,100,'test-candy');
  const report=p.finish(w,scenarioUpgrades('balanced',1),'defeat');
  assert.equal(report.defeatCause,'test-candy');assert.equal(report.result,'defeat');
  w.stats.dmgBy['test-candy']=0;assert.equal(report.damageBy['test-candy'],100);
  assert.equal(p.finish(w,{},'cleared'),report);
});

function emptyUpgradesForTest(){return {speed:0,health:0,power:0};}
