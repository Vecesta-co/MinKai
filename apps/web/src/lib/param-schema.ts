// The server sends each model's params as JSON Schema (z.toJSONSchema of the
// catalog Zod schema). This turns that schema into renderable field descriptors
// so the Studio form is generated from the catalog, never hand-maintained.

export interface EnumOption {
  value: string | number;
  label: string;
}

export interface ParamField {
  key: string;
  label: string;
  kind: 'integer' | 'number' | 'enum' | 'boolean' | 'text';
  min?: number;
  max?: number;
  step?: number;
  options?: EnumOption[];
}

interface JsonProperty {
  type?: string;
  enum?: unknown[];
  const?: unknown;
  anyOf?: JsonProperty[];
  minimum?: number;
  maximum?: number;
}

// Keys the Studio renders as dedicated controls (aspect, duration, seed, size)
// rather than generic form fields; everything else is generated.
export const MANAGED_KEYS: readonly string[] = [
  'width',
  'height',
  'aspect_ratio',
  'duration',
  'frames',
  'seed',
  'num_images',
];

export function humanize(key: string): string {
  const spaced = key.replace(/[_-]+/g, ' ').trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function enumOptions(values: unknown[]): EnumOption[] {
  return values
    .filter(
      (value): value is string | number => typeof value === 'string' || typeof value === 'number',
    )
    .map((value) => ({ value, label: String(value) }));
}

function describeProperty(key: string, property: JsonProperty): ParamField | null {
  const label = humanize(key);
  if (Array.isArray(property.enum)) {
    return { key, label, kind: 'enum', options: enumOptions(property.enum) };
  }
  // A union of literals (e.g. duration 5 | 10) arrives as anyOf of consts.
  if (Array.isArray(property.anyOf)) {
    const consts = property.anyOf
      .map((entry) => entry.const)
      .filter((value) => value !== undefined);
    if (consts.length > 0) return { key, label, kind: 'enum', options: enumOptions(consts) };
  }
  if (property.type === 'boolean') return { key, label, kind: 'boolean' };
  if (property.type === 'integer' || property.type === 'number') {
    return {
      key,
      label,
      kind: property.type,
      min: property.minimum,
      max: property.maximum,
      step: property.type === 'integer' ? 1 : 0.1,
    };
  }
  if (property.type === 'string') return { key, label, kind: 'text' };
  return null;
}

export function describeParams(
  schema: Record<string, unknown>,
  managed: readonly string[] = MANAGED_KEYS,
): ParamField[] {
  const properties = schema.properties;
  if (typeof properties !== 'object' || properties === null) return [];
  const fields: ParamField[] = [];
  for (const [key, raw] of Object.entries(properties)) {
    if (managed.includes(key)) continue;
    if (typeof raw !== 'object' || raw === null) continue;
    const field = describeProperty(key, raw as JsonProperty);
    if (field) fields.push(field);
  }
  return fields;
}
