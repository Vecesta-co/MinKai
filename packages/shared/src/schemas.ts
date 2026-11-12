import { z } from 'zod';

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
  createdAt: z.iso.datetime(),
});
export type Asset = z.infer<typeof assetSchema>;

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
