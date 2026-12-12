import player from './winter/player.webp?inline';
import red from './winter/red.webp?inline';
import blue from './winter/blue.webp?inline';
import green from './winter/green.webp?inline';
import purple from './winter/purple.webp?inline';
import gold from './winter/gold.webp?inline';
import grand from './winter/grand.webp?inline';
import winter from './winter/winter.webp?inline';

// Left column: body and boot. Right half: near/far rows, right/left columns.
function character(id, src, rigId = 'red') {
  const [width, bootHeight, a, b] = {
    player: [148, 224, 100, 104], red: [160, 208, 100, 104], grand: [178, 194, 106, 111],
  }[rigId];
  const arm = (x, y, w) => [x - w / 2, y, w, 224];
  return {
    id, src, rigId, size: 512, height: 384,
    body: [8, 8, width, 224], boot: [8, 264, rigId === 'player' ? 219 : 220, bootHeight],
    right: { near: arm(320, 8, a), far: arm(320, 264, b) },
    left: { near: arm(448, 8, b), far: arm(448, 264, a) },
  };
}

export const PILOT_ASSETS = [
  character('player', player, 'player'), character('grand', grand, 'grand'),
  ...Object.entries({ red, blue, green, purple, gold }).map(([id, src]) => character(id, src)),
  { id: 'winter', src: winter, size: 512, height: 384 },
];
