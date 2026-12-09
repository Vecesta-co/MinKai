import { z } from 'zod';
import { graphV2Schema } from './graph.js';
import { MAX_JSON_BYTES } from './safe-json.js';

// One cap for every portable project document. The apps importer uses the same
// MAX_JSON_BYTES value through safe-json, so imports cannot drift apart.
export const MAX_DOCUMENT_BYTES = MAX_JSON_BYTES;

export const projectDocumentSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(200),
  graph: graphV2Schema.nullable(),
  revision: z.number().int().nonnegative(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type ProjectDocument = z.infer<typeof projectDocumentSchema>;

export const createProjectSchema = z.object({
  name: z.string().min(1).max(200),
  graph: graphV2Schema.optional(),
});
export type CreateProject = z.infer<typeof createProjectSchema>;

// Graph is required on update so a revision bump always has a document to
// validate; expectedRevision is the optimistic-concurrency token.
export const updateProjectSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  graph: graphV2Schema,
  expectedRevision: z.number().int().nonnegative(),
});
export type UpdateProject = z.infer<typeof updateProjectSchema>;

export const exportEnvelopeSchema = z
  .object({
    format: z.literal('minkai-project'),
    formatVersion: z.literal(1),
    name: z.string().min(1).max(200),
    graph: graphV2Schema,
  })
  .strict();
export type ExportEnvelope = z.infer<typeof exportEnvelopeSchema>;

export const projectIdParamsSchema = z.object({
  id: z.string().min(1),
});
export type ProjectIdParams = z.infer<typeof projectIdParamsSchema>;

// Error codes the project routes can emit. Keeping them here means the server
// and the web client agree on one spelling instead of comparing bare strings.
export const PROJECT_ERROR_CODES = {
  notFound: 'PROJECT_NOT_FOUND',
  conflict: 'REVISION_CONFLICT',
  empty: 'PROJECT_EMPTY',
  tooLarge: 'PROJECT_TOO_LARGE',
  invalid: 'INVALID_PROJECT',
} as const;
export type ProjectErrorCode = (typeof PROJECT_ERROR_CODES)[keyof typeof PROJECT_ERROR_CODES];
