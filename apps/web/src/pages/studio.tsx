import { Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router';
import { Button, EmptyState } from '@minkai/ui';

export function StudioPage() {
  const navigate = useNavigate();
  return (
    <EmptyState
      icon={Sparkles}
      title="Create your first image"
      description="Studio is the guided creation surface: pick a model, describe what you want, and generate. Connect a hosted provider or a local ComfyUI instance to begin."
      action={<Button onClick={() => navigate('/providers')}>Connect a provider</Button>}
    />
  );
}