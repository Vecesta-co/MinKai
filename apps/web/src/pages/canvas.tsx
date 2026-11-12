import { Workflow } from 'lucide-react';
import { useNavigate } from 'react-router';
import { Button, EmptyState } from '@minkai/ui';

export function CanvasPage() {
  const navigate = useNavigate();
  return (
    <EmptyState
      icon={Workflow}
      title="No workflows yet"
      description="Canvas is the node-graph editor underneath Studio. Chain models, prompts, and transformations into reusable pipelines — every App is a workflow with a simple form on top."
      action={
        <Button variant="outline" onClick={() => navigate('/')}>
          Start in Studio instead
        </Button>
      }
    />
  );
}