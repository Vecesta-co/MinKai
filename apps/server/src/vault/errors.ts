export type VaultErrorCode =
  | 'bad-master-key'
  | 'bad-envelope'
  | 'decrypt-failed'
  | 'rotate-failed';

// Messages must never contain key material, envelopes, or plaintext secrets.
export class VaultError extends Error {
  constructor(
    readonly code: VaultErrorCode,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options?.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'VaultError';
  }
}