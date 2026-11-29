import './ui/styles.css';
import { Game } from './core/Game';
import { elmStreet } from './data/levels/elm-street';
import { parseDifficulty, parseSeed } from './scoring/seed';

const params = new URLSearchParams(window.location.search);
const debug = params.get('debug') === '1';
const seed = parseSeed(params.get('seed')) ?? Math.floor(Math.random() * 1e6);
const difficulty = parseDifficulty(params.get('difficulty')) ?? 'normal';

/** Reloads with the given seed (or a fresh one), keeping the other query params. */
function restart(next: number | null): void {
  const p = new URLSearchParams(window.location.search);
  if (next === null) p.delete('seed');
  else p.set('seed', String(next));
  window.location.search = p.toString();
}

const game = new Game(document.body, elmStreet, { debug, seed, difficulty, onRestart: restart });
game.start();

// Debug handle for poking at the running game from the console or test scripts.
if (debug) (window as unknown as { game: Game }).game = game;
