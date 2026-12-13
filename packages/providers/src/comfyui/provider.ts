import { randomUUID } from 'node:crypto';
import type { Capability } from '@minkai/shared';
import {
  ANIMA_PROMPT_PREFIX,
  ANIMA_SNAPREF_TEMPLATE_ID,
  injectParams,
  isWorkflowError,
  requiredNodeClasses,
  TEMPLATES,
  type ApiPrompt,
  type WorkflowTemplate,
} from '@minkai/workflows';
import { ProviderError } from '../errors.js';
import type {
  AssetRef,
  GenerationRequest,
  Provider,
  ProviderJobRef,
  ProviderModel,
  ProviderPollResult,
} from '../types.js';
import { ComfyClient, type ComfyClientOptions } from './client.js';
import { discover, type ComfyDiscovery } from './discover.js';
import { collectAssets, historyOutcome } from './outputs.js';
import { applyResolvedModels, preflight, type PreflightResult } from './preflight.js';
import { bypassReferenceNode } from './reference.js';
import { ComfySocket, type SocketFactory } from './socket.js';
import { progressOf, PromptTracker } from './tracker.js';

export interface ComfyUIProviderOptions extends ComfyClientOptions {
  templates?: readonly WorkflowTemplate[];
  socketFactory?: SocketFactory;
  clientId?: string;
  random?: () => number;
  socketWaitMs?: number;
  backoffBaseMs?: number;
  backoffCapMs?: number;
}

const INPUT_EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

// Local adapter for a user-run ComfyUI. Coupling is HTTP + WebSocket only
// (ADR-002): MinKai never imports, bundles or copies ComfyUI code.
export class ComfyUIProvider implements Provider {
  readonly id = 'comfyui';
  readonly displayName = 'ComfyUI (local)';
  readonly kind = 'local' as const;
  readonly client: ComfyClient;
  private readonly templates: readonly WorkflowTemplate[];
  private readonly tracker = new PromptTracker();
  private readonly socket: ComfySocket;
  private readonly jobs = new Map<string, WorkflowTemplate>();
  private readonly clientId: string;
  private readonly random: () => number;
  private readonly socketWaitMs: number;

  constructor(options: ComfyUIProviderOptions = {}) {
    this.client = new ComfyClient(options);
    this.templates = options.templates ?? TEMPLATES;
    this.clientId = options.clientId ?? randomUUID();
    this.random = options.random ?? Math.random;
    this.socketWaitMs = options.socketWaitMs ?? 2_000;
    this.socket = new ComfySocket({
      url: this.client.wsUrl(this.clientId),
      headers: this.client.headers(),
      factory: options.socketFactory,
      onEvent: (event) => this.tracker.apply(event),
      onDisconnect: () => this.tracker.markStale(),
      shouldReconnect: () => this.tracker.hasActive(),
      backoffBaseMs: options.backoffBaseMs,
      backoffCapMs: options.backoffCapMs,
    });
  }

  capabilities(): Capability[] {
    return [...new Set(this.templates.map((template) => template.capability))];
  }

  async listModels(): Promise<ProviderModel[]> {
    return this.templates.map((template) => ({
      id: template.id,
      name: template.name,
      capability: template.capability,
    }));
  }

  // "Test connection" for a local server means: it answers /system_stats.
  async validateCredentials(): Promise<void> {
    await this.client.systemStats();
  }

  discover(): Promise<ComfyDiscovery> {
    return discover(this.client, this.templates);
  }

  async preflight(modelId: string): Promise<PreflightResult> {
    const template = this.templateFor(modelId);
    return preflight(template, await this.client.objectInfoFor(requiredNodeClasses(template)));
  }

  async submit(request: GenerationRequest): Promise<ProviderJobRef> {
    const template = this.templateFor(request.modelId);
    const check = await this.preflight(request.modelId);
    if (!check.ok) {
      throw new ProviderError(
        'invalid-input',
        check.message ?? 'ComfyUI is missing required files.',
        {
          retryable: false,
          details: check,
        },
      );
    }
    const values: Record<string, unknown> = {
      ...request.params,
      prompt: this.promptFor(template, request.prompt),
    };
    if (request.negativePrompt !== undefined) values.negativePrompt = request.negativePrompt;
    if (request.seed !== undefined) values.seed = request.seed;
    const imageParam = template.params.find((param) => param.type === 'image');
    let image: string | null = null;
    if (imageParam) {
      const input = request.inputs.find((candidate) => candidate.kind === 'image');
      if (input) image = await this.uploadInput(input);
      else if (imageParam.required)
        throw new ProviderError('invalid-input', 'This workflow needs an input image.', {
          retryable: false,
        });
    }
    if (image !== null) values.image = image;
    let graph = applyResolvedModels(this.inject(template, values), check.resolved);
    // Optional reference: run the base model alone, as SnapRef itself would.
    if (imageParam && !imageParam.required && image === null)
      graph = bypassReferenceNode(graph, imageParam.nodeId);

    const promptId = randomUUID();
    this.tracker.track(promptId, Object.keys(graph).length);
    if (!(await this.socket.waitOpen(this.socketWaitMs))) this.tracker.markStale(promptId);
    let queuedId: string;
    try {
      queuedId = await this.client.queuePrompt(graph, this.clientId, promptId);
    } catch (error) {
      this.tracker.forget(promptId);
      throw error;
    }
    this.tracker.rekey(promptId, queuedId);
    this.jobs.set(queuedId, template);
    return { providerId: this.id, jobId: queuedId };
  }

  async poll(ref: ProviderJobRef): Promise<ProviderPollResult> {
    const template = this.jobs.get(ref.jobId);
    const tracked = this.tracker.get(ref.jobId);
    if (!template || !tracked) {
      throw new ProviderError(
        'provider-down',
        'MinKai lost track of this ComfyUI run; it will be queued again.',
      );
    }
    if (tracked.stale) await this.confirmFromHistory(ref.jobId);
    const state = this.tracker.get(ref.jobId) ?? tracked;
    switch (state.phase) {
      case 'queued':
        return { status: 'queued', progress: 0 };
      case 'running':
        return { status: 'running', progress: progressOf(state) };
      case 'failed':
        this.finish(ref.jobId);
        return {
          status: 'failed',
          error: {
            code: 'invalid-input',
            message: state.error?.message ?? 'ComfyUI run failed.',
            retryable: false,
          },
        };
      case 'interrupted':
        this.finish(ref.jobId);
        return { status: 'canceled' };
      case 'succeeded': {
        // execution_success precedes the history write; wait a tick if needed.
        const entry = await this.client.history(ref.jobId);
        if (!entry) return { status: 'running', progress: 0.99 };
        const assets = await collectAssets(this.client, template, entry);
        this.finish(ref.jobId);
        return {
          status: 'succeeded',
          result: {
            assets,
            metadata: { provider: this.id, prompt_id: ref.jobId, template: template.id },
          },
        };
      }
    }
  }

  async cancel(ref: ProviderJobRef): Promise<void> {
    this.finish(ref.jobId);
    // Interrupt stops it if running; the queue delete covers "not started yet".
    await this.client.interrupt(ref.jobId);
    await this.client.deleteQueued([ref.jobId]);
  }

  dispose(): void {
    this.socket.close();
  }

  private finish(promptId: string): void {
    this.tracker.forget(promptId);
    this.jobs.delete(promptId);
  }

  // After a disconnect, /history is the source of truth: an entry there means
  // the run ended while MinKai was not listening.
  private async confirmFromHistory(promptId: string): Promise<void> {
    const entry = await this.client.history(promptId);
    if (entry) {
      const outcome = historyOutcome(entry);
      this.tracker.settle(promptId, outcome.phase, outcome.error);
    } else {
      this.socket.connect();
    }
  }

  private templateFor(modelId: string): WorkflowTemplate {
    const template = this.templates.find((candidate) => candidate.id === modelId);
    if (!template)
      throw new ProviderError('unsupported', `ComfyUI has no MinKai template named ${modelId}.`);
    return template;
  }

  private inject(template: WorkflowTemplate, values: Record<string, unknown>): ApiPrompt {
    try {
      return injectParams(template, values, { random: this.random }).graph;
    } catch (error) {
      if (isWorkflowError(error))
        throw new ProviderError('invalid-input', error.message, { retryable: false, cause: error });
      throw error;
    }
  }

  private promptFor(template: WorkflowTemplate, prompt: string): string {
    if (template.id !== ANIMA_SNAPREF_TEMPLATE_ID) return prompt;
    const trimmed = prompt.trim();
    if (trimmed.toLowerCase().startsWith(ANIMA_PROMPT_PREFIX.trim().toLowerCase())) return trimmed;
    return `${ANIMA_PROMPT_PREFIX}${trimmed}`;
  }

  private async uploadInput(input: AssetRef): Promise<string> {
    const ext = INPUT_EXTENSIONS[input.mimeType];
    if (!ext) {
      throw new ProviderError(
        'invalid-input',
        `ComfyUI input images must be PNG, JPEG or WebP, not ${input.mimeType}.`,
        {
          retryable: false,
        },
      );
    }
    return this.client.uploadImage(input.data, `minkai-${input.assetId}.${ext}`, input.mimeType);
  }
}
