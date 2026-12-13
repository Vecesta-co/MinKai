import type { ApiPrompt, WorkflowTemplate } from '@minkai/workflows';
import { requiredNodeClasses } from '@minkai/workflows';
import { comboOptions, type ObjectInfo } from './schemas.js';

export interface MissingModel {
  filename: string;
  folder: string;
  // Where the user should place the file, relative to their ComfyUI install.
  path: string;
  nodeId: string;
  classType: string;
  input: string;
  source?: string;
}

export interface ResolvedModel {
  nodeId: string;
  input: string;
  // The exact combo value ComfyUI lists, which may include a subfolder.
  value: string;
}

// SnapRef is a custom node pack, not a core ComfyUI node: a generic "update
// ComfyUI" hint would send the user to the wrong place.
const CUSTOM_NODES: Record<string, { name: string; install: string }> = {
  SnapRefSimple: {
    name: 'SnapRef',
    install:
      'Copy the comfyui_nodes/snapref folder from https://github.com/ArcAnima/SnapRef into ComfyUI/custom_nodes/snapref, then restart ComfyUI.',
  },
};

export interface PreflightResult {
  ok: boolean;
  missingNodes: string[];
  missingModels: MissingModel[];
  resolved: ResolvedModel[];
  message: string | null;
}

// ComfyUI lists files under subfolders as "sub/name" (with the OS separator),
// so a file the user filed into a subfolder still counts as installed.
function findModel(options: string[], filename: string): string | null {
  const wanted = filename.toLowerCase();
  for (const option of options) {
    const base = option.split(/[\\/]/).pop()?.toLowerCase();
    if (option.toLowerCase() === wanted || base === wanted) return option;
  }
  return null;
}

export function describeMissing(
  missingNodes: string[],
  missingModels: MissingModel[],
): string | null {
  if (missingNodes.length === 0 && missingModels.length === 0) return null;
  const lines = ['ComfyUI is missing what this workflow needs.'];
  const coreNodes = missingNodes.filter((classType) => !(classType in CUSTOM_NODES));
  if (coreNodes.length > 0) {
    lines.push(
      `Missing nodes: ${coreNodes.join(', ')}. These are core ComfyUI nodes; update ComfyUI to a recent release and restart it.`,
    );
  }
  for (const classType of missingNodes) {
    const help = CUSTOM_NODES[classType];
    if (help) lines.push(`Missing the ${help.name} custom node (${classType}). ${help.install}`);
  }
  for (const model of missingModels) {
    const from = model.source ? ` Download it from ${model.source}` : '';
    lines.push(`Missing model file ${model.filename}: place it in ${model.path}.${from}`);
  }
  if (missingModels.length > 0) {
    lines.push(
      'MinKai never downloads model weights. Copy the files yourself, then refresh or restart ComfyUI.',
    );
  }
  return lines.join('\n');
}

// Pure check of a template against the server's object_info: every node class
// must exist and every model file must appear in its loader's combo list.
export function preflight(template: WorkflowTemplate, objectInfo: ObjectInfo): PreflightResult {
  const missingNodes = requiredNodeClasses(template).filter(
    (classType) => objectInfo[classType] === undefined,
  );
  const missingModels: MissingModel[] = [];
  const resolved: ResolvedModel[] = [];
  for (const spec of template.models) {
    const classType = template.graph[spec.nodeId]?.class_type ?? '';
    // A missing loader node is already reported; its files cannot be checked.
    if (missingNodes.includes(classType)) continue;
    const found = findModel(comboOptions(objectInfo, classType, spec.input) ?? [], spec.filename);
    if (found !== null) {
      resolved.push({ nodeId: spec.nodeId, input: spec.input, value: found });
      continue;
    }
    missingModels.push({
      filename: spec.filename,
      folder: spec.folder,
      path: `ComfyUI/models/${spec.folder}/`,
      nodeId: spec.nodeId,
      classType,
      input: spec.input,
      source: spec.source,
    });
  }
  return {
    ok: missingNodes.length === 0 && missingModels.length === 0,
    missingNodes,
    missingModels,
    resolved,
    message: describeMissing(missingNodes, missingModels),
  };
}

export function applyResolvedModels(graph: ApiPrompt, resolved: ResolvedModel[]): ApiPrompt {
  const next = structuredClone(graph);
  for (const model of resolved) {
    const node = next[model.nodeId];
    if (node) node.inputs[model.input] = model.value;
  }
  return next;
}
