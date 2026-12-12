export const MAX_JSON_BYTES = 512 * 1024;
const MAX_DEPTH = 20;
const MAX_ARRAY_ITEMS = 5_000;
const MAX_OBJECT_KEYS = 1_000;
const MAX_STRING_CHARS = 100_000;
const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/;
const EXECUTABLE_TEXT =
  /<script\b|javascript:|data:text\/html|vbscript:|<iframe\b|on(?:error|load|click)\s*=|<\?php|child_process/i;

export type SafeJsonErrorCode = 'TOO_LARGE' | 'MALFORMED' | 'UNSAFE';

export class SafeJsonError extends Error {
  constructor(
    readonly code: SafeJsonErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'SafeJsonError';
  }
}

export function assertTextSize(text: string, maxBytes: number): void {
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    throw new SafeJsonError('TOO_LARGE', `File is too large. The limit is ${maxBytes} bytes.`);
  }
}

interface JsonFrame {
  value: unknown;
  path: string;
  depth: number;
  exit?: boolean;
}

function unsafe(message: string): never {
  throw new SafeJsonError('UNSAFE', message);
}

export function assertSafeJsonValue(value: unknown, maxBytes = MAX_JSON_BYTES): void {
  const active = new WeakSet<object>();
  const stack: JsonFrame[] = [{ value, path: '$', depth: 0 }];

  while (stack.length > 0) {
    const frame = stack.pop();
    if (!frame) break;
    const { value: current, path, depth, exit } = frame;
    if (exit) {
      active.delete(current as object);
      continue;
    }
    if (depth > MAX_DEPTH) unsafe(`JSON is nested too deeply at ${path}.`);
    if (current === null || typeof current === 'boolean') continue;
    if (typeof current === 'string') {
      if (current.length > MAX_STRING_CHARS) unsafe(`Text value is too long at ${path}.`);
      if (CONTROL_CHARS.test(current))
        unsafe(`Text contains unsupported control characters at ${path}.`);
      if (EXECUTABLE_TEXT.test(current))
        unsafe(`Text contains executable-looking content at ${path}.`);
      continue;
    }
    if (typeof current === 'number') {
      if (!Number.isFinite(current)) unsafe(`JSON contains a non-finite number at ${path}.`);
      continue;
    }
    if (typeof current !== 'object') unsafe(`JSON contains a non-serializable value at ${path}.`);
    if (active.has(current)) unsafe(`JSON contains a circular reference at ${path}.`);

    active.add(current);
    stack.push({ value: current, path, depth, exit: true });
    if (Array.isArray(current)) {
      if (current.length > MAX_ARRAY_ITEMS) unsafe(`Array is too large at ${path}.`);
      if (Object.keys(current).length !== current.length)
        unsafe(`Array has unsupported entries at ${path}.`);
      for (let index = 0; index < current.length; index += 1) {
        stack.push({ value: current[index], path: `${path}[${index}]`, depth: depth + 1 });
      }
      continue;
    }

    const prototype = Object.getPrototypeOf(current);
    if (prototype !== Object.prototype && prototype !== null)
      unsafe(`JSON contains a non-plain object at ${path}.`);
    if (Object.getOwnPropertySymbols(current).length > 0)
      unsafe(`JSON contains symbol keys at ${path}.`);
    const entries = Object.entries(current);
    if (entries.length > MAX_OBJECT_KEYS) unsafe(`Object has too many keys at ${path}.`);
    for (const [key, child] of entries) {
      if (FORBIDDEN_KEYS.has(key.toLowerCase())) unsafe(`Unsafe object key "${key}" at ${path}.`);
      stack.push({ value: child, path: `${path}.${key}`, depth: depth + 1 });
    }
  }

  const encoded = JSON.stringify(value);
  if (encoded === undefined) unsafe('JSON is not serializable.');
  assertTextSize(encoded, maxBytes);
}

export function parseSafeJson(text: string, maxBytes = MAX_JSON_BYTES): unknown {
  assertTextSize(text, maxBytes);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    throw new SafeJsonError('MALFORMED', 'File is not valid JSON.');
  }
  assertSafeJsonValue(parsed, maxBytes);
  return parsed;
}
