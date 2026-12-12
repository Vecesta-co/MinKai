import type { FitResult, Gpu, HardwareProfile, ModelRequirement } from '@minkai/shared';

function gb(value: number): string {
  return `${Number.isInteger(value) ? value : value.toFixed(1)} GB`;
}

export function bestGpu(profile: HardwareProfile): Gpu | null {
  let best: Gpu | null = null;
  for (const gpu of profile.gpus) {
    if (gpu.vramTotalGb > 0 && (best === null || gpu.vramTotalGb > best.vramTotalGb)) best = gpu;
  }
  return best;
}

const HOSTED = 'Use a smaller variant or a hosted provider.';

// Verdict order: hard gates (RAM, disk) first, then GPU presence, then VRAM
// headroom. "unknown" is reserved for detected GPUs with unreadable VRAM.
export function evaluateFit(requirement: ModelRequirement, profile: HardwareProfile): FitResult {
  if (profile.memory.totalGb < requirement.minRamGb) {
    return {
      verdict: 'wont-fit',
      reason: `Needs ${gb(requirement.minRamGb)} of system RAM; this machine has ${gb(profile.memory.totalGb)}.`,
      suggestion: HOSTED,
    };
  }
  if (profile.disk.modelsDirFreeGb < requirement.diskGb) {
    return {
      verdict: 'wont-fit',
      reason: `Needs ${gb(requirement.diskGb)} of free disk space; the models directory has ${gb(profile.disk.modelsDirFreeGb)}.`,
      suggestion: 'Free up disk space before downloading this model.',
    };
  }

  const gpu = bestGpu(profile);
  if (gpu === null) {
    if (profile.gpus.length > 0) {
      return {
        verdict: 'unknown',
        reason: 'A GPU was detected but its VRAM could not be determined.',
        suggestion: 'Refresh hardware detection, or set a manual override on the System page.',
      };
    }
    if (requirement.minVramGb === 0) {
      return {
        verdict: 'runs-slow',
        reason: 'No GPU detected; this model can run on the CPU but will be slow.',
        suggestion: 'Use a hosted provider for interactive speeds.',
      };
    }
    return {
      verdict: 'wont-fit',
      reason: `Needs a GPU with at least ${gb(requirement.minVramGb)} of VRAM; no GPU was detected.`,
      suggestion: HOSTED,
    };
  }

  const unifiedNote = gpu.unifiedMemory ? ' Memory is unified and shared with the system.' : '';
  if (gpu.vramTotalGb < requirement.minVramGb) {
    return {
      verdict: 'wont-fit',
      reason: `Needs at least ${gb(requirement.minVramGb)} of VRAM; the best GPU (${gpu.name}) has ${gb(gpu.vramTotalGb)}.${unifiedNote}`,
      suggestion: HOSTED,
    };
  }
  if (gpu.vramTotalGb >= requirement.recommendedVramGb) {
    return {
      verdict: 'runs-well',
      reason: `${gpu.name} has ${gb(gpu.vramTotalGb)}, meeting the recommended ${gb(requirement.recommendedVramGb)}.${unifiedNote}`,
      suggestion: 'Ready to run locally.',
    };
  }
  return {
    verdict: 'runs-slow',
    reason: `${gpu.name} has ${gb(gpu.vramTotalGb)}: above the ${gb(requirement.minVramGb)} minimum but below the recommended ${gb(requirement.recommendedVramGb)}; expect offloading and slower generations.${unifiedNote}`,
    suggestion: HOSTED,
  };
}
