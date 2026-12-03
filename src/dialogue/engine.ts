// Pure dialogue engine: start a conversation, show the current line, pick a choice. No DOM, no randomness.
import {
  DIALOGUE_VARS,
  FLAGS,
  type BribeOffer,
  type Condition,
  type DialogueChoice,
  type DialogueContext,
  type DialogueState,
  type DialogueTree,
  type DialogueView,
  type Effect,
} from './types';

/** The run has a bribe that hasn't been offered, and enough of the house is tagged for the contractor to try it. */
export function bribeReady(bribe: BribeOffer | null, flags: ReadonlySet<string>, tagged: number, total: number): boolean {
  if (!bribe || flags.has(FLAGS.bribeOffered)) return false;
  return total > 0 && tagged / total >= bribe.atProgress;
}

export function holds(cond: Condition, ctx: DialogueContext, flags: ReadonlySet<string>): boolean {
  switch (cond.kind) {
    case 'flag':
      return flags.has(cond.flag) === (cond.is ?? true);
    case 'house-defective':
      return ctx.defectCount > 0 === (cond.is ?? true);
    case 'progress':
      return ctx.total > 0 && ctx.tagged / ctx.total >= cond.atLeast;
    case 'bribe-ready':
      return bribeReady(ctx.bribe, flags, ctx.tagged, ctx.total);
    case 'reinspection':
      return ctx.reinspection;
    case 'not':
      return !holds(cond.cond, ctx, flags);
  }
}

const allHold = (conds: readonly Condition[] | undefined, ctx: DialogueContext, flags: ReadonlySet<string>): boolean =>
  (conds ?? []).every((c) => holds(c, ctx, flags));

export function applyEffects(flags: ReadonlySet<string>, effects: readonly Effect[] | undefined): ReadonlySet<string> {
  if (!effects?.length) return flags;
  const out = new Set(flags);
  for (const e of effects) {
    if (e.kind === 'set') out.add(e.flag);
    else out.delete(e.flag);
  }
  return out;
}

/** Fills `{var}` placeholders. Unknown placeholders are left as they are (`validateTree` rejects them). */
export function fillText(text: string, vars: Readonly<Record<string, string>>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);
}

function enter(tree: DialogueTree, nodeId: string, flags: ReadonlySet<string>): DialogueState {
  const node = tree.nodes[nodeId];
  if (!node) throw new Error(`dialogue: no node "${nodeId}"`);
  return { nodeId, flags: applyEffects(flags, node.effects) };
}

/** Opens a conversation at the first entry whose conditions hold. */
export function start(tree: DialogueTree, ctx: DialogueContext, flags: ReadonlySet<string>): DialogueState {
  const entry = tree.entry.find((e) => allHold(e.when, ctx, flags));
  if (!entry) throw new Error('dialogue: no entry applies (the last entry must be unconditional)');
  return enter(tree, entry.to, flags);
}

function offered(tree: DialogueTree, state: DialogueState, ctx: DialogueContext): DialogueChoice[] {
  if (state.nodeId === null) return [];
  return tree.nodes[state.nodeId]!.choices.filter((c) => allHold(c.when, ctx, state.flags));
}

/** The current line and choices, or null once the conversation is over. */
export function view(tree: DialogueTree, state: DialogueState, ctx: DialogueContext): DialogueView | null {
  if (state.nodeId === null) return null;
  const node = tree.nodes[state.nodeId]!;
  return {
    text: fillText(node.text, ctx.vars),
    choices: offered(tree, state, ctx).map((c) => fillText(c.text, ctx.vars)),
  };
}

/** Picks the `index`-th offered choice (0-based, as listed by `view`). Out-of-range picks change nothing. */
export function choose(tree: DialogueTree, state: DialogueState, ctx: DialogueContext, index: number): DialogueState {
  const choice = offered(tree, state, ctx)[index];
  if (!choice) return state;
  const flags = applyEffects(state.flags, choice.effects);
  return choice.next === null ? { nodeId: null, flags } : enter(tree, choice.next, flags);
}

/**
 * Structural checks, so no conversation can strand the player: every link points at a node, every node is
 * reachable, every node always offers at least one choice, and from every node an ending can be reached using
 * only unconditional choices. Lines may only use known placeholders. Returns the problems found (empty = valid).
 */
export function validateTree(tree: DialogueTree): string[] {
  const errors: string[] = [];
  const ids = Object.keys(tree.nodes);
  const exists = (id: string) => Object.hasOwn(tree.nodes, id);

  if (tree.entry.length === 0) errors.push('no entries');
  const last = tree.entry.at(-1);
  if (last && (last.when?.length ?? 0) > 0) errors.push('the last entry must be unconditional');
  for (const e of tree.entry) if (!exists(e.to)) errors.push(`entry points at missing node "${e.to}"`);

  const known = new Set<string>(DIALOGUE_VARS);
  const checkVars = (where: string, text: string) => {
    for (const [, k] of text.matchAll(/\{(\w+)\}/g)) if (!known.has(k!)) errors.push(`${where}: unknown placeholder {${k}}`);
  };

  for (const id of ids) {
    const node = tree.nodes[id]!;
    checkVars(id, node.text);
    if (node.choices.length === 0) errors.push(`${id}: no choices`);
    else if (node.choices.every((c) => (c.when?.length ?? 0) > 0)) errors.push(`${id}: every choice is conditional`);
    for (const c of node.choices) {
      checkVars(`${id} choice`, c.text);
      if (c.next !== null && !exists(c.next)) errors.push(`${id}: choice points at missing node "${c.next}"`);
    }
  }

  // Reachability from the entries (any choice).
  const seen = new Set<string>();
  const stack = tree.entry.map((e) => e.to).filter(exists);
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const c of tree.nodes[id]!.choices) if (c.next !== null && exists(c.next)) stack.push(c.next);
  }
  for (const id of ids) if (!seen.has(id)) errors.push(`${id}: unreachable`);

  // Nodes that can end the conversation through unconditional choices only (backward fixpoint).
  const canEnd = new Set<string>();
  for (let changed = true; changed; ) {
    changed = false;
    for (const id of ids) {
      if (canEnd.has(id)) continue;
      const free = tree.nodes[id]!.choices.filter((c) => (c.when?.length ?? 0) === 0);
      if (free.some((c) => c.next === null || canEnd.has(c.next))) {
        canEnd.add(id);
        changed = true;
      }
    }
  }
  for (const id of ids) if (!canEnd.has(id)) errors.push(`${id}: cannot reach an ending`);
  return errors;
}
