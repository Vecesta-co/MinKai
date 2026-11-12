import type { Capability, ModelRequirement } from '@minkai/shared';

export interface CatalogModel {
  id: string;
  name: string;
  capability: Capability;
  requirement: ModelRequirement;
}

// MinKai estimates for typical local inference (fp16/fp8), not vendor
// specifications. Refine with real benchmarks in a later phase.
export const CATALOG: readonly CatalogModel[] = [
  {
    id: 'sd-1.5',
    name: 'Stable Diffusion 1.5',
    capability: 'text-to-image',
    requirement: { minVramGb: 4, recommendedVramGb: 6, minRamGb: 8, diskGb: 8 },
  },
  {
    id: 'sdxl-1.0',
    name: 'Stable Diffusion XL 1.0',
    capability: 'text-to-image',
    requirement: { minVramGb: 8, recommendedVramGb: 12, minRamGb: 16, diskGb: 12 },
  },
  {
    id: 'flux-1-schnell',
    name: 'FLUX.1 schnell (fp8)',
    capability: 'text-to-image',
    requirement: { minVramGb: 8, recommendedVramGb: 12, minRamGb: 16, diskGb: 16 },
  },
  {
    id: 'flux-1-dev',
    name: 'FLUX.1 dev',
    capability: 'text-to-image',
    requirement: { minVramGb: 12, recommendedVramGb: 24, minRamGb: 32, diskGb: 24 },
  },
  {
    id: 'wan-2.1-t2v-1.3b',
    name: 'Wan 2.1 T2V 1.3B',
    capability: 'text-to-video',
    requirement: { minVramGb: 8, recommendedVramGb: 12, minRamGb: 16, diskGb: 16 },
  },
];