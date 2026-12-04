// Owned by one Renderer. No simulation, frame-loop work or global image cache.
export class CharacterAssets {
  constructor(specs, { createImage = () => new Image(), createCanvas = () => document.createElement('canvas'), warn = message => console.warn(message), timeout = 10000 } = {}) {
    this.specs = specs;
    this.createImage = createImage;
    this.createCanvas = createCanvas;
    this.warn = warn;
    this.timeout = timeout;
    this.mode = 'sprites';
    this.status = 'idle';
    this.frames = new Map();
    this.images = new Set();
    this.pending = new Set();
    this.masks = new Set();
    this.promise = null;
  }

  load() {
    if (this.promise) return this.promise;
    if (this.status === 'disposed') return Promise.resolve(this.status);
    this.status = 'loading';
    this.promise = Promise.all(this.specs.map(spec => this.loadOne(spec))).then(frames => {
      if (this.status !== 'disposed') {
        this.frames = new Map(frames.map(frame => [frame.id, frame]));
        this.status = 'ready';
      }
      return this.status;
    }).catch(() => {
      if (this.status !== 'disposed') {
        this.status = 'failed';
        this.release();
        this.warn('ART-01C: изображения недоступны; используется процедурная графика.');
      }
      return this.status;
    });
    return this.promise;
  }

  loadOne(spec) {
    return new Promise((resolve, reject) => {
      const img = this.createImage();
      this.images.add(img);
      let settled = false;
      const finish = (error, frame) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        img.onload = img.onerror = null;
        this.pending.delete(cancel);
        if (error) reject(error); else resolve(frame);
      };
      const cancel = () => finish(new Error('cancelled'));
      const timer = setTimeout(() => finish(new Error('image timeout')), this.timeout);
      this.pending.add(cancel);
      img.onload = async () => {
        try {
          await img.decode(); // exactly once, before publication of the complete pack
          if (settled) return;
          if (img.naturalWidth !== spec.size || img.naturalHeight !== spec.size) throw new Error('unexpected image dimensions');
          const flash = this.createCanvas();
          this.masks.add(flash);
          flash.width = flash.height = spec.size;
          const ctx = flash.getContext('2d');
          ctx.drawImage(img, 0, 0);
          ctx.globalCompositeOperation = 'source-in';
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, spec.size, spec.size);
          ctx.globalCompositeOperation = 'source-over';
          finish(null, { ...spec, image: img, flash, unit: spec.height / (spec.size * 0.75) });
        } catch (error) { finish(error); }
      };
      img.onerror = () => finish(new Error('image load failed'));
      img.src = spec.src;
    });
  }

  setMode(mode) {
    if (mode === 'procedural' || mode === 'sprites') this.mode = mode;
  }

  get(id) {
    return this.status === 'ready' && this.mode === 'sprites' ? this.frames.get(id) : undefined;
  }

  release() {
    for (const cancel of this.pending) cancel();
    this.pending.clear();
    for (const img of this.images) { img.onload = img.onerror = null; img.src = ''; }
    this.images.clear();
    for (const mask of this.masks) mask.width = mask.height = 0;
    this.masks.clear();
    this.frames.clear();
  }

  destroy() {
    this.status = 'disposed';
    this.release();
  }
}
