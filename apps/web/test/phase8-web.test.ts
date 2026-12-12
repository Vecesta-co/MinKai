// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { MAX_JSON_BYTES } from '@minkai/shared';
import { appFieldInputValue, initialAppValues, validateAppValues } from '../src/lib/app-form';
import { readAppImportFile } from '../src/lib/app-import';
import { readPresetImportFile } from '../src/lib/preset-import';
import { APP, PRESET, jsonFile } from './fixtures/phase8';
import { buildAppForm } from '@minkai/shared';

describe('Phase 8 web boundaries', () => {
  it('builds typed App values and validates constraints', () => {
    const fields = buildAppForm(APP);
    expect(initialAppValues(fields)).toEqual({
      scene: 'A paper lantern at dusk',
      detail: 8,
      steps: 8,
    });
    expect(appFieldInputValue(fields[1]!, '12')).toBe(12);
    expect(appFieldInputValue(fields[2]!, '')).toBeUndefined();
    expect(validateAppValues(fields, { scene: 'x', detail: 8, steps: 99 })).toEqual({
      scene: 'Use at least 3 characters.',
      steps: 'Must be at most 50.',
    });
  });

  it('accepts a valid App file and rejects executable-looking content', async () => {
    expect((await readAppImportFile(jsonFile(APP))).definition).toEqual(APP);
    await expect(
      readAppImportFile(jsonFile({ ...APP, name: '<script>alert(1)</script>' })),
    ).rejects.toThrow(/executable-looking/);
  });

  it('rejects oversized App and preset files before reading or uploading', async () => {
    const appFile = jsonFile(APP);
    Object.defineProperty(appFile, 'size', { value: MAX_JSON_BYTES + 1 });
    await expect(readAppImportFile(appFile)).rejects.toThrow('512 KiB');
    const presetFile = jsonFile({ version: 1, presets: [PRESET] }, 'minkai-presets.json');
    Object.defineProperty(presetFile, 'size', { value: MAX_JSON_BYTES + 1 });
    await expect(readPresetImportFile(presetFile)).rejects.toThrow('512 KiB');
  });
});
