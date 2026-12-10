import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router';
import { AppShell } from '@/components/app-shell';
import { AppsPage } from '@/pages/apps';
import { CanvasPage } from '@/pages/canvas';
import { DevComponentsPage } from '@/pages/dev-components';
import { LibraryPage } from '@/pages/library';
import { ProvidersPage } from '@/pages/providers';
import { SettingsPage } from '@/pages/settings';
import { StudioPage } from '@/pages/studio';
import { SystemPage } from '@/pages/system';

// The interactive benchmark is a development tool. Gating the lazy import on
// import.meta.env.DEV lets Vite remove the route and its chunk from production.
const DevCanvasBenchPage = import.meta.env.DEV
  ? lazy(async () => {
      const module = await import('@/pages/dev-canvas-bench');
      return { default: module.DevCanvasBenchPage };
    })
  : null;

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<StudioPage />} />
        <Route path="canvas" element={<CanvasPage />} />
        <Route path="apps" element={<AppsPage />} />
        <Route path="library" element={<LibraryPage />} />
        <Route path="providers" element={<ProvidersPage />} />
        <Route path="system" element={<SystemPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="dev/components" element={<DevComponentsPage />} />
        {DevCanvasBenchPage === null ? null : (
          <Route
            path="dev/canvas-bench"
            element={
              <Suspense fallback={null}>
                <DevCanvasBenchPage />
              </Suspense>
            }
          />
        )}
        <Route path="*" element={<StudioPage />} />
      </Route>
    </Routes>
  );
}