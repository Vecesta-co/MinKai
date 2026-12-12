import { useState, type KeyboardEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, KeyRound, Loader2, RotateCcw, Sparkles } from 'lucide-react';
import { Badge, Button, Skeleton } from '@minkai/ui';
import { AssetMedia } from '@/components/studio/asset-media';
import { Field, TextArea } from '@/components/studio/controls';
import { VerificationBadge } from '@/components/studio/verification-badge';
import type { ErrorGuidance } from '@/lib/provider-error';
import { useDemoGeneration } from '@/lib/use-demo-generation';

const DEFAULT_PROMPT = 'A serene mountain lake at sunrise, mist over the water, cinematic light';

function ErrorView({
  guidance,
  onRetry,
  onFixKey,
}: {
  guidance: ErrorGuidance | null;
  onRetry: () => void;
  onFixKey: () => void;
}) {
  const title = guidance?.title ?? 'Generation failed';
  const message = guidance?.message ?? 'Something went wrong. Retry, or connect a provider.';
  return (
    <div className="flex flex-col gap-4">
      <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-4">
        <p className="text-sm font-medium text-destructive">{title}</p>
        <p className="mt-1 text-sm text-muted-foreground">{message}</p>
        {guidance?.detail ? (
          <p className="mt-2 font-mono text-xs text-muted-foreground">{guidance.detail}</p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {guidance?.action === 'fix-key' ? (
          <Button onClick={onFixKey}>
            <KeyRound aria-hidden /> Fix API key
          </Button>
        ) : (
          <Button onClick={onRetry}>
            <RotateCcw aria-hidden /> Retry
          </Button>
        )}
      </div>
    </div>
  );
}

export function DemoStep({
  onFinish,
  onBack,
  onFixKey,
}: {
  onFinish: () => void;
  onBack: () => void;
  onFixKey: () => void;
}) {
  const demo = useDemoGeneration();
  const [prompt, setPrompt] = useState(DEFAULT_PROMPT);
  const running = demo.status === 'running';
  const canGenerate = demo.status === 'ready' && prompt.trim().length > 0;

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && canGenerate) {
      event.preventDefault();
      void demo.generate(prompt);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" aria-label="Back to start" onClick={onBack}>
          <ArrowLeft aria-hidden />
        </Button>
        <div className="flex flex-col">
          <h3 className="text-lg font-semibold tracking-tight">Try a demo</h3>
          <p className="text-xs text-muted-foreground">
            Runs instantly on the local Mock provider — no keys, no GPU.
          </p>
        </div>
        <span className="ml-auto">
          <VerificationBadge verification="mock" />
        </span>
      </div>

      {demo.status === 'loading' ? (
        <div className="flex flex-col gap-3" role="status" aria-label="Preparing demo">
          <Skeleton className="h-24 rounded-lg" />
          <Skeleton className="h-11 rounded-lg" />
        </div>
      ) : null}

      {demo.status === 'done' ? (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2 text-sm font-medium text-primary">
            <Check aria-hidden className="size-4" /> Your first generation is ready
          </div>
          {demo.asset ? (
            <AssetMedia
              asset={demo.asset}
              alt={prompt}
              variant="full"
              className="max-h-64 w-full rounded-xl border object-contain"
            />
          ) : (
            <p className="text-sm text-muted-foreground">Saved to your gallery.</p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="lg" onClick={onFinish}>
              Open Studio <ArrowRight aria-hidden />
            </Button>
            <Button size="lg" variant="outline" onClick={demo.reset}>
              <RotateCcw aria-hidden /> Generate another
            </Button>
          </div>
        </div>
      ) : null}

      {demo.status === 'error' ? (
        <ErrorView
          guidance={demo.guidance}
          onRetry={() => void demo.generate(prompt)}
          onFixKey={onFixKey}
        />
      ) : null}

      {demo.status === 'ready' || running ? (
        <div className="flex flex-col gap-4">
          <Field
            label="Prompt"
            htmlFor="demo-prompt"
            hint="Edit it, or keep the suggestion and generate."
          >
            <TextArea
              id="demo-prompt"
              value={prompt}
              disabled={running}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={handleKeyDown}
            />
          </Field>
          {running ? (
            <div
              role="progressbar"
              aria-label="Demo generation progress"
              aria-valuenow={Math.round(demo.progress * 100)}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2 w-full overflow-hidden rounded-full bg-secondary"
            >
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${Math.round(demo.progress * 100)}%` }}
              />
            </div>
          ) : null}
          <Button
            size="lg"
            className="w-full"
            disabled={!canGenerate}
            onClick={() => void demo.generate(prompt)}
          >
            {running ? <Loader2 aria-hidden className="animate-spin" /> : <Sparkles aria-hidden />}
            {running ? 'Generating…' : 'Generate'}
          </Button>
          {demo.model ? (
            <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <Badge variant="secondary">{demo.model.name}</Badge>
              <span>·</span>
              <span>Ctrl + Enter to generate</span>
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
