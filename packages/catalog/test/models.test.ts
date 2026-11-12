import { describe, expect, it } from 'vitest';
import { modelRequirementSchema } from '@minkai/shared';
import { CATALOG } from '../src/index.js';

describe('CATALOG', () => {
  it('has unique ids and schema-valid requirements', () => {
    const ids = new Set(CATALOG.map((model) => model.id));
    expect(ids.size).toBe(CATALOG.length);
    for (const model of CATALOG) {
      expect(modelRequirementSchema.safeParse(model.requirement).success).toBe(true);
      expect(model.name.length).toBeGreaterThan(0);
    }
  });

  it('never recommends less VRAM than the minimum', () => {
    for (const model of CATALOG) {
      expect(model.requirement.recommendedVramGb).toBeGreaterThanOrEqual(model.requirement.minVramGb);
    }
  });
});