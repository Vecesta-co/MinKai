import {
  BYTES_PER_GB,
  asFiniteNumber,
  asRecord,
  asString,
  parseJson,
  type GpuReading,
  type Probe,
  type ProbeResult,
} from './probe.js';
import type { CommandRunner } from './runner.js';

// Apple Silicon has no dedicated VRAM: the GPU shares system memory, so we
// report total RAM (sysctl hw.memsize, bytes) as an estimated VRAM ceiling.
// system_profiler keys verified against real SPDisplaysDataType output:
// "sppci_model" (Intel Macs) / "spdisplays_chipset_model" (Apple Silicon).
export function parseAppleDisplays(stdout: string, totalRamGb: number): GpuReading[] {
  const root = asRecord(parseJson(stdout));
  const displays = root?.['SPDisplaysDataType'];
  if (!Array.isArray(displays)) return [];
  const gpus: GpuReading[] = [];
  for (const entry of displays) {
    const fields = asRecord(entry);
    if (!fields) continue;
    const name =
      asString(fields['sppci_model']) ??
      asString(fields['spdisplays_chipset_model']) ??
      asString(fields['_name']);
    if (name === null || !/^apple/i.test(name)) continue;
    gpus.push({
      vendor: 'apple',
      name,
      vramTotalGb: totalRamGb,
      vramFreeGb: null,
      driver: null,
      backend: 'metal',
      unifiedMemory: true,
      source: 'system_profiler',
    });
  }
  return gpus;
}

export function createAppleProbe(run: CommandRunner): Probe {
  return {
    id: 'system_profiler',
    async run(): Promise<ProbeResult> {
      const mem = await run('sysctl', ['-n', 'hw.memsize']);
      if (!mem.ok) return { ok: false, reason: `sysctl: ${mem.reason}` };
      const bytes = asFiniteNumber(mem.stdout.trim());
      if (bytes === null || bytes <= 0) {
        return { ok: false, reason: 'sysctl returned an invalid hw.memsize' };
      }
      const displays = await run('system_profiler', ['SPDisplaysDataType', '-json']);
      if (!displays.ok) return { ok: false, reason: `system_profiler: ${displays.reason}` };
      return { ok: true, gpus: parseAppleDisplays(displays.stdout, bytes / BYTES_PER_GB) };
    },
  };
}
