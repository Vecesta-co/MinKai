import { Menu, PanelLeft, PanelLeftClose, Search, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { AccentPicker, Button, Kbd, ModeToggle, Toaster, cn, useTheme } from '@minkai/ui';
import { pageTitle } from '@/lib/navigation';
import { trapDialogFocus } from '@/lib/focus-trap';
import { isOnboarded, markOnboarded, REPLAY_ONBOARDING_EVENT } from '@/lib/onboarding';
import { CommandMenu } from './command-menu';
import { HardwareChip } from './hardware-chip';
import { WelcomeWizard } from './onboarding/welcome-wizard';
import { SidebarNav } from './sidebar-nav';

const SIDEBAR_KEY = 'minkai.sidebar';

function readCollapsed(): boolean {
  return localStorage.getItem(SIDEBAR_KEY) === 'collapsed';
}

export function AppShell() {
  const { mode } = useTheme();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [showWelcome, setShowWelcome] = useState(() => !isOnboarded());
  const drawerCloseRef = useRef<HTMLButtonElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const paletteReturnFocusRef = useRef<HTMLElement | null>(null);
  const paletteWasOpenRef = useRef(false);

  const changePalette = useCallback((open: boolean) => {
    if (open) {
      paletteReturnFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    setPaletteOpen(open);
  }, []);

  useEffect(() => {
    if (paletteWasOpenRef.current && !paletteOpen) {
      const target = paletteReturnFocusRef.current;
      paletteReturnFocusRef.current = null;
      if (target?.isConnected) target.focus();
    }
    paletteWasOpenRef.current = paletteOpen;
  }, [paletteOpen]);

  useEffect(() => {
    localStorage.setItem(SIDEBAR_KEY, collapsed ? 'collapsed' : 'expanded');
  }, [collapsed]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (drawerOpen) {
      drawerCloseRef.current?.focus();
    }
  }, [drawerOpen]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        changePalette(!paletteOpen);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paletteOpen, changePalette]);

  const closeDrawer = useCallback((): void => {
    setDrawerOpen(false);
    menuButtonRef.current?.focus();
  }, []);

  const finishWelcome = useCallback((): void => {
    markOnboarded();
    setShowWelcome(false);
  }, []);

  useEffect(() => {
    const onReplay = (): void => setShowWelcome(true);
    window.addEventListener(REPLAY_ONBOARDING_EVENT, onReplay);
    return () => window.removeEventListener(REPLAY_ONBOARDING_EVENT, onReplay);
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') closeDrawer();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, closeDrawer]);

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        Skip to content
      </a>

      <aside
        aria-label="Primary"
        className={cn(
          'sticky top-0 hidden h-screen shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex',
          collapsed ? 'w-14' : 'w-60',
        )}
      >
        <div
          className={cn(
            'flex h-14 shrink-0 items-center gap-2 border-b border-sidebar-border px-3',
            collapsed && 'justify-center px-0',
          )}
        >
          <span
            aria-hidden
            className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary text-sm font-bold text-primary-foreground"
          >
            M
          </span>
          {!collapsed && <span className="text-sm font-semibold tracking-tight">MinKai</span>}
        </div>
        <SidebarNav collapsed={collapsed} />
        <div className="border-t border-sidebar-border p-2">
          <Button
            variant="ghost"
            size="icon"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setCollapsed((value) => !value)}
          >
            {collapsed ? <PanelLeft aria-hidden /> : <PanelLeftClose aria-hidden />}
          </Button>
        </div>
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div aria-hidden className="absolute inset-0 bg-black/50" onClick={closeDrawer} />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            onKeyDown={trapDialogFocus}
            className="absolute inset-y-0 left-0 flex w-64 flex-col border-r border-sidebar-border bg-sidebar shadow-xl"
          >
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-sidebar-border px-3">
              <span className="text-sm font-semibold tracking-tight">MinKai</span>
              <Button
                ref={drawerCloseRef}
                variant="ghost"
                size="icon"
                aria-label="Close navigation"
                onClick={closeDrawer}
              >
                <X aria-hidden />
              </Button>
            </div>
            <SidebarNav collapsed={false} />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur">
          <Button
            ref={menuButtonRef}
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label="Open navigation"
            onClick={() => setDrawerOpen(true)}
          >
            <Menu aria-hidden />
          </Button>
          <h1 className="truncate text-sm font-semibold">{pageTitle(location.pathname)}</h1>
          <div className="ml-auto flex items-center gap-2">
            <HardwareChip />
            <Button
              variant="outline"
              size="sm"
              aria-label="Open command palette"
              onClick={() => changePalette(true)}
            >
              <Search aria-hidden />
              <span className="hidden sm:inline">Search</span>
              <Kbd className="hidden sm:inline-flex">Ctrl K</Kbd>
            </Button>
            <ModeToggle />
            <AccentPicker className="hidden lg:inline-flex" />
          </div>
        </header>
        <main id="main" className="flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>

      {showWelcome && <WelcomeWizard onFinish={finishWelcome} />}
      <CommandMenu open={paletteOpen} onOpenChange={changePalette} />
      <Toaster theme={mode} />
    </div>
  );
}
