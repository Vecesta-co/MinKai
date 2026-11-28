import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { capabilitySchema, modelRequirementSchema } from '@minkai/shared';
import { CATALOG } from '../src/index.js';
import { barrelMatches } from '../scripts/barrel.js';

describe('catalog barrel validation', () => {
  it('accepts a CRLF checkout of LF-generated content', () => {
    const generated = 'export const CATALOG = [\n  model,\n];\n';
    expect(barrelMatches(generated.replaceAll('\n', '\r\n'), generated)).toBe(true);
  });

  it('rejects missing or changed generated content', () => {
    expect(barrelMatches('', 'export const CATALOG = [];\n')).toBe(false);
    expect(
      barrelMatches(
        'export const CATALOG = [old_model];\n',
        'export const CATALOG = [new_model];\n',
      ),
    ).toBe(false);
  });
});

describe('CATALOG', () => {
  it('has unique ids and complete metadata', () => {
    const ids = new Set(CATALOG.map((model) => model.id));
    expect(ids.size).toBe(CATALOG.length);
    expect(CATALOG.length).toBeGreaterThan(0);
    for (const model of CATALOG) {
      expect(model.name.length).toBeGreaterThan(0);
      expect(model.provider.length).toBeGreaterThan(0);
      expect(model.capabilities.length).toBeGreaterThan(0);
      for (const capability of model.capabilities) {
        expect(capabilitySchema.safeParse(capability).success).toBe(true);
      }
    }
  });

  it('defaults satisfy each model params schema', () => {
    for (const model of CATALOG) {
      expect(model.paramsSchema.safeParse(model.defaults).success).toBe(true);
    }
  });

  it('exposes params as a JSON schema for the API', () => {
    for (const model of CATALOG) {
      const jsonSchema = z.toJSONSchema(model.paramsSchema);
      expect(jsonSchema.type).toBe('object');
      expect(Object.keys(jsonSchema.properties ?? {}).length).toBeGreaterThan(0);
    }
  });

  it('local requirements are valid and never recommend less VRAM than the minimum', () => {
    const local = CATALOG.filter((model) => model.requirement !== undefined);
    expect(local.length).toBeGreaterThan(0);
    for (const model of local) {
      const requirement = model.requirement;
      expect(requirement).toBeDefined();
      if (!requirement) continue;
      expect(modelRequirementSchema.safeParse(requirement).success).toBe(true);
      expect(requirement.recommendedVramGb).toBeGreaterThanOrEqual(requirement.minVramGb);
    }
  });

  it('rejects params outside the schema bounds', () => {
    const sd = CATALOG.find((model) => model.id === 'sd-1.5');
    expect(sd).toBeDefined();
    if (!sd) return;
    expect(sd.paramsSchema.safeParse({ ...sd.defaults, width: 4 }).success).toBe(false);
    expect(sd.paramsSchema.safeParse({ ...sd.defaults, steps: 0 }).success).toBe(false);
  });
});
