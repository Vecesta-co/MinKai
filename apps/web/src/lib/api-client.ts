import {
  apiErrorSchema,
  assetSchema,
  bootstrapSchema,
  comfyPreflightBodySchema,
  comfyStatusSchema,
  configureKeyBodySchema,
  createJobBodySchema,
  createProjectBodySchema,
  enhanceBodySchema,
  enhanceResultSchema,
  hardwareOverrideSchema,
  hardwareProfileSchema,
  healthSchema,
  jobSchema,
  maskedKeySchema,
  modelInfoSchema,
  preflightResultSchema,
  projectSchema,
  providerInfoSchema,
  providerSettingsSchema,
  providerTestResultSchema,
  setFavoriteBodySchema,
  uploadAssetBodySchema,
  type Asset,
  type Bootstrap,
  type ComfyStatus,
  type CreateJobBody,
  type EnhanceMode,
  type EnhanceResult,
  type HardwareOverride,
  type HardwareProfile,
  type Health,
  type Job,
  type JobListQuery,
  type MaskedKeyInfo,
  type ModelInfo,
  type PreflightResultInfo,
  type Project,
  type ProviderInfo,
  type ProviderSettings,
  type ProviderTestResult,
} from '@minkai/shared';
import { z, type ZodType } from 'zod';

export const SYSTEM_LIVE_PATH = '/api/system/live';
export const EVENTS_PATH = '/api/events';

export class ApiClientError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  token?: string;
}

async function request<T>(
  path: string,
  schema: ZodType<T>,
  options: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (options.token !== undefined) headers['x-session-token'] = options.token;
  const res = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  // 204 responses (e.g. DELETE key) have no body; treat empty text as undefined.
  const text = await res.text();
  const json: unknown = text.length === 0 ? undefined : JSON.parse(text);
  if (!res.ok) {
    const parsed = apiErrorSchema.safeParse(json);
    throw new ApiClientError(
      res.status,
      parsed.success ? parsed.data.error.code : 'UNKNOWN',
      parsed.success ? parsed.data.error.message : res.statusText,
    );
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new ApiClientError(res.status, 'INVALID_RESPONSE', 'Server response failed validation');
  }
  return parsed.data;
}

export interface ApiClient {
  bootstrap(): Promise<Bootstrap>;
  health(): Promise<Health>;
  createProject(name: string): Promise<Project>;
  systemProfile(): Promise<HardwareProfile>;
  refreshSystem(): Promise<HardwareProfile>;
  hardwareOverride(): Promise<HardwareOverride>;
  saveHardwareOverride(override: HardwareOverride): Promise<HardwareOverride>;
  providers(): Promise<ProviderInfo[]>;
  configureKey(providerId: string, apiKey: string): Promise<MaskedKeyInfo>;
  deleteKey(providerId: string): Promise<void>;
  testProvider(providerId: string): Promise<ProviderTestResult>;
  providerSettings(providerId: string): Promise<ProviderSettings>;
  saveProviderSettings(providerId: string, settings: ProviderSettings): Promise<ProviderSettings>;
  comfyStatus(): Promise<ComfyStatus>;
  comfyPreflight(modelId: string): Promise<PreflightResultInfo>;
  enhancePrompt(prompt: string, mode: EnhanceMode): Promise<EnhanceResult>;
  models(): Promise<ModelInfo[]>;
  createJob(body: CreateJobBody): Promise<Job>;
  cancelJob(id: string): Promise<Job>;
  getJob(id: string): Promise<Job>;
  jobs(query?: JobListQuery): Promise<Job[]>;
  assets(jobId?: string): Promise<Asset[]>;
  getAsset(id: string): Promise<Asset>;
  uploadAsset(mimeType: string, dataBase64: string): Promise<Asset>;
  setFavorite(id: string, favorite: boolean): Promise<Asset>;
  deleteAsset(id: string): Promise<void>;
}

export function createApiClient(): ApiClient {
  let token: string | undefined;
  return {
    async bootstrap() {
      const data = await request('/api/bootstrap', bootstrapSchema);
      token = data.token;
      return data;
    },
    health() {
      return request('/api/health', healthSchema);
    },
    async createProject(name: string) {
      return request('/api/projects', projectSchema, {
        method: 'POST',
        body: createProjectBodySchema.parse({ name }),
        token,
      });
    },
    systemProfile() {
      return request('/api/system/profile', hardwareProfileSchema);
    },
    async refreshSystem() {
      await this.bootstrap();
      return request('/api/system/refresh', hardwareProfileSchema, { method: 'POST', token });
    },
    hardwareOverride() {
      return request('/api/system/override', hardwareOverrideSchema);
    },
    async saveHardwareOverride(override: HardwareOverride) {
      await this.bootstrap();
      return request('/api/system/override', hardwareOverrideSchema, {
        method: 'PUT',
        body: hardwareOverrideSchema.parse(override),
        token,
      });
    },
    providers() {
      return request('/api/providers', z.array(providerInfoSchema));
    },
    async configureKey(providerId: string, apiKey: string) {
      const body = configureKeyBodySchema.parse({ apiKey });
      await this.bootstrap();
      return request(`/api/providers/${encodeURIComponent(providerId)}/key`, maskedKeySchema, {
        method: 'POST',
        body,
        token,
      });
    },
    async deleteKey(providerId: string) {
      await this.bootstrap();
      await request(`/api/providers/${encodeURIComponent(providerId)}/key`, z.undefined(), {
        method: 'DELETE',
        token,
      });
    },
    async testProvider(providerId: string) {
      await this.bootstrap();
      return request(
        `/api/providers/${encodeURIComponent(providerId)}/test`,
        providerTestResultSchema,
        { method: 'POST', token },
      );
    },
    providerSettings(providerId: string) {
      return request(
        `/api/providers/${encodeURIComponent(providerId)}/settings`,
        providerSettingsSchema,
      );
    },
    async saveProviderSettings(providerId: string, settings: ProviderSettings) {
      const body = providerSettingsSchema.parse(settings);
      await this.bootstrap();
      return request(
        `/api/providers/${encodeURIComponent(providerId)}/settings`,
        providerSettingsSchema,
        { method: 'PUT', body, token },
      );
    },
    comfyStatus() {
      return request('/api/comfyui/status', comfyStatusSchema);
    },
    async comfyPreflight(modelId: string) {
      const body = comfyPreflightBodySchema.parse({ modelId });
      await this.bootstrap();
      return request('/api/comfyui/preflight', preflightResultSchema, {
        method: 'POST',
        body,
        token,
      });
    },
    async enhancePrompt(prompt: string, mode: EnhanceMode) {
      const body = enhanceBodySchema.parse({ prompt, mode });
      await this.bootstrap();
      return request('/api/llm/enhance', enhanceResultSchema, { method: 'POST', body, token });
    },
    models() {
      return request('/api/models', z.array(modelInfoSchema));
    },
    async createJob(body: CreateJobBody) {
      const parsed = createJobBodySchema.parse(body);
      await this.bootstrap();
      return request('/api/jobs', jobSchema, {
        method: 'POST',
        body: parsed,
        token,
      });
    },
    async cancelJob(id: string) {
      await this.bootstrap();
      return request(`/api/jobs/${encodeURIComponent(id)}/cancel`, jobSchema, {
        method: 'POST',
        token,
      });
    },
    getJob(id: string) {
      return request(`/api/jobs/${encodeURIComponent(id)}`, jobSchema);
    },
    jobs(query?: JobListQuery) {
      const params = new URLSearchParams();
      if (query?.projectId !== undefined) params.set('projectId', query.projectId);
      if (query?.status !== undefined) params.set('status', query.status);
      if (query?.limit !== undefined) params.set('limit', String(query.limit));
      const qs = params.toString();
      return request(`/api/jobs${qs.length > 0 ? `?${qs}` : ''}`, z.array(jobSchema));
    },
    assets(jobId?: string) {
      const path = jobId ? `/api/assets?jobId=${encodeURIComponent(jobId)}` : '/api/assets';
      return request(path, z.array(assetSchema));
    },
    getAsset(id: string) {
      return request(`/api/assets/${encodeURIComponent(id)}`, assetSchema);
    },
    async uploadAsset(mimeType: string, dataBase64: string) {
      const body = uploadAssetBodySchema.parse({ mimeType, dataBase64 });
      await this.bootstrap();
      return request('/api/assets', assetSchema, { method: 'POST', body, token });
    },
    async setFavorite(id: string, favorite: boolean) {
      await this.bootstrap();
      return request(`/api/assets/${encodeURIComponent(id)}/favorite`, assetSchema, {
        method: 'PATCH',
        body: setFavoriteBodySchema.parse({ favorite }),
        token,
      });
    },
    async deleteAsset(id: string) {
      await this.bootstrap();
      await request(`/api/assets/${encodeURIComponent(id)}`, z.undefined(), {
        method: 'DELETE',
        token,
      });
    },
  };
}
