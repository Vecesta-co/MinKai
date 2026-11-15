import { z } from 'zod';
import { modelRequirementSchema } from './hardware.js';

export const capabilitySchema = z.enum([
  'text-to-image',
  'image-to-image',
  'text-to-video',
  'image-to-video',
  'lipsync',
  'upscale',
  'audio',
  'text',
]);
export type Capability = z.infer<typeof capabilitySchema>;

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

export const jobStatusSchema = z.enum(['queued', 'running', 'succeeded', 'failed', 'canceled']);
export type JobStatus = z.infer<typeof jobStatusSchema>;

// A provider-reported cost hint (e.g. Higgsfield credits). Null when the provider
// returns none; never a billing guarantee.
export const generationCostSchema = z.object({
  amount: z.number().nonnegative(),
  currency: z.string().min(1),
});
export type GenerationCost = z.infer<typeof generationCostSchema>;

export const projectSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(200),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Project = z.infer<typeof projectSchema>;

export const createProjectBodySchema = z.object({
  name: z.string().min(1).max(200),
});
export type CreateProjectBody = z.infer<typeof createProjectBodySchema>;

export const jobSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1).nullable(),
  providerId: z.string().min(1),
  modelId: z.string().min(1),
  capability: capabilitySchema,
  status: jobStatusSchema,
  progress: z.number().min(0).max(1),
  attempts: z.number().int().nonnegative(),
  input: z.record(z.string(), z.unknown()),
  error: z.string().nullable(),
  errorCode: z.string().nullable(),
  cost: generationCostSchema.nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Job = z.infer<typeof jobSchema>;

export const createJobBodySchema = z.object({
  projectId: z.string().min(1).nullable().optional(),
  providerId: z.string().min(1),
  modelId: z.string().min(1),
  capability: capabilitySchema,
  prompt: z.string().min(1).max(8000),
  negativePrompt: z.string().max(8000).optional(),
  params: z.record(z.string(), z.unknown()).default({}),
  inputs: z.array(z.string().min(1)).max(8).default([]),
  seed: z.number().int().nonnegative().optional(),
});
export type CreateJobBody = z.infer<typeof createJobBodySchema>;

export const assetKindSchema = z.enum(['image', 'video', 'audio']);
export type AssetKind = z.infer<typeof assetKindSchema>;

export const assetSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1).nullable(),
  jobId: z.string().min(1).nullable(),
  kind: assetKindSchema,
  mimeType: z.string().min(1),
  path: z.string().min(1),
  bytes: z.number().int().nonnegative().nullable(),
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
  durationMs: z.number().nonnegative().nullable(),
  favorite: z.boolean(),
  createdAt: z.iso.datetime(),
});
export type Asset = z.infer<typeof assetSchema>;

// Reference uploads are images only and capped well below the asset-store limit
// so a drag-and-drop cannot exhaust memory; base64 inflates bytes by ~4/3.
export const REFERENCE_IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export const MAX_REFERENCE_IMAGE_BYTES = 10 * 1024 * 1024;

export const uploadAssetBodySchema = z.object({
  mimeType: z.enum(REFERENCE_IMAGE_MIME_TYPES),
  dataBase64: z.string().min(1).max(14_000_000),
});
export type UploadAssetBody = z.infer<typeof uploadAssetBodySchema>;

export const setFavoriteBodySchema = z.object({ favorite: z.boolean() });
export type SetFavoriteBody = z.infer<typeof setFavoriteBodySchema>;

export const healthSchema = z.object({
  status: z.literal('ok'),
  version: z.string().min(1),
  uptimeSeconds: z.number().nonnegative(),
});
export type Health = z.infer<typeof healthSchema>;

export const bootstrapSchema = z.object({
  token: z.string().min(1),
});
export type Bootstrap = z.infer<typeof bootstrapSchema>;

export const providerKindSchema = z.enum(['hosted', 'local', 'llm']);
export type ProviderKind = z.infer<typeof providerKindSchema>;

export const providerModelSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  capability: capabilitySchema,
});
export type ProviderModelInfo = z.infer<typeof providerModelSchema>;

// The only key shape that ever crosses the API boundary: last 4, never plaintext.
export const maskedKeySchema = z.object({
  providerId: z.string().min(1),
  last4: z.string().min(1),
  updatedAt: z.iso.datetime(),
});
export type MaskedKeyInfo = z.infer<typeof maskedKeySchema>;

export const providerStatusSchema = z.enum(['ready', 'needs-key']);
export type ProviderStatus = z.infer<typeof providerStatusSchema>;

// How far a provider has been verified: mock (deterministic demo), contract
// (passed the mocked HTTP contract suite, not yet run live), live (confirmed
// against the real API via the opt-in live suite).
export const providerVerificationSchema = z.enum(['mock', 'contract', 'live']);
export type ProviderVerification = z.infer<typeof providerVerificationSchema>;

export const providerInfoSchema = z.object({
  id: z.string().min(1),
  displayName: z.string().min(1),
  kind: providerKindSchema,
  requiresKey: z.boolean(),
  capabilities: z.array(capabilitySchema),
  models: z.array(providerModelSchema),
  key: maskedKeySchema.nullable(),
  status: providerStatusSchema,
  verification: providerVerificationSchema,
});
export type ProviderInfo = z.infer<typeof providerInfoSchema>;

export const configureKeyBodySchema = z.object({
  apiKey: z.string().min(1).max(512),
});
export type ConfigureKeyBody = z.infer<typeof configureKeyBodySchema>;

export const providerTestResultSchema = z.object({
  ok: z.boolean(),
  code: z.string().min(1).optional(),
  message: z.string().optional(),
});
export type ProviderTestResult = z.infer<typeof providerTestResultSchema>;

export const modelInfoSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  provider: z.string().min(1),
  capabilities: z.array(capabilitySchema),
  params: z.record(z.string(), z.unknown()),
  defaults: z.record(z.string(), z.unknown()),
  requirement: modelRequirementSchema.nullable(),
});
export type ModelInfo = z.infer<typeof modelInfoSchema>;

export const jobListQuerySchema = z.object({
  projectId: z.string().min(1).optional(),
  status: jobStatusSchema.optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});
export type JobListQuery = z.infer<typeof jobListQuerySchema>;

export const assetListQuerySchema = z.object({
  jobId: z.string().min(1).optional(),
});
export type AssetListQuery = z.infer<typeof assetListQuerySchema>;

// Per-provider connection settings. Secrets (the API key, the ComfyUI auth
// header VALUE) live in the vault, never here; authHeaderName is just a label.
export const providerSettingsSchema = z.object({
  baseUrl: z.string().min(1).max(2048).optional(),
  model: z.string().min(1).max(200).optional(),
  authHeaderName: z.string().min(1).max(100).optional(),
});
export type ProviderSettings = z.infer<typeof providerSettingsSchema>;

export const comfyDeviceSchema = z.object({
  name: z.string(),
  type: z.string(),
  vramTotalBytes: z.number().nullable(),
});
export type ComfyDeviceInfo = z.infer<typeof comfyDeviceSchema>;

export const missingModelSchema = z.object({
  filename: z.string(),
  folder: z.string(),
  path: z.string(),
  nodeId: z.string(),
  classType: z.string(),
  input: z.string(),
  source: z.string().optional(),
});
export type MissingModelInfo = z.infer<typeof missingModelSchema>;

export const templateReadinessSchema = z.object({
  id: z.string(),
  name: z.string(),
  ready: z.boolean(),
  missingNodes: z.array(z.string()),
  missingModels: z.array(missingModelSchema),
  message: z.string().nullable(),
});
export type TemplateReadinessInfo = z.infer<typeof templateReadinessSchema>;

// Discovery result for the ComfyUI settings panel. When unreachable, the
// install guide and error are populated and the discovery fields are empty.
export const comfyStatusSchema = z.object({
  reachable: z.boolean(),
  baseUrl: z.string(),
  version: z.string().nullable(),
  devices: z.array(comfyDeviceSchema),
  nodeCount: z.number().int().nonnegative(),
  models: z.record(z.string(), z.array(z.string())),
  templates: z.array(templateReadinessSchema),
  installGuide: z.string().nullable(),
  error: z.string().nullable(),
});
export type ComfyStatus = z.infer<typeof comfyStatusSchema>;

export const resolvedModelSchema = z.object({
  nodeId: z.string(),
  input: z.string(),
  value: z.string(),
});

export const preflightResultSchema = z.object({
  ok: z.boolean(),
  missingNodes: z.array(z.string()),
  missingModels: z.array(missingModelSchema),
  resolved: z.array(resolvedModelSchema),
  message: z.string().nullable(),
});
export type PreflightResultInfo = z.infer<typeof preflightResultSchema>;

export const comfyPreflightBodySchema = z.object({
  modelId: z.string().min(1),
});
export type ComfyPreflightBody = z.infer<typeof comfyPreflightBodySchema>;

export const enhanceModeSchema = z.enum(['image', 'video']);
export type EnhanceMode = z.infer<typeof enhanceModeSchema>;

export const enhanceBodySchema = z.object({
  prompt: z.string().min(1).max(8000),
  mode: enhanceModeSchema.default('image'),
});
export type EnhanceBody = z.infer<typeof enhanceBodySchema>;

export const enhanceResultSchema = z.object({
  original: z.string(),
  enhanced: z.string(),
  model: z.string(),
});
export type EnhanceResult = z.infer<typeof enhanceResultSchema>;
