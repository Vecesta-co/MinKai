import {
  apiErrorSchema,
  bootstrapSchema,
  createProjectBodySchema,
  healthSchema,
  projectSchema,
  type Bootstrap,
  type Health,
  type Project,
} from '@minkai/shared';
import type { ZodType } from 'zod';

export class ApiClientError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  token?: string;
}

async function request<T>(
  path: string,
  schema: ZodType<T>,
  options: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (options.token !== undefined) headers['x-session-token'] = options.token;
  const res = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const json: unknown = await res.json();
  if (!res.ok) {
    const parsed = apiErrorSchema.safeParse(json);
    throw new ApiClientError(
      res.status,
      parsed.success ? parsed.data.error.code : 'UNKNOWN',
      parsed.success ? parsed.data.error.message : res.statusText,
    );
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new ApiClientError(res.status, 'INVALID_RESPONSE', 'Server response failed validation');
  }
  return parsed.data;
}

export interface ApiClient {
  bootstrap(): Promise<Bootstrap>;
  health(): Promise<Health>;
  createProject(name: string): Promise<Project>;
}

export function createApiClient(): ApiClient {
  let token: string | undefined;
  return {
    async bootstrap() {
      const data = await request('/api/bootstrap', bootstrapSchema);
      token = data.token;
      return data;
    },
    health() {
      return request('/api/health', healthSchema);
    },
    async createProject(name: string) {
      return request('/api/projects', projectSchema, {
        method: 'POST',
        body: createProjectBodySchema.parse({ name }),
        token,
      });
    },
  };
}
