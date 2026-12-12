import { useState } from 'react';
import { Loader2, Wand2 } from 'lucide-react';
import type { EnhanceMode, EnhanceResult } from '@minkai/shared';
import { Button, toast } from '@minkai/ui';
import { ApiClientError, createApiClient } from '@/lib/api-client';
import { describeError } from '@/lib/provider-error';

type Phase = 'idle' | 'loading' | 'done' | 'error';

// "Enhance prompt" with a before/after view. The original is never overwritten
// until the user accepts; the LLM helper runs through the server's /api/llm/enhance.
export function PromptEnhancer({
  prompt,
  mode,
  onAccept,
}: {
  prompt: string;
  mode: EnhanceMode;
  onAccept: (value: string) => void;
}) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [result, setResult] = useState<EnhanceResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const empty = prompt.trim().length === 0;

  const enhance = async (): Promise<void> => {
    if (empty) {
      toast.error('Write a prompt first, then enhance it.');
      return;
    }
    setPhase('loading');
    setError(null);
    try {
      const next = await createApiClient().enhancePrompt(prompt, mode);
      setResult(next);
      setPhase('done');
    } catch (caught) {
      const guidance = describeError(
        caught instanceof ApiClientError ? caught.code : null,
        caught instanceof Error ? caught.message : null,
      );
      setError(guidance.detail ? `${guidance.message} ${guidance.detail}` : guidance.message);
      setPhase('error');
    }
  };

  const reset = (): void => {
    setPhase('idle');
    setResult(null);
    setError(null);
  };

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="self-start"
        disabled={empty || phase === 'loading'}
        onClick={() => void enhance()}
      >
        {phase === 'loading' ? (
          <Loader2 aria-hidden className="animate-spin" />
        ) : (
          <Wand2 aria-hidden />
        )}
        {phase === 'loading' ? 'Enhancing…' : 'Enhance prompt'}
      </Button>

      {phase === 'done' && result ? (
        <div
          role="region"
          aria-label="Enhanced prompt"
          className="flex flex-col gap-2 rounded-lg border p-3"
        >
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted-foreground">Before</span>
            <p className="text-sm text-muted-foreground">{result.original}</p>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-muted-foreground">After</span>
            <p className="text-sm">{result.enhanced}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                onAccept(result.enhanced);
                reset();
              }}
            >
              Use enhanced
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={reset}>
              Keep original
            </Button>
          </div>
        </div>
      ) : null}

      {phase === 'error' && error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
