import WebSocket from 'ws';
import { parseWsEvent, type ComfyEvent } from './schemas.js';

// Minimal surface MinKai needs from a socket, so tests can inject a stub and
// production uses `ws` (MIT).
export interface SocketLike {
  on(event: 'open', listener: () => void): unknown;
  on(event: 'message', listener: (data: WebSocket.RawData, isBinary: boolean) => void): unknown;
  on(event: 'close', listener: () => void): unknown;
  on(event: 'error', listener: (error: Error) => void): unknown;
  close(): void;
}

export type SocketFactory = (url: string, headers: Record<string, string>) => SocketLike;

// 16 MiB covers ComfyUI's largest text frames; binary preview frames are ignored.
const MAX_PAYLOAD = 16 * 1024 * 1024;

export const defaultSocketFactory: SocketFactory = (url, headers) =>
  new WebSocket(url, { headers, followRedirects: false, maxPayload: MAX_PAYLOAD });

export interface ComfySocketOptions {
  url: string;
  headers: Record<string, string>;
  factory?: SocketFactory;
  onEvent(event: ComfyEvent): void;
  onDisconnect(): void;
  // Reconnects only while this returns true, so an idle MinKai does not hammer
  // a stopped ComfyUI.
  shouldReconnect(): boolean;
  backoffBaseMs?: number;
  backoffCapMs?: number;
}

function frameText(data: WebSocket.RawData): string {
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf8');
  return Buffer.from(data as ArrayBuffer).toString('utf8');
}

// Keeps one socket open under a fixed clientId. ComfyUI routes a prompt's
// progress to the client_id it was queued with, so reconnecting with the same
// URL resumes the event stream (the server re-sends the current `executing`).
export class ComfySocket {
  private socket: SocketLike | null = null;
  private open = false;
  private closed = false;
  private attempt = 0;
  private retryTimer: NodeJS.Timeout | undefined;
  private waiters: ((open: boolean) => void)[] = [];
  private readonly factory: SocketFactory;
  private readonly baseMs: number;
  private readonly capMs: number;

  constructor(private readonly options: ComfySocketOptions) {
    this.factory = options.factory ?? defaultSocketFactory;
    this.baseMs = options.backoffBaseMs ?? 250;
    this.capMs = options.backoffCapMs ?? 5_000;
  }

  get isOpen(): boolean {
    return this.open;
  }

  connect(): void {
    if (this.closed || this.socket !== null) return;
    clearTimeout(this.retryTimer);
    this.retryTimer = undefined;
    const socket = this.factory(this.options.url, this.options.headers);
    this.socket = socket;
    socket.on('open', () => {
      this.open = true;
      this.attempt = 0;
      this.flushWaiters(true);
    });
    socket.on('message', (data, isBinary) => {
      if (isBinary) return;
      const event = parseWsEvent(frameText(data));
      if (event) this.options.onEvent(event);
    });
    // 'error' is always followed by 'close' in ws; recovery happens there.
    socket.on('error', () => undefined);
    socket.on('close', () => this.handleClose(socket));
  }

  // Resolves true once open, false on timeout or failure; never rejects, since
  // a prompt can still complete and be confirmed through /history.
  waitOpen(timeoutMs: number): Promise<boolean> {
    if (this.open) return Promise.resolve(true);
    this.connect();
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.waiters = this.waiters.filter((waiter) => waiter !== done);
        resolve(false);
      }, timeoutMs);
      const done = (open: boolean): void => {
        clearTimeout(timer);
        resolve(open);
      };
      this.waiters.push(done);
    });
  }

  close(): void {
    this.closed = true;
    clearTimeout(this.retryTimer);
    this.flushWaiters(false);
    this.socket?.close();
    this.socket = null;
    this.open = false;
  }

  private handleClose(socket: SocketLike): void {
    if (this.socket !== socket) return;
    const wasOpen = this.open;
    this.socket = null;
    this.open = false;
    if (!wasOpen) this.flushWaiters(false);
    if (this.closed) return;
    this.options.onDisconnect();
    if (!this.options.shouldReconnect()) return;
    const delay = Math.min(this.capMs, this.baseMs * 2 ** this.attempt);
    this.attempt += 1;
    this.retryTimer = setTimeout(() => this.connect(), delay);
    this.retryTimer.unref();
  }

  private flushWaiters(open: boolean): void {
    const waiters = this.waiters;
    this.waiters = [];
    for (const waiter of waiters) waiter(open);
  }
}
