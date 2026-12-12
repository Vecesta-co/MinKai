import type { Capability, ModelRequirement } from '@minkai/shared';
import type { ZodType } from 'zod';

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
}
