import { MAX_JSON_BYTES, parseAppFile, type AppDefinition } from '@minkai/shared';

export interface AppImportFile {
  content: string;
  definition: AppDefinition;
}

export async function readAppImportFile(file: File): Promise<AppImportFile> {
  if (!file.name.toLowerCase().endsWith('.json'))
    throw new Error('Choose a .minkai-app.json file.');
  if (file.size > MAX_JSON_BYTES)
    throw new Error('This App file is larger than the 512 KiB limit.');
  const content = await file.text();
  if (new TextEncoder().encode(content).byteLength > MAX_JSON_BYTES) {
    throw new Error('This App file is larger than the 512 KiB limit.');
  }
  return { content, definition: parseAppFile(content) };
}
