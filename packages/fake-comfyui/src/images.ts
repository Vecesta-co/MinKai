import { PNG } from 'pngjs';

// Deterministic stand-in bytes. The PNG is a real, decodable image (sharp can
// thumbnail it); the WEBM is a placeholder with a valid EBML magic but is NOT
// a decodable video — tests must not try to play it.
export function seedOf(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function fakePng(seed: number, width = 64, height = 64): Buffer {
  const png = new PNG({ width, height });
  for (let i = 0; i < png.data.length; i += 4) {
    const value = (seed + i * 7) % 256;
    png.data[i] = value;
    png.data[i + 1] = (value * 3) % 256;
    png.data[i + 2] = (value * 7) % 256;
    png.data[i + 3] = 255;
  }
  return PNG.sync.write(png);
}

const EBML_MAGIC = Buffer.from([
  0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x1f,
]);

export function fakeWebm(seed: number): Buffer {
  const body = Buffer.alloc(256);
  for (let i = 0; i < body.length; i += 1) body[i] = (seed + i * 13) % 256;
  return Buffer.concat([EBML_MAGIC, body]);
}
