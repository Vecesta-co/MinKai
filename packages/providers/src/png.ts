import { PNG } from 'pngjs';

export function fnv1a(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function fnv1aBytes(data: Uint8Array): number {
  let hash = 2166136261;
  for (const byte of data) {
    hash ^= byte;
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export interface SynthesizeOptions {
  width: number;
  height: number;
  seed: number;
  prompt: string;
  salt?: string;
}

// Pure pixel math: identical inputs always produce identical PNG bytes, which
// keeps tests and Demo mode reproducible without any network or GPU.
export function synthesizePng(options: SynthesizeOptions): Uint8Array {
  const { width, height, seed, prompt, salt } = options;
  const hash = fnv1a(`${prompt}|${seed}|${salt ?? ''}`);
  const top = { r: (hash >>> 16) & 0xff, g: (hash >>> 8) & 0xff, b: hash & 0xff };
  const bottom = { r: hash & 0xff, g: (hash >>> 16) & 0xff, b: (hash >>> 8) & 0xff };
  const cx = width * (0.25 + ((hash >>> 4) & 0xff) / 510);
  const cy = height * (0.25 + ((hash >>> 12) & 0xff) / 510);
  const radius = Math.min(width, height) * (0.15 + ((hash >>> 20) & 0xff) / 1020);
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y += 1) {
    const t = height === 1 ? 0 : y / (height - 1);
    for (let x = 0; x < width; x += 1) {
      let r = top.r + (bottom.r - top.r) * t;
      let g = top.g + (bottom.g - top.g) * t;
      let b = top.b + (bottom.b - top.b) * t;
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= radius * radius) {
        r = 255 - r;
        g = 255 - g;
        b = 255 - b;
      }
      const idx = (y * width + x) * 4;
      png.data[idx] = Math.round(r);
      png.data[idx + 1] = Math.round(g);
      png.data[idx + 2] = Math.round(b);
      png.data[idx + 3] = 255;
    }
  }
  return new Uint8Array(PNG.sync.write(png));
}
