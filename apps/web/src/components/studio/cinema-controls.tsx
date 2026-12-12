import {
  CINEMA_LENSES,
  CINEMA_LIGHTING,
  CINEMA_MOODS,
  CINEMA_MOVEMENTS,
  CINEMA_SHOT_TYPES,
  type CinemaSettings,
} from '@minkai/shared';
import { Badge, cn } from '@minkai/ui';
import { CONTROL_CLASS, Field, Select } from './controls';
import { humanize } from '@/lib/param-schema';

const SELECTS = [
  { key: 'shotType', label: 'Shot type', values: CINEMA_SHOT_TYPES },
  { key: 'lens', label: 'Lens', values: CINEMA_LENSES },
  { key: 'cameraMovement', label: 'Camera movement', values: CINEMA_MOVEMENTS },
  { key: 'lighting', label: 'Lighting', values: CINEMA_LIGHTING },
  { key: 'mood', label: 'Mood', values: CINEMA_MOODS },
] as const;

export function CinemaControls({
  settings,
  onChange,
}: {
  settings: CinemaSettings;
  onChange: (settings: CinemaSettings) => void;
}) {
  const active = Object.values(settings).filter((value) => value !== undefined).length;
  const set = (key: keyof CinemaSettings, value: string): void => {
    onChange({ ...settings, [key]: value === '' ? undefined : value });
  };
  const setNumber = (key: 'focalLength' | 'aperture', value: string): void => {
    onChange({ ...settings, [key]: value === '' ? undefined : Number(value) });
  };
  return (
    <details className="group rounded-lg border bg-secondary/20" open={active > 0 || undefined}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium">
        <span>Cinema controls</span>
        <span className="flex items-center gap-2">
          {active > 0 ? <Badge variant="accent">{active} active</Badge> : null}
          <span className="text-xs text-muted-foreground">Optional</span>
        </span>
      </summary>
      <div className="grid gap-3 border-t p-3 sm:grid-cols-2">
        {SELECTS.map((select) => (
          <Field key={select.key} label={select.label} htmlFor={`cinema-${select.key}`}>
            <Select
              id={`cinema-${select.key}`}
              value={settings[select.key] ?? ''}
              onChange={(event) => set(select.key, event.target.value)}
            >
              <option value="">Auto</option>
              {select.values.map((value) => (
                <option key={value} value={value}>
                  {humanize(value)}
                </option>
              ))}
            </Select>
          </Field>
        ))}
        <Field label="Focal length" htmlFor="cinema-focal" hint="6–1200 mm">
          <div className="relative">
            <input
              id="cinema-focal"
              type="number"
              min={6}
              max={1200}
              step={1}
              value={settings.focalLength ?? ''}
              placeholder="Auto"
              onChange={(event) => setNumber('focalLength', event.target.value)}
              className={cn(CONTROL_CLASS, 'pr-8')}
            />
            <span className="pointer-events-none absolute right-3 top-2.5 text-xs text-muted-foreground">
              mm
            </span>
          </div>
        </Field>
        <Field label="Aperture" htmlFor="cinema-aperture" hint="f/0.7–f/64">
          <div className="relative">
            <input
              id="cinema-aperture"
              type="number"
              min={0.7}
              max={64}
              step={0.1}
              value={settings.aperture ?? ''}
              placeholder="Auto"
              onChange={(event) => setNumber('aperture', event.target.value)}
              className={cn(CONTROL_CLASS, 'pl-7')}
            />
            <span className="pointer-events-none absolute left-3 top-2.5 text-xs text-muted-foreground">
              f/
            </span>
          </div>
        </Field>
        <p className="text-xs text-muted-foreground sm:col-span-2">
          Direction is compiled for the selected model family when you generate, save a preset or
          publish an App.
        </p>
        {active > 0 ? (
          <button
            type="button"
            className="self-start text-xs font-medium text-primary hover:underline sm:col-span-2"
            onClick={() => onChange({})}
          >
            Clear cinema controls
          </button>
        ) : null}
      </div>
    </details>
  );
}
