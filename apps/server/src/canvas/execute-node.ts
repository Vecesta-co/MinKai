import { CATALOG } from '@minkai/catalog';
import type { Capability, CreateJobBody, GraphNode } from '@minkai/shared';
import { AppError } from '../errors.js';
import { CanceledError, type NodeValue, type RunnerDeps } from './types.js';

export interface ExecuteOptions {
  cancelled(): boolean;
  onJob(jobId: string): void;
  projectId?: string | null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

// Runs one node against its resolved inputs. Generation nodes (model/video/
// upscale) queue a job on the same engine Studio uses and poll it to completion;
// the rest are pure transforms or pass-throughs.
export async function executeNode(
  node: GraphNode,
  inputs: Record<string, NodeValue>,
  deps: RunnerDeps,
  opts: ExecuteOptions,
): Promise<NodeValue> {
  switch (node.type) {
    case 'prompt':
      return { text: text(node.data.text) };
    case 'image-input': {
      const assetId = text(node.data.assetId);
      if (!assetId)
        throw new AppError(400, 'MISSING_INPUT', 'Image Input node has no asset selected.');
      return { assetIds: [assetId], kind: 'image' };
    }
    case 'enhance': {
      const prompt = inputs.text?.text ?? text(node.data.text);
      const mode = node.data.mode === 'video' ? 'video' : 'image';
      return { text: await deps.enhance(prompt, mode) };
    }
    case 'preview':
    case 'output': {
      const value = inputs.image ?? inputs.video;
      if (!value)
        throw new AppError(400, 'MISSING_INPUT', 'Connect an image or video to this node.');
      return value;
    }
    case 'model':
    case 'video':
    case 'upscale':
      return runGeneration(node, inputs, deps, opts);
  }
}

function resolveCapability(
  node: GraphNode,
  caps: readonly Capability[],
  hasImage: boolean,
): Capability {
  if (node.type === 'upscale') return 'upscale';
  if (node.type === 'video') return hasImage ? 'image-to-video' : 'text-to-video';
  if (hasImage) {
    const edit = caps.find((c) => c === 'image-to-image' || c === 'image-to-video');
    if (edit) return edit;
  }
  return caps[0] ?? 'text-to-image';
}

async function runGeneration(
  node: GraphNode,
  inputs: Record<string, NodeValue>,
  deps: RunnerDeps,
  opts: ExecuteOptions,
): Promise<NodeValue> {
  const modelId = text(node.data.modelId);
  const catalog = CATALOG.find((model) => model.id === modelId);
  if (!catalog)
    throw new AppError(400, 'UNKNOWN_MODEL', `Unknown model: ${modelId || '(none selected)'}.`);
  const imageValue = inputs.image;
  const hasImage = (imageValue?.assetIds?.length ?? 0) > 0;
  const capability = resolveCapability(node, catalog.capabilities, hasImage);
  if (!catalog.capabilities.includes(capability)) {
    throw new AppError(
      400,
      'UNSUPPORTED_CAPABILITY',
      `Model ${modelId} does not support ${capability}.`,
    );
  }
  const prompt = (inputs.prompt?.text ?? text(node.data.prompt)).trim();
  if (!prompt)
    throw new AppError(400, 'MISSING_PROMPT', 'Connect a Prompt node or enter prompt text.');
  const dataParams = (node.data.params ?? {}) as Record<string, unknown>;
  const seed =
    typeof inputs.seed?.number === 'number'
      ? inputs.seed.number
      : typeof node.data.seed === 'number'
        ? node.data.seed
        : undefined;
  const body: CreateJobBody = {
    projectId: opts.projectId ?? null,
    providerId: catalog.provider,
    modelId,
    capability,
    prompt,
    negativePrompt: text(node.data.negativePrompt) || undefined,
    params: { ...catalog.defaults, ...dataParams },
    inputs: imageValue?.assetIds ?? [],
    seed,
  };
  const job = await deps.createJob(body);
  opts.onJob(job.id);
  const assetIds = await waitForJob(job.id, deps, opts);
  return { assetIds, kind: capability.includes('video') ? 'video' : 'image' };
}

async function waitForJob(
  jobId: string,
  deps: RunnerDeps,
  opts: ExecuteOptions,
): Promise<string[]> {
  const pollMs = deps.pollMs ?? 250;
  const deadline = deps.now() + (deps.jobTimeoutMs ?? 120000);
  for (;;) {
    if (opts.cancelled()) {
      await deps.cancelJob(jobId);
      throw new CanceledError();
    }
    const job = await deps.getJob(jobId);
    if (!job) throw new AppError(500, 'JOB_NOT_FOUND', `Job ${jobId} disappeared.`);
    if (job.status === 'succeeded') return deps.assetsForJob(jobId);
    if (job.status === 'failed')
      throw new AppError(502, 'GENERATION_FAILED', job.error ?? 'Generation failed.');
    if (job.status === 'canceled') throw new CanceledError();
    if (deps.now() >= deadline) {
      await deps.cancelJob(jobId);
      throw new AppError(504, 'JOB_TIMEOUT', 'Generation timed out.');
    }
    await deps.sleep(pollMs);
  }
}
