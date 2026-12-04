import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultSave, sanitizeSave, loadSave, writeSave } from '../src/game/save.js';
import { autoUpgradesForLevel, totalUpgrades } from '../src/game/upgrades.js';
import { Input } from '../src/game/input.js';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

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
