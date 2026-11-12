import { DemoPanel } from '@/components/studio/demo-panel';

export function StudioPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Studio</h2>
        <p className="text-sm text-muted-foreground">
          Pick a model, describe what you want, and generate. Demo mode works with zero keys.
        </p>
      </div>
      <DemoPanel />
    </div>
  );
}