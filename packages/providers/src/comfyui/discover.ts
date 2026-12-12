import type { WorkflowTemplate } from '@minkai/workflows';
import type { ComfyClient } from './client.js';
import { preflight, type MissingModel } from './preflight.js';
import { comboOptions } from './schemas.js';

export interface ComfyDevice {
  name: string;
  type: string;
  vramTotalBytes: number | null;
}

export interface TemplateReadiness {
  id: string;
  name: string;
  ready: boolean;
  missingNodes: string[];
  missingModels: MissingModel[];
  message: string | null;
}

export interface ComfyDiscovery {
  version: string | null;
  devices: ComfyDevice[];
  nodeCount: number;
  // Files ComfyUI lists per model folder the templates use, keyed by folder.
  models: Record<string, string[]>;
  templates: TemplateReadiness[];
}

// One /system_stats plus one full /object_info answers everything the
// settings panel shows; per-template preflight reuses the same object_info.
export async function discover(
  client: ComfyClient,
  templates: readonly WorkflowTemplate[],
): Promise<ComfyDiscovery> {
  const stats = await client.systemStats();
  const objectInfo = await client.objectInfo();
  const models: Record<string, string[]> = {};
  for (const template of templates) {
    for (const spec of template.models) {
      const classType = template.graph[spec.nodeId]?.class_type ?? '';
      const options = comboOptions(objectInfo, classType, spec.input);
      if (options === null) continue;
      models[spec.folder] = [...new Set([...(models[spec.folder] ?? []), ...options])].sort();
    }
  }
  return {
    version: stats.system.comfyui_version ?? null,
    devices: stats.devices.map((device) => ({
      name: device.name,
      type: device.type,
      vramTotalBytes: device.vram_total ?? null,
    })),
    nodeCount: Object.keys(objectInfo).length,
    models,
    templates: templates.map((template) => {
      const result = preflight(template, objectInfo);
      return {
        id: template.id,
        name: template.name,
        ready: result.ok,
        missingNodes: result.missingNodes,
        missingModels: result.missingModels,
        message: result.message,
      };
    }),
  };
}
