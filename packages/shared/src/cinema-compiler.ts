import { z } from 'zod';
import {
  CINEMA_MAX_PROMPT_CHARS,
  CINEMA_LIGHTING,
  CINEMA_LENSES,
  CINEMA_MOODS,
  CINEMA_MOVEMENTS,
  CINEMA_SHOT_TYPES,
  cinemaPromptSchema,
  hasCinemaSettings,
  type CinemaSettings,
  type CinemaPromptInput,
} from './cinema.js';
import familyMapJson from './cinema-rules/families.json' with { type: 'json' };
import fluxJson from './cinema-rules/flux.json' with { type: 'json' };
import genericJson from './cinema-rules/generic.json' with { type: 'json' };
import sd15Json from './cinema-rules/sd15.json' with { type: 'json' };
import sdxlJson from './cinema-rules/sdxl.json' with { type: 'json' };
import wanJson from './cinema-rules/wan.json' with { type: 'json' };

export const CINEMA_MODEL_FAMILIES = ['sd15', 'sdxl', 'flux', 'wan', 'generic'] as const;
export type CinemaModelFamily = (typeof CINEMA_MODEL_FAMILIES)[number];
export type CinemaCompileErrorCode = 'PROMPT_TOO_LONG';

export class CinemaCompileError extends Error {
  constructor(
    readonly code: CinemaCompileErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'CinemaCompileError';
  }
}

const familySchema = z.enum(CINEMA_MODEL_FAMILIES);
const fragmentSchema = z.string().trim().min(1).max(160);
const valueTemplateSchema = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .refine((template) => template.includes('{value}'), 'Optical templates must contain {value}.');

const cinemaRuleSchema = z
  .object({
    version: z.literal(1),
    family: familySchema,
    directionLabel: fragmentSchema,
    separator: z.string().min(1).max(8),
    fragments: z
      .object({
        shotType: z.record(z.enum(CINEMA_SHOT_TYPES), fragmentSchema),
        lens: z.record(z.enum(CINEMA_LENSES), fragmentSchema),
        focalLength: valueTemplateSchema,
        aperture: valueTemplateSchema,
        cameraMovement: z.record(z.enum(CINEMA_MOVEMENTS), fragmentSchema),
        lighting: z.record(z.enum(CINEMA_LIGHTING), fragmentSchema),
        mood: z.record(z.enum(CINEMA_MOODS), fragmentSchema),
      })
      .strict(),
  })
  .strict();

const familyMapSchema = z
  .object({
    version: z.literal(1),
    defaultFamily: familySchema,
    families: z
      .array(
        z
          .object({
            id: familySchema,
            modelPrefixes: z.array(z.string().trim().min(1).max(80)).min(1),
          })
          .strict(),
      )
      .min(1),
  })
  .strict()
  .superRefine((map, ctx) => {
    const ids = new Set<string>();
    const prefixes = new Set<string>();
    for (const [index, family] of map.families.entries()) {
      if (ids.has(family.id)) {
        ctx.addIssue({
          code: 'custom',
          message: `Duplicate model family ${family.id}.`,
          path: ['families', index, 'id'],
        });
      }
      ids.add(family.id);
      for (const [prefixIndex, prefix] of family.modelPrefixes.entries()) {
        if (prefixes.has(prefix)) {
          ctx.addIssue({
            code: 'custom',
            message: `Duplicate model prefix ${prefix}.`,
            path: ['families', index, 'modelPrefixes', prefixIndex],
          });
        }
        prefixes.add(prefix);
      }
    }
  });

const FAMILY_MAP = familyMapSchema.parse(familyMapJson);
const RULES: Record<CinemaModelFamily, z.infer<typeof cinemaRuleSchema>> = {
  sd15: cinemaRuleSchema.parse(sd15Json),
  sdxl: cinemaRuleSchema.parse(sdxlJson),
  flux: cinemaRuleSchema.parse(fluxJson),
  wan: cinemaRuleSchema.parse(wanJson),
  generic: cinemaRuleSchema.parse(genericJson),
};

export function resolveCinemaModelFamily(modelId: string): CinemaModelFamily {
  const normalized = modelId.trim().toLowerCase();
  for (const family of FAMILY_MAP.families) {
    if (family.modelPrefixes.some((prefix) => normalized.startsWith(prefix.toLowerCase())))
      return family.id;
  }
  return FAMILY_MAP.defaultFamily;
}

function opticalFragment(template: string, value: number): string {
  return template.replaceAll('{value}', String(value));
}

function compileFragments(
  settings: CinemaSettings,
  rules: z.infer<typeof cinemaRuleSchema>,
): string[] {
  const fragments: string[] = [];
  if (settings.shotType !== undefined) fragments.push(rules.fragments.shotType[settings.shotType]);
  if (settings.lens !== undefined) fragments.push(rules.fragments.lens[settings.lens]);
  if (settings.focalLength !== undefined)
    fragments.push(opticalFragment(rules.fragments.focalLength, settings.focalLength));
  if (settings.aperture !== undefined)
    fragments.push(opticalFragment(rules.fragments.aperture, settings.aperture));
  if (settings.cameraMovement !== undefined)
    fragments.push(rules.fragments.cameraMovement[settings.cameraMovement]);
  if (settings.lighting !== undefined) fragments.push(rules.fragments.lighting[settings.lighting]);
  if (settings.mood !== undefined) fragments.push(rules.fragments.mood[settings.mood]);
  return fragments;
}

export function compileCinemaPrompt(input: CinemaPromptInput, modelId: string): string {
  const { prompt, settings } = cinemaPromptSchema.parse(input);
  if (!hasCinemaSettings(settings)) return prompt;
  const rules = RULES[resolveCinemaModelFamily(modelId)];
  const compiled = `${prompt}\n\n${rules.directionLabel}: ${compileFragments(settings, rules).join(rules.separator)}`;
  if (compiled.length > CINEMA_MAX_PROMPT_CHARS) {
    throw new CinemaCompileError(
      'PROMPT_TOO_LONG',
      `The compiled prompt exceeds ${CINEMA_MAX_PROMPT_CHARS} characters. Shorten the base prompt or use fewer cinema controls.`,
    );
  }
  return compiled;
}
