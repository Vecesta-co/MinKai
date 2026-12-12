import { WorkflowError } from './errors.js';
import type { ApiPrompt, ParamSpec, WorkflowTemplate } from './schema.js';

// ComfyUI accepts seeds up to 2^64-1, but JSON numbers past 2^53 lose
// precision in JS, so MinKai keeps seeds inside the safe-integer range.
export const MAX_SEED = Number.MAX_SAFE_INTEGER;

export interface InjectOptions {
  // Returns a float in [0, 1). Injected so seed randomization is testable.
  random?: () => number;
}

export interface InjectResult {
  graph: ApiPrompt;
  seed: number | null;
}

function isLink(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === 'string' &&
    typeof value[1] === 'number'
  );
}

function requireInput(graph: ApiPrompt, nodeId: string, input: string, what: string): void {
  const node = graph[nodeId];
  if (!node)
    throw new WorkflowError(
      'unknown-node',
      `${what} targets node "${nodeId}", which is not in the workflow.`,
    );
  if (!(input in node.inputs)) {
    throw new WorkflowError(
      'unknown-input',
      `${what} targets "${node.class_type}" (node ${nodeId}) input "${input}", which does not exist.`,
    );
  }
}

// Every param, model file and output must point at a real node and input, so a
// typo in a params map fails loudly instead of silently injecting nothing.
export function validateTemplate(template: WorkflowTemplate): void {
  const names = new Set<string>();
  for (const spec of template.params) {
    if (names.has(spec.name))
      throw new WorkflowError('invalid-template', `Duplicate param "${spec.name}".`, spec.name);
    names.add(spec.name);
    requireInput(template.graph, spec.nodeId, spec.input, `Param "${spec.name}"`);
    if (isLink(template.graph[spec.nodeId]?.inputs[spec.input])) {
      throw new WorkflowError(
        'invalid-template',
        `Param "${spec.name}" targets a linked input; only literal inputs can be injected.`,
        spec.name,
      );
    }
    if (spec.type === 'enum' && !spec.options) {
      throw new WorkflowError(
        'invalid-template',
        `Enum param "${spec.name}" needs options.`,
        spec.name,
      );
    }
  }
  for (const file of template.models)
    requireInput(template.graph, file.nodeId, file.input, `Model file "${file.filename}"`);
  for (const output of template.outputs) {
    if (!template.graph[output.nodeId]) {
      throw new WorkflowError(
        'unknown-node',
        `Output targets node "${output.nodeId}", which is not in the workflow.`,
      );
    }
  }
}

export function requiredNodeClasses(template: WorkflowTemplate): string[] {
  return [...new Set(Object.values(template.graph).map((node) => node.class_type))].sort();
}

function checkRange(spec: ParamSpec, value: number): void {
  const tooLow = spec.min !== undefined && value < spec.min;
  const tooHigh = spec.max !== undefined && value > spec.max;
  if (tooLow || tooHigh) {
    throw new WorkflowError(
      'out-of-range',
      `"${spec.name}" must be between ${spec.min ?? '-inf'} and ${spec.max ?? 'inf'} (got ${value}).`,
      spec.name,
    );
  }
  if (
    spec.multipleOf !== undefined &&
    Math.abs(value / spec.multipleOf - Math.round(value / spec.multipleOf)) > 1e-9
  ) {
    throw new WorkflowError(
      'out-of-range',
      `"${spec.name}" must be a multiple of ${spec.multipleOf} (got ${value}).`,
      spec.name,
    );
  }
}

function wrongType(spec: ParamSpec, expected: string, value: unknown): WorkflowError {
  return new WorkflowError(
    'wrong-type',
    `"${spec.name}" must be ${expected} (got ${JSON.stringify(value)}).`,
    spec.name,
  );
}

export function checkValue(spec: ParamSpec, value: unknown): unknown {
  switch (spec.type) {
    case 'int':
    case 'seed': {
      if (typeof value !== 'number' || !Number.isInteger(value))
        throw wrongType(spec, 'an integer', value);
      checkRange(spec.type === 'seed' ? { ...spec, min: 0, max: MAX_SEED } : spec, value);
      return value;
    }
    case 'float': {
      if (typeof value !== 'number' || !Number.isFinite(value))
        throw wrongType(spec, 'a number', value);
      checkRange(spec, value);
      return value;
    }
    case 'boolean': {
      if (typeof value !== 'boolean') throw wrongType(spec, 'true or false', value);
      return value;
    }
    case 'string': {
      if (typeof value !== 'string') throw wrongType(spec, 'text', value);
      if (spec.maxLength !== undefined && value.length > spec.maxLength) {
        throw new WorkflowError(
          'out-of-range',
          `"${spec.name}" must be at most ${spec.maxLength} characters.`,
          spec.name,
        );
      }
      return value;
    }
    case 'enum': {
      if (typeof value !== 'string') throw wrongType(spec, 'one of the listed options', value);
      if (!spec.options?.includes(value)) {
        throw new WorkflowError(
          'out-of-range',
          `"${spec.name}" must be one of ${spec.options?.join(', ')} (got "${value}").`,
          spec.name,
        );
      }
      return value;
    }
    case 'image': {
      // The value is the name ComfyUI returned from /upload/image; it must be a
      // bare file name so it can never point outside ComfyUI's input folder.
      if (typeof value !== 'string' || value.length === 0 || /[\\/]|\.\./.test(value)) {
        throw wrongType(spec, 'an uploaded image name', value);
      }
      return value;
    }
  }
}

export function injectParams(
  template: WorkflowTemplate,
  values: Record<string, unknown>,
  options: InjectOptions = {},
): InjectResult {
  validateTemplate(template);
  const specs = new Map(template.params.map((spec) => [spec.name, spec]));
  for (const name of Object.keys(values)) {
    if (!specs.has(name))
      throw new WorkflowError(
        'unknown-param',
        `"${name}" is not a parameter of ${template.name}.`,
        name,
      );
  }
  const random = options.random ?? Math.random;
  const graph = structuredClone(template.graph);
  let seed: number | null = null;
  for (const spec of template.params) {
    const raw = values[spec.name];
    let value: unknown;
    if (raw === undefined || raw === null) {
      if (spec.type === 'seed') value = Math.floor(random() * MAX_SEED);
      else if (spec.required)
        throw new WorkflowError(
          'missing-param',
          `${template.name} needs "${spec.label ?? spec.name}".`,
          spec.name,
        );
      else continue;
    } else {
      value = checkValue(spec, raw);
    }
    if (spec.type === 'seed') seed = value as number;
    const node = graph[spec.nodeId];
    if (node) node.inputs[spec.input] = value;
  }
  return { graph, seed };
}
