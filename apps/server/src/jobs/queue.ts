import { and, asc, eq, isNull, lte, or, sql } from 'drizzle-orm';
import type { Capability, Job, JobStatus } from '@minkai/shared';
import type { Db } from '../db/index.js';
import { jobs } from '../db/schema.js';

export type JobRow = typeof jobs.$inferSelect;
export type JobPatch = Partial<Omit<typeof jobs.$inferInsert, 'id' | 'createdAt'>>;

export function toJob(row: JobRow): Job {
  return {
    id: row.id,
    projectId: row.projectId,
    providerId: row.providerId,
    modelId: row.modelId,
    capability: row.capability as Capability,
    status: row.status as JobStatus,
    progress: row.progress,
    attempts: row.attempts,
    input: JSON.parse(row.input) as Record<string, unknown>,
    error: row.error,
    errorCode: row.errorCode,
    cost:
      row.costAmount !== null && row.costCurrency !== null
        ? { amount: row.costAmount, currency: row.costCurrency }
        : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function insertJob(db: Db, row: typeof jobs.$inferInsert): Promise<void> {
  await db.insert(jobs).values(row);
}

export async function getJobRow(db: Db, id: string): Promise<JobRow | null> {
  const rows = await db.select().from(jobs).where(eq(jobs.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function listJobRows(
  db: Db,
  filter: { projectId?: string; status?: JobStatus; limit?: number } = {},
): Promise<JobRow[]> {
  const conditions = [];
  if (filter.projectId !== undefined) conditions.push(eq(jobs.projectId, filter.projectId));
  if (filter.status !== undefined) conditions.push(eq(jobs.status, filter.status));
  const query = db
    .select()
    .from(jobs)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(jobs.createdAt));
  const rows = filter.limit === undefined ? await query : await query.limit(filter.limit);
  return rows;
}

export async function updateJob(
  db: Pick<Db, 'update'>,
  id: string,
  patch: JobPatch,
  nowIso: string,
): Promise<void> {
  await db
    .update(jobs)
    .set({ ...patch, updatedAt: nowIso })
    .where(eq(jobs.id, id));
}

export async function queuedEligible(db: Db, nowIso: string): Promise<JobRow[]> {
  return db
    .select()
    .from(jobs)
    .where(and(eq(jobs.status, 'queued'), or(isNull(jobs.nextRunAt), lte(jobs.nextRunAt, nowIso))))
    .orderBy(asc(jobs.createdAt));
}

export async function runningRows(db: Db): Promise<JobRow[]> {
  return db.select().from(jobs).where(eq(jobs.status, 'running')).orderBy(asc(jobs.createdAt));
}

export async function runningCountByProvider(db: Db): Promise<Map<string, number>> {
  const rows = await db
    .select({ providerId: jobs.providerId, count: sql<number>`count(*)` })
    .from(jobs)
    .where(eq(jobs.status, 'running'))
    .groupBy(jobs.providerId);
  return new Map(rows.map((row) => [row.providerId, Number(row.count)]));
}

// Crash recovery: any job left running by a previous process is re-queued so it
// is never silently lost. providerJobId is cleared so it submits fresh.
export async function recoverRunning(db: Db, nowIso: string): Promise<JobRow[]> {
  const stale = await runningRows(db);
  for (const row of stale) {
    await updateJob(
      db,
      row.id,
      { status: 'queued', providerJobId: null, progress: 0, nextRunAt: null },
      nowIso,
    );
  }
  const recovered: JobRow[] = [];
  for (const row of stale) {
    const updated = await getJobRow(db, row.id);
    if (updated) recovered.push(updated);
  }
  return recovered;
}
