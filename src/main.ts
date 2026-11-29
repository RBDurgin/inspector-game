import './ui/styles.css';
import { Game } from './core/Game';
import { elmStreet } from './data/levels/elm-street';
import { parseRunSetup, runSearch } from './core/runSetup';
import { randomSeed, type Difficulty } from './scoring/seed';
import { Sfx } from './audio/Sfx';
import { TitleScreen } from './ui/titleScreen';

const setup = parseRunSetup(window.location.search);
const sfx = new Sfx();
const level = elmStreet;

/** Builds the seeded house and opens its work order. */
function launch(run: { seed: number; difficulty: Difficulty }): void {
  // Put the run in the address bar (without the skip-title flag), so a refresh or a shared link shows this house.
  window.history.replaceState(null, '', runSearch(window.location.search, run) + window.location.hash);
  const game = new Game(document.body, level, {
    debug: setup.debug,
    seed: run.seed,
    difficulty: run.difficulty,
    sfx,
    // The report's buttons reload the page: same seed, or a new one, at the same difficulty, skipping the title.
    onRestart: (next) => {
      const seed = next ?? randomSeed();
      window.location.search = runSearch(window.location.search, { seed, difficulty: run.difficulty }, true);
    },
    onTitle: () => {
      const p = new URLSearchParams(window.location.search);
      p.delete('seed');
      window.location.search = p.toString();
    },
  });
  game.start();
  game.begin();
  // Debug handle for poking at the running game from the console or test scripts.
  if (setup.debug) (window as unknown as { game: Game }).game = game;
}

if (setup.skipTitle) {
  launch(setup);
} else {
  new TitleScreen(document.body, {
    jobName: level.name,
    detail: `Permit ${level.briefing.permit} · ${level.briefing.contractor}`,
    seed: setup.seed,
    difficulty: setup.difficulty,
    sfx,
    onStart: launch,
  });
}
