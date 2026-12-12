import type { GpuBackend, GpuSource, GpuVendor } from '@minkai/shared';

export interface GpuReading {
  vendor: GpuVendor;
  name: string;
  vramTotalGb: number;
  vramFreeGb: number | null;
  driver: string | null;
  backend: GpuBackend;
  unifiedMemory: boolean;
  source: GpuSource;
}

export type ProbeResult = { ok: true; gpus: GpuReading[] } | { ok: false; reason: string };

export interface Probe {
  readonly id: string;
  run(): Promise<ProbeResult>;
}

export const BYTES_PER_GB = 1024 ** 3;
export const MIB_PER_GB = 1024;

export function bytesToGb(bytes: number): number {
  return bytes / BYTES_PER_GB;
}

export function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

export function asFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function parseJson(stdout: string): unknown {
  try {
    return JSON.parse(stdout);
  } catch {
    return null;
  }
}
