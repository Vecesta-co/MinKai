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

const BASE = 'https://api.replicate.com/v1';

// Verified against replicate.com/docs/reference/http: Bearer auth,
// POST /models/{owner}/{name}/predictions, GET /predictions/{id},
// POST /predictions/{id}/cancel, statuses starting/processing/succeeded/failed/canceled.
const MODELS: ProviderModel[] = [
  {
    id: 'black-forest-labs/flux-schnell',
    name: 'FLUX.1 [schnell] (Replicate)',
    capability: 'text-to-image',
  },
  {
    id: 'bytedance/seedance-1-pro',
    name: 'Seedance 1.0 Pro (Replicate)',
    capability: 'text-to-video',
  },
];

const predictionSchema = z.object({
  id: z.string().min(1),
  status: z.enum(['starting', 'processing', 'succeeded', 'failed', 'canceled']),
  output: z.union([z.array(z.string()), z.string(), z.null()]).optional(),
  error: z.union([z.string(), z.null()]).optional(),
});

function toDataUri(data: Uint8Array, mimeType: string): string {
  return `data:${mimeType};base64,${Buffer.from(data).toString('base64')}`;
}

function outputUrls(output: unknown): string[] {
  if (typeof output === 'string') return [output];
  if (Array.isArray(output))
    return output.filter((item): item is string => typeof item === 'string');
  return [];
}

export class ReplicateProvider extends HostedProvider {
  constructor(credentials: ProviderCredentials, options: HostedOptions = {}) {
    super('replicate', 'Replicate', credentials, BASE, options);
  }

  capabilities(): Capability[] {
    return ['text-to-image', 'image-to-image', 'text-to-video', 'image-to-video'];
  }

  async listModels(): Promise<ProviderModel[]> {
    return MODELS;
  }

  protected authValue(): string {
    return `Bearer ${this.requireKey()}`;
  }

  async submit(request: GenerationRequest): Promise<ProviderJobRef> {
    if (!MODELS.some((model) => model.id === request.modelId)) {
      throw new ProviderError('unsupported', `Replicate does not serve ${request.modelId}.`);
    }
    const input: Record<string, unknown> = { prompt: request.prompt };
    const params = request.params;
    if (typeof params.aspect_ratio === 'string') input.aspect_ratio = params.aspect_ratio;
    if (typeof params.output_format === 'string') input.output_format = params.output_format;
    if (typeof params.output_quality === 'number') input.output_quality = params.output_quality;
    if (typeof params.resolution === 'string') input.resolution = params.resolution;
    if (typeof params.duration === 'number') input.duration = params.duration;
    if (request.seed !== undefined) input.seed = request.seed;
    const reference = request.inputs[0];
    if (reference) input.image = toDataUri(reference.data, reference.mimeType);
    const prediction = await requestJson(
      `${this.baseUrl}/models/${request.modelId}/predictions`,
      (value) => predictionSchema.parse(value),
      this.httpOptions({ method: 'POST', body: { input } }),
    );
    return { providerId: this.id, jobId: prediction.id };
  }

  async poll(ref: ProviderJobRef): Promise<ProviderPollResult> {
    const prediction = await requestJson(
      `${this.baseUrl}/predictions/${ref.jobId}`,
      (value) => predictionSchema.parse(value),
      this.httpOptions(),
    );
    if (prediction.status === 'starting') return { status: 'queued', progress: 0 };
    if (prediction.status === 'processing') return { status: 'running', progress: 0.5 };
    if (prediction.status === 'canceled') return { status: 'canceled' };
    if (prediction.status === 'failed') {
      throw new ProviderError('invalid-input', prediction.error ?? 'Replicate prediction failed.', {
        retryable: false,
      });
    }
    const urls = outputUrls(prediction.output);
    if (urls.length === 0)
      throw new ProviderError('provider-down', 'Replicate returned no output assets.');
    const kind = urls.some((url) => /\.(mp4|webm)(\?|$)/i.test(url)) ? 'video' : 'image';
    const assets = await this.downloadAssets(
      kind,
      urls.map((url) => ({ url })),
    );
    return {
      status: 'succeeded',
      result: { assets, metadata: { provider: this.id, prediction_id: ref.jobId } },
    };
  }

  async cancel(ref: ProviderJobRef): Promise<void> {
    await requestNoContent(
      `${this.baseUrl}/predictions/${ref.jobId}/cancel`,
      this.httpOptions({ method: 'POST' }),
    );
  }
}
