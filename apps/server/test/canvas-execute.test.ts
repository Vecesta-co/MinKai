import { describe, expect, it, vi } from 'vitest';
import type { CreateJobBody, GraphNode, Job, JobStatus } from '@minkai/shared';
import { AppError } from '../src/errors.js';
import { MemoryCache } from '../src/canvas/cache.js';
import { executeNode, type ExecuteOptions } from '../src/canvas/execute-node.js';
import { CanceledError, type RunnerDeps } from '../src/canvas/types.js';

function job(status: JobStatus, overrides: Partial<Job> = {}): Job {
  return {
    id: 'j1',
    projectId: null,
    providerId: 'mock-local',
    modelId: 'sd-1.5',
    capability: 'text-to-image',
    status,
    progress: status === 'succeeded' ? 1 : 0,
    attempts: 1,
    input: {},
    error: null,
    errorCode: null,
    cost: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeDeps(overrides: Partial<RunnerDeps> = {}): RunnerDeps {
  return {
    createJob: vi.fn(async () => job('queued')),
    getJob: vi.fn(async () => job('succeeded')),
    cancelJob: vi.fn(async () => undefined),
    assetsForJob: vi.fn(async () => ['a1']),
    enhance: vi.fn(async (prompt: string) => `enhanced:${prompt}`),
    cache: new MemoryCache(),
    emit: vi.fn(),
    sleep: vi.fn(async () => undefined),
    now: () => 0,
    pollMs: 1,
    jobTimeoutMs: 1000,
    ...overrides,
  };
}

const opts = (
  cancelled: () => boolean = () => false,
  onJob: (id: string) => void = () => {},
): ExecuteOptions => ({
  cancelled,
  onJob,
  projectId: null,
});

const node = (type: GraphNode['type'], data: Record<string, unknown> = {}): GraphNode => ({
  id: 'n',
  type,
  position: { x: 0, y: 0 },
  data,
});

const lastBody = (deps: RunnerDeps): CreateJobBody => {
  const mock = deps.createJob as ReturnType<typeof vi.fn>;
  return mock.mock.calls[0]?.[0] as CreateJobBody;
};

describe('executeNode transforms', () => {
  it('prompt returns its text', async () => {
    expect(await executeNode(node('prompt', { text: 'hi' }), {}, makeDeps(), opts())).toEqual({
      text: 'hi',
    });
  });

  it('image-input returns the selected asset and rejects a missing one', async () => {
    expect(
      await executeNode(node('image-input', { assetId: 'a9' }), {}, makeDeps(), opts()),
    ).toEqual({ assetIds: ['a9'], kind: 'image' });
    await expect(executeNode(node('image-input'), {}, makeDeps(), opts())).rejects.toThrow(
      AppError,
    );
  });

  it('enhance calls the LLM helper with the right mode', async () => {
    const deps = makeDeps();
    const out = await executeNode(node('enhance'), { text: { text: 'a dog' } }, deps, opts());
    expect(out).toEqual({ text: 'enhanced:a dog' });
    expect(deps.enhance).toHaveBeenCalledWith('a dog', 'image');
    await executeNode(node('enhance', { mode: 'video' }), { text: { text: 'run' } }, deps, opts());
    expect(deps.enhance).toHaveBeenLastCalledWith('run', 'video');
  });

  it('preview/output pass through image or video and reject empty input', async () => {
    const image = { assetIds: ['a1'], kind: 'image' as const };
    expect(await executeNode(node('output'), { image }, makeDeps(), opts())).toEqual(image);
    const video = { assetIds: ['v1'], kind: 'video' as const };
    expect(await executeNode(node('preview'), { video }, makeDeps(), opts())).toEqual(video);
    await expect(executeNode(node('preview'), {}, makeDeps(), opts())).rejects.toThrow(AppError);
  });
});

describe('executeNode generation', () => {
  it('queues a text-to-image job on the catalog provider and returns its assets', async () => {
    const deps = makeDeps();
    const onJob = vi.fn();
    const out = await executeNode(
      node('model', {
        modelId: 'sd-1.5',
        params: { width: 64, height: 64, steps: 4, guidance: 7 },
      }),
      { prompt: { text: 'a harbor' } },
      deps,
      opts(() => false, onJob),
    );
    expect(out).toEqual({ assetIds: ['a1'], kind: 'image' });
    expect(onJob).toHaveBeenCalledWith('j1');
    const body = lastBody(deps);
    expect(body.providerId).toBe('mock-local');
    expect(body.capability).toBe('text-to-image');
    expect(body.prompt).toBe('a harbor');
    expect(body.params).toMatchObject({ width: 64, steps: 4 });
  });

  it('preserves the generation node negative prompt', async () => {
    const deps = makeDeps();
    await executeNode(
      node('model', { modelId: 'sd-1.5', negativePrompt: 'blurry, cluttered' }),
      { prompt: { text: 'a harbor' } },
      deps,
      opts(),
    );
    expect(lastBody(deps).negativePrompt).toBe('blurry, cluttered');
  });

  it('picks image-to-image when an image is connected to an edit model', async () => {
    const deps = makeDeps();
    await executeNode(
      node('model', { modelId: 'comfyui-sd15-i2i' }),
      { prompt: { text: 'repaint' }, image: { assetIds: ['in1'], kind: 'image' } },
      deps,
      opts(),
    );
    expect(lastBody(deps).capability).toBe('image-to-image');
    expect(lastBody(deps).inputs).toEqual(['in1']);
  });

  it('video node chooses text-to-video or image-to-video and tags kind video', async () => {
    const t2v = makeDeps();
    const out = await executeNode(
      node('video', { modelId: 'comfyui-wan22-t2v' }),
      { prompt: { text: 'waves' } },
      t2v,
      opts(),
    );
    expect(lastBody(t2v).capability).toBe('text-to-video');
    expect(out.kind).toBe('video');
    const i2v = makeDeps();
    await executeNode(
      node('video', { modelId: 'comfyui-wan22-i2v' }),
      { prompt: { text: 'waves' }, image: { assetIds: ['in1'], kind: 'image' } },
      i2v,
      opts(),
    );
    expect(lastBody(i2v).capability).toBe('image-to-video');
  });

  it('prefers a connected seed over node data', async () => {
    const deps = makeDeps();
    await executeNode(
      node('model', { modelId: 'sd-1.5', seed: 7 }),
      { prompt: { text: 'x' }, seed: { number: 42 } },
      deps,
      opts(),
    );
    expect(lastBody(deps).seed).toBe(42);
  });

  it('rejects unknown models, unsupported capabilities and empty prompts', async () => {
    await expect(
      executeNode(
        node('model', { modelId: 'nope' }),
        { prompt: { text: 'x' } },
        makeDeps(),
        opts(),
      ),
    ).rejects.toThrow(/Unknown model/);
    await expect(
      executeNode(
        node('upscale', { modelId: 'sd-1.5' }),
        { image: { assetIds: ['a'], kind: 'image' } },
        makeDeps(),
        opts(),
      ),
    ).rejects.toThrow(/does not support upscale/);
    await expect(
      executeNode(node('model', { modelId: 'sd-1.5' }), {}, makeDeps(), opts()),
    ).rejects.toThrow(/Prompt/);
  });

  it('surfaces a failed job as a generation error', async () => {
    const deps = makeDeps({ getJob: vi.fn(async () => job('failed', { error: 'boom' })) });
    await expect(
      executeNode(node('model', { modelId: 'sd-1.5' }), { prompt: { text: 'x' } }, deps, opts()),
    ).rejects.toThrow(/boom/);
  });

  it('cancels the child job and throws CanceledError when aborted', async () => {
    const deps = makeDeps({ getJob: vi.fn(async () => job('running')) });
    await expect(
      executeNode(
        node('model', { modelId: 'sd-1.5' }),
        { prompt: { text: 'x' } },
        deps,
        opts(() => true),
      ),
    ).rejects.toBeInstanceOf(CanceledError);
    expect(deps.cancelJob).toHaveBeenCalledWith('j1');
  });

  it('times out a job that never completes', async () => {
    let clock = 0;
    const deps = makeDeps({
      getJob: vi.fn(async () => job('running')),
      sleep: vi.fn(async () => {
        clock += 5000;
      }),
      now: () => clock,
      jobTimeoutMs: 1000,
    });
    await expect(
      executeNode(node('model', { modelId: 'sd-1.5' }), { prompt: { text: 'x' } }, deps, opts()),
    ).rejects.toThrow(/timed out/);
    expect(deps.cancelJob).toHaveBeenCalledWith('j1');
  });

  it('polls until the job succeeds', async () => {
    const getJob = vi
      .fn(async () => job('running'))
      .mockResolvedValueOnce(job('running'))
      .mockResolvedValue(job('succeeded'));
    const deps = makeDeps({ getJob });
    const out = await executeNode(
      node('model', { modelId: 'sd-1.5' }),
      { prompt: { text: 'x' } },
      deps,
      opts(),
    );
    expect(out.assetIds).toEqual(['a1']);
    expect(getJob.mock.calls.length).toBeGreaterThanOrEqual(2);
  });
});
