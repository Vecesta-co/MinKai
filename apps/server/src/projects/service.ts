import { randomUUID } from 'node:crypto';
import {
  MAX_DOCUMENT_BYTES,
  PROJECT_ERROR_CODES,
  SafeJsonError,
  assertTextSize,
  exportEnvelopeSchema,
  projectDocumentSchema,
  type CreateProject,
  type ExportEnvelope,
  type ProjectDocument,
  type UpdateProject,
} from '@minkai/shared';
import { AppError } from '../errors.js';
import { ProjectStore } from './store.js';

const COPY_SUFFIX = ' (copy)';
const MAX_NAME_LENGTH = 200;

function assertDocumentSize(value: unknown): void {
  const encoded = JSON.stringify(value);
  if (encoded === undefined)
    throw new AppError(400, PROJECT_ERROR_CODES.invalid, 'Project document is not serializable.');
  try {
    assertTextSize(encoded, MAX_DOCUMENT_BYTES);
  } catch (error) {
    if (error instanceof SafeJsonError) {
      throw new AppError(400, PROJECT_ERROR_CODES.tooLarge, error.message, {
        limit: MAX_DOCUMENT_BYTES,
      });
    }
    throw error;
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(409, PROJECT_ERROR_CODES.conflict, message);
    this.name = 'ConflictError';
  }
}

function copyName(name: string): string {
  // Keep the documented suffix without ever producing a name the shared schema
  // would reject; real names are far shorter than the 200-character ceiling.
  return `${name.slice(0, MAX_NAME_LENGTH - COPY_SUFFIX.length)}${COPY_SUFFIX}`;
}

export class ProjectService {
  constructor(private readonly store: ProjectStore) {}

  async list(): Promise<ProjectDocument[]> {
    return this.store.list();
  }

  async get(id: string): Promise<ProjectDocument> {
    const project = await this.store.findById(id);
    if (!project) throw new AppError(404, PROJECT_ERROR_CODES.notFound, `Unknown project: ${id}`);
    return project;
  }

  async create(input: CreateProject): Promise<ProjectDocument> {
    const graph = input.graph ?? null;
    if (graph !== null) assertDocumentSize(graph);
    const now = new Date().toISOString();
    return this.store.insert(
      projectDocumentSchema.parse({
        id: randomUUID(),
        name: input.name,
        graph,
        revision: 0,
        createdAt: now,
        updatedAt: now,
      }),
    );
  }

  async update(id: string, input: UpdateProject): Promise<ProjectDocument> {
    const existing = await this.store.findById(id);
    if (!existing) throw new AppError(404, PROJECT_ERROR_CODES.notFound, `Unknown project: ${id}`);
    if (existing.revision !== input.expectedRevision) {
      throw new ConflictError(
        `Project ${id} is at revision ${existing.revision}, not ${input.expectedRevision}. Reload and retry.`,
      );
    }
    assertDocumentSize(input.graph);
    const updated = await this.store.update(
      id,
      input.expectedRevision,
      input.name ?? existing.name,
      input.graph,
    );
    if (updated) return updated;
    // A deleted row and a concurrent writer both return no row; distinguish so
    // the caller sees 404 for the former and the optimistic-concurrency 409 for
    // the latter.
    if ((await this.store.findById(id)) === null) {
      throw new AppError(404, PROJECT_ERROR_CODES.notFound, `Unknown project: ${id}`);
    }
    throw new ConflictError(`Project ${id} changed while it was being saved. Reload and retry.`);
  }

  async remove(id: string): Promise<void> {
    if (!(await this.store.delete(id)))
      throw new AppError(404, PROJECT_ERROR_CODES.notFound, `Unknown project: ${id}`);
  }

  async duplicate(id: string): Promise<ProjectDocument> {
    const source = await this.get(id);
    const copy = await this.store.duplicate(id, randomUUID(), copyName(source.name));
    if (!copy) throw new AppError(404, PROJECT_ERROR_CODES.notFound, `Unknown project: ${id}`);
    return copy;
  }

  async export(id: string): Promise<ExportEnvelope> {
    const project = await this.get(id);
    if (project.graph === null) {
      throw new AppError(400, PROJECT_ERROR_CODES.empty, `Project ${id} has no graph to export.`);
    }
    const envelope: ExportEnvelope = {
      format: 'minkai-project',
      formatVersion: 1,
      name: project.name,
      graph: project.graph,
    };
    assertDocumentSize(envelope);
    return exportEnvelopeSchema.parse(envelope);
  }

  async import(envelope: ExportEnvelope): Promise<ProjectDocument> {
    assertDocumentSize(envelope);
    return this.create({ name: envelope.name, graph: envelope.graph });
  }
}
