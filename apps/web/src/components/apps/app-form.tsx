import type { AppFormField } from '@minkai/shared';
import { Button, Label } from '@minkai/ui';
import { CONTROL_CLASS, TextArea } from '@/components/studio/controls';

function displayValue(value: unknown): string {
  return value === undefined || value === null ? '' : String(value);
}

export function AppForm({
  appId,
  fields,
  values,
  errors,
  disabled,
  onChange,
  onSubmit,
}: {
  appId: string;
  fields: AppFormField[];
  values: Record<string, unknown>;
  errors: Record<string, string>;
  disabled: boolean;
  onChange: (id: string, value: unknown) => void;
  onSubmit: () => void;
}) {
  return (
    <form
      aria-label="App form"
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {fields.map((field) => {
        const id = `app-${appId}-${field.id}`;
        const hintId = `${id}-hint`;
        const errorId = `${id}-error`;
        const describedBy =
          [field.help ? hintId : '', errors[field.id] ? errorId : ''].filter(Boolean).join(' ') ||
          undefined;
        return (
          <div key={field.id} className="flex flex-col gap-1.5">
            <Label htmlFor={id}>{field.label}</Label>
            {field.type === 'textarea' ? (
              <TextArea
                id={id}
                value={displayValue(values[field.id])}
                required={field.required}
                minLength={field.minLength}
                maxLength={field.maxLength}
                disabled={disabled}
                aria-describedby={describedBy}
                aria-invalid={errors[field.id] ? true : undefined}
                onChange={(event) => onChange(field.id, event.target.value)}
              />
            ) : field.type === 'select' ? (
              <select
                id={id}
                className={CONTROL_CLASS}
                value={displayValue(values[field.id])}
                required={field.required}
                disabled={disabled}
                aria-describedby={describedBy}
                aria-invalid={errors[field.id] ? true : undefined}
                onChange={(event) => onChange(field.id, event.target.value)}
              >
                {field.options?.map((option) => (
                  <option key={String(option.value)} value={String(option.value)}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : field.type === 'boolean' ? (
              <label className="flex items-center gap-2 text-sm">
                <input
                  id={id}
                  type="checkbox"
                  checked={values[field.id] === true}
                  disabled={disabled}
                  aria-describedby={describedBy}
                  onChange={(event) => onChange(field.id, event.target.checked)}
                />
                Enable
              </label>
            ) : (
              <input
                id={id}
                className={CONTROL_CLASS}
                type={field.type === 'text' ? 'text' : 'number'}
                value={displayValue(values[field.id])}
                required={field.required}
                min={field.min}
                max={field.max}
                step={field.step}
                minLength={field.type === 'text' ? field.minLength : undefined}
                maxLength={field.type === 'text' ? field.maxLength : undefined}
                disabled={disabled}
                aria-describedby={describedBy}
                aria-invalid={errors[field.id] ? true : undefined}
                onChange={(event) => onChange(field.id, event.target.value)}
              />
            )}
            {field.help ? (
              <p id={hintId} className="text-xs text-muted-foreground">
                {field.help}
              </p>
            ) : null}
            {errors[field.id] ? (
              <p id={errorId} role="alert" className="text-xs text-destructive">
                {errors[field.id]}
              </p>
            ) : null}
          </div>
        );
      })}
      <Button type="submit" disabled={disabled} className="self-start">
        {disabled ? 'Working…' : 'Run App'}
      </Button>
    </form>
  );
}
