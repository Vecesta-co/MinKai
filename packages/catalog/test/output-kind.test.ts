import { describe, expect, it } from 'vitest';
import { CATALOG } from '../src/index.js';

// The Studio -> Canvas bridge chooses a terminal node from the model's output
// kind. Keep that decision anchored to the catalog: every model must resolve to
// exactly one of image or video, and an unmapped model fails the suite instead of
// being silently skipped.
const IMAGE_CAPABILITIES: readonly string[] = ['text-to-image', 'image-to-image'];
const VIDEO_CAPABILITIES: readonly string[] = ['text-to-video', 'image-to-video'];

function outputKind(capabilities: readonly string[]): 'image' | 'video' {
  const image = capabilities.some((capability) => IMAGE_CAPABILITIES.includes(capability));
  const video = capabilities.some((capability) => VIDEO_CAPABILITIES.includes(capability));
  if (image === video) {
    throw new Error(
      `No unambiguous Studio output kind for capabilities: ${capabilities.join(', ') || '(none)'}`,
    );
  }
  return video ? 'video' : 'image';
}

describe('Studio output mapping', () => {
  it('resolves every catalog model to exactly one image or video output', () => {
    const resolved = new Map<string, 'image' | 'video'>();
    for (const model of CATALOG) {
      resolved.set(model.id, outputKind(model.capabilities));
    }
    expect(resolved.size).toBe(CATALOG.length);
  });
});
