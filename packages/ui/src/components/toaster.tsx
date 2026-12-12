import type { CSSProperties } from 'react';
import { Toaster as SonnerToaster } from 'sonner';

export interface ToasterProps {
  theme?: 'light' | 'dark' | 'system';
}

const tokenStyle = {
  '--normal-bg': 'var(--popover)',
  '--normal-text': 'var(--popover-foreground)',
  '--normal-border': 'var(--border)',
} as CSSProperties;

/** Toast host themed with MinKai tokens; render once inside ThemeProvider. */
export function Toaster({ theme = 'system' }: ToasterProps) {
  return (
    <SonnerToaster
      theme={theme}
      position="bottom-right"
      closeButton
      style={tokenStyle}
      toastOptions={{ duration: 4000 }}
    />
  );
}

export { toast } from 'sonner';
