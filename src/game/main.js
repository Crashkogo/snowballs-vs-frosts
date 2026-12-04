// Точка входа игры: создаёт Game внутри переданного контейнера и возвращает функцию остановки.
import './style.css';
import { Game } from './game.js';

export function startGame(root) {
  const game = new Game(root);
  game.start();
  return () => game.destroy();
}
