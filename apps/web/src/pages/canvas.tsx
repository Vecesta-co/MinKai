import { Workflow } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router';
import { Button, EmptyState } from '@minkai/ui';
import { CanvasEditor } from '@/components/canvas/canvas-editor';

export function CanvasPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const projectId = params.get('project');

  // ?project= is the lighter option: App.tsx already routes /canvas with no
  // param, and it matches the existing /apps?app= and /?preset= pattern, so no
  // router changes were needed.
  if (!projectId) {
    return (
      <EmptyState
        icon={Workflow}
        title="No project selected"
        description="Open a project from the Library to edit its node graph. Projects store a typed v2 graph and every save advances a revision."
        action={
          <Button variant="outline" onClick={() => navigate('/library')}>
            Open Library
          </Button>
        }
      />
    );
  }

  return <CanvasEditor projectId={projectId} />;
}
