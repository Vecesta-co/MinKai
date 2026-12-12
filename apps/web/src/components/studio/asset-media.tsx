import type { Asset } from '@minkai/shared';
import { cn } from '@minkai/ui';

// Images have a generated WebP thumbnail; video/audio do not, so they always
// stream the original file. The lightbox uses the full-resolution source.
export function AssetMedia({
  asset,
  alt,
  variant = 'thumb',
  className,
}: {
  asset: Asset;
  alt: string;
  variant?: 'thumb' | 'full';
  className?: string;
}) {
  const file = `/api/assets/${asset.id}/file`;
  if (asset.kind === 'video') {
    return (
      <video
        src={file}
        className={cn('bg-black object-contain', className)}
        controls={variant === 'full'}
        muted={variant !== 'full'}
        playsInline
        preload="metadata"
      />
    );
  }
  if (asset.kind === 'audio') {
    return (
      <audio src={file} className={className} controls={variant === 'full'} preload="metadata" />
    );
  }
  const src = variant === 'full' ? file : `/api/assets/${asset.id}/thumbnail`;
  return (
    <img
      src={src}
      alt={alt}
      width={asset.width ?? undefined}
      height={asset.height ?? undefined}
      loading="lazy"
      className={cn('object-cover', className)}
    />
  );
}
