import { useMemo } from 'react';
import type { ModelInfo } from '@minkai/shared';
import { Label, Switch } from '@minkai/ui';
import { describeParams, type ParamField } from '@/lib/param-schema';
import { CONTROL_CLASS, Field, Select, Slider } from './controls';

// Restore the option's original type: enum values may be numbers (duration 5|10).
function coerceEnum(field: ParamField, raw: string): string | number {
  const match = field.options?.find((option) => String(option.value) === raw);
  return match ? match.value : raw;
}

function ParamControl({
  field,
  value,
  onChange,
}: {
  field: ParamField;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const id = `param-${field.key}`;

  if (field.kind === 'boolean') {
    return (
      <div className="flex items-center justify-between gap-3">
        <Label>{field.label}</Label>
        <Switch checked={value === true} onCheckedChange={onChange} label={field.label} />
      </div>
    );
  }

  if (field.kind === 'enum') {
    return (
      <Field label={field.label} htmlFor={id}>
        <Select
          id={id}
          value={String(value ?? '')}
          onChange={(event) => onChange(coerceEnum(field, event.target.value))}
        >
          {field.options?.map((option) => (
            <option key={String(option.value)} value={String(option.value)}>
              {option.label}
            </option>
          ))}
        </Select>
      </Field>
    );
  }

  if (
    (field.kind === 'integer' || field.kind === 'number') &&
    field.min !== undefined &&
    field.max !== undefined
  ) {
    const numeric = typeof value === 'number' ? value : field.min;
    return (
      <Field label={field.label} htmlFor={id}>
        <Slider
          id={id}
          value={numeric}
          min={field.min}
          max={field.max}
          step={field.step ?? 1}
          onChange={onChange}
          ariaLabel={field.label}
        />
      </Field>
    );
  }

  if (field.kind === 'integer' || field.kind === 'number') {
    return (
      <Field label={field.label} htmlFor={id}>
        <input
          id={id}
          type="number"
          className={CONTROL_CLASS}
          value={typeof value === 'number' ? value : ''}
          min={field.min}
          max={field.max}
          step={field.step}
          onChange={(event) =>
            onChange(event.target.value === '' ? undefined : Number(event.target.value))
          }
        />
      </Field>
    );
  }

  return (
    <Field label={field.label} htmlFor={id}>
      <input
        id={id}
        type="text"
        className={CONTROL_CLASS}
        value={typeof value === 'string' ? value : ''}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

// The form is generated from the catalog's JSON Schema, so a new model's knobs
// appear here without any hand-maintained UI.
export function ParamForm({
  model,
  values,
  onChange,
}: {
  model: ModelInfo;
  values: Record<string, unknown>;
  onChange: (key: string, value: unknown) => void;
}) {
  const fields = useMemo(() => describeParams(model.params), [model.params]);
  if (fields.length === 0) return null;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Model parameters
      </p>
      {fields.map((field) => (
        <ParamControl
          key={field.key}
          field={field}
          value={values[field.key]}
          onChange={(value) => onChange(field.key, value)}
        />
      ))}
    </div>
  );
}
