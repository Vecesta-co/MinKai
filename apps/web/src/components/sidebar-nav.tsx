import { NavLink } from 'react-router';
import { cn } from '@minkai/ui';
import { NAV_ITEMS } from '@/lib/navigation';

export function SidebarNav({ collapsed }: { collapsed: boolean }) {
  return (
    <nav aria-label="Sections" className="flex-1 overflow-y-auto p-2">
      <ul className="flex flex-col gap-1">
        {NAV_ITEMS.map((item) => (
          <li key={item.path}>
            <NavLink
              to={item.path}
              end={item.path === '/'}
              title={item.label}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground',
                  collapsed && 'justify-center px-0',
                )
              }
            >
              <item.icon aria-hidden className="size-4 shrink-0" />
              <span className={collapsed ? 'sr-only' : undefined}>{item.label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
