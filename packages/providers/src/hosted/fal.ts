import { z } from 'zod';
import type { Capability } from '@minkai/shared';
import { ProviderError } from '../errors.js';
import { requestJson, requestNoContent } from '../http.js';
import type {
  GenerationRequest,
  ProviderCredentials,
  ProviderJobRef,
  ProviderModel,
  ProviderPollResult,
} from '../types.js';
import { HostedProvider, type HostedOptions } from './base.js';

const BASE = 'https://queue.fal.run';

// Verified against fal.ai queue docs: submit POST /{model}, status
// GET /{model}/requests/{id}/status, result GET /{model}/requests/{id},
// cancel PUT /{model}/requests/{id}/cancel, auth "Authorization: Key <key>".
const MODELS: ProviderModel[] = [
  { id: 'fal-ai/flux/schnell', name: 'FLUX.1 [schnell] (fal.ai)', capability: 'text-to-image' },
  { id: 'fal-ai/flux/dev', name: 'FLUX.1 [dev] (fal.ai)', capability: 'text-to-image' },
];

const submitSchema = z.object({ request_id: z.string().min(1) });
const statusSchema = z.object({
  status: z.enum(['IN_QUEUE', 'IN_PROGRESS', 'COMPLETED']),
  queue_position: z.number().optional(),
  response_url: z.string().optional(),
});
const resultSchema = z.object({
  images: z
    .array(
      z.object({
        url: z.string().min(1),
        width: z.number().optional(),
        height: z.number().optional(),
      }),
    )
    .min(1),
});

const IMAGE_SIZE: Record<string, string> = {
  '1:1': 'square_hd',
  '16:9': 'landscape_16_9',
  '9:16': 'portrait_16_9',
  '4:3': 'landscape_4_3',
  '3:4': 'portrait_4_3',
};

export class FalProvider extends HostedProvider {
  constructor(credentials: ProviderCredentials, options: HostedOptions = {}) {
    super('fal', 'fal.ai', credentials, BASE, options);
  }

  capabilities(): Capability[] {
    return ['text-to-image'];
  }

  async listModels(): Promise<ProviderModel[]> {
    return MODELS;
  }

  protected authValue(): string {
    return `Key ${this.requireKey()}`;
  }

  // fal scopes status/result/cancel by model, so the ref carries both halves.
  private split(jobId: string): { model: string; request: string } {
    const index = jobId.indexOf('|');
    if (index === -1) throw new ProviderError('invalid-input', 'Malformed fal job reference.');
    return { model: jobId.slice(0, index), request: jobId.slice(index + 1) };
  }

  async submit(request: GenerationRequest): Promise<ProviderJobRef> {
    if (!MODELS.some((model) => model.id === request.modelId)) {
      throw new ProviderError('unsupported', `fal.ai does not serve ${request.modelId}.`);
    }
    const params = request.params;
    const body: Record<string, unknown> = { prompt: request.prompt };
    if (typeof params.aspect_ratio === 'string')
      body.image_size = IMAGE_SIZE[params.aspect_ratio] ?? 'square_hd';
    if (typeof params.enable_safety_checker === 'boolean')
      body.enable_safety_checker = params.enable_safety_checker;
    if (typeof params.output_format === 'string') body.output_format = params.output_format;
    if (request.seed !== undefined) body.seed = request.seed;
    const submitted = await requestJson(
      `${this.baseUrl}/${request.modelId}`,
      (value) => submitSchema.parse(value),
      this.httpOptions({ method: 'POST', body }),
    );
    return { providerId: this.id, jobId: `${request.modelId}|${submitted.request_id}` };
  }

  async poll(ref: ProviderJobRef): Promise<ProviderPollResult> {
    const { model, request } = this.split(ref.jobId);
    const status = await requestJson(
      `${this.baseUrl}/${model}/requests/${request}/status`,
      (value) => statusSchema.parse(value),
      this.httpOptions(),
    );
    if (status.status === 'IN_QUEUE') return { status: 'queued', progress: 0 };
    if (status.status === 'IN_PROGRESS') return { status: 'running', progress: 0.5 };
    const result = await requestJson(
      status.response_url ?? `${this.baseUrl}/${model}/requests/${request}`,
      (value) => resultSchema.parse(value),
      this.httpOptions(),
    );
    const assets = await this.downloadAssets('image', result.images);
    return {
      status: 'succeeded',
      result: { assets, metadata: { provider: this.id, request_id: request } },
    };
  }

  async cancel(ref: ProviderJobRef): Promise<void> {
    const { model, request } = this.split(ref.jobId);
    await requestNoContent(
      `${this.baseUrl}/${model}/requests/${request}/cancel`,
      this.httpOptions({ method: 'PUT' }),
    );
  }
}
