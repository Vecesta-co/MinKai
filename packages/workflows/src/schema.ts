import { z } from 'zod';
import { capabilitySchema, modelRequirementSchema } from '@minkai/shared';

// ComfyUI "API format" (the File > Export (API) JSON): a map of node id to
// { class_type, inputs }. Inputs are literals or links of the form
// [sourceNodeId, outputIndex]; we only ever overwrite literal inputs.
export const apiNodeSchema = z.object({
  class_type: z.string().min(1),
  inputs: z.record(z.string(), z.unknown()),
  _meta: z.object({ title: z.string().optional() }).optional(),
});
export type ApiNode = z.infer<typeof apiNodeSchema>;

export const apiPromptSchema = z
  .record(z.string().min(1), apiNodeSchema)
  .refine((graph) => Object.keys(graph).length > 0, 'A workflow needs at least one node.');
export type ApiPrompt = z.infer<typeof apiPromptSchema>;

export const paramTypeSchema = z.enum([
  'int',
  'float',
  'string',
  'boolean',
  'enum',
  'seed',
  'image',
]);
export type ParamType = z.infer<typeof paramTypeSchema>;

export const paramSpecSchema = z.object({
  name: z.string().regex(/^[a-zA-Z][a-zA-Z0-9]*$/),
  nodeId: z.string().min(1),
  input: z.string().min(1),
  type: paramTypeSchema,
  label: z.string().min(1).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  multipleOf: z.number().positive().optional(),
  maxLength: z.number().int().positive().optional(),
  options: z.array(z.string()).min(1).optional(),
  required: z.boolean().optional(),
});
export type ParamSpec = z.infer<typeof paramSpecSchema>;

// A weight file the graph loads. `folder` is the ComfyUI models/ subfolder the
// file must live in; `source` is the official page where the user can fetch it
// themselves (MinKai never downloads weights).
export const modelFileSpecSchema = z.object({
  nodeId: z.string().min(1),
  input: z.string().min(1),
  folder: z.string().regex(/^[a-z0-9_]+$/),
  filename: z.string().min(1),
  source: z.url().optional(),
});
export type ModelFileSpec = z.infer<typeof modelFileSpecSchema>;

export const outputSpecSchema = z.object({
  nodeId: z.string().min(1),
  kind: z.enum(['image', 'video']),
});
export type OutputSpec = z.infer<typeof outputSpecSchema>;

export const workflowTemplateSchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9.-]*$/),
  name: z.string().min(1),
  description: z.string().min(1),
  capability: capabilitySchema,
  graph: apiPromptSchema,
  params: z.array(paramSpecSchema).min(1),
  models: z.array(modelFileSpecSchema),
  outputs: z.array(outputSpecSchema).min(1),
  requirement: modelRequirementSchema,
  // Starter templates are written against the ComfyUI source, not run on a GPU.
  verification: z.enum(['unverified', 'verified']),
});
export type WorkflowTemplate = z.infer<typeof workflowTemplateSchema>;

// Params Studio fills from its own prompt box, seed field and reference image
// rather than the generated param form.
export const RESERVED_PARAMS = ['prompt', 'negativePrompt', 'seed', 'image'] as const;
