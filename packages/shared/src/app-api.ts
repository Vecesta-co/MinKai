import { z } from 'zod';
import { appDefinitionSchema, appFormFieldSchema } from './apps.js';
import { capabilitySchema } from './schemas.js';
import { MAX_JSON_BYTES } from './safe-json.js';

export const MAX_STORED_APPS = 200;
export const appSourceSchema = z.enum(['published', 'imported', 'builtin']);
export type AppSource = z.infer<typeof appSourceSchema>;

export const appSummarySchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    description: z.string(),
    category: z.enum(['image', 'video', 'utility']),
    tags: z.array(z.string()),
    fieldCount: z.number().int().nonnegative(),
    nodeCount: z.number().int().nonnegative(),
    source: appSourceSchema,
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .strict();
export type AppSummary = z.infer<typeof appSummarySchema>;

export const appRecordSchema = z
  .object({
    definition: appDefinitionSchema,
    source: appSourceSchema,
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .strict();
export type AppRecord = z.infer<typeof appRecordSchema>;

export const appListQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    tag: z.string().trim().max(24).optional(),
    category: z.enum(['image', 'video', 'utility']).optional(),
  })
  .strict();
export type AppListQuery = z.infer<typeof appListQuerySchema>;

export const appImportBodySchema = z
  .object({
    content: z.string().min(1).max(MAX_JSON_BYTES),
  })
  .strict();
export type AppImportBody = z.infer<typeof appImportBodySchema>;

export const appRunBodySchema = z
  .object({
    values: z
      .record(z.string(), z.unknown())
      .refine((values) => Object.keys(values).length <= 20, 'Too many App values.')
      .default({}),
    projectId: z.string().min(1).nullable().optional(),
  })
  .strict();
export type AppRunBody = z.infer<typeof appRunBodySchema>;

export const appIdParamsSchema = z.object({ id: z.string().min(1).max(100) });
export const appRunParamsSchema = z.object({
  id: z.string().min(1).max(100),
  runId: z.string().min(1).max(100),
});

export const appRunAcceptedSchema = z
  .object({
    appId: z.string().min(1),
    runId: z.string().min(1),
  })
  .strict();
export type AppRunAccepted = z.infer<typeof appRunAcceptedSchema>;

export const appPreviewSchema = z
  .object({
    definition: appDefinitionSchema,
    form: z.array(appFormFieldSchema).max(20),
    plan: z
      .object({
        waves: z.array(z.array(z.string().min(1))),
        nodeCount: z.number().int().nonnegative(),
        edgeCount: z.number().int().nonnegative(),
        generations: z.array(
          z
            .object({
              nodeId: z.string().min(1),
              type: z.enum(['model', 'video', 'upscale']),
              modelId: z.string(),
              providerId: z.string().nullable(),
              capabilities: z.array(capabilitySchema),
            })
            .strict(),
        ),
      })
      .strict(),
  })
  .strict();
export type AppPreview = z.infer<typeof appPreviewSchema>;

export const appNodeStatusSchema = z.enum([
  'pending',
  'running',
  'cached',
  'succeeded',
  'failed',
  'skipped',
  'canceled',
]);
export const appNodeValueSchema = z
  .object({
    text: z.string().optional(),
    assetIds: z.array(z.string()).optional(),
    kind: z.enum(['image', 'video']).optional(),
    number: z.number().optional(),
  })
  .strict();

export const appRunResultSchema = z
  .object({
    runId: z.string().min(1),
    status: z.enum(['succeeded', 'failed', 'canceled']),
    statuses: z.record(z.string(), appNodeStatusSchema),
    values: z.record(z.string(), appNodeValueSchema),
    errors: z.record(z.string(), z.string()),
  })
  .strict();

export type AppRunResult = z.infer<typeof appRunResultSchema>;

export const appRunStatusSchema = z.discriminatedUnion('status', [
  z.object({ appId: z.string().min(1), status: z.literal('running'), result: z.null() }).strict(),
  z
    .object({ appId: z.string().min(1), status: z.literal('finished'), result: appRunResultSchema })
    .strict(),
]);
export type AppRunStatus = z.infer<typeof appRunStatusSchema>;

export const appRunCancelResultSchema = z.object({ canceled: z.literal(true) }).strict();
