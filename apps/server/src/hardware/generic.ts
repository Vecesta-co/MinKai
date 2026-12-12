import path from 'node:path';
import type { Cpu, GpuBackend, GpuVendor } from '@minkai/shared';
import { bytesToGb, type GpuReading } from './probe.js';

// Structural subset of the systeminformation API we use (verified against the
// package README). Declared here so tests can inject fakes without the lib.
export interface SiController {
  vendor: string;
  model: string;
  vram: number | null;
  vramDynamic: boolean;
}

export interface SiApi {
  cpu(): Promise<{ manufacturer: string; brand: string; cores: number; physicalCores: number }>;
  mem(): Promise<{ total: number; free: number }>;
  graphics(): Promise<{ controllers: SiController[] }>;
  osInfo(): Promise<{ platform: string; release: string; arch: string }>;
  fsSize(): Promise<{ mount: string; available: number }[]>;
}

export interface BaseSpecs {
  cpu: Cpu;
  memory: { totalGb: number; freeGb: number };
  os: { platform: string; release: string };
  gpus: GpuReading[];
}

export type BaseResult = { ok: true; specs: BaseSpecs } | { ok: false; reason: string };

export function mapVendor(vendor: string, model: string): GpuVendor {
  const text = `${vendor} ${model}`.toLowerCase();
  if (text.includes('nvidia')) return 'nvidia';
  if (text.includes('apple')) return 'apple';
  // Intel before AMD: "Corporation" contains the substring "ati".
  if (text.includes('intel')) return 'intel';
  if (text.includes('amd') || text.includes('radeon') || /\bati\b/.test(text)) return 'amd';
  return 'other';
}

function mapBackend(vendor: GpuVendor, platform: string): GpuBackend {
  switch (vendor) {
    case 'nvidia':
      return 'cuda';
    case 'amd':
      return platform === 'linux' ? 'rocm' : 'directml';
    case 'apple':
      return 'metal';
    case 'intel':
      return platform === 'win32' ? 'directml' : 'vulkan';
    default:
      return 'none';
  }
}

export function controllerToGpu(controller: SiController, platform: string): GpuReading {
  const vendor = mapVendor(controller.vendor, controller.model);
  const vramMb = controller.vram;
  return {
    vendor,
    name: controller.model || controller.vendor || 'Unknown GPU',
    // systeminformation reports vram in MB; null means it could not read it.
    vramTotalGb: vramMb !== null && vramMb > 0 ? vramMb / 1024 : 0,
    vramFreeGb: null,
    driver: null,
    backend: mapBackend(vendor, platform),
    unifiedMemory: controller.vramDynamic,
    source: 'systeminformation',
  };
}

export async function readBaseSpecs(si: SiApi): Promise<BaseResult> {
  try {
    const [cpu, mem, graphics, osInfo] = await Promise.all([
      si.cpu(),
      si.mem(),
      si.graphics(),
      si.osInfo(),
    ]);
    if (!(mem.total > 0)) return { ok: false, reason: 'systeminformation reported no memory' };
    const platform = osInfo.platform || process.platform;
    return {
      ok: true,
      specs: {
        cpu: {
          model: cpu.brand || 'Unknown CPU',
          vendor: cpu.manufacturer || 'Unknown',
          physicalCores: Math.max(1, Math.round(cpu.physicalCores)),
          threads: Math.max(1, Math.round(cpu.cores)),
          arch: osInfo.arch || process.arch,
        },
        memory: { totalGb: bytesToGb(mem.total), freeGb: bytesToGb(Math.max(0, mem.free)) },
        os: { platform, release: osInfo.release || 'unknown' },
        gpus: graphics.controllers.map((controller) => controllerToGpu(controller, platform)),
      },
    };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : 'systeminformation failed',
    };
  }
}

// Longest-mount-prefix match so a models dir on a secondary volume reports
// that volume's free space, not the root filesystem's.
export async function readDiskFreeGb(
  si: SiApi,
  modelsDir: string,
  platform: string,
): Promise<number | null> {
  try {
    const entries = await si.fsSize();
    const fold =
      platform === 'win32' ? (value: string) => value.toLowerCase() : (value: string) => value;
    // Resolve and normalize per the probed platform, not the host: a Windows
    // host must not prepend a drive letter to POSIX mount paths.
    const resolve = platform === 'win32' ? path.win32.resolve : path.posix.resolve;
    const normalize = (value: string) => value.replace(/\\/g, '/');
    const target = fold(normalize(resolve(modelsDir)));
    let best: { mount: string; available: number } | null = null;
    for (const entry of entries) {
      const mount = fold(normalize(entry.mount));
      const prefix = mount.endsWith('/') ? mount : `${mount}/`;
      const matches = target === mount || target.startsWith(prefix);
      if (matches && (best === null || entry.mount.length > best.mount.length)) best = entry;
    }
    return best !== null ? bytesToGb(Math.max(0, best.available)) : null;
  } catch {
    return null;
  }
}
