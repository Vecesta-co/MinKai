import { Monitor, Moon, Sun } from 'lucide-react';
import { useNavigate } from 'react-router';
import {
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandPalette,
  useTheme,
} from '@minkai/ui';
import { NAV_ITEMS } from '@/lib/navigation';

const MODE_ACTIONS = [
  { mode: 'light', label: 'Light mode', icon: Sun },
  { mode: 'dark', label: 'Dark mode', icon: Moon },
  { mode: 'system', label: 'System mode', icon: Monitor },
] as const;

export interface CommandMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandMenu({ open, onOpenChange }: CommandMenuProps) {
  const navigate = useNavigate();
  const { setMode, setAccent, accents } = useTheme();

  function run(action: () => void): void {
    action();
    onOpenChange(false);
  }

  return (
    <CommandPalette label="Command palette" open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Type a command or search…" />
      <CommandList>
        <CommandEmpty>No results found.</CommandEmpty>
        <CommandGroup heading="Navigate">
          {NAV_ITEMS.map((item) => (
            <CommandItem
              key={item.path}
              value={item.label}
              onSelect={() => run(() => navigate(item.path))}
            >
              <item.icon aria-hidden />
              {item.label}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading="Theme">
          {MODE_ACTIONS.map((action) => (
            <CommandItem
              key={action.mode}
              value={action.label}
              onSelect={() => run(() => setMode(action.mode))}
            >
              <action.icon aria-hidden />
              {action.label}
            </CommandItem>
          ))}
          {accents.map((id) => (
            <CommandItem
              key={id}
              value={`${id} accent`}
              onSelect={() => run(() => setAccent(id))}
            >
              <span
                data-accent={id}
                aria-hidden
                className="inline-block size-4 rounded-full border"
                style={{ backgroundColor: 'var(--primary)' }}
              />
              {id} accent
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandPalette>
  );
}