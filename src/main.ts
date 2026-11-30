import './ui/styles.css';
import { Game } from './core/Game';
import { DEFAULT_SITE_ID, SITES, UPCOMING_SITES, siteById } from './data/levels';
import { parseRunSetup, runSearch, type Run } from './core/runSetup';
import { randomSeed } from './scoring/seed';
import { Sfx } from './audio/Sfx';
import { TitleScreen } from './ui/titleScreen';

const setup = parseRunSetup(window.location.search);
const sfx = new Sfx();

/** Builds the seeded house at the chosen site and opens its work order. */
function launch(run: Run): void {
  const level = siteById(run.site) ?? siteById(DEFAULT_SITE_ID)!;
  // Put the run in the address bar (without the skip-title flag), so a refresh or a shared link shows this house.
  window.history.replaceState(null, '', runSearch(window.location.search, run) + window.location.hash);
  const game = new Game(document.body, level, {
    debug: setup.debug,
    seed: run.seed,
    difficulty: run.difficulty,
    sfx,
    // The report's buttons reload the page: same seed, or a new one, at the same site and difficulty, skipping
    // the title.
    onRestart: (next) => {
      const seed = next ?? randomSeed();
      window.location.search = runSearch(window.location.search, { ...run, seed }, true);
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
    sites: [
      ...SITES.map((s) => ({
        id: s.id,
        name: s.name,
        blurb: s.blurb,
        detail: `Permit ${s.briefing.permit} · ${s.briefing.contractor}`,
        locked: false,
      })),
      ...UPCOMING_SITES.map((s) => ({ ...s, name: `${s.name} (coming soon)`, detail: 'Not yet permitted', locked: true })),
    ],
    site: setup.site,
    seed: setup.seed,
    difficulty: setup.difficulty,
    sfx,
    onStart: launch,
  });
}
