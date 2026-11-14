import { z } from 'zod';
import { RESERVED_PARAMS, type ParamSpec, type WorkflowTemplate } from './schema.js';

function isReserved(name: string): boolean {
  return (RESERVED_PARAMS as readonly string[]).includes(name);
}

function zodFor(spec: ParamSpec): z.ZodType {
  switch (spec.type) {
    case 'int':
    case 'float': {
      let schema = spec.type === 'int' ? z.number().int() : z.number();
      if (spec.min !== undefined) schema = schema.min(spec.min);
      if (spec.max !== undefined) schema = schema.max(spec.max);
      if (spec.multipleOf !== undefined) schema = schema.multipleOf(spec.multipleOf);
      return schema;
    }
    case 'boolean':
      return z.boolean();
    case 'enum':
      return z.enum((spec.options ?? []) as [string, ...string[]]);
    default:
      return spec.maxLength === undefined ? z.string() : z.string().max(spec.maxLength);
  }
}

// The Studio form params of a template: everything except the prompt, seed and
// reference image, which Studio supplies through dedicated controls. One
// source of truth: the catalog schema is generated from the params map.
export function formParams(template: WorkflowTemplate): ParamSpec[] {
  return template.params.filter((spec) => !isReserved(spec.name));
}

export function paramsSchemaFor(template: WorkflowTemplate): z.ZodType<Record<string, unknown>> {
  const shape: Record<string, z.ZodType> = {};
  for (const spec of formParams(template)) shape[spec.name] = zodFor(spec);
  return z.object(shape);
}

export function defaultsFor(template: WorkflowTemplate): Record<string, unknown> {
  const defaults: Record<string, unknown> = {};
  for (const spec of formParams(template)) {
    defaults[spec.name] = template.graph[spec.nodeId]?.inputs[spec.input];
  }
  return defaults;
}
