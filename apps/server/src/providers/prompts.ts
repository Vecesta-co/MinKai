import { readFile } from 'node:fs/promises';
import type { EnhanceMode } from '@minkai/shared';
import { AppError } from '../errors.js';

const MAX_PROMPT_BYTES = 16 * 1024;

// System prompts are editable files shipped with the server, read per request
// so a user can tune them without a rebuild. `mode` is a validated enum, so the
// derived filename cannot traverse outside the prompts directory.
export async function readSystemPrompt(mode: EnhanceMode): Promise<string> {
  const file = new URL(`../../prompts/enhance-${mode}.md`, import.meta.url);
  let text: string;
  try {
    text = await readFile(file, 'utf8');
  } catch {
    throw new AppError(500, 'PROMPT_MISSING', `The enhance-${mode} system prompt file is missing.`);
  }
  if (Buffer.byteLength(text, 'utf8') > MAX_PROMPT_BYTES) {
    throw new AppError(
      500,
      'PROMPT_TOO_LARGE',
      `The enhance-${mode} system prompt exceeds ${MAX_PROMPT_BYTES} bytes.`,
    );
  }
  return text;
}
