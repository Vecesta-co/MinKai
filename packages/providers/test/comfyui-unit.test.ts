import { describe, expect, it } from 'vitest';
import { getTemplate, type WorkflowTemplate } from '@minkai/workflows';
import { historyOutcome, mimeForFile } from '../src/comfyui/outputs.js';
import { applyResolvedModels, preflight } from '../src/comfyui/preflight.js';
import {
  comboOptions,
  historyEntrySchema,
  parseWsEvent,
  type ComfyEvent,
  type ObjectInfo,
} from '../src/comfyui/schemas.js';
import { initialState, progressOf, PromptTracker, reduce } from '../src/comfyui/tracker.js';

function need(id: string): WorkflowTemplate {
  const template = getTemplate(id);
  if (!template) throw new Error(`starter template missing: ${id}`);
  return template;
}
const T2I = need('comfyui-sd15-t2i');
const T2V = need('comfyui-wan22-t2v');

function classicInfo(checkpoints: string[]): ObjectInfo {
  const info: ObjectInfo = {};
  for (const node of Object.values(T2I.graph)) info[node.class_type] = { input: { required: {} } };
  info.CheckpointLoaderSimple = { input: { required: { ckpt_name: [checkpoints, {}] } } };
  return info;
}

const event = (type: string, data: Record<string, unknown>): ComfyEvent => {
  const parsed = parseWsEvent(JSON.stringify({ type, data: { prompt_id: 'p1', ...data } }));
  if (!parsed) throw new Error(`unparsable ${type}`);
  return parsed;
};

describe('comboOptions', () => {
  it('reads the classic [[options], config] shape', () => {
    expect(
      comboOptions(classicInfo(['a.safetensors']), 'CheckpointLoaderSimple', 'ckpt_name'),
    ).toEqual(['a.safetensors']);
  });

  it('reads the V3 ["COMBO", {options}] shape', () => {
    const info: ObjectInfo = {
      VAELoader: { input: { required: { vae_name: ['COMBO', { options: ['v.safetensors'] }] } } },
    };
    expect(comboOptions(info, 'VAELoader', 'vae_name')).toEqual(['v.safetensors']);
  });

  it('returns null for non-combo inputs and unknown nodes', () => {
    const info: ObjectInfo = { X: { input: { required: { steps: ['INT', { min: 1 }] } } } };
    expect(comboOptions(info, 'X', 'steps')).toBeNull();
    expect(comboOptions(info, 'Missing', 'steps')).toBeNull();
  });
});

describe('preflight', () => {
  it('passes when every node and model file is present', () => {
    const result = preflight(T2I, classicInfo(['v1-5-pruned-emaonly-fp16.safetensors']));
    expect(result).toMatchObject({ ok: true, missingNodes: [], missingModels: [], message: null });
  });

  it('accepts a model filed in a subfolder and injects the listed name', () => {
    const result = preflight(T2I, classicInfo(['sd15\\v1-5-pruned-emaonly-fp16.safetensors']));
    expect(result.ok).toBe(true);
    const graph = applyResolvedModels(T2I.graph, result.resolved);
    expect(graph['1']?.inputs.ckpt_name).toBe('sd15\\v1-5-pruned-emaonly-fp16.safetensors');
    expect(T2I.graph['1']?.inputs.ckpt_name).toBe('v1-5-pruned-emaonly-fp16.safetensors');
  });

  it('names each missing model file, its folder and its source', () => {
    const result = preflight(T2I, classicInfo(['other.safetensors']));
    expect(result.ok).toBe(false);
    expect(result.missingModels).toEqual([
      expect.objectContaining({
        filename: 'v1-5-pruned-emaonly-fp16.safetensors',
        folder: 'checkpoints',
        path: 'ComfyUI/models/checkpoints/',
      }),
    ]);
    expect(result.message).toContain(
      'Missing model file v1-5-pruned-emaonly-fp16.safetensors: place it in ComfyUI/models/checkpoints/',
    );
    expect(result.message).toContain('Download it from https://');
    expect(result.message).toContain('MinKai never downloads model weights');
  });

  it('names each missing node class and skips file checks for it', () => {
    const info: ObjectInfo = { CLIPTextEncode: { input: { required: {} } } };
    const result = preflight(T2V, info);
    expect(result.missingNodes).toEqual(
      expect.arrayContaining([
        'UNETLoader',
        'Wan22ImageToVideoLatent',
        'SaveWEBM',
        'ModelSamplingSD3',
      ]),
    );
    expect(result.missingNodes).not.toContain('CLIPTextEncode');
    expect(result.missingModels).toEqual([]);
    expect(result.message).toContain('Missing nodes: ');
    expect(result.message).toContain('update ComfyUI');
  });
});

describe('WebSocket events', () => {
  it('ignores unknown types, binary-ish junk and malformed data', () => {
    expect(parseWsEvent('{"type":"status","data":{"status":{}}}')).toBeNull();
    expect(parseWsEvent('not json')).toBeNull();
    expect(parseWsEvent('{"type":"progress","data":{"prompt_id":"p"}}')).toBeNull();
  });

  it('reduces a full run to success with monotonic progress', () => {
    let state = initialState(4);
    const seen: number[] = [];
    for (const next of [
      event('execution_start', {}),
      event('execution_cached', { nodes: ['1'] }),
      event('executing', { node: '2' }),
      event('progress', { value: 5, max: 10, node: '2' }),
      event('executed', { node: '2' }),
      event('executing', { node: '3' }),
      event('executing', { node: '4' }),
      event('execution_success', {}),
    ]) {
      state = reduce(state, next);
      seen.push(progressOf(state));
    }
    expect(state.phase).toBe('succeeded');
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(Math.max(...seen)).toBeLessThan(1);
  });

  it('treats the legacy executing:null as completion', () => {
    const state = reduce(
      reduce(initialState(1), event('executing', { node: '1' })),
      event('executing', { node: null }),
    );
    expect(state.phase).toBe('succeeded');
  });

  it('turns execution_error into an actionable message and stays terminal', () => {
    const failed = reduce(
      initialState(2),
      event('execution_error', {
        node_id: '5',
        node_type: 'KSampler',
        exception_message: 'CUDA out of memory',
      }),
    );
    expect(failed.error?.message).toBe('ComfyUI failed in node 5 (KSampler): CUDA out of memory');
    expect(reduce(failed, event('execution_success', {}))).toBe(failed);
  });
});

describe('PromptTracker', () => {
  it('marks live prompts stale on disconnect and clears it on the next event', () => {
    const tracker = new PromptTracker();
    tracker.track('p1', 3);
    tracker.markStale();
    expect(tracker.get('p1')?.stale).toBe(true);
    tracker.apply(event('executing', { node: '2' }));
    expect(tracker.get('p1')).toMatchObject({ stale: false, phase: 'running', currentNode: '2' });
  });

  it('re-keys when ComfyUI assigns a different prompt id', () => {
    const tracker = new PromptTracker();
    tracker.track('local', 1);
    tracker.rekey('local', 'p1');
    tracker.apply(event('execution_start', {}));
    expect(tracker.get('p1')?.phase).toBe('running');
    expect(tracker.hasActive()).toBe(true);
  });
});

describe('history outcome', () => {
  const entry = (status: unknown) => historyEntrySchema.parse({ outputs: {}, status });

  it('maps success, interrupt and error from status.messages', () => {
    expect(
      historyOutcome(entry({ status_str: 'success', completed: true, messages: [] })).phase,
    ).toBe('succeeded');
    expect(
      historyOutcome(
        entry({
          status_str: 'error',
          completed: false,
          messages: [['execution_interrupted', { prompt_id: 'p1' }]],
        }),
      ).phase,
    ).toBe('interrupted');
    const failed = historyOutcome(
      entry({
        status_str: 'error',
        completed: false,
        messages: [
          ['execution_error', { node_id: '3', node_type: 'VAEDecode', exception_message: 'boom' }],
        ],
      }),
    );
    expect(failed).toEqual({
      phase: 'failed',
      error: {
        message: 'ComfyUI failed in node 3 (VAEDecode): boom',
        nodeId: '3',
        nodeType: 'VAEDecode',
      },
    });
  });

  it('maps output files to storable MIME types only', () => {
    expect(mimeForFile('MinKai_00001_.png')).toBe('image/png');
    expect(mimeForFile('video_00001_.webm')).toBe('video/webm');
    expect(mimeForFile('script.py')).toBeNull();
  });
});
