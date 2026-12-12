import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { fakePng, fakeWebm, seedOf } from './images.js';
import { buildObjectInfo, DEFAULT_MODELS, type ComboStyle, type GraphNode } from './nodes.js';
import { handleRequest } from './routes.js';
import { getScenario, pickScenario, type Scenario } from './scenario.js';

export interface FakeOptions {
  port?: number;
  // Delay between replayed messages in auto mode; manual mode waits for step().
  stepDelayMs?: number;
  mode?: 'auto' | 'manual';
  models?: Record<string, string[]>;
  missingNodes?: string[];
  comboStyle?: ComboStyle;
  // When set, every HTTP request and WS upgrade must carry this header.
  auth?: { name: string; value: string };
  version?: string;
}

export interface Run {
  promptId: string;
  clientId: string;
  graph: Record<string, GraphNode>;
  scenario: Scenario;
  index: number;
  currentNode: string | null;
  executed: string[];
  messages: [string, Record<string, unknown>][];
  timer: NodeJS.Timeout | null;
}

export interface HistoryRecord {
  prompt: [number, string, Record<string, unknown>, { client_id: string }, string[]];
  outputs: Record<string, unknown>;
  status: {
    status_str: 'success' | 'error';
    completed: boolean;
    messages: [string, Record<string, unknown>][];
  };
}

export interface LogEntry {
  method: string;
  url: string;
  body?: unknown;
}

const TERMINAL = new Set(['execution_success', 'execution_error', 'execution_interrupted']);
const RECORDED = new Set([
  'execution_start',
  'execution_cached',
  'execution_success',
  'execution_error',
  'execution_interrupted',
]);

// A fake ComfyUI for tests: real HTTP + WebSocket transport, recorded message
// sequences, configurable installed models/nodes. It is NOT ComfyUI — no
// Python, no models, no inference; outputs are deterministic stand-in bytes.
export class FakeComfyServer {
  readonly log: LogEntry[] = [];
  readonly uploads = new Map<string, Uint8Array>();
  readonly outputs = new Map<string, Uint8Array>();
  readonly history = new Map<string, HistoryRecord>();
  readonly sockets = new Map<string, WebSocket>();
  installed: Record<string, string[]>;
  missingNodes: Set<string>;
  mode: 'auto' | 'manual';
  stepDelayMs: number;
  forcedScenario: string | null = null;
  pending: Run[] = [];
  active: Run | null = null;
  port = 0;
  private http: Server | null = null;
  private wss: WebSocketServer | null = null;
  private counter = 0;

  constructor(readonly options: FakeOptions = {}) {
    this.installed = structuredClone(options.models ?? DEFAULT_MODELS);
    this.missingNodes = new Set(options.missingNodes ?? []);
    this.mode = options.mode ?? 'auto';
    this.stepDelayMs = options.stepDelayMs ?? 5;
  }

  get baseUrl(): string {
    return `http://127.0.0.1:${this.port}`;
  }

  get version(): string {
    return this.options.version ?? '0.3.60-fake';
  }

  objectInfo(): Record<string, unknown> {
    return buildObjectInfo(
      this.installed,
      this.missingNodes,
      [...this.uploads.keys()],
      this.options.comboStyle ?? 'classic',
    );
  }

  async start(): Promise<number> {
    const http = createServer((req, res) => {
      handleRequest(this, req, res).catch(() => {
        if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'fake server failure' }));
      });
    });
    const wss = new WebSocketServer({
      server: http,
      path: '/ws',
      verifyClient: ({ req }, done) => done(this.authOk(req.headers)),
    });
    wss.on('connection', (socket, req) => this.onConnection(socket, req.url ?? '/ws'));
    this.http = http;
    this.wss = wss;
    await new Promise<void>((resolve) => http.listen(this.options.port ?? 0, '127.0.0.1', resolve));
    const address = http.address();
    this.port = typeof address === 'object' && address !== null ? address.port : 0;
    return this.port;
  }

  async stop(): Promise<void> {
    for (const run of [this.active, ...this.pending]) if (run?.timer) clearTimeout(run.timer);
    this.active = null;
    this.pending = [];
    for (const socket of this.sockets.values()) socket.terminate();
    this.sockets.clear();
    await new Promise<void>((resolve) => (this.wss ? this.wss.close(() => resolve()) : resolve()));
    await new Promise<void>((resolve) =>
      this.http ? this.http.close(() => resolve()) : resolve(),
    );
    this.wss = null;
    this.http = null;
  }

  authOk(headers: Record<string, unknown>): boolean {
    const auth = this.options.auth;
    if (!auth) return true;
    return headers[auth.name.toLowerCase()] === auth.value;
  }

  hasClient(clientId: string): boolean {
    return this.sockets.has(clientId);
  }

  // Abruptly closes every socket, simulating a network drop mid-run.
  dropClients(): void {
    for (const socket of this.sockets.values()) socket.terminate();
    this.sockets.clear();
  }

  send(clientId: string, type: string, data: Record<string, unknown>): void {
    this.sockets.get(clientId)?.send(JSON.stringify({ type, data }));
  }

  enqueue(promptId: string, clientId: string, graph: Record<string, GraphNode>): void {
    const scenario = this.forcedScenario ? getScenario(this.forcedScenario) : pickScenario(graph);
    this.pending.push({
      promptId,
      clientId,
      graph,
      scenario,
      index: 0,
      currentNode: null,
      executed: [],
      messages: [],
      timer: null,
    });
    if (!this.active) this.startNext();
  }

  // Manual mode: emit exactly one message of the active run. Returns false
  // when nothing is running.
  step(): boolean {
    if (!this.active) return false;
    this.advance(this.active);
    return true;
  }

  interrupt(promptId?: string): void {
    if (this.active && (promptId === undefined || this.active.promptId === promptId)) {
      const run = this.active;
      if (run.timer) clearTimeout(run.timer);
      this.emit(run, 'execution_interrupted', {
        node_id: run.currentNode ?? '',
        executed: run.executed,
      });
      return;
    }
    this.pending = this.pending.filter((run) => run.promptId !== promptId);
  }

  deleteQueued(ids: string[]): void {
    this.pending = this.pending.filter((run) => !ids.includes(run.promptId));
  }

  private startNext(): void {
    this.active = this.pending.shift() ?? null;
    if (this.active) this.schedule(this.active);
  }

  private schedule(run: Run): void {
    if (this.mode !== 'auto') return;
    const delay = run.scenario.steps[run.index]?.delayMs ?? this.stepDelayMs;
    run.timer = setTimeout(() => this.advance(run), delay);
    run.timer.unref();
  }

  private advance(run: Run): void {
    if (run !== this.active) return;
    const step = run.scenario.steps[run.index];
    if (!step) return;
    run.index += 1;
    this.emit(run, step.type, step.data);
    if (this.active === run) this.schedule(run);
  }

  private emit(run: Run, type: string, data: Record<string, unknown>): void {
    const payload = { ...data, prompt_id: run.promptId };
    if (type === 'executing') run.currentNode = typeof data.node === 'string' ? data.node : null;
    if (type === 'executed' && typeof data.node === 'string') run.executed.push(data.node);
    if (RECORDED.has(type)) run.messages.push([type, payload]);
    if (TERMINAL.has(type)) {
      this.finalize(run, type);
      this.send(run.clientId, type, payload);
      this.active = null;
      this.startNext();
      return;
    }
    this.send(run.clientId, type, payload);
  }

  // History and output files exist before the terminal event is sent, so a
  // client that reacts to execution_success can immediately fetch /history.
  private finalize(run: Run, terminal: string): void {
    const success = terminal === 'execution_success';
    for (const node of Object.values(run.scenario.outputs)) {
      for (const file of node.images) {
        const key = `${file.type}/${file.subfolder}/${file.filename}`;
        const seed = seedOf(`${run.promptId}:${file.filename}`);
        this.outputs.set(key, file.filename.endsWith('.webm') ? fakeWebm(seed) : fakePng(seed));
      }
    }
    this.history.set(run.promptId, {
      prompt: [
        this.counter,
        run.promptId,
        run.graph,
        { client_id: run.clientId },
        Object.keys(run.scenario.outputs),
      ],
      outputs: run.scenario.outputs,
      status: {
        status_str: success ? 'success' : 'error',
        completed: success,
        messages: run.messages,
      },
    });
  }

  private onConnection(socket: WebSocket, url: string): void {
    const clientId = new URL(url, 'http://localhost').searchParams.get('clientId') || randomUUID();
    this.sockets.get(clientId)?.terminate();
    this.sockets.set(clientId, socket);
    socket.on('close', () => {
      if (this.sockets.get(clientId) === socket) this.sockets.delete(clientId);
    });
    socket.on('error', () => undefined);
    const queueRemaining = this.pending.length + (this.active ? 1 : 0);
    this.send(clientId, 'status', {
      status: { exec_info: { queue_remaining: queueRemaining } },
      sid: clientId,
    });
    // Real ComfyUI re-sends the current node on reconnect, without prompt_id.
    if (this.active && this.active.clientId === clientId && this.active.currentNode !== null) {
      this.send(clientId, 'executing', { node: this.active.currentNode });
    }
  }
}
