import {
  canConnectPorts,
  checkConnection,
  portsForNode,
  type GraphNode,
  type PortType,
} from '@minkai/shared';

// The compatibility matrix lives in graph.ts so the editor and the compiler
// cannot disagree. This module only adds the UI-facing lookup helpers.

export function canConnect(sourcePort: PortType, targetPort: PortType): boolean {
  return canConnectPorts(sourcePort, targetPort);
}

export function portType(
  nodes: readonly GraphNode[],
  nodeId: string,
  port: string,
  direction: 'input' | 'output',
): PortType | undefined {
  const node = nodes.find((candidate) => candidate.id === nodeId);
  if (!node) return undefined;
  const ports = portsForNode(node);
  return direction === 'input' ? ports.inputs[port] : ports.outputs[port];
}

export interface ConnectionCandidate {
  source: string;
  sourcePort: string;
  target: string;
  targetPort: string;
}

export function connectionProblem(
  nodes: readonly GraphNode[],
  connection: ConnectionCandidate,
): string | null {
  const check = checkConnection(nodes, connection);
  if (check.ok) return null;
  return check.reason ?? 'This connection is not allowed.';
}
