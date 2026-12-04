import player from './A01-v3.png?inline';
import red from './A02-v1.png?inline';
import grand from './A03-v2.png?inline';

// PNG export anchors are fixed; visible heights match the old figures in world units.
export const PILOT_ASSETS = [
  { id: 'player', src: player, size: 384, ax: 192, ay: 336, height: 68 },
  { id: 'red', src: red, size: 384, ax: 192, ay: 336, height: 96 },
  { id: 'grand', src: grand, size: 512, ax: 256, ay: 448, height: 96 },
];
