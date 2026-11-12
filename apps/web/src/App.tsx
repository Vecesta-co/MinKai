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
        <Route path="*" element={<StudioPage />} />
      </Route>
    </Routes>
  );
}