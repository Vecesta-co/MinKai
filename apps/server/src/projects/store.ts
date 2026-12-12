import { and, desc, eq } from 'drizzle-orm';
import {
  graphV2Schema,
  projectDocumentSchema,
  type CanvasGraph,
  type ProjectDocument,
} from '@minkai/shared';
import type { Db } from '../db/index.js';
import { projects } from '../db/schema.js';

type ProjectRow = typeof projects.$inferSelect;

function toDocument(row: ProjectRow): ProjectDocument {
  const graph = row.graph === null ? null : graphV2Schema.parse(JSON.parse(row.graph) as unknown);
  return projectDocumentSchema.parse({
    id: row.id,
    name: row.name,
    graph,
    revision: row.revision,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

export class ProjectStore {
  constructor(private readonly db: Db) {}

  async findById(id: string): Promise<ProjectDocument | null> {
    const rows = await this.db.select().from(projects).where(eq(projects.id, id)).limit(1);
    const row = rows[0];
    return row ? toDocument(row) : null;
  }

  async list(): Promise<ProjectDocument[]> {
    const rows = await this.db.select().from(projects).orderBy(desc(projects.updatedAt));
    return rows.map(toDocument);
  }

  async insert(document: ProjectDocument): Promise<ProjectDocument> {
    await this.db.insert(projects).values({
      id: document.id,
      name: document.name,
      graph: document.graph === null ? null : JSON.stringify(document.graph),
      revision: document.revision,
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
    });
    const created = await this.findById(document.id);
    if (!created) throw new Error('Project could not be read back after insert.');
    return created;
  }

  // The revision predicate is part of the write, not a prior read, so two
  // concurrent updates with the same token cannot both succeed.
  async update(
    id: string,
    expectedRevision: number,
    name: string,
    graph: CanvasGraph,
  ): Promise<ProjectDocument | null> {
    const rows = await this.db
      .update(projects)
      .set({
        name,
        graph: JSON.stringify(graph),
        revision: expectedRevision + 1,
        updatedAt: new Date().toISOString(),
      })
      .where(and(eq(projects.id, id), eq(projects.revision, expectedRevision)))
      .returning();
    const row = rows[0];
    return row ? toDocument(row) : null;
  }

  async delete(id: string): Promise<boolean> {
    const rows = await this.db
      .delete(projects)
      .where(eq(projects.id, id))
      .returning({ id: projects.id });
    return rows.length > 0;
  }

  // Copying is a read plus insert so the duplicate gets a fresh identity,
  // revision 0, and its own lifecycle timestamps.
  async duplicate(sourceId: string, id: string, name: string): Promise<ProjectDocument | null> {
    const rows = await this.db.select().from(projects).where(eq(projects.id, sourceId)).limit(1);
    const source = rows[0];
    if (!source) return null;
    const now = new Date().toISOString();
    await this.db.insert(projects).values({
      id,
      name,
      graph: source.graph,
      revision: 0,
      createdAt: now,
      updatedAt: now,
    });
    return this.findById(id);
  }
}
