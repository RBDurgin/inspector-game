import './ui/styles.css';
import { Game } from './core/Game';
import { DEFAULT_SITE_ID, SITE_IDS, SITES, UPCOMING_SITES, siteById } from './data/levels';
import { careerSearch, parseRunSetup, runSearch, type Run } from './core/runSetup';
import { randomSeed } from './scoring/seed';
import { Sfx } from './audio/Sfx';
import { TitleScreen } from './ui/titleScreen';
import { CareerScreen } from './ui/careerScreen';
import { contractorFor } from './data/contractors';
import { cleanName, RANK_INFO } from './career/profile';
import { findOffer, nextJobs, type JobOffer } from './career/jobs';
import { applyResult, describeRecord } from './career/progress';
import { clearProfile, loadProfile, saveProfile } from './career/storage';

const setup = parseRunSetup(window.location.search);
const sfx = new Sfx();

const siteName = (id: string): string => siteById(id)?.name ?? id;

/** Builds the seeded house at the chosen site and opens its work order. A career job also files its result. */
function launch(run: Run, job: JobOffer | null = null): void {
  const level = siteById(run.site) ?? siteById(DEFAULT_SITE_ID)!;
  // Put the run in the address bar (without the skip-title flag), so a refresh or a shared link shows this house.
  // A career run keeps `career=1`, so a refresh lands back on the desk with the job still on offer.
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
      window.location.search = careerSearch(window.location.search, false);
    },
    ...(job
      ? {
          career: {
            // Re-read the profile and file only if this job is still on the desk (not filed already, e.g. in
            // another tab).
            file: (score) => {
              const profile = loadProfile();
              const offer = findOffer(profile, SITE_IDS, job);
              if (!offer) return null;
              const next = applyResult(profile, offer, score, score.bribe);
              saveProfile(next);
              return describeRecord(next.history.at(-1)!);
            },
            onOffice: () => {
              window.location.search = careerSearch(window.location.search, true);
            },
          },
        }
      : {}),
  });
  game.start();
  game.begin();
  // Debug handle for poking at the running game from the console or test scripts.
  if (setup.debug) (window as unknown as { game: Game }).game = game;
}

function openCareer(): void {
  window.history.replaceState(null, '', careerSearch(window.location.search, true) + window.location.hash);
  const profile = loadProfile();
  // Save right away, so a fresh profile's seed (and so its desk) sticks across reloads.
  saveProfile(profile);
  new CareerScreen(document.body, {
    profile,
    offers: nextJobs(profile, SITE_IDS).map((offer) => ({
      offer,
      siteName: siteName(offer.site),
      contractor: siteById(offer.site)?.briefing.contractor ?? contractorFor(offer.site)?.company ?? '',
    })),
    siteName,
    sfx,
    onTake: (offer) => launch(offer, offer),
    onRename: (name) => saveProfile({ ...loadProfile(), name: cleanName(name) }),
    onRetire: () => {
      clearProfile();
      openCareer();
    },
    onTitle: () => {
      window.location.search = careerSearch(window.location.search, false);
    },
  });
}

function openTitle(): void {
  const career = loadProfile();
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
    career: {
      summary:
        career.jobsDone === 0
          ? 'No career yet'
          : `${career.name} · ${RANK_INFO[career.rank].title} · ${career.jobsDone} job${career.jobsDone === 1 ? '' : 's'}`,
      onOpen: openCareer,
    },
  });
}

if (setup.career) openCareer();
else if (setup.skipTitle) launch(setup);
else openTitle();
