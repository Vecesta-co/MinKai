import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { FakeComfyServer } from '../src/server.js';
import { getScenario } from '../src/scenario.js';
import { fakePng, seedOf } from '../src/images.js';

let server: FakeComfyServer | null = null;

afterEach(async () => {
  await server?.stop();
  server = null;
});

async function start(options = {}): Promise<FakeComfyServer> {
  server = new FakeComfyServer(options);
  await server.start();
  return server;
}

const T2I_GRAPH = {
  '1': {
    class_type: 'CheckpointLoaderSimple',
    inputs: { ckpt_name: 'v1-5-pruned-emaonly-fp16.safetensors' },
  },
  '5': { class_type: 'KSampler', inputs: { sampler_name: 'euler', scheduler: 'normal' } },
  '7': { class_type: 'SaveImage', inputs: { filename_prefix: 'MinKai' } },
};

function collectEvents(
  baseUrl: string,
  clientId: string,
): { events: { type: string; data: Record<string, unknown> }[]; close: () => void } {
  const events: { type: string; data: Record<string, unknown> }[] = [];
  const socket = new WebSocket(`${baseUrl.replace('http', 'ws')}/ws?clientId=${clientId}`);
  socket.on('message', (raw) => {
    const parsed = JSON.parse(raw.toString()) as { type: string; data: Record<string, unknown> };
    events.push(parsed);
  });
  return { events, close: () => socket.terminate() };
}

async function waitFor(predicate: () => boolean, timeoutMs = 4000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('waitFor timed out');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

describe('fake ComfyUI HTTP surface', () => {
  it('reports system stats and device info', async () => {
    const fake = await start();
    const stats = (await (await fetch(`${fake.baseUrl}/system_stats`)).json()) as {
      system: { comfyui_version: string };
      devices: unknown[];
    };
    expect(stats.system.comfyui_version).toBe('0.3.60-fake');
    expect(stats.devices).toHaveLength(1);
  });

  it('serves classic and V3 combo shapes and {} for unknown classes', async () => {
    const classic = await start({ comboStyle: 'classic' });
    const info = (await (
      await fetch(`${classic.baseUrl}/object_info/CheckpointLoaderSimple`)
    ).json()) as Record<string, { input: { required: Record<string, unknown> } }>;
    expect(info.CheckpointLoaderSimple?.input.required.ckpt_name).toEqual([
      ['v1-5-pruned-emaonly-fp16.safetensors'],
      {},
    ]);
    await classic.stop();

    const v3 = await start({ comboStyle: 'v3' });
    const v3Info = (await (await fetch(`${v3.baseUrl}/object_info/VAELoader`)).json()) as Record<
      string,
      { input: { required: Record<string, unknown> } }
    >;
    expect(v3Info.VAELoader?.input.required.vae_name).toEqual([
      'COMBO',
      { options: ['wan2.2_vae.safetensors', 'qwen_image_vae.safetensors'] },
    ]);
    expect(await (await fetch(`${v3.baseUrl}/object_info/NoSuchNode`)).json()).toEqual({});
  });

  it('rejects unknown nodes and unlisted model files with node_errors', async () => {
    const fake = await start();
    const bad = { ...T2I_GRAPH, '9': { class_type: 'TotallyMadeUp', inputs: {} } };
    const res = await fetch(`${fake.baseUrl}/prompt`, {
      method: 'POST',
      body: JSON.stringify({ prompt: bad }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as {
      node_errors: Record<string, { errors: { type: string }[] }>;
    };
    expect(body.node_errors['9']?.errors[0]?.type).toBe('missing_node_type');

    const missingModel = {
      ...T2I_GRAPH,
      '1': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'nope.safetensors' } },
    };
    const res2 = await fetch(`${fake.baseUrl}/prompt`, {
      method: 'POST',
      body: JSON.stringify({ prompt: missingModel }),
    });
    const body2 = (await res2.json()) as {
      node_errors: Record<string, { errors: { type: string; details: string }[] }>;
    };
    expect(body2.node_errors['1']?.errors[0]?.type).toBe('value_not_in_list');
    expect(body2.node_errors['1']?.errors[0]?.details).toContain('nope.safetensors');
  });

  it('requires the auth header when configured', async () => {
    const fake = await start({ auth: { name: 'X-Token', value: 'secret' } });
    expect((await fetch(`${fake.baseUrl}/system_stats`)).status).toBe(401);
    expect(
      (await fetch(`${fake.baseUrl}/system_stats`, { headers: { 'x-token': 'secret' } })).status,
    ).toBe(200);
  });
});

describe('fake ComfyUI runs', () => {
  it('replays a full t2i run, writes history and serves the output PNG', async () => {
    const fake = await start({ stepDelayMs: 1 });
    const { events, close } = collectEvents(fake.baseUrl, 'client-a');
    await waitFor(() => fake.hasClient('client-a'));
    const res = await fetch(`${fake.baseUrl}/prompt`, {
      method: 'POST',
      body: JSON.stringify({ prompt: T2I_GRAPH, client_id: 'client-a' }),
    });
    const { prompt_id: promptId } = (await res.json()) as { prompt_id: string };
    await waitFor(() => events.some((event) => event.type === 'execution_success'));
    close();

    expect(events.map((event) => event.type)).toContain('progress');
    expect(
      events.every((event) => event.data.prompt_id === promptId || event.type === 'status'),
    ).toBe(true);
    const history = (await (await fetch(`${fake.baseUrl}/history/${promptId}`)).json()) as Record<
      string,
      {
        status: { status_str: string };
        outputs: Record<string, { images: { filename: string }[] }>;
      }
    >;
    expect(history[promptId]?.status.status_str).toBe('success');
    const file = history[promptId]?.outputs['7']?.images[0];
    expect(file?.filename).toBe('minkai_t2i_00001_.png');
    const bytes = new Uint8Array(
      await (
        await fetch(`${fake.baseUrl}/view?filename=${file?.filename}&subfolder=&type=output`)
      ).arrayBuffer(),
    );
    expect(bytes.length).toBeGreaterThan(0);
    expect(bytes).toEqual(new Uint8Array(fakePng(seedOf(`${promptId}:${file?.filename}`))));
  });

  it('uploads an input image and serves it back through /view', async () => {
    const fake = await start();
    const png = fakePng(42);
    const form = new FormData();
    form.append('image', new Blob([new Uint8Array(png)], { type: 'image/png' }), 'ref.png');
    form.append('type', 'input');
    const uploaded = (await (
      await fetch(`${fake.baseUrl}/upload/image`, { method: 'POST', body: form })
    ).json()) as { name: string };
    expect(uploaded.name).toBe('ref.png');
    const back = new Uint8Array(
      await (await fetch(`${fake.baseUrl}/view?filename=ref.png&type=input`)).arrayBuffer(),
    );
    expect(back).toEqual(new Uint8Array(png));
  });

  it('interrupts a manual run and records execution_interrupted in history', async () => {
    const fake = await start({ mode: 'manual' });
    const { events, close } = collectEvents(fake.baseUrl, 'client-b');
    await waitFor(() => fake.hasClient('client-b'));
    const res = await fetch(`${fake.baseUrl}/prompt`, {
      method: 'POST',
      body: JSON.stringify({ prompt: T2I_GRAPH, client_id: 'client-b' }),
    });
    const { prompt_id: promptId } = (await res.json()) as { prompt_id: string };
    fake.step(); // execution_start
    fake.step(); // executing node 1
    await fetch(`${fake.baseUrl}/interrupt`, {
      method: 'POST',
      body: JSON.stringify({ prompt_id: promptId }),
    });
    await waitFor(() => events.some((event) => event.type === 'execution_interrupted'));
    close();
    const history = (await (await fetch(`${fake.baseUrl}/history/${promptId}`)).json()) as Record<
      string,
      { status: { status_str: string; messages: [string][] } }
    >;
    expect(history[promptId]?.status.status_str).toBe('error');
    expect(history[promptId]?.status.messages.map((message) => message[0])).toContain(
      'execution_interrupted',
    );
  });

  it('replays the error scenario as a failed run', async () => {
    const fake = await start({ stepDelayMs: 1 });
    fake.forcedScenario = 'error-oom';
    const { events, close } = collectEvents(fake.baseUrl, 'client-c');
    await waitFor(() => fake.hasClient('client-c'));
    const res = await fetch(`${fake.baseUrl}/prompt`, {
      method: 'POST',
      body: JSON.stringify({ prompt: T2I_GRAPH, client_id: 'client-c' }),
    });
    const { prompt_id: promptId } = (await res.json()) as { prompt_id: string };
    await waitFor(() => events.some((event) => event.type === 'execution_error'));
    close();
    const error = events.find((event) => event.type === 'execution_error');
    expect(error?.data.exception_message).toContain('CUDA out of memory');
    const history = (await (await fetch(`${fake.baseUrl}/history/${promptId}`)).json()) as Record<
      string,
      { status: { status_str: string } }
    >;
    expect(history[promptId]?.status.status_str).toBe('error');
  });

  it('deletes a pending prompt from the queue', async () => {
    const fake = await start({ mode: 'manual' });
    const first = (await (
      await fetch(`${fake.baseUrl}/prompt`, {
        method: 'POST',
        body: JSON.stringify({ prompt: T2I_GRAPH }),
      })
    ).json()) as { prompt_id: string };
    const second = (await (
      await fetch(`${fake.baseUrl}/prompt`, {
        method: 'POST',
        body: JSON.stringify({ prompt: T2I_GRAPH }),
      })
    ).json()) as { prompt_id: string };
    expect(fake.pending.map((run) => run.promptId)).toContain(second.prompt_id);
    await fetch(`${fake.baseUrl}/queue`, {
      method: 'POST',
      body: JSON.stringify({ delete: [second.prompt_id] }),
    });
    expect(fake.pending.map((run) => run.promptId)).not.toContain(second.prompt_id);
    expect(fake.active?.promptId).toBe(first.prompt_id);
  });

  it('re-sends the current node on reconnect without a prompt_id', async () => {
    const fake = await start({ mode: 'manual' });
    const first = collectEvents(fake.baseUrl, 'client-d');
    await waitFor(() => fake.hasClient('client-d'));
    await fetch(`${fake.baseUrl}/prompt`, {
      method: 'POST',
      body: JSON.stringify({ prompt: T2I_GRAPH, client_id: 'client-d' }),
    });
    fake.step(); // execution_start
    fake.step(); // executing node 1
    first.close();
    fake.dropClients();
    const again = collectEvents(fake.baseUrl, 'client-d');
    await waitFor(() => again.events.some((event) => event.type === 'executing'));
    again.close();
    const executing = again.events.find((event) => event.type === 'executing');
    expect(executing?.data.node).toBe('1');
    expect(executing?.data.prompt_id).toBeUndefined();
  });
});

describe('recorded scenarios', () => {
  it('every scenario ends in a terminal event and parses', () => {
    for (const id of ['t2i', 'i2i', 't2v', 'i2v', 'anima-t2i', 'error-oom']) {
      const scenario = getScenario(id);
      const last = scenario.steps[scenario.steps.length - 1]?.type;
      expect(['execution_success', 'execution_error']).toContain(last);
    }
  });
});
