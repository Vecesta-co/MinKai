import os from 'node:os';
import { bytesToGb } from './probe.js';
import type { BaseSpecs } from './generic.js';

// Last-resort base specs from node:os when systeminformation fails. These
// calls cannot throw, so the profiler always has something to report.
export function nodeFallbackSpecs(): BaseSpecs {
  const cpus = os.cpus();
  const logical = Math.max(1, cpus.length);
  return {
    cpu: {
      model: cpus[0]?.model.trim() || 'Unknown CPU',
      vendor: 'Unknown',
      physicalCores: logical,
      threads: logical,
      arch: os.arch(),
    },
    memory: {
      totalGb: Math.max(0.01, bytesToGb(os.totalmem())),
      freeGb: bytesToGb(os.freemem()),
    },
    os: { platform: os.platform(), release: os.release() },
    gpus: [],
  };
}
