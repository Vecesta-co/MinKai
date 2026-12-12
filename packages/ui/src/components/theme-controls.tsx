import { Check, Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../theme/ThemeProvider';
import { THEME_MODES, type ThemeMode } from '../theme/types';
import { cn } from '../lib/cn';

const MODE_META: Record<ThemeMode, { label: string; icon: typeof Sun }> = {
  light: { label: 'Light mode', icon: Sun },
  dark: { label: 'Dark mode', icon: Moon },
  system: { label: 'System mode', icon: Monitor },
};

export function ModeToggle({ className }: { className?: string }) {
  const { mode, setMode } = useTheme();
  return (
    <div
      role="group"
      aria-label="Color mode"
      className={cn('inline-flex items-center gap-0.5 rounded-md border p-0.5', className)}
    >
      {THEME_MODES.map((candidate) => {
        const { label, icon: Icon } = MODE_META[candidate];
        const active = mode === candidate;
        return (
          <button
            key={candidate}
            type="button"
            aria-label={label}
            aria-pressed={active}
            onClick={() => setMode(candidate)}
            className={cn(
              'flex size-7 items-center justify-center rounded transition-colors',
              active
                ? 'bg-accent text-accent-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon aria-hidden className="size-4" />
          </button>
        );
      })}
    </div>
  );
}

export function AccentPicker({ className }: { className?: string }) {
  const { accent, accents, setAccent } = useTheme();
  return (
    <div
      role="group"
      aria-label="Accent theme"
      className={cn('inline-flex items-center gap-1.5', className)}
    >
      {accents.map((id) => {
        const active = accent === id;
        return (
          // Each swatch carries its own data-accent so its --primary resolves
          // to that theme's color regardless of the active accent.
          <span key={id} data-accent={id} className="inline-flex">
            <button
              type="button"
              aria-label={`${id} accent`}
              aria-pressed={active}
              onClick={() => setAccent(id)}
              style={{ backgroundColor: 'var(--primary)' }}
              className={cn(
                'flex size-6 items-center justify-center rounded-full border transition-transform hover:scale-110',
                active && 'ring-2 ring-ring ring-offset-2 ring-offset-background',
              )}
            >
              {active ? (
                <Check
                  aria-hidden
                  className="size-3.5"
                  style={{ color: 'var(--primary-foreground)' }}
                />
              ) : null}
            </button>
          </span>
        );
      })}
    </div>
  );
}
