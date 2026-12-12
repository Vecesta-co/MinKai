import { z } from 'zod';
import { graphV2Schema, migrateGraph, type CanvasGraph } from './graph.js';
import { assertSafeJsonValue, assertTextSize, MAX_JSON_BYTES, parseSafeJson } from './safe-json.js';

export const APP_FILE_VERSION = 1;
export const MAX_APP_FIELDS = 20;

export const appFieldTypeSchema = z.enum([
  'text',
  'textarea',
  'number',
  'seed',
  'select',
  'boolean',
]);
export type AppFieldType = z.infer<typeof appFieldTypeSchema>;

export const appFieldOptionSchema = z
  .object({
    label: z.string().min(1).max(80),
    value: z.union([z.string().max(200), z.number().finite()]),
  })
  .strict();
export type AppFieldOption = z.infer<typeof appFieldOptionSchema>;

const fieldPathSchema = z
  .string()
  .regex(
    /^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*){0,3}$/,
    'Use a dot-separated data path.',
  )
  .refine(
    (path) =>
      !path.split('.').some((part) => ['__proto__', 'prototype', 'constructor'].includes(part)),
    'Unsafe data path.',
  );

export const appFieldSchema = z
  .object({
    id: z
      .string()
      .min(1)
      .max(64)
      .regex(/^[a-z][a-z0-9-]*$/),
    nodeId: z.string().min(1).max(100),
    path: fieldPathSchema,
    type: appFieldTypeSchema,
    label: z.string().min(1).max(80),
    defaultValue: z
      .unknown()
      .refine((value) => value !== undefined, 'A default value is required.'),
    required: z.boolean().default(true),
    help: z.string().max(500).default(''),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    step: z.number().finite().positive().optional(),
    minLength: z.number().int().nonnegative().optional(),
    maxLength: z.number().int().nonnegative().optional(),
    options: z.array(appFieldOptionSchema).max(50).optional(),
  })
  .strict()
  .superRefine((field, ctx) => {
    if (field.type === 'select') {
      if (!field.options || field.options.length === 0) {
        ctx.addIssue({ code: 'custom', message: 'A select field needs at least one option.' });
      } else if (
        new Set(field.options.map((option) => String(option.value))).size !== field.options.length
      ) {
        ctx.addIssue({ code: 'custom', message: 'Select option values must be unique.' });
      }
    } else if (field.options) {
      ctx.addIssue({ code: 'custom', message: 'Only select fields can have options.' });
    }
    if (field.min !== undefined && field.max !== undefined && field.min > field.max) {
      ctx.addIssue({ code: 'custom', message: 'Minimum cannot exceed maximum.' });
    }
    if (
      (field.min !== undefined || field.max !== undefined || field.step !== undefined) &&
      !['number', 'seed'].includes(field.type)
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Numeric constraints require a number or seed field.',
      });
    }
    if (
      (field.minLength !== undefined || field.maxLength !== undefined) &&
      !['text', 'textarea'].includes(field.type)
    ) {
      ctx.addIssue({ code: 'custom', message: 'Length constraints require a text field.' });
    }
    if (field.type === 'text' && (field.maxLength ?? 0) > 500) {
      ctx.addIssue({ code: 'custom', message: 'A text field cannot exceed 500 characters.' });
    }
    if (field.type === 'textarea' && (field.maxLength ?? 0) > 8_000) {
      ctx.addIssue({ code: 'custom', message: 'A textarea field cannot exceed 8000 characters.' });
    }
  });
export type AppField = z.infer<typeof appFieldSchema>;

const appShape = {
  version: z.literal(APP_FILE_VERSION),
  id: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[a-z][a-z0-9-]*$/),
  name: z.string().min(1).max(80),
  description: z.string().max(500).default(''),
  category: z.enum(['image', 'video', 'utility']).default('image'),
  tags: z.array(z.string().min(1).max(24)).max(8).default([]),
  fields: z.array(appFieldSchema).max(MAX_APP_FIELDS).default([]),
};

export const appFileSchema = z.object({ ...appShape, graph: z.unknown() }).strict();
export const appDefinitionSchema = z
  .object({ ...appShape, graph: graphV2Schema })
  .strict()
  .superRefine((app, ctx) => {
    if (app.graph.nodes.length > 200)
      ctx.addIssue({
        code: 'custom',
        message: 'An App can contain at most 200 nodes.',
        path: ['graph', 'nodes'],
      });
    if (app.graph.edges.length > 1_000)
      ctx.addIssue({
        code: 'custom',
        message: 'An App can contain at most 1000 connections.',
        path: ['graph', 'edges'],
      });
    if (!app.graph.nodes.some((node) => ['model', 'video', 'upscale'].includes(node.type))) {
      ctx.addIssue({
        code: 'custom',
        message: 'An App needs at least one generation node.',
        path: ['graph', 'nodes'],
      });
    }

    const fieldIds = new Set<string>();
    for (const [index, field] of app.fields.entries()) {
      if (fieldIds.has(field.id))
        ctx.addIssue({
          code: 'custom',
          message: `Duplicate field id ${field.id}.`,
          path: ['fields', index, 'id'],
        });
      fieldIds.add(field.id);
      const node = app.graph.nodes.find((candidate) => candidate.id === field.nodeId);
      if (!node) {
        ctx.addIssue({
          code: 'custom',
          message: `Field ${field.id} references a missing node.`,
          path: ['fields', index, 'nodeId'],
        });
        continue;
      }
      if (!valueAtPath(node.data, field.path).found) {
        ctx.addIssue({
          code: 'custom',
          message: `Field ${field.id} references a missing data path.`,
          path: ['fields', index, 'path'],
        });
      }
      const error = validateAppFieldValue(field, field.defaultValue);
      if (error)
        ctx.addIssue({
          code: 'custom',
          message: `Invalid default for ${field.id}: ${error}`,
          path: ['fields', index, 'defaultValue'],
        });
    }
  });
export type AppDefinition = z.infer<typeof appDefinitionSchema>;

export const appFormFieldSchema = z
  .object({
    id: z.string().min(1).max(64),
    type: appFieldTypeSchema,
    label: z.string().min(1).max(80),
    defaultValue: z.unknown(),
    required: z.boolean(),
    help: z.string().max(500),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    step: z.number().finite().positive().optional(),
    minLength: z.number().int().nonnegative().optional(),
    maxLength: z.number().int().nonnegative().optional(),
    options: z.array(appFieldOptionSchema).max(50).optional(),
  })
  .strict();
export type AppFormField = z.infer<typeof appFormFieldSchema>;

export class AppValidationError extends Error {
  constructor(readonly issues: readonly string[]) {
    super(issues.join(' '));
    this.name = 'AppValidationError';
  }
}

interface PathValue {
  found: boolean;
  value?: unknown;
}

function valueAtPath(data: Record<string, unknown>, path: string): PathValue {
  let current: unknown = data;
  for (const segment of path.split('.')) {
    if (current === null || typeof current !== 'object' || Array.isArray(current))
      return { found: false };
    if (!Object.prototype.hasOwnProperty.call(current, segment)) return { found: false };
    current = (current as Record<string, unknown>)[segment];
  }
  return { found: true, value: current };
}

function setPath(data: Record<string, unknown>, path: string, value: unknown): void {
  const segments = path.split('.');
  let current = data;
  for (const segment of segments.slice(0, -1)) {
    const existing = current[segment];
    if (existing === null || typeof existing !== 'object' || Array.isArray(existing))
      current[segment] = {};
    current = current[segment] as Record<string, unknown>;
  }
  const last = segments.at(-1);
  if (last) current[last] = value;
}

export function validateAppFieldValue(
  field: Pick<
    AppField,
    'type' | 'required' | 'min' | 'max' | 'minLength' | 'maxLength' | 'options'
  >,
  value: unknown,
): string | null {
  if (value === undefined) return field.required ? 'A value is required.' : null;
  if (field.type === 'text' || field.type === 'textarea') {
    if (typeof value !== 'string') return 'Expected text.';
    if (field.minLength !== undefined && value.length < field.minLength)
      return `Use at least ${field.minLength} characters.`;
    if (field.maxLength !== undefined && value.length > field.maxLength)
      return `Use at most ${field.maxLength} characters.`;
    return null;
  }
  if (field.type === 'number' || field.type === 'seed') {
    if (typeof value !== 'number' || !Number.isFinite(value)) return 'Expected a finite number.';
    if (field.type === 'seed' && (!Number.isInteger(value) || value < 0 || value > 4_294_967_295))
      return 'Expected a non-negative 32-bit integer.';
    if (field.min !== undefined && value < field.min) return `Must be at least ${field.min}.`;
    if (field.max !== undefined && value > field.max) return `Must be at most ${field.max}.`;
    return null;
  }
  if (field.type === 'select') {
    return field.options?.some((option) => option.value === value)
      ? null
      : 'Choose one of the listed options.';
  }
  return typeof value === 'boolean' ? null : 'Expected true or false.';
}

export function parseAppDefinition(raw: unknown): AppDefinition {
  assertSafeJsonValue(raw);
  const file = appFileSchema.parse(raw);
  return appDefinitionSchema.parse({ ...file, graph: migrateGraph(file.graph) });
}

export function parseAppFile(text: string): AppDefinition {
  return parseAppDefinition(parseSafeJson(text, MAX_JSON_BYTES));
}

export function buildAppForm(app: AppDefinition): AppFormField[] {
  const parsed = appDefinitionSchema.parse(app);
  return parsed.fields.map((field) => ({
    id: field.id,
    type: field.type,
    label: field.label,
    defaultValue: field.defaultValue,
    required: field.required,
    help: field.help,
    min: field.min,
    max: field.max,
    step: field.step,
    minLength: field.minLength,
    maxLength: field.maxLength,
    options: field.options,
  }));
}

export function applyAppValues(app: AppDefinition, values: Record<string, unknown>): CanvasGraph {
  const parsed = appDefinitionSchema.parse(app);
  assertSafeJsonValue(values, 64 * 1024);
  const issues: string[] = [];
  const known = new Set(parsed.fields.map((field) => field.id));
  for (const key of Object.keys(values)) if (!known.has(key)) issues.push(`Unknown field ${key}.`);
  const graph = structuredClone(parsed.graph);
  for (const field of parsed.fields) {
    const value = Object.prototype.hasOwnProperty.call(values, field.id)
      ? values[field.id]
      : field.defaultValue;
    const error = validateAppFieldValue(field, value);
    if (error) issues.push(`${field.label}: ${error}`);
    else {
      const node = graph.nodes.find((candidate) => candidate.id === field.nodeId);
      if (node) setPath(node.data, field.path, value);
    }
  }
  if (issues.length > 0) throw new AppValidationError(issues);
  return graph;
}

export function serializeApp(app: AppDefinition): string {
  const text = `${JSON.stringify(appDefinitionSchema.parse(app), null, 2)}\n`;
  assertTextSize(text, MAX_JSON_BYTES);
  return text;
}
