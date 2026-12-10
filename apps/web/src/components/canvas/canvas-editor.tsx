import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Background, Controls, MiniMap, ReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type { CanvasGraph } from '@minkai/shared';
import { Skeleton } from '@minkai/ui';
import { createProjectApiClient } from '@/lib/api-projects';
import { emptyGraph, type CanvasFlowEdge, type CanvasFlowNode } from './graph-state';
import { canvasNodeTypes } from './node-types';
import { NodePalette } from './node-palette';
import { ProjectToolbar } from './project-toolbar';
import { CanvasRunContext } from './run-context';
import { SaveBanner } from './save-banner';
import { useAutosave } from './use-autosave';
import { useCanvasDocument } from './use-canvas-document';
import { useCanvasRun } from './use-canvas-run';
import { useCanvasShortcuts } from './use-canvas-shortcuts';
import { useEditorRun } from './use-editor-run';

type Phase = 'loading' | 'ready' | 'error';

export function CanvasEditor({ projectId }: { projectId: string }) {
  const api = useMemo(() => createProjectApiClient(), []);
  const graphRef = useRef<CanvasGraph>(emptyGraph());
  const [phase, setPhase] = useState<Phase>('loading');
  const [projectName, setProjectName] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);

  const run = useCanvasRun();
  const autosave = useAutosave({ api, projectId, graphRef, isRunning: run.isRunning });
  const resetRun = run.reset;
  const markDirty = autosave.markDirty;
  const handleCommit = useCallback((): void => {
    markDirty();
    resetRun();
  }, [markDirty, resetRun]);

  const canvas = useCanvasDocument({
    isRunning: run.isRunning,
    graphRef,
    onCommit: handleCommit,
  });
  const editorRun = useEditorRun(run, canvas.nodes, canvas.edges);
  const loadGraph = canvas.load;
  const loaded = autosave.loaded;

  const load = useCallback(async (): Promise<void> => {
    setPhase('loading');
    setLoadError(null);
    try {
      const project = await api.get(projectId);
      loadGraph(project.graph ?? emptyGraph());
      setProjectName(project.name);
      loaded(project);
      resetRun();
      setPhase('ready');
    } catch (caught) {
      setLoadError(caught instanceof Error ? caught.message : 'Could not load this project.');
      setPhase('error');
    }
  }, [api, loaded, loadGraph, projectId, resetRun]);

  useEffect(() => {
    void load();
  }, [load]);

  useCanvasShortcuts({
    undo: canvas.undo,
    redo: canvas.redo,
    copy: canvas.copySelection,
    paste: canvas.paste,
    selectAll: canvas.selectAll,
    deleteSelection: canvas.deleteSelection,
    save: autosave.saveNow,
  });

  if (phase === 'loading') {
    return (
      <div className="flex flex-col gap-3" role="status" aria-label="Loading project">
        <Skeleton className="h-14" />
        <Skeleton className="h-[520px]" />
      </div>
    );
  }

  if (phase === 'error') {
    return (
      <div className="flex flex-col gap-3">
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {loadError}
        </div>
        <ProjectToolbar
          projectName={projectName}
          revision={autosave.revision}
          dirty={false}
          saving={false}
          canSave={false}
          status="Load failed"
          run={{
            state: run.runState,
            nodeCount: 0,
            selectedCount: 0,
            onRunAll: () => undefined,
            onRunSelected: () => undefined,
            onCancel: () => undefined,
          }}
          onSave={() => undefined}
          onReload={() => void load()}
        />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-3">
      <ProjectToolbar
        projectName={projectName}
        revision={autosave.revision}
        dirty={autosave.dirty}
        saving={autosave.saving}
        canSave={!autosave.conflict}
        status={autosave.status}
        run={{
          state: run.runState,
          nodeCount: canvas.nodes.length,
          selectedCount: editorRun.selectedIds.length,
          onRunAll: editorRun.runAll,
          onRunSelected: editorRun.runSelected,
          onCancel: editorRun.cancel,
        }}
        onSave={autosave.saveNow}
        onReload={() => void load()}
      />
      <SaveBanner
        conflict={autosave.conflict}
        error={autosave.error}
        onReload={() => void load()}
        onRetry={autosave.retry}
      />
      <div className="flex min-h-0 flex-1 gap-3">
        <NodePalette onAdd={canvas.addNode} disabled={run.isRunning} />
        <div className="min-h-[520px] flex-1 overflow-hidden rounded-xl border bg-background">
          <CanvasRunContext.Provider value={editorRun.runView}>
            <ReactFlow<CanvasFlowNode, CanvasFlowEdge>
              nodes={canvas.nodes}
              edges={canvas.edges}
              nodeTypes={canvasNodeTypes}
              onNodesChange={canvas.onNodesChange}
              onEdgesChange={canvas.onEdgesChange}
              onNodeDragStart={canvas.onNodeDragStart}
              onNodeDragStop={canvas.onNodeDragStop}
              onConnect={canvas.connect}
              nodesDraggable={!run.isRunning}
              nodesConnectable={!run.isRunning}
              edgesReconnectable={!run.isRunning}
              deleteKeyCode={null}
              multiSelectionKeyCode={['Meta', 'Control']}
              selectionKeyCode="Shift"
              panOnDrag
              fitView
            >
              <Background />
              <MiniMap
                ariaLabel="Canvas minimap"
                className="canvas-minimap"
                bgColor="var(--card)"
                nodeColor="var(--primary)"
                nodeStrokeColor="var(--border)"
                maskColor="color-mix(in oklab, var(--background) 70%, transparent)"
                pannable
                zoomable
              />
              <Controls className="canvas-controls" aria-label="Canvas controls" />
            </ReactFlow>
          </CanvasRunContext.Provider>
        </div>
      </div>
    </div>
  );
}
