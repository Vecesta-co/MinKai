import sharp from 'sharp';

export const THUMBNAIL_SIZE = 256;

export async function makeThumbnail(data: Uint8Array): Promise<Buffer> {
  return sharp(Buffer.from(data))
    .resize(THUMBNAIL_SIZE, THUMBNAIL_SIZE, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
}
