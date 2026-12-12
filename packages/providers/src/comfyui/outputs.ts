import type { AssetKind } from '@minkai/shared';
import type { WorkflowTemplate } from '@minkai/workflows';
import { ProviderError } from '../errors.js';
import type { GeneratedAsset } from '../types.js';
import type { ComfyClient } from './client.js';
import type { HistoryEntry } from './schemas.js';
import type { PromptError, PromptPhase } from './tracker.js';

// Only formats the asset store can file; anything else is a template bug.
const MIME_BY_EXTENSION: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  webm: 'video/webm',
  mp4: 'video/mp4',
};

export function mimeForFile(filename: string): string | null {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  return MIME_BY_EXTENSION[ext] ?? null;
}

// Reads the terminal outcome from a history entry. A run that ended in an
// interrupt or exception records that event in status.messages.
export function historyOutcome(entry: HistoryEntry): {
  phase: PromptPhase;
  error: PromptError | null;
} {
  const status = entry.status;
  if (!status || status.status_str === 'success') return { phase: 'succeeded', error: null };
  for (const message of status.messages) {
    if (!Array.isArray(message)) continue;
    const [event, data] = message as unknown[];
    if (event === 'execution_interrupted') return { phase: 'interrupted', error: null };
    if (event === 'execution_error' && data !== null && typeof data === 'object') {
      const record = data as Record<string, unknown>;
      const nodeId = typeof record.node_id === 'string' ? record.node_id : undefined;
      const nodeType = typeof record.node_type === 'string' ? record.node_type : undefined;
      const text =
        typeof record.exception_message === 'string' ? record.exception_message.trim() : '';
      const where = nodeId ? ` in node ${nodeId}${nodeType ? ` (${nodeType})` : ''}` : '';
      return {
        phase: 'failed',
        error: { message: `ComfyUI failed${where}: ${text || 'unknown error'}`, nodeId, nodeType },
      };
    }
  }
  return { phase: 'failed', error: { message: 'ComfyUI reported the run as failed.' } };
}

// Downloads the files the template declares as outputs via /view. Other
// nodes' UI outputs (previews) are ignored on purpose.
export async function collectAssets(
  client: ComfyClient,
  template: WorkflowTemplate,
  entry: HistoryEntry,
): Promise<GeneratedAsset[]> {
  const assets: GeneratedAsset[] = [];
  for (const output of template.outputs) {
    const node = entry.outputs[output.nodeId];
    const files = [...(node?.images ?? []), ...(node?.gifs ?? [])];
    for (const file of files) {
      const mimeType = mimeForFile(file.filename);
      if (mimeType === null) {
        throw new ProviderError(
          'provider-down',
          `ComfyUI produced an unsupported file type: ${file.filename}`,
          {
            retryable: false,
          },
        );
      }
      const kind: AssetKind = mimeType.startsWith('video/') ? 'video' : output.kind;
      assets.push({ kind, mimeType, data: await client.view(file) });
    }
  }
  if (assets.length === 0) {
    throw new ProviderError('provider-down', 'ComfyUI finished but produced no output files.', {
      retryable: false,
    });
  }
  return assets;
}
