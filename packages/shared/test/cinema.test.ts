import { describe, expect, it } from 'vitest';
import {
  CINEMA_MAX_PROMPT_CHARS,
  cinemaPromptSchema,
  cinemaSettingsSchema,
  CINEMA_LIGHTING,
  CINEMA_MOODS,
  CINEMA_MOVEMENTS,
  CINEMA_SHOT_TYPES,
  compileCinemaPrompt,
  CinemaCompileError,
  hasCinemaSettings,
  resolveCinemaModelFamily,
  type CinemaSettings,
} from '../src/index.js';

describe('cinema controls', () => {
  it('accepts every structured control value', () => {
    for (const shotType of CINEMA_SHOT_TYPES)
      expect(cinemaSettingsSchema.safeParse({ shotType }).success).toBe(true);
    for (const cameraMovement of CINEMA_MOVEMENTS)
      expect(cinemaSettingsSchema.safeParse({ cameraMovement }).success).toBe(true);
    for (const lighting of CINEMA_LIGHTING)
      expect(cinemaSettingsSchema.safeParse({ lighting }).success).toBe(true);
    for (const mood of CINEMA_MOODS)
      expect(cinemaSettingsSchema.safeParse({ mood }).success).toBe(true);
    expect(
      cinemaSettingsSchema.parse({ lens: 'telephoto', focalLength: 85, aperture: 1.8 }),
    ).toEqual({ lens: 'telephoto', focalLength: 85, aperture: 1.8 });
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
    expect(cinemaPromptSchema.parse({ prompt: 'A lighthouse in a storm' })).toEqual({
      prompt: 'A lighthouse in a storm',
      settings: {},
    });
    expect(hasCinemaSettings({})).toBe(false);
    expect(hasCinemaSettings({ mood: 'tense' })).toBe(true);
    expect(cinemaPromptSchema.safeParse({ prompt: '' }).success).toBe(false);
    expect(cinemaPromptSchema.safeParse({ prompt: '   ' }).success).toBe(false);
  });
});

const fullSettings: CinemaSettings = {
  shotType: 'over-the-shoulder',
  lens: 'telephoto',
  focalLength: 85,
  aperture: 1.8,
  cameraMovement: 'tracking',
  lighting: 'golden-hour',
  mood: 'tense',
};

describe('cinema prompt compiler', () => {
  it.each([
    { family: 'sd15', modelId: 'comfyui-sd15-t2i' },
    { family: 'sdxl', modelId: 'sdxl-1.0' },
    { family: 'flux', modelId: 'fal-flux-schnell' },
    { family: 'wan', modelId: 'comfyui-wan22-t2v' },
    { family: 'generic', modelId: 'future-model' },
  ] as const)('snapshots the $family rule family', ({ modelId }) => {
    expect(
      compileCinemaPrompt({ prompt: 'A lighthouse in a storm', settings: fullSettings }, modelId),
    ).toMatchSnapshot();
  });

  it('resolves catalog model prefixes and falls back to generic', () => {
    expect(resolveCinemaModelFamily('sd-1.5')).toBe('sd15');
    expect(resolveCinemaModelFamily('SDXL-1.0')).toBe('sdxl');
    expect(resolveCinemaModelFamily('replicate-flux-dev')).toBe('flux');
    expect(resolveCinemaModelFamily('wan-2.1-t2v-1.3b')).toBe('wan');
    expect(resolveCinemaModelFamily('higgsfield-soul')).toBe('generic');
  });

  it('preserves the base prompt when no controls are set', () => {
    expect(compileCinemaPrompt({ prompt: '  A lighthouse in a storm  ' }, 'sd-1.5')).toBe(
      'A lighthouse in a storm',
    );
  });

  it('emits only selected controls in a stable order', () => {
    const first = compileCinemaPrompt(
      {
        prompt: 'A lighthouse in a storm',
        settings: { shotType: 'wide', lighting: 'neon', mood: 'tense' },
      },
      'sd-1.5',
    );
    const second = compileCinemaPrompt(
      {
        prompt: 'A lighthouse in a storm',
        settings: { mood: 'tense', lighting: 'neon', shotType: 'wide' },
      },
      'SD-1.5',
    );
    expect(first).toBe(second);
    expect(first).toBe(
      'A lighthouse in a storm\n\nCinematic direction: wide cinematic composition, colored neon rim light, tense atmosphere',
    );
  });

  it('formats optical values without inventing precision', () => {
    expect(
      compileCinemaPrompt(
        { prompt: 'A portrait', settings: { focalLength: 50, aperture: 2 } },
        'sd-1.5',
      ),
    ).toBe('A portrait\n\nCinematic direction: 50mm lens, f/2 aperture');
    expect(
      compileCinemaPrompt({ prompt: 'A portrait', settings: { aperture: 2.8 } }, 'sd-1.5'),
    ).toBe('A portrait\n\nCinematic direction: f/2.8 aperture');
  });

  it('rejects invalid input at the compile boundary', () => {
    expect(() =>
      compileCinemaPrompt({ prompt: 'A portrait', settings: { aperture: 0.5 } }, 'sd-1.5'),
    ).toThrow();
    expect(() => compileCinemaPrompt({ prompt: '   ' }, 'sd-1.5')).toThrow();
  });

  it('reports when cinema direction would exceed the job prompt limit', () => {
    const input = {
      prompt: 'x'.repeat(CINEMA_MAX_PROMPT_CHARS),
      settings: { mood: 'tense' },
    } as const;
    expect(() => compileCinemaPrompt(input, 'sd-1.5')).toThrow(CinemaCompileError);
    try {
      compileCinemaPrompt(input, 'sd-1.5');
    } catch (error) {
      expect(error).toMatchObject({ code: 'PROMPT_TOO_LONG' });
    }
  });
});
