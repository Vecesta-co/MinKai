import { useEffect, useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCcw,
  Star,
  Trash2,
  Workflow,
  X,
} from 'lucide-react';
import type { Job } from '@minkai/shared';
import { Button, buttonVariants, cn } from '@minkai/ui';
import type { GalleryItem } from '@/lib/use-studio-history';
import { trapDialogFocus } from '@/lib/focus-trap';
import { AssetMedia } from './asset-media';

function captionOf(item: GalleryItem): string {
  const prompt = item.job && typeof item.job.input.prompt === 'string' ? item.job.input.prompt : '';
  return prompt || 'Generated image';
}

function LightboxActions({
  item,
  onFavorite,
  onRemove,
  onReuse,
  onOpenInCanvas,
  openCanvasBlocked,
  onClose,
}: {
  item: GalleryItem;
  onFavorite: (id: string, value: boolean) => void;
  onRemove: (id: string) => void;
  onReuse: (job: Job) => void;
  onOpenInCanvas: (job: Job) => void;
  openCanvasBlocked: boolean;
  onClose: () => void;
}) {
  const iconClass = 'text-white hover:bg-white/15 hover:text-white';
  const job = item.job;
  return (
    <div className="flex items-center gap-1">
      <Button
        variant="ghost"
        size="icon"
        className={cn(iconClass, item.asset.favorite && 'text-amber-400')}
        aria-label={item.asset.favorite ? 'Unfavorite' : 'Favorite'}
        aria-pressed={item.asset.favorite}
        onClick={() => onFavorite(item.asset.id, !item.asset.favorite)}
      >
        <Star aria-hidden className={cn(item.asset.favorite && 'fill-current')} />
      </Button>
      <a
        href={`/api/assets/${item.asset.id}/file`}
        download
        aria-label="Download"
        className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), iconClass)}
      >
        <Download aria-hidden />
      </a>
      {job ? (
        <>
          <Button
            variant="ghost"
            size="icon"
            className={iconClass}
            aria-label="Open in Canvas"
            title={openCanvasBlocked ? 'Finish current generation first' : undefined}
            disabled={openCanvasBlocked}
            data-testid={`lightbox-open-in-canvas-${job.id}`}
            onClick={() => {
              onOpenInCanvas(job);
              onClose();
            }}
          >
            <Workflow aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={iconClass}
            aria-label="Reuse settings"
            onClick={() => {
              onReuse(job);
              onClose();
            }}
          >
            <RotateCcw aria-hidden />
          </Button>
        </>
      ) : null}
      <Button
        variant="ghost"
        size="icon"
        className={iconClass}
        aria-label="Delete"
        onClick={() => {
          onRemove(item.asset.id);
          onClose();
        }}
      >
        <Trash2 aria-hidden />
      </Button>
    </div>
  );
}

export function Lightbox({
  items,
  index,
  compare,
  onClose,
  onIndex,
  onFavorite,
  onRemove,
  onReuse,
  onOpenInCanvas,
  openCanvasBlocked,
  modelName,
}: {
  items: GalleryItem[];
  index: number;
  compare: [GalleryItem, GalleryItem] | null;
  onClose: () => void;
  onIndex: (index: number) => void;
  onFavorite: (id: string, value: boolean) => void;
  onRemove: (id: string) => void;
  onReuse: (job: Job) => void;
  onOpenInCanvas: (job: Job) => void;
  openCanvasBlocked: boolean;
  modelName: (id: string) => string;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const current = items[index] ?? null;

  useEffect(() => {
    const active = document.activeElement;
    const returnFocus = active instanceof HTMLElement && active !== document.body ? active : null;
    closeRef.current?.focus();
    return () => {
      if (returnFocus?.isConnected) returnFocus.focus();
    };
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') onClose();
      else if (!compare && event.key === 'ArrowRight')
        onIndex(Math.min(items.length - 1, index + 1));
      else if (!compare && event.key === 'ArrowLeft') onIndex(Math.max(0, index - 1));
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [compare, index, items.length, onClose, onIndex]);

  const shown = compare ?? (current ? [current] : []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={compare ? 'Compare images' : 'Image viewer'}
      onKeyDown={trapDialogFocus}
      className="fixed inset-0 z-50 flex flex-col bg-black/85 backdrop-blur-sm"
    >
      <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3 text-white">
        <span className="text-sm font-medium">
          {compare ? 'Compare' : `${index + 1} / ${items.length}`}
        </span>
        <div className="ml-auto flex items-center gap-1">
          {!compare && current ? (
            <LightboxActions
              item={current}
              onFavorite={onFavorite}
              onRemove={onRemove}
              onReuse={onReuse}
              onOpenInCanvas={onOpenInCanvas}
              openCanvasBlocked={openCanvasBlocked}
              onClose={onClose}
            />
          ) : null}
          <Button
            ref={closeRef}
            variant="ghost"
            size="icon"
            aria-label="Close"
            className="text-white hover:bg-white/15 hover:text-white"
            onClick={onClose}
          >
            <X aria-hidden />
          </Button>
        </div>
      </div>

      <div className="studio-scroll flex flex-1 items-center justify-center gap-4 overflow-auto p-4">
        {shown.map((item) => (
          <figure
            key={item.asset.id}
            className="flex max-h-full min-w-0 flex-col items-center gap-2"
          >
            <AssetMedia
              asset={item.asset}
              alt={captionOf(item)}
              variant="full"
              className="max-h-[72vh] w-auto rounded-lg object-contain shadow-2xl"
            />
            <figcaption className="max-w-md truncate text-center text-xs text-white/70">
              {captionOf(item)}
              {item.job ? ` · ${modelName(item.job.modelId)}` : ''}
            </figcaption>
          </figure>
        ))}
      </div>

      {!compare && items.length > 1 ? (
        <>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Previous image"
            disabled={index === 0}
            onClick={() => onIndex(Math.max(0, index - 1))}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-white hover:bg-white/15 hover:text-white disabled:opacity-30"
          >
            <ChevronLeft aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Next image"
            disabled={index === items.length - 1}
            onClick={() => onIndex(Math.min(items.length - 1, index + 1))}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-white hover:bg-white/15 hover:text-white disabled:opacity-30"
          >
            <ChevronRight aria-hidden />
          </Button>
        </>
      ) : null}
    </div>
  );
}
