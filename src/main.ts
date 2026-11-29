import './ui/styles.css';
import { Game } from './core/Game';
import { elmStreet } from './data/levels/elm-street';

const params = new URLSearchParams(window.location.search);
const game = new Game(document.body, elmStreet, { debug: params.get('debug') === '1' });
game.start();

// Debug handle for poking at the running game from the console or test scripts.
if (params.get('debug') === '1') (window as unknown as { game: Game }).game = game;
