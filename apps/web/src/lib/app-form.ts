import { validateAppFieldValue, type AppFormField } from '@minkai/shared';

export function initialAppValues(fields: readonly AppFormField[]): Record<string, unknown> {
  return Object.fromEntries(fields.map((field) => [field.id, field.defaultValue]));
}

export function appFieldInputValue(field: AppFormField, raw: string): unknown {
  if (field.type === 'number' || field.type === 'seed') return raw === '' ? undefined : Number(raw);
  if (field.type === 'boolean') return raw === 'true';
  if (field.type === 'select') {
    return field.options?.find((option) => String(option.value) === raw)?.value ?? raw;
  }
  return raw;
}

export function validateAppValues(
  fields: readonly AppFormField[],
  values: Record<string, unknown>,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of fields) {
    const error = validateAppFieldValue(field, values[field.id]);
    if (error) errors[field.id] = error;
  }
  return errors;
}
