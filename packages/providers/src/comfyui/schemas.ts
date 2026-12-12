import { z } from 'zod';

// Shapes verified against docs.comfy.org (comms_routes, comms_messages) and the
// ComfyUI server/execution sources, read only (GPL-3.0; nothing copied). Every
// object is non-strict so additive server changes do not break parsing.

export const systemStatsSchema = z.object({
  system: z.object({
    os: z.string().optional(),
    comfyui_version: z.string().optional(),
    python_version: z.string().optional(),
    ram_total: z.number().optional(),
    ram_free: z.number().optional(),
  }),
  devices: z
    .array(
      z.object({
        name: z.string(),
        type: z.string(),
        vram_total: z.number().optional(),
        vram_free: z.number().optional(),
      }),
    )
    .default([]),
});
export type SystemStats = z.infer<typeof systemStatsSchema>;

const nodeInfoSchema = z.object({
  input: z
    .object({
      required: z.record(z.string(), z.unknown()).optional(),
      optional: z.record(z.string(), z.unknown()).optional(),
    })
    .optional(),
  display_name: z.string().optional(),
  category: z.string().optional(),
});
export const objectInfoSchema = z.record(z.string(), nodeInfoSchema);
export type ObjectInfo = z.infer<typeof objectInfoSchema>;

// Combo inputs come in two shapes: the classic `[[...options], {...}]` and the
// V3 schema `["COMBO", { options: [...] }]`. Anything else has no option list.
export function comboOptions(
  objectInfo: ObjectInfo,
  classType: string,
  input: string,
): string[] | null {
  const inputs = objectInfo[classType]?.input;
  const spec = inputs?.required?.[input] ?? inputs?.optional?.[input];
  if (!Array.isArray(spec)) return null;
  const [first, config] = spec as unknown[];
  if (Array.isArray(first)) return first.filter((item): item is string => typeof item === 'string');
  if (first === 'COMBO' && config !== null && typeof config === 'object') {
    const options = (config as Record<string, unknown>).options;
    if (Array.isArray(options))
      return options.filter((item): item is string => typeof item === 'string');
  }
  return null;
}

export const promptResponseSchema = z.object({
  prompt_id: z.string().min(1),
  number: z.number().optional(),
  node_errors: z.record(z.string(), z.unknown()).optional(),
});

const nodeErrorSchema = z.object({
  class_type: z.string().optional(),
  errors: z
    .array(z.object({ message: z.string().optional(), details: z.string().optional() }))
    .default([]),
});
export const promptErrorSchema = z.object({
  error: z.object({
    type: z.string().optional(),
    message: z.string().optional(),
    details: z.string().optional(),
  }),
  node_errors: z.record(z.string(), nodeErrorSchema).optional(),
});

export const uploadResponseSchema = z.object({
  name: z.string().min(1),
  subfolder: z.string().default(''),
  type: z.string().default('input'),
});

export const fileRefSchema = z.object({
  filename: z.string().min(1),
  subfolder: z.string().default(''),
  type: z.string().default('output'),
});
export type FileRef = z.infer<typeof fileRefSchema>;

const nodeOutputSchema = z.object({
  images: z.array(fileRefSchema).optional(),
  gifs: z.array(fileRefSchema).optional(),
  animated: z.array(z.boolean()).optional(),
});

export const historyEntrySchema = z.object({
  outputs: z.record(z.string(), nodeOutputSchema).default({}),
  status: z
    .object({
      status_str: z.enum(['success', 'error']),
      completed: z.boolean(),
      // Serialized (event, data) tuples from the execution run.
      messages: z.array(z.unknown()).default([]),
    })
    .nullable()
    .optional(),
});
export type HistoryEntry = z.infer<typeof historyEntrySchema>;
export const historySchema = z.record(z.string(), historyEntrySchema);

export const wsEnvelopeSchema = z.object({ type: z.string(), data: z.unknown() });

const withPrompt = { prompt_id: z.string() };
export const wsDataSchemas = {
  execution_start: z.object(withPrompt),
  execution_cached: z.object({ ...withPrompt, nodes: z.array(z.string()).default([]) }),
  executing: z.object({ ...withPrompt, node: z.string().nullable() }),
  progress: z.object({
    ...withPrompt,
    value: z.number(),
    max: z.number(),
    node: z.string().nullable().optional(),
  }),
  executed: z.object({ ...withPrompt, node: z.string() }),
  execution_success: z.object(withPrompt),
  execution_interrupted: z.object({ ...withPrompt, node_id: z.string().optional() }),
  execution_error: z.object({
    ...withPrompt,
    node_id: z.string().optional(),
    node_type: z.string().optional(),
    exception_message: z.string().optional(),
    exception_type: z.string().optional(),
  }),
} as const;

export type ComfyEvent = {
  [K in keyof typeof wsDataSchemas]: { type: K; data: z.infer<(typeof wsDataSchemas)[K]> };
}[keyof typeof wsDataSchemas];

// Parses one text frame. Unknown event types (status, progress_state, custom
// node events) and malformed frames yield null: they never change job state.
export function parseWsEvent(text: string): ComfyEvent | null {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  const envelope = wsEnvelopeSchema.safeParse(json);
  if (!envelope.success) return null;
  const type = envelope.data.type;
  if (!(type in wsDataSchemas)) return null;
  const schema = wsDataSchemas[type as keyof typeof wsDataSchemas];
  const data = schema.safeParse(envelope.data.data);
  return data.success ? ({ type, data: data.data } as ComfyEvent) : null;
}
