import type { ServerResponse } from 'node:http';

export interface SseEvent {
  id: number;
  event: string;
  data: unknown;
}

function writeEvent(res: ServerResponse, event: SseEvent): void {
  res.write(`id: ${event.id}\nevent: ${event.event}\ndata: ${JSON.stringify(event.data)}\n\n`);
}

export class SseManager {
  private readonly clients = new Set<ServerResponse>();
  private readonly buffer: SseEvent[] = [];
  private nextId = 1;
  private timer: NodeJS.Timeout | undefined;

  constructor(
    private readonly heartbeatMs: number,
    private readonly bufferSize = 100,
  ) {}

  get clientCount(): number {
    return this.clients.size;
  }

  start(): void {
    this.timer = setInterval(() => {
      for (const client of this.clients) client.write(': hb\n\n');
    }, this.heartbeatMs);
    this.timer.unref();
  }

  addClient(res: ServerResponse, lastEventId?: string): void {
    res.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
    });
    res.write(': connected\n\n');
    const parsed = lastEventId === undefined ? Number.NaN : Number(lastEventId);
    if (Number.isInteger(parsed)) {
      for (const event of this.buffer) {
        if (event.id > parsed) writeEvent(res, event);
      }
    }
    this.clients.add(res);
    res.on('close', () => {
      this.clients.delete(res);
    });
  }

  broadcast(event: string, data: unknown): SseEvent {
    const entry: SseEvent = { id: this.nextId, event, data };
    this.nextId += 1;
    this.buffer.push(entry);
    if (this.buffer.length > this.bufferSize) this.buffer.shift();
    for (const client of this.clients) writeEvent(client, entry);
    return entry;
  }

  close(): void {
    if (this.timer) clearInterval(this.timer);
    for (const client of this.clients) client.end();
    this.clients.clear();
  }
}
