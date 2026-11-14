import { defaultsFor, getTemplate, paramsSchemaFor } from '@minkai/workflows';
import type { CatalogModel } from './types.js';

// ComfyUI catalog entries are derived from their workflow template so the
// Studio form, the server-side params check and the injection engine can never
// disagree about names, ranges or hardware requirements.
export function comfyModel(templateId: string): CatalogModel {
  const template = getTemplate(templateId);
  if (!template) throw new Error(`Unknown ComfyUI template: ${templateId}`);
  return {
    id: template.id,
    name: template.name,
    provider: 'comfyui',
    capabilities: [template.capability],
    paramsSchema: paramsSchemaFor(template),
    defaults: defaultsFor(template),
    requirement: template.requirement,
  };
}
