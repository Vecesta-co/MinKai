import { LayoutGrid } from 'lucide-react';
import { Button, EmptyState, toast } from '@minkai/ui';

export function AppsPage() {
  return (
    <EmptyState
      icon={LayoutGrid}
      title="No apps yet"
      description="Apps turn a Canvas workflow into a simple form anyone can use — no node graph required. Build one from a workflow once you have created it."
      action={
        <Button
          variant="outline"
          onClick={() => toast('The app builder ships in a later phase.')}
        >
          Create an app
        </Button>
      }
    />
  );
}