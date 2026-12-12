import { z } from 'zod';
import type { Capability } from '@minkai/shared';
import { ProviderError } from '../errors.js';
import { requestJson, requestNoContent, uploadBytes } from '../http.js';
import type {
  GenerationRequest,
  ProviderCredentials,
  ProviderJobRef,
  ProviderModel,
  ProviderPollResult,
} from '../types.js';
import { HostedProvider, type HostedOptions } from './base.js';

const BASE = 'https://api.higgsfield.ai';

// Auth, polling, and cancel verified against the official higgsfield-js SDK
// README (read-only; that repo ships no LICENSE, so no code is copied) on
// 2026-11-13: header "Authorization: Key id:secret", poll GET /requests/{id}/status,
// per-request status_url/cancel_url, and "completed" status. Submit paths follow
// the SDK generate() examples. UNVERIFIED: the exact request-body schema and the
// signed reference-upload flow are not documented on the pages reached and have
// never been run against the live API (contract-tested only).
const MODELS: (ProviderModel & { endpoint: string })[] = [
  {
    id: 'soul-styles',
    name: 'Higgsfield Soul',
    capability: 'text-to-image',
    endpoint: '/v1/text2image/soul',
  },
  {
    id: 'motions',
    name: 'Higgsfield Motion',
    capability: 'image-to-video',
    endpoint: '/v1/image2video/dop',
  },
];

const urlOrObject = z.union([z.string().min(1), z.object({ url: z.string().min(1) })]);
const v2Schema = z.object({
  request_id: z.string().optional(),
  status: z.enum(['queued', 'in_progress', 'completed', 'failed', 'nsfw']).optional(),
  cancel_url: z.string().optional(),
  images: z.array(urlOrObject).optional(),
  video: urlOrObject.optional(),
  credits: z.number().optional(),
});

function urlOf(value: string | { url: string }): string {
  return typeof value === 'string' ? value : value.url;
}

export class HiggsfieldProvider extends HostedProvider {
  // cancel_url is returned per request; kept for the lifetime of this instance.
  private readonly cancelUrls = new Map<string, string>();

  constructor(credentials: ProviderCredentials, options: HostedOptions = {}) {
    super('higgsfield', 'Higgsfield', credentials, BASE, options);
  }

  capabilities(): Capability[] {
    return ['text-to-image', 'image-to-video'];
  }

  async listModels(): Promise<ProviderModel[]> {
    return MODELS.map(({ id, name, capability }) => ({ id, name, capability }));
  }

  protected authValue(): string {
    return `Key ${this.requireKey()}`;
  }

  protected validateFormat(key: string): void {
    const [id, secret] = key.split(':');
    if (!id || !secret) {
      throw new ProviderError('auth', 'Higgsfield keys are a key pair in "id:secret" form.');
    }
  }

  // Reference bytes must live in Higgsfield storage before generation: request a
  // signed upload URL, PUT the bytes, then pass the stored file URL as image_url.
  private async uploadReference(data: Uint8Array, mimeType: string): Promise<string> {
    const signed = await requestJson(
      `${this.baseUrl}/files/generate-upload-url`,
      (value) => z.record(z.string(), z.unknown()).parse(value),
      this.httpOptions({ method: 'POST', body: { content_type: mimeType } }),
    );
    const uploadUrl = signed.upload_url ?? signed.url;
    const fileUrl = signed.file_url ?? signed.file_key ?? signed.url;
    if (typeof uploadUrl !== 'string' || typeof fileUrl !== 'string') {
      throw new ProviderError('provider-down', 'Higgsfield did not return a signed upload URL.');
    }
    await uploadBytes(uploadUrl, data, mimeType, { timeoutMs: this.timeoutMs });
    return fileUrl;
  }

  async submit(request: GenerationRequest): Promise<ProviderJobRef> {
    const model = MODELS.find((entry) => entry.id === request.modelId);
    if (!model)
      throw new ProviderError('unsupported', `Higgsfield does not serve ${request.modelId}.`);
    const body: Record<string, unknown> = { prompt: request.prompt };
    if (typeof request.params.aspect_ratio === 'string')
      body.aspect_ratio = request.params.aspect_ratio;
    if (request.seed !== undefined) body.seed = request.seed;
    const reference = request.inputs[0];
    if (reference) body.image_url = await this.uploadReference(reference.data, reference.mimeType);
    const submitted = await requestJson(
      `${this.baseUrl}${model.endpoint}`,
      (value) => v2Schema.parse(value),
      this.httpOptions({ method: 'POST', body }),
    );
    if (!submitted.request_id)
      throw new ProviderError('provider-down', 'Higgsfield returned no request id.');
    if (submitted.cancel_url) this.cancelUrls.set(submitted.request_id, submitted.cancel_url);
    return { providerId: this.id, jobId: submitted.request_id };
  }

  async poll(ref: ProviderJobRef): Promise<ProviderPollResult> {
    const state = await requestJson(
      `${this.baseUrl}/requests/${ref.jobId}/status`,
      (value) => v2Schema.parse(value),
      this.httpOptions(),
    );
    const status = state.status ?? 'queued';
    if (status === 'queued') return { status: 'queued', progress: 0 };
    if (status === 'in_progress') return { status: 'running', progress: 0.5 };
    if (status === 'failed')
      throw new ProviderError('invalid-input', 'Higgsfield generation failed.', {
        retryable: false,
      });
    if (status === 'nsfw') {
      throw new ProviderError(
        'invalid-input',
        'Prompt was rejected by the provider safety filter.',
        { retryable: false },
      );
    }
    const items: { url: string }[] = [];
    let kind: 'image' | 'video' = 'image';
    if (state.video) {
      kind = 'video';
      items.push({ url: urlOf(state.video) });
    } else if (state.images) {
      items.push(...state.images.map((image) => ({ url: urlOf(image) })));
    }
    if (items.length === 0)
      throw new ProviderError('provider-down', 'Higgsfield returned no output assets.');
    const assets = await this.downloadAssets(kind, items);
    const cost =
      state.credits !== undefined ? { amount: state.credits, currency: 'credits' } : undefined;
    return {
      status: 'succeeded',
      result: { assets, metadata: { provider: this.id, request_id: ref.jobId }, cost },
    };
  }

  async cancel(ref: ProviderJobRef): Promise<void> {
    const cancelUrl = this.cancelUrls.get(ref.jobId);
    // Without a stored cancel_url (e.g. after a restart) the engine still marks
    // the job canceled locally; Higgsfield exposes no verified global cancel path.
    if (cancelUrl) await requestNoContent(cancelUrl, this.httpOptions({ method: 'PUT' }));
  }
}
