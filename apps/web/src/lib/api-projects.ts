import {
  bootstrapSchema,
  createProjectSchema,
  exportEnvelopeSchema,
  projectDocumentSchema,
  updateProjectSchema,
  type CreateProject,
  type ExportEnvelope,
  type ProjectDocument,
  type UpdateProject,
} from '@minkai/shared';
import { z } from 'zod';
import { request } from './api-http.js';

export interface ProjectApiClient {
  list(): Promise<ProjectDocument[]>;
  get(id: string): Promise<ProjectDocument>;
  create(input: CreateProject): Promise<ProjectDocument>;
  update(id: string, input: UpdateProject): Promise<ProjectDocument>;
  remove(id: string): Promise<void>;
  duplicate(id: string): Promise<ProjectDocument>;
  export(id: string): Promise<ExportEnvelope>;
  import(envelope: ExportEnvelope): Promise<ProjectDocument>;
}

function projectPath(id: string): string {
  return `/api/projects/${encodeURIComponent(id)}`;
}

// Mutating routes are gated by the per-session token; reads are not, matching
// the server's security hook. Bootstrap lazily so a Library-only visit does not
// pay for a token it never needs.
export function createProjectApiClient(): ProjectApiClient {
  let token: string | undefined;
  async function ensureToken(): Promise<string> {
    if (token === undefined) {
      const data = await request('/api/bootstrap', bootstrapSchema);
      token = data.token;
    }
    return token;
  }

  return {
    list() {
      return request('/api/projects', z.array(projectDocumentSchema));
    },
    get(id) {
      return request(projectPath(id), projectDocumentSchema);
    },
    async create(input) {
      const body = createProjectSchema.parse(input);
      return request('/api/projects', projectDocumentSchema, {
        method: 'POST',
        body,
        token: await ensureToken(),
      });
    },
    async update(id, input) {
      const body = updateProjectSchema.parse(input);
      return request(projectPath(id), projectDocumentSchema, {
        method: 'PUT',
        body,
        token: await ensureToken(),
      });
    },
    async remove(id) {
      await request(projectPath(id), z.undefined(), {
        method: 'DELETE',
        token: await ensureToken(),
      });
    },
    async duplicate(id) {
      return request(`${projectPath(id)}/duplicate`, projectDocumentSchema, {
        method: 'POST',
        token: await ensureToken(),
      });
    },
    export(id) {
      return request(`${projectPath(id)}/export`, exportEnvelopeSchema);
    },
    async import(envelope) {
      const body = exportEnvelopeSchema.parse(envelope);
      return request('/api/projects/import', projectDocumentSchema, {
        method: 'POST',
        body,
        token: await ensureToken(),
      });
    },
  };
}
