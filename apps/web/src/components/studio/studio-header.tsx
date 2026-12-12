import { Sparkles } from 'lucide-react';
import type { StudioMode } from '@/lib/studio-settings';
import { ModeTabs } from './mode-tabs';

export function StudioHeader({
  mode,
  onMode,
}: {
  mode: StudioMode;
  onMode: (mode: StudioMode) => void;
}) {
  return (
    <header className="studio-hero relative overflow-hidden rounded-2xl border p-6 md:p-8">
      <div aria-hidden className="studio-aurora pointer-events-none absolute inset-0" />
      <div className="relative z-10 flex flex-wrap items-end justify-between gap-5">
        <div className="flex flex-col gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.22em] text-primary">
            <Sparkles aria-hidden className="size-3.5" /> Create
          </span>
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">Studio</h2>
          <p className="max-w-xl text-sm text-muted-foreground">
            Pick a model, describe your idea, and generate. Demo mode runs instantly with zero keys
            — add a provider whenever you are ready to go live.
          </p>
        </div>
        <ModeTabs mode={mode} onChange={onMode} />
      </div>
    </header>
  );
}
