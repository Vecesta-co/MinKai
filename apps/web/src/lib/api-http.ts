import { apiErrorSchema } from '@minkai/shared';
import { type ZodType } from 'zod';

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

async function parseError(response: Response, text: string): Promise<ApiClientError> {
  let json: unknown;
  try {
    json = text.length === 0 ? undefined : JSON.parse(text);
  } catch {
    json = undefined;
  }
  const parsed = apiErrorSchema.safeParse(json);
  return new ApiClientError(
    response.status,
    parsed.success ? parsed.data.error.code : 'UNKNOWN',
    parsed.success ? parsed.data.error.message : response.statusText,
  );
}

export async function request<T>(
  path: string,
  schema: ZodType<T>,
  options: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (options.token !== undefined) headers['x-session-token'] = options.token;
  const response = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await response.text();
  if (!response.ok) throw await parseError(response, text);
  let json: unknown;
  try {
    json = text.length === 0 ? undefined : JSON.parse(text);
  } catch {
    throw new ApiClientError(response.status, 'INVALID_RESPONSE', 'Server returned invalid JSON');
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success)
    throw new ApiClientError(
      response.status,
      'INVALID_RESPONSE',
      'Server response failed validation',
    );
  return parsed.data;
}

export async function requestText(path: string, options: RequestOptions = {}): Promise<string> {
  const headers: Record<string, string> = {};
  if (options.token !== undefined) headers['x-session-token'] = options.token;
  const response = await fetch(path, { method: options.method ?? 'GET', headers });
  const text = await response.text();
  if (!response.ok) throw await parseError(response, text);
  return text;
}
