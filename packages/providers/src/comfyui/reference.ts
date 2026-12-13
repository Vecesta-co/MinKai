import type { ApiPrompt } from '@minkai/workflows';
import { ProviderError } from '../errors.js';

function isLink(value: unknown): value is [string, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === 'string' &&
    typeof value[1] === 'number'
  );
}

// SnapRef's own pass-through: with no reference picture it returns the model
// it was given. A ComfyUI API prompt has no bypass mode, so a text-only run
// drops the node and reconnects its consumers to the model link it forwarded.
export function bypassReferenceNode(graph: ApiPrompt, nodeId: string): ApiPrompt {
  const node = graph[nodeId];
  if (!node) {
    throw new ProviderError('invalid-input', `Workflow node ${nodeId} is missing.`, {
      retryable: false,
    });
  }
  const upstream = node.inputs.model;
  if (!isLink(upstream)) {
    throw new ProviderError(
      'invalid-input',
      `Workflow node ${node.class_type} (${nodeId}) has no model input to bypass.`,
      { retryable: false },
    );
  }
  const next = structuredClone(graph);
  delete next[nodeId];
  for (const consumer of Object.values(next)) {
    for (const [input, value] of Object.entries(consumer.inputs)) {
      if (isLink(value) && value[0] === nodeId && value[1] === 0) {
        consumer.inputs[input] = [...upstream];
      }
    }
  }
  return next;
}
