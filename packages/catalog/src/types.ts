import type { Capability, ModelRequirement } from '@minkai/shared';
import type { ZodType } from 'zod';

// Some user-supplied weights (e.g. Anima/SnapRef) may not be used commercially.
// The license is catalog metadata only; MinKai never bundles the files.
export type ModelLicense = 'commercial' | 'non-commercial';

export interface CatalogModel {
  id: string;
  name: string;
  // Provider id that serves this model. Phase 4 ships mock providers only.
  provider: string;
  capabilities: Capability[];
  paramsSchema: ZodType<Record<string, unknown>>;
  defaults: Record<string, unknown>;
  // Present only for local models; hosted models have no hardware requirement.
  requirement?: ModelRequirement;
  // Optional: how the weights may be used, and anything the user must know
  // before installing them.
  license?: ModelLicense;
  notes?: string;
}
