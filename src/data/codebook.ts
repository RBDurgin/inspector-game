// The violation catalog. Sections cite the in-game "Uniform Inspection Code" (UIC); `basedOn` notes the real
// NEC / IRC reference each rule is loosely modeled on. Rules are simplified for play.
import type { FixtureKind } from '../world/levelTypes';
import type { ToolId } from '../inspection/tools/types';

export type Trade = 'framing' | 'electrical' | 'plumbing';

/** Codebook order: framing goes up first, then the rough-ins. */
export const TRADES: readonly Trade[] = ['framing', 'electrical', 'plumbing'];

export const TRADE_NAMES: Record<Trade, string> = {
  framing: 'Framing',
  electrical: 'Electrical',
  plumbing: 'Plumbing',
};

/** Violation id prefix per trade. */
export const TRADE_PREFIX: Record<Trade, string> = { framing: 'F-', electrical: 'E-', plumbing: 'P-' };

/** Which trade's violations apply to each fixture kind. */
export const FIXTURE_TRADE: Record<FixtureKind, Trade> = {
  outlet: 'electrical',
  switch: 'electrical',
  'junction-box': 'electrical',
  panel: 'electrical',
  sink: 'plumbing',
  toilet: 'plumbing',
  'water-heater': 'plumbing',
  'stud-bay': 'framing',
  header: 'framing',
  joist: 'framing',
};

export interface Violation {
  /** Stable id, prefixed `F-` (framing), `E-` (electrical), or `P-` (plumbing). */
  id: string;
  trade: Trade;
  /** In-game section, e.g. "UIC 210.8". */
  section: string;
  /** The real code reference it is loosely based on. */
  basedOn: string;
  title: string;
  description: string;
  /** What reveals it: plain sight, or a tool. */
  detection: 'visual' | ToolId;
  /** The inspector's line on the report. */
  quip: string;
}

export const CODEBOOK: readonly Violation[] = [
  // Framing
  {
    id: 'F-STUD-SPACING',
    trade: 'framing',
    section: 'UIC R602.3',
    basedOn: 'IRC R602.3(5)',
    title: 'Studs spaced over 16" on center',
    description: 'Wall studs may be no more than 16" apart, center to center.',
    detection: 'tape',
    quip: 'Saved two studs. The drywall will sag in their memory.',
  },
  {
    id: 'F-BORE-NOTCH',
    trade: 'framing',
    section: 'UIC R602.6',
    basedOn: 'IRC R602.6',
    title: 'Stud over-bored or over-notched',
    description: 'A bored hole may be at most 60% of the stud depth, and a notch at most 25%.',
    detection: 'tape',
    quip: 'More hole than stud. It is load-bearing Swiss cheese.',
  },
  {
    id: 'F-JOIST-CUT',
    trade: 'framing',
    section: 'UIC R502.8',
    basedOn: 'IRC R502.8.1',
    title: 'Joist notched or bored out of bounds',
    description:
      'Joist notches may be at most 1/6 of the depth and never in the middle third of the span. Holes may be at most ' +
      '1/3 of the depth and no closer than 2" to the top or bottom edge.',
    detection: 'tape',
    quip: 'The bathtub upstairs is about to become a downstairs bathtub.',
  },
  {
    id: 'F-HEADER',
    trade: 'framing',
    section: 'UIC R602.7',
    basedOn: 'IRC Table R602.7(1), simplified',
    title: 'Undersized header',
    description:
      'Headers must be deep enough for the opening: 2x6 up to 3 ft, 2x8 up to 5 ft, 2x10 up to 7 ft, 2x12 up to 9 ft.',
    detection: 'tape',
    quip: 'The window is about to learn what the roof weighs.',
  },
  {
    id: 'F-NAIL-PLATE',
    trade: 'framing',
    section: 'UIC 300.4',
    basedOn: 'NEC 300.4(A) / IRC P2603.2.1',
    title: 'Missing nail plate',
    description:
      'A cable or pipe through a hole less than 1-1/4" from the stud face needs a steel nail plate over it.',
    detection: 'visual',
    quip: 'The first picture hook will find that cable. So will the paramedics.',
  },
  {
    id: 'F-FIRE-BLOCK',
    trade: 'framing',
    section: 'UIC R302.11',
    basedOn: 'IRC R302.11 / R602.8',
    title: 'Missing fire blocking',
    description: 'Concealed wall cavities must be blocked at the ceiling and soffit line so fire can\'t climb them.',
    detection: 'flashlight',
    quip: 'A chimney, but for house fires.',
  },
  {
    id: 'F-WET-LUMBER',
    trade: 'framing',
    section: 'UIC R602.1',
    basedOn: 'IRC R602.1 (S-DRY grade, 19% moisture)',
    title: 'Wet lumber',
    description: 'Framing must be at or below 19% moisture content before it is closed in.',
    detection: 'moisture',
    quip: 'Free mushroom farm included with every closet.',
  },
  // Electrical
  {
    id: 'E-GFCI',
    trade: 'electrical',
    section: 'UIC 210.8',
    basedOn: 'NEC 210.8',
    title: 'No GFCI protection near water',
    description: 'Receptacles within 6 ft of a sink must be GFCI protected.',
    detection: 'tester',
    quip: 'Water and electricity: a classic duo, like toast and bathtubs.',
  },
  {
    id: 'E-POLARITY',
    trade: 'electrical',
    section: 'UIC 200.11',
    basedOn: 'NEC 200.11',
    title: 'Reversed polarity',
    description: 'Hot and neutral conductors are swapped at the receptacle.',
    detection: 'tester',
    quip: 'Hot is on the neutral side. Bold choice. Wrong, but bold.',
  },
  {
    id: 'E-OPEN-GROUND',
    trade: 'electrical',
    section: 'UIC 406.4',
    basedOn: 'NEC 406.4(A)',
    title: 'Open ground',
    description: 'A grounding-type receptacle with no equipment ground connected.',
    detection: 'tester',
    quip: 'Three prongs, two wires. The third prong is decorative, apparently.',
  },
  {
    id: 'E-SPACING',
    trade: 'electrical',
    section: 'UIC 210.52',
    basedOn: 'NEC 210.52(A)',
    title: 'Receptacle spacing over 12 ft',
    description: 'No point along a wall may be more than 6 ft from a receptacle (12 ft between them).',
    detection: 'tape',
    quip: 'The homeowner will need an extension cord with a passport.',
  },
  {
    id: 'E-COVER-PLATE',
    trade: 'electrical',
    section: 'UIC 406.6',
    basedOn: 'NEC 406.6',
    title: 'Missing cover plate',
    description: 'Receptacles and switches must have a faceplate covering the box.',
    detection: 'visual',
    quip: 'Exposed terminals make a fun surprise for curious fingers.',
  },
  {
    id: 'E-SWITCH',
    trade: 'electrical',
    section: 'UIC 210.70',
    basedOn: 'NEC 210.70(A)(1)',
    title: 'Light switch not connected',
    description: 'Each habitable room needs a lighting outlet controlled by a wall switch, and the switch must work it.',
    detection: 'visual',
    quip: 'The switch is decorative. The light answers to a higher power.',
  },
  {
    id: 'E-JBOX-COVER',
    trade: 'electrical',
    section: 'UIC 314.25',
    basedOn: 'NEC 314.25',
    title: 'Junction box without a cover',
    description: 'Every box must have a cover, faceplate, or fixture canopy when complete.',
    detection: 'visual',
    quip: 'An open box of splices is not "rustic charm".',
  },
  {
    id: 'E-PANEL-LABEL',
    trade: 'electrical',
    section: 'UIC 408.4',
    basedOn: 'NEC 408.4(A)',
    title: 'Unlabeled panel breakers',
    description: 'Each circuit in the panel must be legibly identified by its purpose.',
    detection: 'visual',
    quip: '"Misc", "Misc", "??", "Dave". Very helpful in an emergency.',
  },
  {
    id: 'E-DOUBLE-TAP',
    trade: 'electrical',
    section: 'UIC 110.3',
    basedOn: 'NEC 110.3(B)',
    title: 'Double-tapped breaker',
    description: 'Two conductors under a terminal listed for only one.',
    detection: 'flashlight',
    quip: 'Two wires, one screw. They are not as close as they look.',
  },
  {
    id: 'E-WIRE-GAUGE',
    trade: 'electrical',
    section: 'UIC 240.4',
    basedOn: 'NEC 240.4(D)',
    title: 'Undersized wire on breaker',
    description: '14 AWG copper may be protected at no more than 15 A; this one is on a 20 A breaker.',
    detection: 'flashlight',
    quip: 'The wire will act as the fuse. Briefly.',
  },
  // Plumbing
  {
    id: 'P-S-TRAP',
    trade: 'plumbing',
    section: 'UIC P3201.6',
    basedOn: 'IRC P3201.6',
    title: 'S-trap',
    description: 'S-traps can siphon dry and let sewer gas in; a P-trap is required.',
    detection: 'flashlight',
    quip: 'Nothing says "welcome home" like sewer gas.',
  },
  {
    id: 'P-DRAIN-SLOPE',
    trade: 'plumbing',
    section: 'UIC P3005.3',
    basedOn: 'IRC P3005.3',
    title: 'Insufficient or reversed drain slope',
    description: 'Horizontal drains 2-1/2" and smaller need at least 1/4" per foot of fall toward the drain.',
    detection: 'level',
    quip: 'Water runs downhill. This pipe disagrees.',
  },
  {
    id: 'P-NO-VENT',
    trade: 'plumbing',
    section: 'UIC P3101.1',
    basedOn: 'IRC P3101 / P3114',
    title: 'Missing vent or inaccessible AAV',
    description: 'Each trap needs a vent; an air admittance valve must be accessible and above the trap weir.',
    detection: 'flashlight',
    quip: 'The drain gurgles like it is trying to tell you something.',
  },
  {
    id: 'P-TPR-DISCHARGE',
    trade: 'plumbing',
    section: 'UIC P2804.6.1',
    basedOn: 'IRC P2804.6.1',
    title: 'Improper TPR valve discharge',
    description: 'The relief pipe must end within 6" of the floor and must not be threaded at the end.',
    detection: 'tape',
    quip: 'Scalding water at face height is not a feature.',
  },
  {
    id: 'P-CLEANOUT',
    trade: 'plumbing',
    section: 'UIC P3005.2',
    basedOn: 'IRC P3005.2',
    title: 'Missing cleanout',
    description: 'Drains need an accessible cleanout so they can be rodded.',
    detection: 'visual',
    quip: 'Future clogs will be cleared by demolition.',
  },
  {
    id: 'P-DW-AIRGAP',
    trade: 'plumbing',
    section: 'UIC P2717.2',
    basedOn: 'IRC P2717.2',
    title: 'Dishwasher drain without high loop or air gap',
    description: 'The dishwasher drain must loop up to the underside of the counter or use an air gap.',
    detection: 'flashlight',
    quip: 'Rinse cycle now features a splash of yesterday\'s sink water.',
  },
  {
    id: 'P-SUPPLY-REVERSED',
    trade: 'plumbing',
    section: 'UIC P2722.4',
    basedOn: 'IRC P2722.4',
    title: 'Hot and cold supplies reversed',
    description: 'Hot water goes on the left, cold on the right.',
    detection: 'visual',
    quip: 'Turn left for cold. Surprise!',
  },
];

const BY_ID = new Map(CODEBOOK.map((v) => [v.id, v]));

export function getViolation(id: string): Violation | undefined {
  return BY_ID.get(id);
}

export function violationsForTrade(trade: Trade): Violation[] {
  return CODEBOOK.filter((v) => v.trade === trade);
}
