// One contractor per site: who they are, how they talk, and what they say about each defect you catch.
import { FLAGS, type DialogueTree } from '../dialogue/types';
import type { Voice } from '../audio/voice';

export interface ContractorLook {
  shirt: number;
  pants: number;
  hat: number;
  skin: number;
}

export interface Contractor {
  siteId: string;
  /** First name, as they sign their note. */
  name: string;
  /** Matches the site's `briefing.contractor`. */
  company: string;
  personality: string;
  look: ContractorLook;
  /** How their synth mumble sounds while their line is on screen. */
  voice: Voice;
  /** Scales the bribe chance (1 = average). */
  greed: number;
  /** Chance their "don't bother with the …" points at a real defect rather than work they're proud of. */
  honesty: number;
  tree: DialogueTree;
  /** Their excuse per violation id, shown on the report next to each defect you caught. */
  excuses: Readonly<Record<string, string>>;
}

/** The lines that give a contractor their voice; `contractorTree` arranges them into the shared conversation. */
interface ContractorLines {
  greet: string;
  again: string;
  late: string;
  deflect: string;
  push: string;
  smalltalk: string;
  bribe: string;
  taken: string;
  declined: string;
  holding: string;
  returned: string;
  /** Opens a re-inspection: everything on your list is fixed. May use `{claims}`. */
  claim: string;
  /** Their answer when you say you'll check every one. */
  claimPush: string;
}

const flag = (f: string, is = true) => ({ kind: 'flag', flag: f, is }) as const;
const set = (f: string) => ({ kind: 'set', flag: f }) as const;
const clear = (f: string) => ({ kind: 'clear', flag: f }) as const;

const ASK = 'Anything I should know about?';
const CHAT = 'How did the job go?';
const LEAVE = 'Just doing my job. Carry on.';
const BACK = 'Back to work.';

/**
 * The shared conversation. It opens on the envelope if you're holding it, on the bribe when it's ready, and
 * otherwise on a greeting that changes once you've met and again once you're well along.
 */
function contractorTree(l: ContractorLines): DialogueTree {
  const menu = [
    { text: ASK, next: 'deflect' },
    { text: CHAT, next: 'smalltalk' },
    { text: LEAVE, next: null },
  ];
  return {
    entry: [
      { when: [flag(FLAGS.bribeAccepted)], to: 'holding' },
      { when: [{ kind: 'bribe-ready' }], to: 'bribe' },
      { when: [{ kind: 'reinspection' }, flag(FLAGS.met, false)], to: 'claim' },
      { when: [flag(FLAGS.met), { kind: 'progress', atLeast: 0.5 }], to: 'late' },
      { when: [flag(FLAGS.met)], to: 'again' },
      { to: 'greet' },
    ],
    nodes: {
      greet: { text: l.greet, effects: [set(FLAGS.met)], choices: menu },
      claim: {
        text: l.claim,
        effects: [set(FLAGS.met)],
        choices: [{ text: "I'll be checking every one.", next: 'claimPush' }, ...menu],
      },
      claimPush: { text: l.claimPush, choices: [{ text: BACK, next: null }] },
      again: { text: l.again, choices: menu },
      late: { text: l.late, choices: menu },
      deflect: {
        text: l.deflect,
        choices: [
          { text: "I'll be the judge of that.", next: 'push' },
          { text: 'Noted.', next: null },
        ],
      },
      push: { text: l.push, choices: [{ text: BACK, next: null }] },
      smalltalk: {
        text: l.smalltalk,
        choices: [
          { text: ASK, next: 'deflect' },
          { text: BACK, next: null },
        ],
      },
      bribe: {
        text: l.bribe,
        effects: [set(FLAGS.met), set(FLAGS.bribeOffered)],
        choices: [
          { text: 'Take the envelope. (You must PASS the house.)', next: 'taken', effects: [set(FLAGS.bribeAccepted)] },
          { text: 'Put that away.', next: 'declined', effects: [set(FLAGS.bribeDeclined)] },
        ],
      },
      taken: { text: l.taken, choices: [{ text: '(Pocket it.)', next: null }] },
      declined: { text: l.declined, choices: [{ text: BACK, next: null }] },
      holding: {
        text: l.holding,
        choices: [
          {
            text: 'Here. Take your envelope back.',
            next: 'returned',
            effects: [clear(FLAGS.bribeAccepted), set(FLAGS.bribeReturned)],
          },
          { text: 'Nothing. Carry on.', next: null },
        ],
      },
      returned: { text: l.returned, choices: [{ text: BACK, next: null }] },
    },
  };
}

const gary: Contractor = {
  siteId: 'elm-street',
  name: 'Gary',
  company: "Gary's Quality-ish Renovations",
  personality: 'Chummy, overconfident, and related to most of his subcontractors.',
  look: { shirt: 0xd8572a, pants: 0x3b4a63, hat: 0xf2c14e, skin: 0xe0b48f },
  // Chummy: a bright, quick, bouncy square wave.
  voice: { baseHz: 175, wave: 'square', spread: 4, rate: 13 },
  greed: 1.2,
  honesty: 0.7,
  tree: contractorTree({
    greet:
      "Hey, you must be the inspector! I'm {name}. Welcome to the finest remodel on Elm Street. Coffee's in the truck.",
    again: "Back again? Take your time. Well, not too much time.",
    late: "Looks like you're almost done. Told you. Quality-ish.",
    deflect:
      "Honestly? Don't bother with the {deflect}. Brand new, top of the line. I'd stake my reputation on it.",
    push: "Hey, by all means. Knock yourself out. Not literally, that'd be a whole thing with my insurance.",
    smalltalk:
      'Smooth as butter. My nephew did the panel, my brother-in-law did the plumbing. Family business, you know?',
    bribe:
      "Listen, pal. You look like someone who appreciates a smooth closing. There's {amount} in this envelope that says " +
      'this house passes. What do you say?',
    taken: "Pleasure doing business. I'll see you at the PASS stamp, buddy.",
    declined: "Whoa, whoa, I was kidding! It's... a birthday card. For you. Forget it.",
    holding: 'Something wrong? We had a deal, right?',
    returned: "Fine, fine. Keep your principles. They don't cash, you know.",
    claim:
      "Inspector! Welcome back. All {claims} things on your list? Fixed. Every one. My nephew stayed late and everything.",
    claimPush: "Check away! Fixed means fixed. Mostly means fixed too, if you think about it.",
  }),
  excuses: {
    'E-GFCI': "GFCI? The sink's like six feet away. Six and a half, tops.",
    'E-POLARITY': 'The electrons go both ways. Everybody knows that.',
    'E-OPEN-GROUND': "Ground's the floor. The floor's right there.",
    'E-SPACING': "The receptacle moved a little. Houses settle. It's settling.",
    'E-COVER-PLATE': 'The plates are on back-order. Supply chain. Blame the boats.',
    'E-JBOX-COVER': "That's for ventilation. Wires gotta breathe.",
    'E-SWITCH': "It's a mood switch. It sets the mood. The light does its own thing.",
    'E-PANEL-LABEL': 'You flip them until the thing you want turns off. Fun for the whole family.',
    'E-DOUBLE-TAP': 'Two wires, one breaker. Efficient! My nephew calls it a combo deal.',
    'E-WIRE-GAUGE': '14, 12, who can tell? They make the numbers so small.',
    'P-S-TRAP': "That's how my grandpa did it, and his house only smelled a little.",
    'P-DRAIN-SLOPE': "Water finds a way. That's, like, science.",
    'P-NO-VENT': "Vents are just holes in your roof. Why would you want holes in your roof?",
    'P-TPR-DISCHARGE': "So it ends a little high. It's more of a fountain. A feature.",
    'P-CLEANOUT': "It's never gonna clog. I told it not to.",
    'P-DW-AIRGAP': "The dishwasher and the sink get along great. They're basically roommates.",
    'P-SUPPLY-REVERSED': "Hot on the right builds character. It's a European thing.",
  },
};

const dale: Contractor = {
  siteId: 'maple-court',
  name: 'Dale',
  company: 'Sawdust & Sons Homebuilders',
  personality: 'Gruff, old-school, forty years in the trade and every one of them a shortcut.',
  look: { shirt: 0x4f6b3a, pants: 0x5a4a38, hat: 0xe8e4da, skin: 0xc69476 },
  // Gruff: low, slow, flat, and buzzy.
  voice: { baseHz: 98, wave: 'sawtooth', spread: 1.5, rate: 9 },
  greed: 0.8,
  honesty: 0.55,
  tree: contractorTree({
    greet: "{name}. Sawdust & Sons. Forty years framing houses. Drywall's Monday, so let's not dawdle.",
    again: 'You again. Find anything, or just admiring the lumber?',
    late: "Getting there. Drywall crew's already texting me.",
    deflect:
      "Skip the {deflect}. My boys did that one by the book, and I don't mean the comic book.",
    push: "Suit yourself. You'll find it straighter than your clipboard.",
    smalltalk:
      'Rained on us two days straight. Lumber dried out fine. Mostly. My boys are the best crew in the county.',
    bribe:
      "Look. Drywall's Monday and I got a crew to pay. There's {amount} in this envelope. Sign the card, we both " +
      'go home early.',
    taken: 'Smart. Sign it PASS and we never had this talk.',
    declined: "Hmph. They don't make inspectors like they used to. Suit yourself.",
    holding: 'We square? Card says PASS, right?',
    returned: "Your loss. Don't expect coffee next time.",
    claim: "Back for the re-check. {claims} items on your write-up, {claims} items fixed. Sign it and let my crew work.",
    claimPush: "Forty years, nobody's checked my fixes twice. Go on, then. Waste your afternoon.",
  }),
  excuses: {
    'F-STUD-SPACING': "Sixteen, twenty-four, it's all wood. The drywall won't know.",
    'F-BORE-NOTCH': 'The plumber did that, not my boys. Take it up with the plumber. Who is also my son.',
    'F-JOIST-CUT': "It's a floor joist. It's gonna be on the floor. Where's it gonna go?",
    'F-HEADER': 'That header held up just fine on the last forty houses. Mostly the same opening.',
    'F-NAIL-PLATE': 'Drywallers know where the wires are. Mostly.',
    'F-FIRE-BLOCK': "Fire's not gonna start in there. I put up a sign.",
    'F-WET-LUMBER': "Rain's just free pre-treatment. It'll dry by Christmas.",
    'E-GFCI': 'GFCIs trip every time you look at them. I did the homeowner a favor.',
    'E-POLARITY': "Black, white, it's dark in the wall. Nobody's checking.",
    'E-OPEN-GROUND': "Forty years, never needed a ground. Never been shocked. Well. Never been shocked twice.",
    'E-SPACING': 'The plan said twelve feet. I measured with my boot. Big boot.',
    'E-COVER-PLATE': "It's rough-in. Plates come later. Probably.",
    'E-JBOX-COVER': "Cover's around here somewhere. Check the truck.",
    'E-SWITCH': "Leg's not landed yet. Electrician comes back for that. Next month. Ish.",
    'E-PANEL-LABEL': "The homeowner can label it. Gives them a project.",
    'E-DOUBLE-TAP': "Breaker's got room for two. It's a big breaker.",
    'E-WIRE-GAUGE': 'Had a roll of 14 left over. Waste not, want not.',
    'P-S-TRAP': 'S-trap, P-trap, the alphabet is a suggestion.',
    'P-DRAIN-SLOPE': 'The house will settle. Into the slope.',
    'P-NO-VENT': "Vent's on the list for Monday. Right after drywall.",
    'P-TPR-DISCHARGE': 'The water heater knows what it did.',
    'P-CLEANOUT': "If it clogs, you call a plumber. That's what plumbers are for.",
    'P-DW-AIRGAP': 'The air gap is the gap between the dishwasher and caring.',
    'P-SUPPLY-REVERSED': 'Turn the other knob. Problem solved.',
  },
};

export const CONTRACTORS: readonly Contractor[] = [gary, dale];

export function contractorFor(siteId: string): Contractor | undefined {
  return CONTRACTORS.find((c) => c.siteId === siteId);
}

/** The contractor's excuse for a violation, with a shrug for any they didn't prepare. */
export function excuseFor(c: Contractor, violationId: string): string {
  return c.excuses[violationId] ?? "Huh. Never seen that before. Must've been like that when we got here.";
}
