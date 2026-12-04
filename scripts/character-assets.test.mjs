import test from 'node:test';
import assert from 'node:assert/strict';
import { CharacterAssets } from '../src/game/render/character-assets.js';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const specs = ['player', 'red', 'grand'].map(id => ({ id, src: id, size: 384, ax: 192, ay: 336, height: 96 }));
function fixture(options = {}) {
  const images = [], masks = [], warnings = [];
  const art = new CharacterAssets(specs, {
    createImage: () => {
      const img = { naturalWidth: 384, naturalHeight: 384, src: '', calls: 0, async decode() { this.calls++; } };
      images.push(img); return img;
    },
    createCanvas: () => {
      const mask = { width: 0, height: 0, getContext: () => ({ drawImage() {}, fillRect() {} }) };
      masks.push(mask); return mask;
    },
    warn: message => warnings.push(message), ...options,
  });
  return { art, images, masks, warnings };
}

test('pilot runtime PNGs are exact approved candidates with fixed export sizes', () => {
  for (const [id, size] of [['A01-v3',384],['A02-v1',384],['A03-v2',512]]) {
    const data = readFileSync(`src/game/assets/${id}.png`);
    const original = readFileSync(`artifacts/art-01b/candidates/${id}.png`);
    assert.equal(createHash('sha256').update(data).digest('hex'), createHash('sha256').update(original).digest('hex'));
    assert.equal(data.readUInt32BE(16), size); assert.equal(data.readUInt32BE(20), size);
    assert.equal(data[25], 6); // PNG RGBA
  }
});

test('complete pack is published atomically; load/decode is once; mode only gates drawing', async () => {
  const { art, images } = fixture();
  const ready = art.load();
  assert.equal(art.load(), ready); assert.equal(images.length, 3);
  await images[0].onload();
  assert.equal(art.get('player'), undefined); assert.equal(art.status, 'loading');
  await images[1].onload(); await images[2].onload();
  assert.equal(await ready, 'ready');
  const frame = art.get('player'); assert.equal(frame.unit, 1 / 3);
  art.setMode('procedural'); assert.equal(art.get('player'), undefined);
  art.setMode('sprites'); assert.equal(art.get('player'), frame);
  art.setMode('invalid'); assert.equal(art.mode, 'sprites');
  assert.equal(art.get('blue'), undefined);
  assert.deepEqual(images.map(img => img.calls), [1,1,1]);
  art.destroy();
});

for (const fault of ['missing', 'decode', 'dimensions', 'timeout']) {
  test(`fallback for ${fault} image releases the entire pack`, async () => {
    const { art, images, masks, warnings } = fixture({ timeout: fault === 'timeout' ? 10 : 10000 });
    const ready = art.load();
    await images[0].onload();
    if (fault === 'missing') images[1].onerror();
    if (fault === 'decode') { images[1].decode = async () => { throw new Error('corrupt'); }; await images[1].onload(); }
    if (fault === 'dimensions') { images[1].naturalWidth = 128; await images[1].onload(); }
    assert.equal(await ready, 'failed');
    assert.equal(art.get('player'), undefined); assert.equal(art.frames.size, 0);
    assert.equal(art.images.size, 0); assert.equal(art.pending.size, 0);
    assert.ok(images.every(img => img.src === '' && img.onload === null && img.onerror === null));
    assert.ok(masks.every(mask => mask.width === 0 && mask.height === 0));
    assert.equal(warnings.length, 1);
    assert.equal(await art.load(), 'failed'); // no endless retries
    art.destroy();
  });
}

test('destroy during decode ignores late completion and cancels outstanding loads', async () => {
  const { art, images, masks, warnings } = fixture();
  const ready = art.load(); let decode;
  images[0].decode = () => new Promise(resolve => { decode = resolve; });
  const decoding = images[0].onload();
  art.destroy(); art.destroy(); decode(); await decoding;
  assert.equal(await ready, 'disposed'); assert.equal(await art.load(), 'disposed');
  assert.equal(art.get('player'), undefined); assert.equal(masks.length, 0);
  assert.equal(art.pending.size, 0); assert.equal(warnings.length, 0);
});
