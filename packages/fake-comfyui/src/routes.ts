import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { validatePrompt, type GraphNode } from './nodes.js';
import type { FakeComfyServer } from './server.js';

const MAX_BODY_BYTES = 60 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const promptBodySchema = z.object({
  prompt: z.record(
    z.string(),
    z.object({ class_type: z.string(), inputs: z.record(z.string(), z.unknown()).default({}) }),
  ),
  client_id: z.string().optional(),
  prompt_id: z.string().optional(),
});

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string);
    size += buffer.length;
    if (size > MAX_BODY_BYTES) throw new Error('body too large');
    chunks.push(buffer);
  }
  return Buffer.concat(chunks);
}

// Routes verified against the ComfyUI server (read only): /system_stats,
// /object_info, /prompt, /history, /view, /upload/image, /interrupt, /queue.
export async function handleRequest(
  server: FakeComfyServer,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const path = url.pathname;
  const method = req.method ?? 'GET';
  if (!server.authOk(req.headers)) {
    json(res, 401, { error: 'Unauthorized' });
    return;
  }

  if (method === 'GET' && path === '/system_stats') {
    server.log.push({ method, url: path });
    json(res, 200, {
      system: {
        os: 'nt',
        comfyui_version: server.version,
        python_version: '3.12.0 (fake)',
        ram_total: 32 * 2 ** 30,
        ram_free: 16 * 2 ** 30,
      },
      devices: [
        {
          name: 'Fake GPU (24 GB)',
          type: 'cuda',
          index: 0,
          vram_total: 24 * 2 ** 30,
          vram_free: 20 * 2 ** 30,
        },
      ],
    });
    return;
  }

  if (method === 'GET' && path === '/object_info') {
    server.log.push({ method, url: path });
    json(res, 200, server.objectInfo());
    return;
  }

  if (method === 'GET' && path.startsWith('/object_info/')) {
    const classType = decodeURIComponent(path.slice('/object_info/'.length));
    server.log.push({ method, url: path });
    const info = server.objectInfo();
    json(res, 200, classType in info ? { [classType]: info[classType] } : {});
    return;
  }

  if (method === 'POST' && path === '/prompt') {
    const body = promptBodySchema.safeParse(JSON.parse((await readBody(req)).toString('utf8')));
    server.log.push({ method, url: path, body: body.success ? body.data : undefined });
    if (!body.success) {
      json(res, 400, {
        error: {
          type: 'invalid_json',
          message: 'Invalid prompt body',
          details: '',
          extra_info: {},
        },
        node_errors: {},
      });
      return;
    }
    const graph: Record<string, GraphNode> = body.data.prompt;
    const nodeErrors = validatePrompt(graph, server.objectInfo());
    if (Object.keys(nodeErrors).length > 0) {
      json(res, 400, {
        error: {
          type: 'prompt_outputs_failed_validation',
          message: 'Prompt outputs failed validation',
          details: '',
          extra_info: {},
        },
        node_errors: nodeErrors,
      });
      return;
    }
    let promptId = body.data.prompt_id;
    if (promptId === undefined) promptId = randomUUID();
    else if (!UUID.test(promptId)) {
      json(res, 400, {
        error: {
          type: 'invalid_prompt_id',
          message: 'prompt_id must be a valid UUID',
          details: '',
          extra_info: {},
        },
        node_errors: {},
      });
      return;
    }
    server.enqueue(promptId, body.data.client_id ?? '', graph);
    json(res, 200, { prompt_id: promptId, number: server.history.size, node_errors: {} });
    return;
  }

  if (method === 'GET' && path.startsWith('/history/')) {
    const promptId = decodeURIComponent(path.slice('/history/'.length));
    server.log.push({ method, url: path });
    const entry = server.history.get(promptId);
    json(res, 200, entry ? { [promptId]: entry } : {});
    return;
  }

  if (method === 'GET' && path === '/view') {
    const filename = url.searchParams.get('filename') ?? '';
    const subfolder = url.searchParams.get('subfolder') ?? '';
    const type = url.searchParams.get('type') ?? 'output';
    server.log.push({ method, url: path });
    const key = `${type}/${subfolder}/${filename}`;
    const bytes = type === 'input' ? server.uploads.get(filename) : server.outputs.get(key);
    if (!bytes) {
      json(res, 404, { error: 'not found' });
      return;
    }
    const mime = filename.endsWith('.webm')
      ? 'video/webm'
      : filename.endsWith('.png')
        ? 'image/png'
        : 'application/octet-stream';
    res.writeHead(200, { 'content-type': mime });
    res.end(Buffer.from(bytes));
    return;
  }

  if (method === 'POST' && path === '/upload/image') {
    const body = await readBody(req);
    const form = await new Request('http://localhost/upload/image', {
      method: 'POST',
      headers: { 'content-type': req.headers['content-type'] ?? '' },
      body: new Uint8Array(body),
    }).formData();
    const image = form.get('image');
    if (!(image instanceof File)) {
      json(res, 400, { error: 'missing image field' });
      return;
    }
    const name = image.name;
    server.uploads.set(name, new Uint8Array(await image.arrayBuffer()));
    server.log.push({ method, url: path, body: { name, bytes: image.size } });
    json(res, 200, { name, subfolder: '', type: 'input' });
    return;
  }

  if (method === 'POST' && path === '/interrupt') {
    const text = (await readBody(req)).toString('utf8');
    const body = text ? (JSON.parse(text) as { prompt_id?: string }) : {};
    server.log.push({ method, url: path, body });
    server.interrupt(body.prompt_id);
    res.writeHead(200);
    res.end();
    return;
  }

  if (method === 'POST' && path === '/queue') {
    const body = JSON.parse((await readBody(req)).toString('utf8')) as {
      delete?: string[];
      clear?: boolean;
    };
    server.log.push({ method, url: path, body });
    if (body.clear) server.deleteQueued(server.pending.map((run) => run.promptId));
    if (body.delete) server.deleteQueued(body.delete);
    res.writeHead(200);
    res.end();
    return;
  }

  if (method === 'GET' && path === '/queue') {
    server.log.push({ method, url: path });
    const running = server.active ? [[0, server.active.promptId, server.active.graph]] : [];
    const pending = server.pending.map((run, i) => [i + 1, run.promptId, run.graph]);
    json(res, 200, { queue_running: running, queue_pending: pending });
    return;
  }

  json(res, 404, { error: `Unknown route: ${method} ${path}` });
}
