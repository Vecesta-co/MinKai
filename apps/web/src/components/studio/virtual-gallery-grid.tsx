import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { observeElementRect, useVirtualizer } from '@tanstack/react-virtual';
import { Check, Download, RotateCcw, Star, Trash2, Workflow } from 'lucide-react';
import type { Job } from '@minkai/shared';
import { Button, cn } from '@minkai/ui';
import type { GalleryItem } from '@/lib/use-studio-history';
import { AssetMedia } from './asset-media';

const GAP = 12;
const CAPTION_HEIGHT = 50;

function captionOf(item: GalleryItem): string {
  const prompt = item.job && typeof item.job.input.prompt === 'string' ? item.job.input.prompt : '';
  return prompt || 'Generated image';
}

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function columnsForViewport(width: number): number {
  return width >= 1280 ? 4 : width >= 640 ? 3 : 2;
}

export function VirtualGalleryGrid({
  items,
  selected,
  resetKey,
  onOpen,
  onToggleSelect,
  onFavorite,
  onRemove,
  onReuse,
  onOpenInCanvas,
  openCanvasBlocked,
  modelName,
}: {
  items: GalleryItem[];
  selected: string[];
  resetKey: string;
  onOpen: (index: number) => void;
  onToggleSelect: (id: string) => void;
  onFavorite: (id: string, value: boolean) => void;
  onRemove: (id: string) => void;
  onReuse: (job: Job) => void;
  onOpenInCanvas: (job: Job) => void;
  openCanvasBlocked: boolean;
  modelName: (id: string) => string;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  const [width, setWidth] = useState(() => window.innerWidth);
  const columns = columnsForViewport(viewportWidth);
  const cardWidth = Math.max(80, (width - GAP * (columns - 1)) / columns);
  const getItemKey = useCallback((index: number) => items[index]?.asset.id ?? index, [items]);

  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const measure = (): void => setWidth(element.clientWidth || window.innerWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const measure = (): void => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const virtualizer = useVirtualizer({
    count: items.length,
    lanes: columns,
    gap: GAP,
    overscan: 2,
    getScrollElement: () => scrollRef.current,
    getItemKey,
    // jsdom and hidden containers report zero layout; keep a usable viewport estimate.
    observeElementRect: (instance, callback) =>
      observeElementRect(instance, (rect) =>
        callback(
          rect.width === 0 && rect.height === 0 ? { width: window.innerWidth, height: 600 } : rect,
        ),
      ),
    estimateSize: () => cardWidth + CAPTION_HEIGHT,
    measureElement: (element) =>
      element.getBoundingClientRect().height || cardWidth + CAPTION_HEIGHT,
    initialRect: { width, height: 600 },
  });

  useEffect(() => {
    virtualizer.scrollToOffset(0);
  }, [resetKey, virtualizer]);

  const iconButton =
    'size-7 rounded-md bg-black/55 text-white backdrop-blur hover:bg-black/75 hover:text-white';

  return (
    <div
      ref={scrollRef}
      role="region"
      aria-label="Gallery images"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === 'Home') {
          event.preventDefault();
          virtualizer.scrollToIndex(0);
        } else if (event.key === 'End') {
          event.preventDefault();
          virtualizer.scrollToIndex(items.length - 1);
        }
      }}
      className="studio-scroll h-[min(65vh,640px)] overflow-auto rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map((virtualItem) => {
          const item = items[virtualItem.index];
          if (!item) return null;
          const isSelected = selected.includes(item.asset.id);
          const caption = captionOf(item);
          const job = item.job;
          return (
            <figure
              key={virtualItem.key}
              ref={virtualizer.measureElement}
              data-index={virtualItem.index}
              data-asset-id={item.asset.id}
              className={cn(
                'group absolute left-0 top-0 overflow-hidden rounded-xl border bg-card shadow-sm transition-shadow hover:shadow-md',
                isSelected && 'ring-2 ring-primary',
              )}
              style={{
                width: cardWidth,
                transform: `translate3d(${virtualItem.lane * (cardWidth + GAP)}px, ${virtualItem.start}px, 0)`,
              }}
            >
              <div className="relative aspect-square">
                <button
                  type="button"
                  onClick={() => onOpen(virtualItem.index)}
                  aria-label={`Open ${caption}`}
                  className="absolute inset-0 block"
                >
                  <AssetMedia
                    asset={item.asset}
                    alt={caption}
                    variant="thumb"
                    className="size-full transition-transform duration-300 group-hover:scale-[1.04]"
                  />
                </button>
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn(
                    iconButton,
                    'absolute left-2 top-2',
                    item.asset.favorite && 'text-amber-400',
                  )}
                  aria-label={item.asset.favorite ? 'Unfavorite' : 'Favorite'}
                  aria-pressed={item.asset.favorite}
                  onClick={() => onFavorite(item.asset.id, !item.asset.favorite)}
                >
                  <Star aria-hidden className={cn(item.asset.favorite && 'fill-current')} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn(
                    iconButton,
                    'absolute right-2 top-2',
                    isSelected && 'bg-primary text-primary-foreground hover:bg-primary',
                  )}
                  aria-label={isSelected ? 'Deselect for compare' : 'Select for compare'}
                  aria-pressed={isSelected}
                  onClick={() => onToggleSelect(item.asset.id)}
                >
                  <Check aria-hidden />
                </Button>
                <div className="absolute bottom-2 right-2 flex gap-1 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
                  <a
                    href={`/api/assets/${item.asset.id}/file`}
                    download
                    aria-label="Download"
                    className={cn(iconButton, 'inline-flex items-center justify-center')}
                  >
                    <Download aria-hidden className="size-4" />
                  </a>
                  {job ? (
                    <>
                      <Button
                        variant="ghost"
                        size="icon"
                        className={iconButton}
                        aria-label="Open in Canvas"
                        title={openCanvasBlocked ? 'Finish current generation first' : undefined}
                        disabled={openCanvasBlocked}
                        data-testid={`gallery-open-in-canvas-${job.id}`}
                        onClick={() => onOpenInCanvas(job)}
                      >
                        <Workflow aria-hidden />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className={iconButton}
                        aria-label="Reuse settings"
                        onClick={() => onReuse(job)}
                      >
                        <RotateCcw aria-hidden />
                      </Button>
                    </>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="icon"
                    className={iconButton}
                    aria-label="Delete"
                    onClick={() => onRemove(item.asset.id)}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </div>
              </div>
              <figcaption className="flex flex-col gap-0.5 p-2">
                <p className="truncate text-xs font-medium">{caption}</p>
                <p className="truncate text-[10px] text-muted-foreground">
                  {item.job ? modelName(item.job.modelId) : 'Unknown model'} ·{' '}
                  {shortDate(item.asset.createdAt)}
                </p>
              </figcaption>
            </figure>
          );
        })}
      </div>
    </div>
  );
}
