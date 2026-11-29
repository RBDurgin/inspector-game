import './ui/styles.css';
import { Game } from './core/Game';
import { elmStreet } from './data/levels/elm-street';

const params = new URLSearchParams(window.location.search);
const game = new Game(document.body, elmStreet, { debug: params.get('debug') === '1' });
game.start();
