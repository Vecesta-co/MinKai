import type { ProjectDocument } from '@minkai/shared';
import type { ProjectApiClient } from '@/lib/api-projects';
import type { GraphRef } from './use-canvas-document';

export interface AutosaveOptions {
  api: Pick<ProjectApiClient, 'update'>;
  projectId: string;
  graphRef: GraphRef;
  isRunning: boolean;
  debounceMs?: number;
  retryDelayMs?: number;
}

export interface AutosaveControls {
  revision: number;
  dirty: boolean;
  saving: boolean;
  conflict: boolean;
  error: string | null;
  status: string;
  lastSavedAt: Date | null;
  markDirty: () => void;
  loaded: (project: ProjectDocument) => void;
  saveNow: () => void;
  retry: () => void;
}
