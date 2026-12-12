import { MAX_JSON_BYTES, parsePresetFileText } from '@minkai/shared';

export async function readPresetImportFile(file: File): Promise<string> {
  if (!file.name.toLowerCase().endsWith('.json'))
    throw new Error('Choose a MinKai preset JSON file.');
  if (file.size > MAX_JSON_BYTES)
    throw new Error('This preset file is larger than the 512 KiB limit.');
  const content = await file.text();
  if (new TextEncoder().encode(content).byteLength > MAX_JSON_BYTES) {
    throw new Error('This preset file is larger than the 512 KiB limit.');
  }
  parsePresetFileText(content);
  return content;
}
