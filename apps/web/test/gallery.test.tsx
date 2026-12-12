// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Asset, Job } from '@minkai/shared';
import type { GalleryItem } from '../src/lib/use-studio-history';
import { Gallery } from '../src/components/studio/gallery';
import { stubDomApis } from './dom-setup';

stubDomApis();

const NEWER = '2026-11-13T08:30:00.000Z';
const OLDER = '2026-11-12T08:30:00.000Z';

function asset(id: string, favorite: boolean, createdAt: string): Asset {
  return {
    id,
    projectId: null,
    jobId: `job-${id}`,
    kind: 'image',
    mimeType: 'image/png',
    path: `assets/ab/${id}.png`,
    bytes: 100,
    width: 512,
    height: 512,
    durationMs: null,
    favorite,
    createdAt,
  };
}

function job(id: string, modelId: string, prompt: string): Job {
  return {
    id: `job-${id}`,
    projectId: null,
    providerId: 'mock-local',
    modelId,
    capability: 'text-to-image',
    status: 'succeeded',
    progress: 1,
    attempts: 1,
    input: { prompt },
    error: null,
    errorCode: null,
    cost: null,
    createdAt: NEWER,
    updatedAt: NEWER,
  };
}

const ITEM_A: GalleryItem = {
  asset: asset('a1', false, NEWER),
  job: job('a1', 'flux', 'koi pond at dusk'),
};
const ITEM_B: GalleryItem = {
  asset: asset('a2', true, OLDER),
  job: job('a2', 'sdxl', 'mountain lake'),
};

function modelName(id: string): string {
  return id === 'flux' ? 'Flux Dev' : id === 'sdxl' ? 'SDXL' : 'Unknown model';
}

type GalleryProps = Parameters<typeof Gallery>[0];

function setup(overrides: Partial<GalleryProps> = {}) {
  const props: GalleryProps = {
    items: [ITEM_A, ITEM_B],
    loading: false,
    error: null,
    onRefresh: vi.fn(),
    onFavorite: vi.fn(),
    onRemove: vi.fn(),
    onReuse: vi.fn(),
    onOpenInCanvas: vi.fn(),
    openCanvasBlocked: false,
    modelName,
    ...overrides,
  };
  const utils = render(<Gallery {...props} />);
  return {
    props,
    rerenderWith: (items: GalleryItem[]) => utils.rerender(<Gallery {...props} items={items} />),
  };
}

function openButtons(): HTMLElement[] {
  return screen.getAllByRole('button', { name: /^Open / });
}

afterEach(cleanup);

describe('Gallery', () => {
  it('renders captions, model names and the total count', () => {
    setup();
    expect(screen.getByText('koi pond at dusk')).toBeDefined();
    expect(screen.getByText('mountain lake')).toBeDefined();
    expect(screen.getByText(/Flux Dev/)).toBeDefined();
    expect(screen.getByText(/SDXL/)).toBeDefined();
    expect(screen.getByText('2')).toBeDefined();
  });

  it('mounts only a bounded window for 5,000 assets', () => {
    const items = Array.from({ length: 5_000 }, (_, index) => {
      const id = `bulk-${index}`;
      return { asset: asset(id, false, NEWER), job: job(id, 'flux', `image ${index}`) };
    });
    setup({ items });
    const region = screen.getByRole('region', { name: 'Gallery images' });
    expect(region.querySelectorAll('figure').length).toBeGreaterThan(0);
    expect(region.querySelectorAll('figure').length).toBeLessThan(80);
    expect(region.querySelector('[data-asset-id="bulk-4999"]')).toBeNull();
    expect(screen.getByText('5000')).toBeDefined();
  });

  it('filters by prompt text', () => {
    setup();
    fireEvent.change(screen.getByLabelText('Search gallery'), { target: { value: 'koi' } });
    expect(screen.getByText('koi pond at dusk')).toBeDefined();
    expect(screen.queryByText('mountain lake')).toBeNull();
  });

  it('filters by model name', () => {
    setup();
    fireEvent.change(screen.getByLabelText('Search gallery'), { target: { value: 'sdxl' } });
    expect(screen.getByText('mountain lake')).toBeDefined();
    expect(screen.queryByText('koi pond at dusk')).toBeNull();
  });

  it('toggles the favorites-only filter', () => {
    setup();
    const toggle = screen.getByRole('button', { name: 'Favorites' });
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('mountain lake')).toBeDefined();
    expect(screen.queryByText('koi pond at dusk')).toBeNull();
    fireEvent.click(toggle);
    expect(screen.getByText('koi pond at dusk')).toBeDefined();
  });

  it('sorts oldest first when asked', () => {
    setup();
    expect(openButtons()[0]?.getAttribute('aria-label')).toBe('Open koi pond at dusk');
    fireEvent.change(screen.getByLabelText('Sort gallery'), { target: { value: 'oldest' } });
    expect(openButtons()[0]?.getAttribute('aria-label')).toBe('Open mountain lake');
  });

  it('compares two selected images side by side', () => {
    setup();
    const selects = screen.getAllByRole('button', { name: 'Select for compare' });
    fireEvent.click(selects[0]!);
    fireEvent.click(selects[1]!);
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }));
    const dialog = screen.getByRole('dialog', { name: 'Compare images' });
    expect(dialog.querySelectorAll('img').length).toBe(2);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('drops a compare selection whose asset disappears', () => {
    const { rerenderWith } = setup();
    const selects = screen.getAllByRole('button', { name: 'Select for compare' });
    fireEvent.click(selects[0]!);
    fireEvent.click(selects[1]!);
    expect(screen.getByRole('button', { name: 'Compare' })).toBeDefined();
    rerenderWith([ITEM_A]);
    expect(screen.queryByRole('button', { name: 'Compare' })).toBeNull();
  });

  it('dispatches favorite, delete and reuse callbacks for a row', () => {
    const { props } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Favorite' }));
    expect(props.onFavorite).toHaveBeenCalledWith('a1', true);
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0]!);
    expect(props.onRemove).toHaveBeenCalledWith('a1');
    fireEvent.click(screen.getAllByRole('button', { name: 'Reuse settings' })[0]!);
    expect(props.onReuse).toHaveBeenCalledWith(ITEM_A.job);
  });

  it('dispatches Open in Canvas with the row job', () => {
    const { props } = setup();
    const [open] = screen.getAllByRole('button', { name: 'Open in Canvas' });
    fireEvent.click(open!);
    expect(props.onOpenInCanvas).toHaveBeenCalledWith(ITEM_A.job);
  });

  it('disables Open in Canvas while a generation is running', () => {
    setup({ openCanvasBlocked: true });
    const buttons = screen.getAllByRole('button', { name: 'Open in Canvas' });
    expect(buttons.length).toBeGreaterThan(0);
    expect(buttons.every((button) => button.hasAttribute('disabled'))).toBe(true);
  });

  it('opens the lightbox, navigates with arrows and closes on Escape', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Open koi pond at dusk' }));
    expect(screen.getByRole('dialog', { name: 'Image viewer' })).toBeDefined();
    expect(screen.getByText('1 / 2')).toBeDefined();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByText('2 / 2')).toBeDefined();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows the empty state when there are no generations', () => {
    setup({ items: [] });
    expect(screen.getByText('No generations yet')).toBeDefined();
  });

  it('shows a no-matches state and clears filters back to everything', () => {
    setup();
    fireEvent.change(screen.getByLabelText('Search gallery'), { target: { value: 'zzz' } });
    expect(screen.getByText('No matches')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.queryByText('No matches')).toBeNull();
    expect(screen.getByText('koi pond at dusk')).toBeDefined();
    expect(screen.getByText('mountain lake')).toBeDefined();
  });

  it('surfaces a load error and refreshes on demand', () => {
    const { props } = setup({ error: 'Could not load history' });
    expect(screen.getByRole('alert').textContent).toContain('Could not load history');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    fireEvent.click(screen.getByRole('button', { name: 'Refresh gallery' }));
    expect(props.onRefresh).toHaveBeenCalledTimes(2);
  });

  it('renders skeletons instead of rows while loading', () => {
    setup({ loading: true });
    expect(screen.queryByRole('button', { name: /^Open / })).toBeNull();
  });
});
