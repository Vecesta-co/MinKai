import { comfyModel } from '../comfyui.js';
import type { CatalogModel } from '../types.js';

// Anima and SnapRef weights are user-supplied and non-commercial. The name says
// so in the Studio picker; the license/notes fields are the machine-readable
// record. MinKai never bundles or downloads these files.
export const model: CatalogModel = {
  ...comfyModel('anima-snapref-local'),
  capabilities: ['text-to-image', 'image-to-image'],
  license: 'non-commercial',
  notes:
    'Anima Base v1 and SnapRef v3 are user-supplied, non-commercial weights. Put them in ComfyUI/models yourself; MinKai never bundles or downloads them.',
};
