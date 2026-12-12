import type { ComfyEvent } from './schemas.js';

export type PromptPhase = 'queued' | 'running' | 'succeeded' | 'failed' | 'interrupted';

export interface PromptError {
  message: string;
  nodeId?: string;
  nodeType?: string;
}

export interface PromptState {
  phase: PromptPhase;
  nodesTotal: number;
  done: ReadonlySet<string>;
  currentNode: string | null;
  nodeFraction: number;
  error: PromptError | null;
  // True when the socket dropped while this prompt was live: events may have
  // been missed, so the provider must confirm against /history.
  stale: boolean;
}

export function initialState(nodesTotal: number): PromptState {
  return {
    phase: 'queued',
    nodesTotal,
    done: new Set(),
    currentNode: null,
    nodeFraction: 0,
    error: null,
    stale: false,
  };
}

export function isTerminal(phase: PromptPhase): boolean {
  return phase === 'succeeded' || phase === 'failed' || phase === 'interrupted';
}

function withDone(state: PromptState, nodes: Iterable<string | null>): ReadonlySet<string> {
  const done = new Set(state.done);
  for (const node of nodes) if (node !== null) done.add(node);
  return done;
}

// Pure reducer: one WebSocket event in, the next state out. Any event for the
// prompt proves the socket is live again, so it also clears the stale flag.
export function reduce(state: PromptState, event: ComfyEvent): PromptState {
  if (isTerminal(state.phase)) return state;
  const live = { ...state, stale: false };
  switch (event.type) {
    case 'execution_start':
      return { ...live, phase: 'running' };
    case 'execution_cached':
      return { ...live, phase: 'running', done: withDone(state, event.data.nodes) };
    case 'executing':
      // A null node is the legacy "prompt finished" signal.
      if (event.data.node === null) {
        return {
          ...live,
          phase: 'succeeded',
          done: withDone(state, [state.currentNode]),
          currentNode: null,
        };
      }
      return {
        ...live,
        phase: 'running',
        done: withDone(state, [state.currentNode === event.data.node ? null : state.currentNode]),
        currentNode: event.data.node,
        nodeFraction: state.currentNode === event.data.node ? state.nodeFraction : 0,
      };
    case 'progress': {
      const fraction =
        event.data.max > 0 ? Math.min(1, Math.max(0, event.data.value / event.data.max)) : 0;
      return { ...live, phase: 'running', nodeFraction: fraction };
    }
    case 'executed':
      return { ...live, done: withDone(state, [event.data.node]) };
    case 'execution_success':
      return { ...live, phase: 'succeeded', currentNode: null };
    case 'execution_interrupted':
      return { ...live, phase: 'interrupted', currentNode: null };
    case 'execution_error': {
      const { node_id, node_type, exception_message, exception_type } = event.data;
      const where = node_id ? ` in node ${node_id}${node_type ? ` (${node_type})` : ''}` : '';
      const what = exception_message?.trim() || exception_type || 'unknown error';
      return {
        ...live,
        phase: 'failed',
        currentNode: null,
        error: { message: `ComfyUI failed${where}: ${what}`, nodeId: node_id, nodeType: node_type },
      };
    }
  }
}

// Capped below 1 so the bar only completes once outputs are actually stored.
export function progressOf(state: PromptState): number {
  if (state.nodesTotal <= 0) return 0;
  const current =
    state.currentNode !== null && !state.done.has(state.currentNode) ? state.nodeFraction : 0;
  return Math.min(0.99, (state.done.size + current) / state.nodesTotal);
}

// Mutable registry of live prompts keyed by prompt_id; routing lives here so
// the reducer above stays pure.
export class PromptTracker {
  private readonly states = new Map<string, PromptState>();

  track(promptId: string, nodesTotal: number): void {
    this.states.set(promptId, initialState(nodesTotal));
  }

  get(promptId: string): PromptState | undefined {
    return this.states.get(promptId);
  }

  apply(event: ComfyEvent): void {
    const state = this.states.get(event.data.prompt_id);
    if (state) this.states.set(event.data.prompt_id, reduce(state, event));
  }

  rekey(from: string, to: string): void {
    const state = this.states.get(from);
    if (!state || from === to) return;
    this.states.delete(from);
    this.states.set(to, state);
  }

  markStale(promptId?: string): void {
    for (const [id, state] of this.states) {
      if ((promptId === undefined || id === promptId) && !isTerminal(state.phase)) {
        this.states.set(id, { ...state, stale: true });
      }
    }
  }

  settle(promptId: string, phase: PromptPhase, error: PromptError | null = null): void {
    const state = this.states.get(promptId);
    if (state)
      this.states.set(promptId, { ...state, phase, error, stale: false, currentNode: null });
  }

  forget(promptId: string): void {
    this.states.delete(promptId);
  }

  hasActive(): boolean {
    for (const state of this.states.values()) if (!isTerminal(state.phase)) return true;
    return false;
  }
}
