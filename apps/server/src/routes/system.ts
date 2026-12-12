import type { FastifyInstance } from 'fastify';
import { hardwareOverrideSchema } from '@minkai/shared';
import type { Db } from '../db/index.js';
import { readSetting, writeSetting } from '../db/settings.js';
import { LIVE_INTERVAL_MS } from '../hardware/live.js';
import { HARDWARE_OVERRIDE_KEY, type HardwareSystem } from '../hardware/setup.js';

export function registerSystemRoutes(app: FastifyInstance, db: Db, hardware: HardwareSystem): void {
  app.get('/api/system/profile', async () => hardware.profiler.getProfile());

  app.post('/api/system/refresh', async () => hardware.profiler.refresh());

  app.get('/api/system/override', async () => {
    const raw = await readSetting(db, HARDWARE_OVERRIDE_KEY);
    if (raw === null) return {};
    try {
      return hardwareOverrideSchema.parse(JSON.parse(raw));
    } catch {
      return {};
    }
  });

  app.put('/api/system/override', async (request) => {
    const override = hardwareOverrideSchema.parse(request.body);
    await writeSetting(db, HARDWARE_OVERRIDE_KEY, JSON.stringify(override));
    return override;
  });

  const liveTimers = new Set<NodeJS.Timeout>();
  app.addHook('onClose', async () => {
    for (const timer of liveTimers) clearInterval(timer);
    liveTimers.clear();
  });

  app.get('/api/system/live', async (_request, reply) => {
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
    });
    res.write(': connected\n\n');
    let closed = false;
    const send = async (): Promise<void> => {
      if (closed) return;
      try {
        const stats = await hardware.readLive();
        if (!closed) res.write(`event: stats\ndata: ${JSON.stringify(stats)}\n\n`);
      } catch {
        if (!closed) res.write('event: error\ndata: {"message":"live stats unavailable"}\n\n');
      }
    };
    void send();
    const timer = setInterval(() => void send(), LIVE_INTERVAL_MS);
    liveTimers.add(timer);
    res.on('close', () => {
      closed = true;
      clearInterval(timer);
      liveTimers.delete(timer);
    });
  });
}
