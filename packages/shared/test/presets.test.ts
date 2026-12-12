import { describe, expect, it } from 'vitest';
import {
  MAX_JSON_BYTES,
  matchesPreset,
  normalizePresetTags,
  parsePresetFile,
  parsePresetFileText,
  PRESET_FILE_VERSION,
  presetFileSchema,
  SafeJsonError,
  serializePresetFile,
  type Preset,
} from '../src/index.js';

const now = '2026-11-27T10:00:00.000Z';

function preset(overrides: Partial<Preset> = {}): Preset {
  return {
    id: 'preset-1',
    name: 'Rainy Night',
    prompt: 'A paper lantern on a wet street at night',
    negativePrompt: 'blurry, watermark',
    providerId: 'mock-local',
    modelId: 'sd-1.5',
    capability: 'text-to-image',
    params: { steps: 24, width: 1024 },
    inputs: [],
    tags: ['cinematic', 'night'],
    favorite: true,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('presets', () => {
  it('round-trips through a versioned export file', () => {
    const original = [
      preset(),
      preset({ id: 'preset-2', name: 'Portrait', favorite: false, tags: ['portrait'] }),
    ];
    const text = serializePresetFile(original);
    expect(text.startsWith(`{\n  "version": ${PRESET_FILE_VERSION}`)).toBe(true);
    expect(parsePresetFileText(text)).toEqual({ version: PRESET_FILE_VERSION, presets: original });
  });

  it('searches by text, model and tag and honors favorites', () => {
    const value = preset();
    expect(matchesPreset(value, 'lantern')).toBe(true);
    expect(matchesPreset(value, 'SD-1.5')).toBe(true);
    expect(matchesPreset(value, '', 'night')).toBe(true);
    expect(matchesPreset(value, '', 'portrait')).toBe(false);
    expect(matchesPreset(value, '', undefined, false)).toBe(false);
  });

  it('normalizes tags by trimming, lowercasing and deduplicating', () => {
    expect(normalizePresetTags([' Cinematic ', 'night', 'CINEMATIC', ''])).toEqual([
      'cinematic',
      'night',
    ]);
  });

  it('rejects malformed files, oversized files and malicious-looking text', () => {
    expect(() => parsePresetFileText('nope')).toThrow(/not valid JSON/);
    try {
      parsePresetFileText(' '.repeat(MAX_JSON_BYTES + 1));
      throw new Error('Expected oversized file rejection.');
    } catch (error) {
      expect(error).toBeInstanceOf(SafeJsonError);
      expect((error as SafeJsonError).code).toBe('TOO_LARGE');
    }
    expect(() =>
      parsePresetFile({ version: 1, presets: [preset({ name: 'javascript:alert(1)' })] }),
    ).toThrow(/executable-looking content/);
  });

  it('rejects unknown versions, duplicate ids and invalid timestamps', () => {
    expect(() => parsePresetFile({ version: 2, presets: [] })).toThrow();
    expect(() => presetFileSchema.parse({ version: 1, presets: [preset(), preset()] })).toThrow(
      /Duplicate preset id/,
    );
    expect(() =>
      parsePresetFile({ version: 1, presets: [preset({ createdAt: 'yesterday' })] }),
    ).toThrow();
  });
});
