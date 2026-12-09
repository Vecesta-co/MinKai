import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Background,
  Controls,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Connection,
  type EdgeChangeset,
  type NodeChangeset,
  type NodeTypes,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type { CanvasGraph, NodeType } from '@minkai/shared';
import { Skeleton, toast } from '@minkai/ui';
import { ApiClientError } from '@/lib/api-http';
import { createProjectApiClient } from '@/lib/api-projects';
import {
  addNode,
  connect,
  emptyGraph,
  flowToGraph,
  graphToFlow,
  type CanvasFlowEdge,
  type CanvasFlowNode,
} from './graph-state';
import { GraphNode } from './graph-node';
import { NodePalette } from './node-palette';
import { ProjectToolbar } from './project-toolbar';
import { connectionProblem } from './port-validator';

const nodeTypes: NodeTypes = {
  prompt: GraphNode,
  'image-input': GraphNode,
  model: GraphNode,
  enhance: GraphNode,
  upscale: GraphNode,
  video: GraphNode,
  preview: GraphNode,
  output: GraphNode,
};

type Phase = 'loading' | 'ready' | 'error';

export function CanvasEditor({ projectId }: { projectId: string }) {
  const api = useMemo(() => createProjectApiClient(), []);
  const [nodes, setNodes, onNodesChange] = useNodesState<CanvasFlowNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<CanvasFlowEdge>([]);
  const [phase, setPhase] = useState<Phase>('loading');
  const [projectName, setProjectName] = useState('');
  const [revision, setRevision] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('Loading project…');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setPhase('loading');
    setError(null);
    setStatus('Loading project…');
    try {
      const project = await api.get(projectId);
      const flow = graphToFlow(project.graph ?? emptyGraph());
      setNodes(flow.nodes);
      setEdges(flow.edges);
      setProjectName(project.name);
      setRevision(project.revision);
      setDirty(false);
      setStatus(`Loaded revision ${project.revision}`);
      setPhase('ready');
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Could not load this project.';
      setError(message);
      setStatus('Load failed');
      setPhase('error');
    }
  }, [api, projectId, setEdges, setNodes]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleNodesChange = useCallback(
    (changes: NodeChangeset<CanvasFlowNode>) => {
      onNodesChange(changes);
      if (
        changes
          .toArray()
          .some((change) => change.type !== 'select' && change.type !== 'dimensions')
      ) {
        setDirty(true);
      }
    },
    [onNodesChange],
  );

  const handleEdgesChange = useCallback(
    (changes: EdgeChangeset<CanvasFlowEdge>) => {
      onEdgesChange(changes);
      if (changes.toArray().some((change) => change.type !== 'select')) setDirty(true);
    },
    [onEdgesChange],
  );

  const handleAddNode = useCallback(
    (type: NodeType) => {
      const next = addNode(flowToGraph(nodes, edges), type);
      const flow = graphToFlow(next);
      setNodes(flow.nodes);
      setEdges(flow.edges);
      setDirty(true);
      setStatus('Unsaved changes');
    },
    [nodes, edges, setEdges, setNodes],
  );

  const handleConnect = useCallback(
    (connection: Connection) => {
      const { source, target, sourceHandle, targetHandle } = connection;
      if (!sourceHandle || !targetHandle) {
        toast.error('Connect a typed output to a typed input.');
        return;
      }
      let graph: CanvasGraph;
      try {
        graph = flowToGraph(nodes, edges);
      } catch (caught) {
        toast.error(caught instanceof Error ? caught.message : 'The graph is not valid.');
        return;
      }
      const problem = connectionProblem(graph.nodes, {
        source,
        sourcePort: sourceHandle,
        target,
        targetPort: targetHandle,
      });
      if (problem) {
        toast.error(problem);
        return;
      }
      const result = connect(graph, {
        source,
        sourcePort: sourceHandle,
        target,
        targetPort: targetHandle,
      });
      if (!result.ok) {
        toast.error(result.reason);
        return;
      }
      const flow = graphToFlow(result.graph);
      setNodes(flow.nodes);
      setEdges(flow.edges);
      setDirty(true);
      setStatus('Unsaved changes');
    },
    [nodes, edges, setEdges, setNodes],
  );

  const handleSave = useCallback(async (): Promise<void> => {
    if (phase !== 'ready' || saving) return;
    setSaving(true);
    setStatus('Saving…');
    try {
      const graph = flowToGraph(nodes, edges);
      const saved = await api.update(projectId, { graph, expectedRevision: revision });
      setRevision(saved.revision);
      setDirty(false);
      setStatus(`Saved revision ${saved.revision}`);
      toast.success('Project saved.');
    } catch (caught) {
      if (caught instanceof ApiClientError && caught.status === 409) {
        setStatus('Conflict — reload required');
        toast.error('This project changed elsewhere — reload');
      } else if (caught instanceof ApiClientError && caught.status === 404) {
        setStatus('Project not found');
        toast.error('This project no longer exists.');
      } else {
        setStatus('Save failed');
        toast.error(caught instanceof Error ? caught.message : 'Could not save this project.');
      }
    } finally {
      setSaving(false);
    }
  }, [api, phase, projectId, revision, saving, nodes, edges]);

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
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
          {error}
        </div>
        <ProjectToolbar
          projectName={projectName}
          revision={revision}
          dirty={false}
          saving={false}
          canSave={false}
          status={status}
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
        revision={revision}
        dirty={dirty}
        saving={saving}
        canSave
        status={status}
        onSave={() => void handleSave()}
        onReload={() => void load()}
      />
      <div className="flex min-h-0 flex-1 gap-3">
        <NodePalette onAdd={handleAddNode} />
        <div className="min-h-[520px] flex-1 overflow-hidden rounded-xl border bg-background">
          <ReactFlow<CanvasFlowNode, CanvasFlowEdge>
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={handleNodesChange}
            onEdgesChange={handleEdgesChange}
            onConnect={handleConnect}
            fitView
          >
            <Background />
            <Controls />
          </ReactFlow>
        </div>
      </div>
    </div>
  );
}
