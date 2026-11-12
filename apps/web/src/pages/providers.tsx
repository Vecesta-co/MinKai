import { Plug } from 'lucide-react';
import { Button, EmptyState, toast } from '@minkai/ui';

export function ProvidersPage() {
  return (
    <EmptyState
      icon={Plug}
      title="No providers connected"
      description="Bring your own compute: hosted APIs with your own keys, local models through ComfyUI, or any OpenAI-compatible endpoint. Keys are stored write-only and never shown again."
      action={
        <Button onClick={() => toast('Provider setup ships in Phase 3.')}>Add a provider</Button>
      }
    />
  );
}