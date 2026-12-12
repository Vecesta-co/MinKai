import type { GpuVendor } from '@minkai/shared';
import type { GpuReading } from './probe.js';

export interface VendorGpus {
  vendor: GpuVendor;
  gpus: GpuReading[];
}

// A successful vendor probe replaces every generic reading for that vendor
// (the vendor tool is authoritative), while other vendors — e.g. an Intel
// iGPU alongside an NVIDIA dGPU — are kept. Multi-GPU lists stay intact.
export function mergeGpus(generic: GpuReading[], vendorResults: VendorGpus[]): GpuReading[] {
  const covered = new Set(vendorResults.map((result) => result.vendor));
  const merged = [
    ...generic.filter((gpu) => !covered.has(gpu.vendor)),
    ...vendorResults.flatMap((result) => result.gpus),
  ];
  return merged.sort((a, b) => b.vramTotalGb - a.vramTotalGb);
}
