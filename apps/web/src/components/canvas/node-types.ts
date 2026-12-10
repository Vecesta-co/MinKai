import type { NodeTypes } from '@xyflow/react';
import { GraphNode } from './graph-node';

// Every persisted node type renders through the same card so the editor and the
// benchmark fixture agree on what a node costs to mount.
export const canvasNodeTypes: NodeTypes = {
  prompt: GraphNode,
  'image-input': GraphNode,
  model: GraphNode,
  enhance: GraphNode,
  upscale: GraphNode,
  video: GraphNode,
  preview: GraphNode,
  output: GraphNode,
};
