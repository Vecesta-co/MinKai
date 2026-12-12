import { z } from 'zod';

export const gpuVendorSchema = z.enum(['nvidia', 'amd', 'apple', 'intel', 'other']);
export type GpuVendor = z.infer<typeof gpuVendorSchema>;

export const gpuBackendSchema = z.enum(['cuda', 'rocm', 'metal', 'directml', 'vulkan', 'none']);
export type GpuBackend = z.infer<typeof gpuBackendSchema>;

export const gpuSourceSchema = z.enum([
  'nvidia-smi',
  'rocm-smi',
  'system_profiler',
  'systeminformation',
  'override',
]);
export type GpuSource = z.infer<typeof gpuSourceSchema>;

export const gpuSchema = z.object({
  vendor: gpuVendorSchema,
  name: z.string().min(1),
  vramTotalGb: z.number().nonnegative(),
  vramFreeGb: z.number().nonnegative().nullable(),
  driver: z.string().min(1).nullable(),
  backend: gpuBackendSchema,
  unifiedMemory: z.boolean(),
  source: gpuSourceSchema,
});
export type Gpu = z.infer<typeof gpuSchema>;

export const tierSchema = z.enum(['cpu-only', 'entry', 'mid', 'high', 'workstation']);
export type Tier = z.infer<typeof tierSchema>;

export const cpuSchema = z.object({
  model: z.string().min(1),
  vendor: z.string().min(1),
  physicalCores: z.number().int().positive(),
  threads: z.number().int().positive(),
  arch: z.string().min(1),
});
export type Cpu = z.infer<typeof cpuSchema>;

export const hardwareProfileSchema = z.object({
  cpu: cpuSchema,
  memory: z.object({
    totalGb: z.number().positive(),
    freeGb: z.number().nonnegative(),
  }),
  gpus: z.array(gpuSchema),
  disk: z.object({ modelsDirFreeGb: z.number().nonnegative() }),
  os: z.object({
    platform: z.string().min(1),
    release: z.string().min(1),
  }),
  tier: tierSchema,
  warnings: z.array(z.string()),
});
export type HardwareProfile = z.infer<typeof hardwareProfileSchema>;

export const modelRequirementSchema = z.object({
  minVramGb: z.number().nonnegative(),
  recommendedVramGb: z.number().nonnegative(),
  minRamGb: z.number().nonnegative(),
  diskGb: z.number().nonnegative(),
});
export type ModelRequirement = z.infer<typeof modelRequirementSchema>;

export const fitVerdictSchema = z.enum(['runs-well', 'runs-slow', 'wont-fit', 'unknown']);
export type FitVerdict = z.infer<typeof fitVerdictSchema>;

export const fitResultSchema = z.object({
  verdict: fitVerdictSchema,
  reason: z.string().min(1),
  suggestion: z.string().min(1),
});
export type FitResult = z.infer<typeof fitResultSchema>;

export const hardwareOverrideSchema = z.object({
  tier: tierSchema.optional(),
  memoryTotalGb: z.number().positive().optional(),
  primaryVramGb: z.number().nonnegative().optional(),
});
export type HardwareOverride = z.infer<typeof hardwareOverrideSchema>;

export const liveStatsSchema = z.object({
  ramFreeGb: z.number().nonnegative(),
  vramFreeGb: z.number().nonnegative().nullable(),
  at: z.iso.datetime(),
});
export type LiveStats = z.infer<typeof liveStatsSchema>;
