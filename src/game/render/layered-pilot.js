// ART-01D: layered character animation. No gameplay or timing state is written.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const mix = (a,b,t) => a+(b-a)*t;
const ease = t => 1-(1-clamp(t,0,1))**3;
const rigs = {
  player: { bodyW:38, bodyH:55, hem:-10, shoulder:14, shoulderY:-33, arm:23, armW:13, boot:13, bootW:15, foot:7, stride:3.5 },
  red:    { bodyW:53, bodyH:83, hem:-12, shoulder:22, shoulderY:-43, arm:32, armW:18, boot:16, bootW:19, foot:10, stride:4.7 },
  grand:  { bodyW:62, bodyH:84, hem:-12, shoulder:27, shoulderY:-45, arm:34, armW:22, boot:16, bootW:19, foot:12, stride:4.7 },
};

function part(c, texture, rect, x, y, w, h, ax=0.5, ay=0, angle=0, mirror=false) {
  const scale = Math.min(w/rect[2], h/rect[3]);
  const dw=rect[2]*scale, dh=rect[3]*scale;
  c.save();
  c.translate(x,y);
  c.rotate(angle);
  if (mirror) c.scale(-1,1);
  c.drawImage(texture, ...rect, -dw*ax, -dh*ay, dw, dh);
  c.restore();
}

export function paintLayeredCharacter(c, o, frame, flash=false) {
  const p = rigs[frame.rigId];
  const texture = flash ? frame.flash : frame.image;
  const dir = o.face || 1;
  const { near, far } = dir < 0 ? frame.left : frame.right;
  const stride = o.moving ? Math.sin(o.walk || 0) : 0;
  const step = p.stride * stride;
  const attack = o.atk;
  const raise = ease(o.raise || 0);
  let front = .25 - stride * .34;
  let back = -.34 + stride * .34;
  let reach = 0;
  if (raise) {
    front = mix(front, 2.38, raise);
    back = mix(back, -2.38, raise);
  } else if (attack?.ph === 'wind' || o.wind) {
    const u = o.wind || attack.u;
    const split = 1 - (attack?.snap || .33);
    reach = ease((u - split) / (1 - split));
    front = mix(mix(front, 2.09, ease(u / split)), -1.32, reach);
    back = mix(back, -.85, Math.sin(Math.PI * u));
  } else if (attack || o.throwU) {
    reach = 1 - ease(attack ? attack.u : 1 - o.throwU);
    front = mix(front, -1.32, reach);
  }

  // Undo the parent's reflection for limbs. During a turn the shoulders
  // cross in screen space, while each sleeve keeps its own mitten and pivot.
  c.save();
  c.scale(dir, 1);
  const turn = o.turn ?? dir;
  const bob = Math.abs(stride) * 1.65;
  const py = p.shoulderY - bob + p.arm * (.27 * reach + .16 * (1 - Math.abs(turn)));
  const x = turn * p.shoulder * mix(-.83, -.23, reach);
  const angle = front * turn;
  part(c, texture, far, turn*p.shoulder*.95, p.shoulderY-bob-1, p.armW*.94, p.arm, .5, .17, back*turn);
  for (const side of [-1, 1]) {
    const lift = o.moving ? Math.max(0, side*Math.cos(o.walk || 0)*p.stride) : 0;
    part(c, texture, frame.boot, side*(p.foot + step*.66*turn), -lift,
      p.bootW, p.boot, .5, 1, side*lift*.041*turn, dir < 0);
  }
  part(c, texture, frame.body, 0, p.hem-bob, p.bodyW, p.bodyH, .5, 1, 0, dir < 0);
  part(c, texture, near, x, py, p.armW, p.arm, .5, .17, angle);
  c.restore();
  const length = Math.min(p.arm, p.armW * near[3]/near[2]) * .74;
  return { x: dir*(x - Math.sin(angle)*length), y: py + Math.cos(angle)*length };
}
