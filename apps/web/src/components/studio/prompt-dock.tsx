import type { KeyboardEvent } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import type { EnhanceMode } from '@minkai/shared';
import { Button, Kbd } from '@minkai/ui';
import { Field, TextArea } from './controls';
import { PromptEnhancer } from './prompt-enhancer';

export function PromptDock({
  prompt,
  negativePrompt,
  mode,
  generating,
  canGenerate,
  batchCount,
  onPrompt,
  onNegative,
  onGenerate,
}: {
  prompt: string;
  negativePrompt: string;
  mode: EnhanceMode;
  generating: boolean;
  canGenerate: boolean;
  batchCount: number;
  onPrompt: (value: string) => void;
  onNegative: (value: string) => void;
  onGenerate: () => void;
}) {
  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      event.preventDefault();
      onGenerate();
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <Field label="Prompt" htmlFor="studio-prompt">
        <TextArea
          id="studio-prompt"
          value={prompt}
          placeholder="A serene mountain lake at sunrise, soft mist, cinematic light"
          onChange={(event) => onPrompt(event.target.value)}
          onKeyDown={handleKeyDown}
        />
      </Field>
      <PromptEnhancer prompt={prompt} mode={mode} onAccept={onPrompt} />
      <Field label="Negative prompt" htmlFor="studio-negative" hint="Optional — what to avoid.">
        <TextArea
          id="studio-negative"
          className="min-h-16"
          value={negativePrompt}
          placeholder="blurry, low quality, watermark"
          onChange={(event) => onNegative(event.target.value)}
          onKeyDown={handleKeyDown}
        />
      </Field>
      <Button size="lg" className="w-full" disabled={!canGenerate} onClick={onGenerate}>
        {generating ? <Loader2 aria-hidden className="animate-spin" /> : <Sparkles aria-hidden />}
        {generating ? 'Generating…' : batchCount > 1 ? `Generate ${batchCount}` : 'Generate'}
      </Button>
      <p className="flex items-center justify-center gap-1 text-xs text-muted-foreground">
        <Kbd>Ctrl</Kbd>
        <span>+</span>
        <Kbd>Enter</Kbd>
        <span>to generate</span>
      </p>
    </div>
  );
}
