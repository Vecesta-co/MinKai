import { describe, expect, it } from 'vitest';
import {
  cinemaPromptSchema,
  cinemaSettingsSchema,
  CINEMA_LIGHTING,
  CINEMA_MOODS,
  CINEMA_MOVEMENTS,
  CINEMA_SHOT_TYPES,
  hasCinemaSettings,
} from '../src/index.js';

describe('cinema controls', () => {
  it('accepts every structured control value', () => {
    for (const shotType of CINEMA_SHOT_TYPES) expect(cinemaSettingsSchema.safeParse({ shotType }).success).toBe(true);
    for (const cameraMovement of CINEMA_MOVEMENTS) expect(cinemaSettingsSchema.safeParse({ cameraMovement }).success).toBe(true);
    for (const lighting of CINEMA_LIGHTING) expect(cinemaSettingsSchema.safeParse({ lighting }).success).toBe(true);
    for (const mood of CINEMA_MOODS) expect(cinemaSettingsSchema.safeParse({ mood }).success).toBe(true);
    expect(cinemaSettingsSchema.parse({ lens: 'telephoto', focalLength: 85, aperture: 1.8 })).toEqual({ lens: 'telephoto', focalLength: 85, aperture: 1.8 });
  });

  it('rejects unknown labels and out-of-range optical values', () => {
    expect(cinemaSettingsSchema.safeParse({ shotType: 'sideways' }).success).toBe(false);
    expect(cinemaSettingsSchema.safeParse({ focalLength: 85.5 }).success).toBe(false);
    expect(cinemaSettingsSchema.safeParse({ focalLength: 2 }).success).toBe(false);
    expect(cinemaSettingsSchema.safeParse({ aperture: 0.5 }).success).toBe(false);
    expect(cinemaSettingsSchema.safeParse({ aperture: 128 }).success).toBe(false);
    expect(cinemaSettingsSchema.safeParse({ unexpected: true }).success).toBe(false);
  });

  it('keeps prompt text separate and detects empty settings', () => {
    expect(cinemaPromptSchema.parse({ prompt: 'A lighthouse in a storm' })).toEqual({ prompt: 'A lighthouse in a storm', settings: {} });
    expect(hasCinemaSettings({})).toBe(false);
    expect(hasCinemaSettings({ mood: 'tense' })).toBe(true);
    expect(cinemaPromptSchema.safeParse({ prompt: '' }).success).toBe(false);
  });
});
