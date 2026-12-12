export const providerErrorCodes = [
  'auth',
  'rate-limit',
  'invalid-input',
  'provider-down',
  'timeout',
  'canceled',
  'unsupported',
] as const;
export type ProviderErrorCode = (typeof providerErrorCodes)[number];

// Transient failures are safe to retry; auth/input/cancel/unsupported are not.
const retryableByDefault: ReadonlySet<ProviderErrorCode> = new Set([
  'rate-limit',
  'provider-down',
  'timeout',
]);

export interface ProviderErrorInfo {
  code: ProviderErrorCode;
  message: string;
  retryable: boolean;
}

export interface ProviderErrorOptions {
  retryable?: boolean;
  details?: unknown;
  cause?: unknown;
}

export class ProviderError extends Error {
  readonly code: ProviderErrorCode;
  readonly retryable: boolean;
  readonly details?: unknown;

  constructor(code: ProviderErrorCode, message: string, options: ProviderErrorOptions = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'ProviderError';
    this.code = code;
    this.retryable = options.retryable ?? retryableByDefault.has(code);
    this.details = options.details;
  }

  toInfo(): ProviderErrorInfo {
    return { code: this.code, message: this.message, retryable: this.retryable };
  }
}

export function isProviderError(error: unknown): error is ProviderError {
  return error instanceof ProviderError;
}

// Adapters may throw anything; the engine normalizes to the taxonomy so retry
// decisions never depend on foreign error shapes.
export function asProviderError(error: unknown): ProviderError {
  if (error instanceof ProviderError) return error;
  const message = error instanceof Error ? error.message : 'Unknown provider failure';
  return new ProviderError('provider-down', message, { cause: error });
}
