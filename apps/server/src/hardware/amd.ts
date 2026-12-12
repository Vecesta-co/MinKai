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

// Verified against ROCm/rocm_smi_lib python_smi_tools/rocm_smi.py: keys are
// "VRAM Total Memory (B)" / "VRAM Total Used Memory (B)" (bytes), product
// info lives under "Card series" / "Card model".
const QUERY_ARGS = ['--showproductname', '--showmeminfo', 'vram', '--json'];

export function parseRocmJson(stdout: string): GpuReading[] {
  const root = asRecord(parseJson(stdout));
  if (!root) return [];
  const gpus: GpuReading[] = [];
  for (const [card, value] of Object.entries(root)) {
    if (!/^card\d+$/.test(card)) continue;
    const fields = asRecord(value);
    if (!fields) continue;
    const name = asString(fields['Card series']) ?? asString(fields['Card model']);
    const totalBytes = asFiniteNumber(fields['VRAM Total Memory (B)']);
    if (name === null || totalBytes === null || totalBytes <= 0) continue;
    const usedBytes = asFiniteNumber(fields['VRAM Total Used Memory (B)']);
    const freeGb =
      usedBytes !== null && usedBytes >= 0 && usedBytes <= totalBytes
        ? (totalBytes - usedBytes) / BYTES_PER_GB
        : null;
    gpus.push({
      vendor: 'amd',
      name,
      vramTotalGb: totalBytes / BYTES_PER_GB,
      vramFreeGb: freeGb,
      driver: null,
      backend: 'rocm',
      unifiedMemory: false,
      source: 'rocm-smi',
    });
  }
  return gpus;
}

export function createAmdProbe(run: CommandRunner): Probe {
  return {
    id: 'rocm-smi',
    async run(): Promise<ProbeResult> {
      const result = await run('rocm-smi', QUERY_ARGS);
      if (!result.ok) return { ok: false, reason: result.reason };
      const gpus = parseRocmJson(result.stdout);
      if (gpus.length === 0)
        return { ok: false, reason: 'no valid GPU entries in rocm-smi output' };
      return { ok: true, gpus };
    },
  };
}
