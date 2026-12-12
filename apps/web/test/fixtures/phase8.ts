import {
  buildAppForm,
  type AppDefinition,
  type AppRunStatus,
  type Asset,
  type Job,
  type Preset,
  type ProjectDocument,
} from '@minkai/shared';
import { vi } from 'vitest';

export const NOW = '2026-11-20T10:00:00.000Z';

export const APP: AppDefinition = {
  version: 1,
  id: 'lantern-study',
  name: 'Lantern Study',
  description: 'A quiet cinematic lantern scene.',
  category: 'image',
  tags: ['cinematic', 'demo'],
  fields: [
    {
      id: 'scene',
      nodeId: 'prompt',
      path: 'text',
      type: 'textarea',
      label: 'Scene',
      defaultValue: 'A paper lantern at dusk',
      required: true,
      help: 'Describe the scene.',
      minLength: 3,
      maxLength: 8000,
    },
    {
      id: 'detail',
      nodeId: 'model',
      path: 'params.steps',
      type: 'select',
      label: 'Detail',
      defaultValue: 8,
      required: true,
      help: 'Higher detail takes longer.',
      options: [
        { label: 'Quick', value: 4 },
        { label: 'Balanced', value: 8 },
        { label: 'Detailed', value: 12 },
      ],
    },
    {
      id: 'steps',
      nodeId: 'model',
      path: 'params.steps',
      type: 'number',
      label: 'Steps',
      defaultValue: 8,
      required: true,
      help: 'Number of sampling steps.',
      min: 1,
      max: 50,
      step: 1,
    },
  ],
  graph: {
    version: 2,
    nodes: [
      {
        id: 'prompt',
        type: 'prompt',
        position: { x: 0, y: 0 },
        data: { text: 'A paper lantern at dusk' },
      },
      {
        id: 'model',
        type: 'model',
        position: { x: 260, y: 0 },
        data: { modelId: 'sd-1.5', params: { width: 64, height: 64, steps: 8 }, seed: 42 },
      },
      { id: 'output', type: 'output', position: { x: 520, y: 0 }, data: {} },
    ],
    edges: [
      { id: 'e1', source: 'prompt', sourcePort: 'text', target: 'model', targetPort: 'prompt' },
      { id: 'e2', source: 'model', sourcePort: 'result', target: 'output', targetPort: 'image' },
    ],
  },
};

export const APP_RECORD = {
  definition: APP,
  source: 'published' as const,
  createdAt: NOW,
  updatedAt: NOW,
};
export const APP_SUMMARY = {
  id: APP.id,
  name: APP.name,
  description: APP.description,
  category: APP.category,
  tags: APP.tags,
  fieldCount: 3,
  nodeCount: 3,
  source: 'published' as const,
  createdAt: NOW,
  updatedAt: NOW,
};

export const ASSET: Asset = {
  id: 'a1',
  projectId: null,
  jobId: 'j1',
  kind: 'image',
  mimeType: 'image/png',
  path: 'assets/a1.png',
  bytes: 1024,
  width: 64,
  height: 64,
  durationMs: null,
  favorite: false,
  createdAt: NOW,
};

export const JOB: Job = {
  id: 'j1',
  projectId: null,
  providerId: 'mock-local',
  modelId: 'sd-1.5',
  capability: 'text-to-image',
  status: 'succeeded',
  progress: 1,
  attempts: 1,
  input: { prompt: 'Harbor at dusk' },
  error: null,
  errorCode: null,
  cost: null,
  createdAt: NOW,
  updatedAt: NOW,
};

export const PRESET: Preset = {
  id: 'p1',
  name: 'Harbor Look',
  prompt: 'Harbor at dusk',
  negativePrompt: '',
  providerId: 'mock-local',
  modelId: 'sd-1.5',
  capability: 'text-to-image',
  params: { steps: 8 },
  inputs: [],
  seed: 42,
  tags: ['harbor', 'calm'],
  favorite: false,
  createdAt: NOW,
  updatedAt: NOW,
};

export const PROJECT: ProjectDocument = {
  id: 'project-1',
  name: 'Harbor Project',
  graph: {
    version: 2,
    nodes: [
      { id: 'prompt', type: 'prompt', position: { x: 0, y: 0 }, data: { text: 'Harbor at dusk' } },
      { id: 'output', type: 'output', position: { x: 260, y: 0 }, data: {} },
    ],
    edges: [],
  },
  revision: 0,
  createdAt: NOW,
  updatedAt: NOW,
};

export interface FetchCall {
  url: string;
  method: string;
  body: Record<string, unknown>;
  headers: Record<string, string>;
}

export function jsonFile(value: unknown, name = 'lantern.minkai-app.json'): File {
  const content = typeof value === 'string' ? value : JSON.stringify(value);
  const file = new File([content], name, { type: 'application/json' });
  Object.defineProperty(file, 'text', { value: async () => content });
  return file;
}

export function stubPhase8Api(runStatuses?: AppRunStatus[]) {
  const state = {
    calls: [] as FetchCall[],
    presets: [PRESET] as Preset[],
    projects: [PROJECT] as ProjectDocument[],
    assets: [ASSET] as Asset[],
    statuses:
      runStatuses ??
      ([
        { appId: APP.id, status: 'running', result: null },
        {
          appId: APP.id,
          status: 'finished',
          result: {
            runId: 'r1',
            status: 'succeeded',
            statuses: { output: 'succeeded' },
            values: { output: { assetIds: ['a1'], kind: 'image' } },
            errors: {},
          },
        },
      ] as AppRunStatus[]),
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const body =
        typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {};
      state.calls.push({
        url,
        method,
        body,
        headers: (init?.headers ?? {}) as Record<string, string>,
      });
      const json = (data: unknown, status = 200): Response =>
        new Response(JSON.stringify(data), {
          status,
          headers: { 'content-type': 'application/json' },
        });
      if (url === '/api/bootstrap') return json({ token: 'test-token' });
      if (url === '/api/apps' && method === 'GET') return json([APP_SUMMARY]);
      if (url === `/api/apps/${APP.id}` && method === 'GET') return json(APP_RECORD);
      if (url === '/api/apps/import/preview' && method === 'POST')
        return json({
          definition: APP,
          form: buildAppForm(APP),
          plan: {
            waves: [['prompt'], ['model'], ['output']],
            nodeCount: 3,
            edgeCount: 2,
            generations: [
              {
                nodeId: 'model',
                type: 'model',
                modelId: 'sd-1.5',
                providerId: 'mock-local',
                capabilities: ['text-to-image'],
              },
            ],
          },
        });
      if (url === '/api/apps/import' && method === 'POST')
        return json({ ...APP_RECORD, source: 'imported' }, 201);
      if (url === `/api/apps/${APP.id}/run` && method === 'POST')
        return json({ appId: APP.id, runId: 'r1' }, 202);
      if (url === `/api/apps/${APP.id}/runs/r1` && method === 'GET')
        return json(state.statuses.shift() ?? state.statuses.at(-1));
      if (url === `/api/apps/${APP.id}/runs/r1/cancel` && method === 'POST')
        return json({ canceled: true });
      if (url === '/api/presets' && method === 'GET') return json(state.presets);
      if (url === '/api/presets/p1/favorite' && method === 'PATCH') {
        const updated = { ...PRESET, favorite: body.favorite === true };
        state.presets = [updated];
        return json(updated);
      }
      if (url === '/api/presets/p1' && method === 'DELETE') {
        state.presets = [];
        return new Response(null, { status: 204 });
      }
      if (url === '/api/presets/import' && method === 'POST') return json({ imported: 1 });
      if (url === '/api/projects' && method === 'GET') return json(state.projects);
      if (url === `/api/projects/${PROJECT.id}/duplicate` && method === 'POST') {
        const copy = { ...PROJECT, id: 'project-2', name: `${PROJECT.name} (copy)`, revision: 0 };
        state.projects = [copy, ...state.projects];
        return json(copy, 201);
      }
      if (url === `/api/projects/${PROJECT.id}/export` && method === 'GET') {
        return json({
          format: 'minkai-project',
          formatVersion: 1,
          name: PROJECT.name,
          graph: PROJECT.graph,
        });
      }
      if (url === `/api/projects/${PROJECT.id}` && method === 'DELETE') {
        state.projects = state.projects.filter((project) => project.id !== PROJECT.id);
        return new Response(null, { status: 204 });
      }
      if (url === '/api/assets' && method === 'GET') return json(state.assets);
      if (url === '/api/assets/a1' && method === 'GET') return json(ASSET);
      if (url === '/api/assets/a1/favorite' && method === 'PATCH')
        return json({ ...ASSET, favorite: body.favorite === true });
      if (url === '/api/assets/a1' && method === 'DELETE') {
        state.assets = [];
        return new Response(null, { status: 204 });
      }
      if (url === '/api/jobs?limit=200') return json([JOB]);
      return json({ error: { code: 'NOT_FOUND', message: `Unexpected request: ${url}` } }, 404);
    }),
  );
  return state;
}
