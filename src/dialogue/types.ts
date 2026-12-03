// Pure dialogue data: a contractor's conversation is a tree of nodes, each with a line and numbered choices.
// Conditions read the run; effects set or clear flags that outlive one conversation (the Game keeps them).

/** Flags the dialogue sets that the rest of the game reads. Trees may use other flags of their own. */
export const FLAGS = {
  /** The inspector has talked to the contractor at least once. */
  met: 'met',
  /** The contractor has held out the envelope (whatever happened next). */
  bribeOffered: 'bribe-offered',
  /** The inspector is holding the envelope. Submitting then requires a PASS. */
  bribeAccepted: 'bribe-accepted',
  bribeDeclined: 'bribe-declined',
  /** Took the envelope, then handed it back. */
  bribeReturned: 'bribe-returned',
} as const;

/** `{name}` style placeholders a line may use; the Game fills them per run. */
export const DIALOGUE_VARS = ['name', 'company', 'deflect', 'amount', 'claims'] as const;
export type DialogueVar = (typeof DIALOGUE_VARS)[number];

export type Condition =
  /** A flag is set (or, with `is: false`, not set). */
  | { kind: 'flag'; flag: string; is?: boolean }
  /** The seeded house has at least one defect (or none, with `is: false`). */
  | { kind: 'house-defective'; is?: boolean }
  /** At least this fraction (0–1) of the items is tagged. */
  | { kind: 'progress'; atLeast: number }
  /** The run has a bribe, it hasn't been offered yet, and the inspector is far enough along. */
  | { kind: 'bribe-ready' }
  /** This visit is a re-inspection: the contractor claims to have fixed what was cited last time. */
  | { kind: 'reinspection' }
  | { kind: 'not'; cond: Condition };

export type Effect = { kind: 'set'; flag: string } | { kind: 'clear'; flag: string };

export interface DialogueChoice {
  text: string;
  /** The next node, or null to end the conversation. */
  next: string | null;
  /** All must hold for the choice to be offered. */
  when?: readonly Condition[];
  effects?: readonly Effect[];
}

export interface DialogueNode {
  /** The contractor's line. May use `{var}` placeholders. */
  text: string;
  /** Applied when the conversation enters this node. */
  effects?: readonly Effect[];
  choices: readonly DialogueChoice[];
}

/** Where a conversation opens: the first entry whose conditions hold. The last entry must be unconditional. */
export interface DialogueEntry {
  when?: readonly Condition[];
  to: string;
}

export interface DialogueTree {
  entry: readonly DialogueEntry[];
  nodes: Readonly<Record<string, DialogueNode>>;
}

/** The seeded bribe for a run: how much, and how far into the inspection it's offered. */
export interface BribeOffer {
  amount: number;
  /** Fraction of items tagged before the contractor makes the offer. */
  atProgress: number;
}

/** What the dialogue can see of the run. Flags travel separately, since a conversation changes them. */
export interface DialogueContext {
  defectCount: number;
  tagged: number;
  total: number;
  bribe: BribeOffer | null;
  /** A follow-up visit (see the `reinspection` condition). */
  reinspection: boolean;
  vars: Readonly<Record<DialogueVar, string>>;
}

/** A conversation in progress (`nodeId` set) or over (`nodeId` null). */
export interface DialogueState {
  nodeId: string | null;
  flags: ReadonlySet<string>;
}

/** What the panel shows: the line with its placeholders filled, and the choices on offer (numbered 1..n). */
export interface DialogueView {
  text: string;
  choices: readonly string[];
}
