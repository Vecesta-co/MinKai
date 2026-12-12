import {
  lazy,
  Suspense,
  type ComponentType,
  type LazyExoticComponent,
  type ReactNode,
} from 'react';
import { Route, Routes } from 'react-router';
import { AppShell } from '@/components/app-shell';
import { StudioPage } from '@/pages/studio';

// Route-based splitting keeps the shell and landing Studio eager while every
// other surface loads on navigation. The Canvas editor pulls in @xyflow/react
// and d3, so keeping it out of the entry chunk is the largest win.
function lazyPage<Name extends string>(
  load: () => Promise<Record<Name, ComponentType>>,
  name: Name,
): LazyExoticComponent<ComponentType> {
  return lazy(async () => ({ default: (await load())[name] }));
}

const CanvasPage = lazyPage(() => import('@/pages/canvas'), 'CanvasPage');
const AppsPage = lazyPage(() => import('@/pages/apps'), 'AppsPage');
const LibraryPage = lazyPage(() => import('@/pages/library'), 'LibraryPage');
const ProvidersPage = lazyPage(() => import('@/pages/providers'), 'ProvidersPage');
const SystemPage = lazyPage(() => import('@/pages/system'), 'SystemPage');
const SettingsPage = lazyPage(() => import('@/pages/settings'), 'SettingsPage');
const DevComponentsPage = lazyPage(() => import('@/pages/dev-components'), 'DevComponentsPage');

// The interactive benchmark is a development tool. Gating the lazy import on
// import.meta.env.DEV lets Vite remove the route and its chunk from production.
const DevCanvasBenchPage = import.meta.env.DEV
  ? lazyPage(() => import('@/pages/dev-canvas-bench'), 'DevCanvasBenchPage')
  : null;

// Theme-token skeleton shown while a route chunk loads. It stays inside the
// shell so navigation keeps its sidebar and header instead of flashing blank.
function RouteFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="route-loading"
      className="flex min-h-60 items-center justify-center gap-3 text-sm text-muted-foreground"
    >
      <span
        aria-hidden
        className="size-4 animate-spin rounded-full border-2 border-muted border-t-primary"
      />
      Loading…
    </div>
  );
}

function route(element: ReactNode) {
  return <Suspense fallback={<RouteFallback />}>{element}</Suspense>;
}

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<StudioPage />} />
        <Route path="canvas" element={route(<CanvasPage />)} />
        <Route path="apps" element={route(<AppsPage />)} />
        <Route path="library" element={route(<LibraryPage />)} />
        <Route path="providers" element={route(<ProvidersPage />)} />
        <Route path="system" element={route(<SystemPage />)} />
        <Route path="settings" element={route(<SettingsPage />)} />
        <Route path="dev/components" element={route(<DevComponentsPage />)} />
        {DevCanvasBenchPage === null ? null : (
          <Route path="dev/canvas-bench" element={route(<DevCanvasBenchPage />)} />
        )}
        <Route path="*" element={<StudioPage />} />
      </Route>
    </Routes>
  );
}
