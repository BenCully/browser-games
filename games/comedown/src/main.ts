import './style.css';
import { Game } from './game/Game';

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
const ui = document.querySelector<HTMLElement>('#ui-root');

if (!canvas || !ui) {
  throw new Error('COMEDOWN failed to mount: missing canvas or UI root.');
}

new Game(canvas, ui);
