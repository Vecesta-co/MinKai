import { CheckCircle2, XCircle } from 'lucide-react';
import type { TemplateReadinessInfo } from '@minkai/shared';
import { Badge } from '@minkai/ui';

// Per-template preflight: exactly which nodes and model files are missing and
// where to put them. MinKai never downloads weights — it only points the way.
export function ComfyReadiness({ templates }: { templates: TemplateReadinessInfo[] }) {
  if (templates.length === 0) return null;
  return (
    <div className="flex flex-col gap-2" aria-label="Starter template readiness">
      <h4 className="text-sm font-semibold">Starter templates</h4>
      <ul className="flex flex-col gap-2">
        {templates.map((template) => (
          <li key={template.id} className="rounded-lg border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium">{template.name}</span>
              <Badge variant={template.ready ? 'accent' : 'destructive'}>
                {template.ready ? (
                  <CheckCircle2 aria-hidden className="size-3.5" />
                ) : (
                  <XCircle aria-hidden className="size-3.5" />
                )}
                {template.ready ? 'Ready' : 'Missing pieces'}
              </Badge>
            </div>
            {template.ready ? null : (
              <div className="mt-2 flex flex-col gap-1.5 text-xs text-muted-foreground">
                {template.message ? <p className="text-foreground">{template.message}</p> : null}
                {template.missingNodes.length > 0 ? (
                  <p>Missing nodes: {template.missingNodes.join(', ')}</p>
                ) : null}
                {template.missingModels.map((model) => (
                  <p key={`${model.nodeId}-${model.input}`}>
                    Put <span className="font-mono">{model.filename}</span> in{' '}
                    <span className="font-mono">{model.path}</span>
                    {model.source ? (
                      <>
                        {' — '}
                        <a
                          href={model.source}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="text-primary underline-offset-2 hover:underline"
                        >
                          download page
                        </a>
                      </>
                    ) : null}
                  </p>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
