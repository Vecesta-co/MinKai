import {
  appDefinitionSchema,
  appIdParamsSchema,
  appImportBodySchema,
  appListQuerySchema,
  appPreviewSchema,
  appRecordSchema,
  appRunAcceptedSchema,
  appRunBodySchema,
  appRunCancelResultSchema,
  appRunParamsSchema,
  appRunStatusSchema,
  appSummarySchema,
  bootstrapSchema,
  createPresetBodySchema,
  presetIdParamsSchema,
  presetImportBodySchema,
  presetImportResultSchema,
  presetListQuerySchema,
  presetSchema,
  setPresetFavoriteBodySchema,
  updatePresetBodySchema,
  type AppDefinition,
  type AppListQuery,
  type AppPreview,
  type AppRecord,
  type AppRunStatus,
  type AppSummary,
  type CreatePresetBody,
  type Preset,
  type PresetImportResult,
  type PresetListQueryInput,
  type UpdatePresetBody,
} from '@minkai/shared';
import { z } from 'zod';
import { request, requestText } from './api-http.js';

function queryString(values: Record<string, string | number | boolean | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined) params.set(key, String(value));
  }
  const text = params.toString();
  return text.length > 0 ? `?${text}` : '';
}

export interface Phase8ApiClient {
  apps(query?: AppListQuery): Promise<AppSummary[]>;
  app(id: string): Promise<AppRecord>;
  previewApp(definition: AppDefinition): Promise<AppPreview>;
  createApp(definition: AppDefinition): Promise<AppRecord>;
  removeApp(id: string): Promise<void>;
  previewAppImport(content: string): Promise<AppPreview>;
  importApp(content: string): Promise<AppRecord>;
  runApp(
    id: string,
    values: Record<string, unknown>,
    projectId?: string | null,
  ): Promise<{ appId: string; runId: string }>;
  appRunStatus(id: string, runId: string): Promise<AppRunStatus>;
  cancelAppRun(id: string, runId: string): Promise<void>;
  presets(query?: PresetListQueryInput): Promise<Preset[]>;
  preset(id: string): Promise<Preset>;
  createPreset(body: CreatePresetBody): Promise<Preset>;
  updatePreset(id: string, body: UpdatePresetBody): Promise<Preset>;
  favoritePreset(id: string, favorite: boolean): Promise<Preset>;
  removePreset(id: string): Promise<void>;
  importPresets(content: string): Promise<PresetImportResult>;
  exportPresets(query?: PresetListQueryInput): Promise<string>;
}

export function createPhase8ApiClient(): Phase8ApiClient {
  let token: string | undefined;
  const bootstrap = async (): Promise<void> => {
    const data = await request('/api/bootstrap', bootstrapSchema);
    token = data.token;
  };

  return {
    apps(query = {}) {
      const parsed = appListQuerySchema.parse(query);
      return request(`/api/apps${queryString(parsed)}`, z.array(appSummarySchema));
    },
    async app(id) {
      const { id: appId } = appIdParamsSchema.parse({ id });
      return request(`/api/apps/${encodeURIComponent(appId)}`, appRecordSchema);
    },
    async previewApp(definition) {
      const body = appDefinitionSchema.parse(definition);
      await bootstrap();
      return request('/api/apps/preview', appPreviewSchema, {
        method: 'POST',
        body,
        token,
      });
    },
    async createApp(definition) {
      const body = appDefinitionSchema.parse(definition);
      await bootstrap();
      return request('/api/apps', appRecordSchema, { method: 'POST', body, token });
    },
    async removeApp(id) {
      const { id: appId } = appIdParamsSchema.parse({ id });
      await bootstrap();
      await request(`/api/apps/${encodeURIComponent(appId)}`, z.undefined(), {
        method: 'DELETE',
        token,
      });
    },
    async previewAppImport(content) {
      const body = appImportBodySchema.parse({ content });
      await bootstrap();
      return request('/api/apps/import/preview', appPreviewSchema, {
        method: 'POST',
        body,
        token,
      });
    },
    async importApp(content) {
      const body = appImportBodySchema.parse({ content });
      await bootstrap();
      return request('/api/apps/import', appRecordSchema, { method: 'POST', body, token });
    },
    async runApp(id, values, projectId) {
      const { id: appId } = appIdParamsSchema.parse({ id });
      const body = appRunBodySchema.parse({ values, projectId: projectId ?? null });
      await bootstrap();
      return request(`/api/apps/${encodeURIComponent(appId)}/run`, appRunAcceptedSchema, {
        method: 'POST',
        body,
        token,
      });
    },
    appRunStatus(id, runId) {
      const params = appRunParamsSchema.parse({ id, runId });
      return request(
        `/api/apps/${encodeURIComponent(params.id)}/runs/${encodeURIComponent(params.runId)}`,
        appRunStatusSchema,
      );
    },
    async cancelAppRun(id, runId) {
      const params = appRunParamsSchema.parse({ id, runId });
      await bootstrap();
      await request(
        `/api/apps/${encodeURIComponent(params.id)}/runs/${encodeURIComponent(params.runId)}/cancel`,
        appRunCancelResultSchema,
        {
          method: 'POST',
          token,
        },
      );
    },
    presets(query = {}) {
      const parsed = presetListQuerySchema.parse(query);
      return request(`/api/presets${queryString(parsed)}`, z.array(presetSchema));
    },
    async preset(id) {
      const { id: presetId } = presetIdParamsSchema.parse({ id });
      return request(`/api/presets/${encodeURIComponent(presetId)}`, presetSchema);
    },
    async createPreset(body) {
      const parsed = createPresetBodySchema.parse(body);
      await bootstrap();
      return request('/api/presets', presetSchema, { method: 'POST', body: parsed, token });
    },
    async updatePreset(id, body) {
      const { id: presetId } = presetIdParamsSchema.parse({ id });
      const parsed = updatePresetBodySchema.parse(body);
      await bootstrap();
      return request(`/api/presets/${encodeURIComponent(presetId)}`, presetSchema, {
        method: 'PATCH',
        body: parsed,
        token,
      });
    },
    async favoritePreset(id, favorite) {
      const { id: presetId } = presetIdParamsSchema.parse({ id });
      const body = setPresetFavoriteBodySchema.parse({ favorite });
      await bootstrap();
      return request(`/api/presets/${encodeURIComponent(presetId)}/favorite`, presetSchema, {
        method: 'PATCH',
        body,
        token,
      });
    },
    async removePreset(id) {
      const { id: presetId } = presetIdParamsSchema.parse({ id });
      await bootstrap();
      await request(`/api/presets/${encodeURIComponent(presetId)}`, z.undefined(), {
        method: 'DELETE',
        token,
      });
    },
    async importPresets(content) {
      const body = presetImportBodySchema.parse({ content });
      await bootstrap();
      return request('/api/presets/import', presetImportResultSchema, {
        method: 'POST',
        body,
        token,
      });
    },
    exportPresets(query = {}) {
      const parsed = presetListQuerySchema.parse(query);
      return requestText(`/api/presets/export${queryString(parsed)}`);
    },
  };
}
