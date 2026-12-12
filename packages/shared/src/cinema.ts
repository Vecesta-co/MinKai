import { z } from 'zod';

export const CINEMA_SHOT_TYPES = [
  'extreme-wide',
  'wide',
  'medium',
  'close-up',
  'extreme-close-up',
  'over-the-shoulder',
  'low-angle',
  'high-angle',
  'aerial',
] as const;

export const CINEMA_LENSES = [
  'ultra-wide',
  'wide-angle',
  'normal',
  'telephoto',
  'macro',
  'fisheye',
] as const;

export const CINEMA_MOVEMENTS = [
  'static',
  'pan-left',
  'pan-right',
  'tilt-up',
  'tilt-down',
  'dolly-in',
  'dolly-out',
  'tracking',
  'handheld',
  'orbit',
] as const;

export const CINEMA_LIGHTING = [
  'soft-daylight',
  'golden-hour',
  'blue-hour',
  'studio-softbox',
  'hard-key',
  'neon',
  'backlit',
  'low-key',
  'high-key',
] as const;

export const CINEMA_MOODS = [
  'serene',
  'tense',
  'joyful',
  'melancholic',
  'dreamlike',
  'dramatic',
  'intimate',
  'energetic',
] as const;

export const cinemaSettingsSchema = z
  .object({
    shotType: z.enum(CINEMA_SHOT_TYPES).optional(),
    lens: z.enum(CINEMA_LENSES).optional(),
    focalLength: z.number().int().min(6).max(1_200).optional(),
    aperture: z.number().min(0.7).max(64).optional(),
    cameraMovement: z.enum(CINEMA_MOVEMENTS).optional(),
    lighting: z.enum(CINEMA_LIGHTING).optional(),
    mood: z.enum(CINEMA_MOODS).optional(),
  })
  .strict();
export type CinemaSettings = z.infer<typeof cinemaSettingsSchema>;

export const CINEMA_MAX_PROMPT_CHARS = 8_000;

export const cinemaPromptSchema = z
  .object({
    prompt: z.string().trim().min(1).max(CINEMA_MAX_PROMPT_CHARS),
    settings: cinemaSettingsSchema.default({}),
  })
  .strict();
export type CinemaPrompt = z.infer<typeof cinemaPromptSchema>;
export type CinemaPromptInput = z.input<typeof cinemaPromptSchema>;

export function hasCinemaSettings(settings: CinemaSettings): boolean {
  return Object.values(settings).some((value) => value !== undefined);
}
