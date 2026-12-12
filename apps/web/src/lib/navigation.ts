import {
  Cpu,
  Images,
  LayoutGrid,
  Plug,
  Settings,
  Sparkles,
  Workflow,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  path: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { path: '/', label: 'Studio', icon: Sparkles },
  { path: '/canvas', label: 'Canvas', icon: Workflow },
  { path: '/apps', label: 'Apps', icon: LayoutGrid },
  { path: '/library', label: 'Library', icon: Images },
  { path: '/providers', label: 'Providers', icon: Plug },
  { path: '/system', label: 'System', icon: Cpu },
  { path: '/settings', label: 'Settings', icon: Settings },
];

export function pageTitle(pathname: string): string {
  if (pathname === '/dev/components') return 'Component gallery';
  return NAV_ITEMS.find((item) => item.path === pathname)?.label ?? 'MinKai';
}
