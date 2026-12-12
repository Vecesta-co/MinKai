// Exponential backoff for retryable provider failures only.
export function backoffDelay(attempts: number, baseMs: number, capMs: number): number {
  const delay = baseMs * 2 ** Math.max(0, attempts - 1);
  return Math.min(capMs, delay);
}
