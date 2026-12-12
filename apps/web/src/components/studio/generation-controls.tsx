import { Dices, RotateCcw } from 'lucide-react';
import type { ModelInfo } from '@minkai/shared';
import { Button } from '@minkai/ui';
import { hasSizeParams } from '@/lib/studio-request';
import {
  DURATIONS,
  IMAGE_RATIOS,
  MAX_BATCH,
  VIDEO_RATIOS,
  type StudioSettings,
} from '@/lib/studio-settings';
import { CONTROL_CLASS, Field, Segmented, Stepper } from './controls';

export function GenerationControls({
  settings,
  model,
  onUpdate,
  onRandomizeSeed,
  onReset,
}: {
  settings: StudioSettings;
  model: ModelInfo | null;
  onUpdate: (patch: Partial<StudioSettings>) => void;
  onRandomizeSeed: () => void;
  onReset: () => void;
}) {
  const isVideo = settings.mode === 'video';
  const ratios = isVideo ? VIDEO_RATIOS : IMAGE_RATIOS;
  // Duration only matters for local video (frames) or hosted models that take it.
  const showDuration =
    isVideo && model !== null && (hasSizeParams(model) || 'duration' in model.defaults);

  return (
    <div className="flex flex-col gap-4">
      <Field label="Aspect ratio">
        <Segmented<string>
          ariaLabel="Aspect ratio"
          value={settings.aspectRatio}
          onChange={(value) => onUpdate({ aspectRatio: value })}
          options={ratios.map((ratio) => ({ value: ratio, label: ratio }))}
        />
      </Field>

      {showDuration ? (
        <Field label="Duration">
          <Segmented<number>
            ariaLabel="Duration"
            value={settings.duration}
            onChange={(value) => onUpdate({ duration: value })}
            options={DURATIONS.map((seconds) => ({ value: seconds, label: `${seconds}s` }))}
          />
        </Field>
      ) : null}

      <div className="grid grid-cols-2 gap-4">
        <Field label="Seed" htmlFor="studio-seed" hint="Blank = random each run.">
          <div className="flex items-center gap-1.5">
            <input
              id="studio-seed"
              type="number"
              min={0}
              className={CONTROL_CLASS}
              placeholder="Random"
              value={settings.seed ?? ''}
              onChange={(event) =>
                onUpdate({
                  seed:
                    event.target.value === ''
                      ? null
                      : Math.max(0, Math.floor(Number(event.target.value))),
                })
              }
            />
            <Button
              variant="outline"
              size="icon"
              aria-label="Randomize seed"
              onClick={onRandomizeSeed}
            >
              <Dices aria-hidden />
            </Button>
          </div>
        </Field>
        <Field label={isVideo ? 'Videos per run' : 'Images per run'}>
          <Stepper
            label="batch count"
            value={settings.batchCount}
            min={1}
            max={MAX_BATCH}
            onChange={(value) => onUpdate({ batchCount: value })}
          />
        </Field>
      </div>

      <Button variant="ghost" size="sm" className="self-start" onClick={onReset}>
        <RotateCcw aria-hidden /> Reset parameters
      </Button>
    </div>
  );
}
