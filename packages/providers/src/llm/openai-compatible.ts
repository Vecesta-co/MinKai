import { z } from 'zod';
import type { Capability } from '@minkai/shared';
import { ProviderError } from '../errors.js';
import { requestJson, type HttpRequestOptions } from '../http.js';
import type {
  GenerationRequest,
  Provider,
  ProviderCredentials,
  ProviderJobRef,
  ProviderModel,
  ProviderPollResult,
} from '../types.js';

// Verified against the OpenAI-compatible chat API as documented by Ollama
// (docs.ollama.com/openai) and LM Studio (lmstudio.ai/docs): POST {base}/chat/completions
// and GET {base}/models, Bearer auth optional for local servers.
export const DEFAULT_LLM_BASE_URL = 'http://localhost:11434/v1';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmOptions {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
}

const modelsSchema = z.object({ data: z.array(z.object({ id: z.string() })).default([]) });
const completionSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })).min(1),
});

export class OpenAICompatibleClient {
  readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly model: string;
  private readonly timeoutMs: number;

  constructor(options: LlmOptions = {}) {
    this.baseUrl = (options.baseUrl ?? DEFAULT_LLM_BASE_URL).replace(/\/+$/, '');
    this.apiKey = options.apiKey ?? '';
    this.model = options.model ?? '';
    this.timeoutMs = options.timeoutMs ?? 60_000;
  }

  private opts(
    extra: Omit<HttpRequestOptions, 'headers' | 'timeoutMs' | 'redirect'> = {},
  ): HttpRequestOptions {
    const headers: Record<string, string> = {};
    if (this.apiKey.trim() !== '') headers.authorization = `Bearer ${this.apiKey}`;
    return { ...extra, headers, timeoutMs: this.timeoutMs, redirect: 'error' };
  }

  async listModels(): Promise<string[]> {
    const parsed = await requestJson(
      `${this.baseUrl}/models`,
      (value) => modelsSchema.parse(value),
      this.opts(),
    );
    return parsed.data.map((model) => model.id);
  }

  async chat(
    messages: ChatMessage[],
    options: { model?: string; temperature?: number } = {},
  ): Promise<string> {
    const model = options.model ?? this.model;
    if (model.trim() === '') {
      throw new ProviderError(
        'invalid-input',
        'No LLM model configured. Set a model in the provider settings.',
        { retryable: false },
      );
    }
    const body: Record<string, unknown> = { model, messages };
    if (options.temperature !== undefined) body.temperature = options.temperature;
    const parsed = await requestJson(
      `${this.baseUrl}/chat/completions`,
      (value) => completionSchema.parse(value),
      this.opts({ method: 'POST', body }),
    );
    return (parsed.choices[0]?.message.content ?? '').trim();
  }
}

// Provider kind `llm`. Enhancement is a synchronous chat call, not a queued
// generation job, so submit/poll/cancel are unsupported by design.
export class OpenAICompatibleProvider implements Provider {
  readonly id = 'openai-compatible';
  readonly displayName = 'OpenAI-compatible LLM';
  readonly kind = 'llm' as const;
  readonly client: OpenAICompatibleClient;

  constructor(options: LlmOptions = {}) {
    this.client = new OpenAICompatibleClient(options);
  }

  capabilities(): Capability[] {
    return ['text'];
  }

  async listModels(): Promise<ProviderModel[]> {
    const ids = await this.client.listModels();
    return ids.map((id) => ({ id, name: id, capability: 'text' as const }));
  }

  async validateCredentials(_credentials: ProviderCredentials): Promise<void> {
    await this.client.listModels();
  }

  // Rewrites a prompt using an editable system prompt; returns the trimmed text.
  async enhance(
    prompt: string,
    systemPrompt: string,
    options: { temperature?: number } = {},
  ): Promise<string> {
    const text = await this.client.chat(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: prompt },
      ],
      options,
    );
    if (text === '')
      throw new ProviderError('provider-down', 'The LLM returned an empty enhancement.', {
        retryable: true,
      });
    return text;
  }

  submit(_request: GenerationRequest): Promise<ProviderJobRef> {
    return Promise.reject(
      new ProviderError(
        'unsupported',
        'The LLM helper enhances prompts; it does not queue generation jobs.',
      ),
    );
  }

  poll(_ref: ProviderJobRef): Promise<ProviderPollResult> {
    return Promise.reject(new ProviderError('unsupported', 'The LLM helper has no jobs to poll.'));
  }

  cancel(_ref: ProviderJobRef): Promise<void> {
    return Promise.reject(
      new ProviderError('unsupported', 'The LLM helper has no jobs to cancel.'),
    );
  }
}
