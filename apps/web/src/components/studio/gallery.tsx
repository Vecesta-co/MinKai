import { useEffect, useMemo, useState } from 'react';
import { Columns2, ImageOff, Images, RefreshCw, Search, Star } from 'lucide-react';
import type { Job } from '@minkai/shared';
import { Badge, Button, EmptyState, Input, Skeleton, cn } from '@minkai/ui';
import type { GalleryItem } from '@/lib/use-studio-history';
import { Select } from './controls';
import { Lightbox } from './lightbox';
import { VirtualGalleryGrid } from './virtual-gallery-grid';

function captionOf(item: GalleryItem): string {
  const prompt = item.job && typeof item.job.input.prompt === 'string' ? item.job.input.prompt : '';
  return prompt || 'Generated image';
}

type Sort = 'newest' | 'oldest';

export function Gallery({
  items,
  loading,
  error,
  onRefresh,
  onFavorite,
  onRemove,
  onReuse,
  onOpenInCanvas,
  openCanvasBlocked = false,
  modelName,
}: {
  items: GalleryItem[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onFavorite: (id: string, value: boolean) => void;
  onRemove: (id: string) => void;
  onReuse: (job: Job) => void;
  onOpenInCanvas: (job: Job) => void;
  openCanvasBlocked?: boolean;
  modelName: (id: string) => string;
}) {
  const [query, setQuery] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sort, setSort] = useState<Sort>('newest');
  const [selected, setSelected] = useState<string[]>([]);
  const [index, setIndex] = useState<number | null>(null);
  const [compare, setCompare] = useState<[GalleryItem, GalleryItem] | null>(null);

  // Drop compare selections whose asset was deleted so Compare never offers a
  // pair that no longer exists.
  useEffect(() => {
    setSelected((prev) => {
      const next = prev.filter((id) => items.some((item) => item.asset.id === id));
      return next.length === prev.length ? prev : next;
    });
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = items.filter((item) => {
      if (favoritesOnly && !item.asset.favorite) return false;
      if (q.length === 0) return true;
      const prompt = captionOf(item).toLowerCase();
      const model = modelName(item.job?.modelId ?? '').toLowerCase();
      return prompt.includes(q) || model.includes(q);
    });
    return sort === 'oldest' ? [...list].reverse() : list;
  }, [items, query, favoritesOnly, sort, modelName]);

  function toggleSelect(id: string): void {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((entry) => entry !== id) : [...prev, id].slice(-2),
    );
  }

  function openCompare(): void {
    const pair = selected
      .map((id) => filtered.find((item) => item.asset.id === id))
      .filter((item): item is GalleryItem => item !== undefined);
    const [a, b] = pair;
    if (a && b) {
      setCompare([a, b]);
      setIndex(filtered.indexOf(a));
    }
  }

  return (
    <section aria-label="Gallery" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Gallery
        </h2>
        <Badge variant="secondary">{items.length}</Badge>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {selected.length === 2 ? (
            <Button size="sm" onClick={openCompare}>
              <Columns2 aria-hidden /> Compare
            </Button>
          ) : null}
          <div className="relative">
            <Search
              aria-hidden
              className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              aria-label="Search gallery"
              value={query}
              placeholder="Search prompts…"
              onChange={(event) => setQuery(event.target.value)}
              className="h-8 w-40 pl-8"
            />
          </div>
          <Button
            size="sm"
            variant={favoritesOnly ? 'default' : 'outline'}
            aria-pressed={favoritesOnly}
            onClick={() => setFavoritesOnly((value) => !value)}
          >
            <Star aria-hidden className={cn(favoritesOnly && 'fill-current')} /> Favorites
          </Button>
          <Select
            aria-label="Sort gallery"
            value={sort}
            onChange={(event) => setSort(event.target.value as Sort)}
            className="h-8 w-auto"
          >
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
          </Select>
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label="Refresh gallery"
            onClick={onRefresh}
          >
            <RefreshCw aria-hidden />
          </Button>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          <span>{error}</span>
          <Button size="sm" variant="outline" onClick={onRefresh}>
            Try again
          </Button>
        </div>
      ) : null}

      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="aspect-square rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Images}
          title="No generations yet"
          description="Your creations land here automatically. Describe something on the left and hit Generate to start your gallery."
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={ImageOff}
          title="No matches"
          description="Nothing fits these filters. Clear the search or favorites filter to see everything."
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setQuery('');
                setFavoritesOnly(false);
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <VirtualGalleryGrid
          items={filtered}
          selected={selected}
          resetKey={`${query}\u0000${favoritesOnly}\u0000${sort}`}
          onOpen={setIndex}
          onToggleSelect={toggleSelect}
          onFavorite={onFavorite}
          onRemove={onRemove}
          onReuse={onReuse}
          onOpenInCanvas={onOpenInCanvas}
          openCanvasBlocked={openCanvasBlocked}
          modelName={modelName}
        />
      )}

      {index !== null ? (
        <Lightbox
          items={filtered}
          index={index}
          compare={compare}
          onClose={() => {
            setIndex(null);
            setCompare(null);
          }}
          onIndex={setIndex}
          onFavorite={onFavorite}
          onRemove={onRemove}
          onReuse={onReuse}
          onOpenInCanvas={onOpenInCanvas}
          openCanvasBlocked={openCanvasBlocked}
          modelName={modelName}
        />
      ) : null}
    </section>
  );
}
