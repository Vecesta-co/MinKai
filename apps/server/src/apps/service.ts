import { randomUUID } from 'node:crypto';
import { CATALOG } from '@minkai/catalog';
import {
  AppValidationError,
  GraphVersionError,
  SafeJsonError,
  appPreviewSchema,
  applyAppValues,
  buildAppForm,
  parseAppDefinition,
  parseAppFile,
  type AppDefinition,
  type AppListQuery,
  type AppPreview,
  type AppRecord,
  type AppRunAccepted,
  type AppRunStatus,
  type AppSource,
  type AppSummary,
  type CanvasGraph,
} from '@minkai/shared';
import { CompileError, compileGraph, type ExecutionPlan } from '@minkai/workflows';
import type { Logger } from 'pino';
import { ZodError } from 'zod';
import type { CanvasRunner } from '../canvas/runner.js';
import { AppError } from '../errors.js';
import { BUILTIN_APPS } from './builtins.js';
import { AppStore } from './store.js';

const MAX_RUN_MAPS = 100;

function parseDefinition(raw: unknown): AppDefinition {
  try {
    return parseAppDefinition(raw);
  } catch (error) {
    if (error instanceof SafeJsonError) {
      throw new AppError(
        400,
        error.code === 'TOO_LARGE' ? 'APP_TOO_LARGE' : 'INVALID_APP_FILE',
        error.message,
      );
    }
    if (error instanceof GraphVersionError) throw new AppError(400, 'GRAPH_VERSION', error.message);
    if (error instanceof ZodError)
      throw new AppError(400, 'INVALID_APP', 'App validation failed.', error.issues);
    throw error;
  }
}

function parseFile(content: string): AppDefinition {
  try {
    return parseAppFile(content);
  } catch (error) {
    if (error instanceof SafeJsonError) {
      throw new AppError(
        400,
        error.code === 'TOO_LARGE' ? 'APP_TOO_LARGE' : 'INVALID_APP_FILE',
        error.message,
      );
    }
    if (error instanceof GraphVersionError) throw new AppError(400, 'GRAPH_VERSION', error.message);
    if (error instanceof ZodError)
      throw new AppError(400, 'INVALID_APP', 'App validation failed.', error.issues);
    throw error;
  }
}

function compile(definition: AppDefinition): ExecutionPlan {
  try {
    const plan = compileGraph(definition.graph);
    validateModels(definition);
    return plan;
  } catch (error) {
    if (error instanceof CompileError) {
      throw new AppError(
        400,
        error.code === 'cycle' ? 'GRAPH_CYCLE' : 'INVALID_CONNECTION',
        error.message,
      );
    }
    throw error;
  }
}

function validateModels(definition: AppDefinition): void {
  for (const node of definition.graph.nodes) {
    if (!['model', 'video', 'upscale'].includes(node.type)) continue;
    const modelId = typeof node.data.modelId === 'string' ? node.data.modelId : '';
    const model = CATALOG.find((candidate) => candidate.id === modelId);
    if (!model)
      throw new AppError(
        400,
        'UNKNOWN_MODEL',
        `App node ${node.id} uses unknown model ${modelId || '(none)'}.`,
      );
    if (node.type === 'upscale' && !model.capabilities.includes('upscale')) {
      throw new AppError(400, 'UNSUPPORTED_CAPABILITY', `Model ${modelId} cannot upscale.`);
    }
    if (
      node.type === 'video' &&
      !model.capabilities.some(
        (capability) => capability === 'text-to-video' || capability === 'image-to-video',
      )
    ) {
      throw new AppError(400, 'UNSUPPORTED_CAPABILITY', `Model ${modelId} cannot generate video.`);
    }
  }
}

function summary(record: AppRecord): AppSummary {
  const { definition } = record;
  return {
    id: definition.id,
    name: definition.name,
    description: definition.description,
    category: definition.category,
    tags: definition.tags,
    fieldCount: definition.fields.length,
    nodeCount: definition.graph.nodes.length,
    source: record.source,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function matches(record: AppRecord, query: AppListQuery): boolean {
  const { definition } = record;
  if (query.category && definition.category !== query.category) return false;
  if (query.tag && !definition.tags.some((tag) => tag.toLowerCase() === query.tag?.toLowerCase()))
    return false;
  const needle = query.q?.toLowerCase();
  if (!needle) return true;
  return [definition.id, definition.name, definition.description, ...definition.tags].some(
    (value) => value.toLowerCase().includes(needle),
  );
}

export class AppService {
  private readonly runApps = new Map<string, string>();

  constructor(
    private readonly store: AppStore,
    private readonly runner: CanvasRunner,
    private readonly logger: Logger,
  ) {}

  async seedBuiltins(): Promise<void> {
    const existing = new Set((await this.store.list()).map((record) => record.definition.id));
    for (const definition of BUILTIN_APPS) {
      if (!existing.has(definition.id)) await this.create(definition, 'builtin');
    }
  }

  async list(query: AppListQuery): Promise<AppSummary[]> {
    const records = await this.store.list();
    return records.filter((record) => matches(record, query)).map(summary);
  }

  async get(id: string): Promise<AppRecord> {
    const record = await this.store.get(id);
    if (!record) throw new AppError(404, 'APP_NOT_FOUND', `Unknown App: ${id}`);
    return record;
  }

  async create(raw: unknown, source: AppSource): Promise<AppRecord> {
    const definition = parseDefinition(raw);
    compile(definition);
    return this.store.create(definition, source);
  }

  async import(content: string): Promise<AppRecord> {
    const definition = parseFile(content);
    compile(definition);
    return this.store.create(definition, 'imported');
  }

  async preview(raw: unknown): Promise<AppPreview> {
    return this.previewDefinition(parseDefinition(raw));
  }

  async previewImport(content: string): Promise<AppPreview> {
    return this.previewDefinition(parseFile(content));
  }

  private previewDefinition(definition: AppDefinition): AppPreview {
    const plan = compile(definition);
    const generations = definition.graph.nodes.flatMap((node) => {
      if (!['model', 'video', 'upscale'].includes(node.type)) return [];
      const modelId = typeof node.data.modelId === 'string' ? node.data.modelId : '';
      const model = CATALOG.find((candidate) => candidate.id === modelId);
      return [
        {
          nodeId: node.id,
          type: node.type as 'model' | 'video' | 'upscale',
          modelId,
          providerId: model?.provider ?? null,
          capabilities: model?.capabilities ?? [],
        },
      ];
    });
    return appPreviewSchema.parse({
      definition,
      form: buildAppForm(definition),
      plan: {
        waves: plan.waves,
        nodeCount: definition.graph.nodes.length,
        edgeCount: definition.graph.edges.length,
        generations,
      },
    });
  }

  async remove(id: string): Promise<void> {
    if (!(await this.store.delete(id)))
      throw new AppError(404, 'APP_NOT_FOUND', `Unknown App: ${id}`);
  }

  async startRun(
    id: string,
    values: Record<string, unknown>,
    projectId?: string | null,
  ): Promise<AppRunAccepted> {
    const record = await this.get(id);
    let graph: CanvasGraph;
    try {
      graph = applyAppValues(record.definition, values);
    } catch (error) {
      if (error instanceof AppValidationError || error instanceof SafeJsonError) {
        throw new AppError(400, 'INVALID_APP_VALUES', error.message);
      }
      throw error;
    }
    const plan = compile({ ...record.definition, graph });
    const runId = randomUUID();
    this.runApps.set(runId, id);
    if (this.runApps.size > MAX_RUN_MAPS) {
      const oldest = this.runApps.keys().next().value;
      if (oldest !== undefined) this.runApps.delete(oldest);
    }
    void this.runner.run(graph, plan, { runId, projectId }).catch((error: unknown) => {
      this.logger.error({ err: error, appId: id, runId }, 'App run failed');
    });
    return { appId: id, runId };
  }

  getRun(runId: string): AppRunStatus | undefined {
    const appId = this.runApps.get(runId);
    if (!appId) return undefined;
    const result = this.runner.getResult(runId);
    return result
      ? { appId, status: 'finished', result }
      : { appId, status: 'running', result: null };
  }

  cancel(runId: string): boolean {
    if (!this.runApps.has(runId)) return false;
    return this.runner.cancel(runId);
  }
}
