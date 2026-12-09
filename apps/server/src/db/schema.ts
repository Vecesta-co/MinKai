import { integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const providers = sqliteTable('providers', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  kind: text('kind').notNull(),
  baseUrl: text('base_url'),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const providerKeys = sqliteTable('provider_keys', {
  providerId: text('provider_id').primaryKey(),
  envelope: text('envelope').notNull(),
  last4: text('last4').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const projects = sqliteTable('projects', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  graph: text('graph'),
  revision: integer('revision').notNull().default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const jobs = sqliteTable('jobs', {
  id: text('id').primaryKey(),
  projectId: text('project_id').references(() => projects.id),
  providerId: text('provider_id').notNull().default(''),
  modelId: text('model_id').notNull().default(''),
  capability: text('capability').notNull(),
  status: text('status').notNull().default('queued'),
  progress: real('progress').notNull().default(0),
  attempts: integer('attempts').notNull().default(0),
  providerJobId: text('provider_job_id'),
  nextRunAt: text('next_run_at'),
  input: text('input').notNull().default('{}'),
  error: text('error'),
  errorCode: text('error_code'),
  costAmount: real('cost_amount'),
  costCurrency: text('cost_currency'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const assets = sqliteTable('assets', {
  id: text('id').primaryKey(),
  projectId: text('project_id').references(() => projects.id),
  jobId: text('job_id').references(() => jobs.id),
  kind: text('kind').notNull(),
  mimeType: text('mime_type').notNull(),
  path: text('path').notNull(),
  bytes: integer('bytes'),
  width: integer('width'),
  height: integer('height'),
  durationMs: integer('duration_ms'),
  favorite: integer('favorite', { mode: 'boolean' }).notNull().default(false),
  createdAt: text('created_at').notNull(),
});

export const apps = sqliteTable('apps', {
  id: text('id').primaryKey(),
  definition: text('definition').notNull(),
  source: text('source').notNull().default('imported'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const presets = sqliteTable('presets', {
  id: text('id').primaryKey(),
  definition: text('definition').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});
