import type { FastifyInstance } from 'fastify';
import { ComfyUIProvider, DEFAULT_COMFYUI_URL } from '@minkai/providers';
import { comfyPreflightBodySchema, comfyStatusSchema, preflightResultSchema } from '@minkai/shared';
import type { Db } from '../db/index.js';
import { AppError } from '../errors.js';
import { createConfiguredProvider, providerFailure } from '../providers/configured.js';
import type { ProviderRegistry } from '../providers/registry.js';
import { readProviderSettings } from '../providers/settings.js';
import type { KeyVault } from '../vault/store.js';

const INSTALL_GUIDE = [
  'MinKai could not reach ComfyUI.',
  '1. Install ComfyUI from https://github.com/comfyanonymous/ComfyUI — follow its README for your OS and GPU.',
  '2. Start it so it listens on http://127.0.0.1:8188 (the default), or set your own address in the ComfyUI settings.',
  '3. Keep ComfyUI running while you generate. MinKai talks to it over HTTP/WebSocket only and never downloads weights for you.',
  '4. Press "Test connection" again once ComfyUI is up.',
].join('\n');

async function comfyProvider(
  registry: ProviderRegistry,
  vault: KeyVault,
  db: Db,
): Promise<ComfyUIProvider> {
  const provider = await createConfiguredProvider(registry, vault, db, 'comfyui');
  if (!(provider instanceof ComfyUIProvider)) {
    provider.dispose?.();
    throw new AppError(500, 'INTERNAL', 'The comfyui provider is not configured correctly.');
  }
  return provider;
}

export function registerComfyRoutes(
  app: FastifyInstance,
  registry: ProviderRegistry,
  vault: KeyVault,
  db: Db,
): void {
  app.get('/api/comfyui/status', async () => {
    const settings = await readProviderSettings(db, 'comfyui');
    const baseUrl = settings.baseUrl ?? DEFAULT_COMFYUI_URL;
    let provider: ComfyUIProvider | null = null;
    try {
      provider = await comfyProvider(registry, vault, db);
      const discovery = await provider.discover();
      return comfyStatusSchema.parse({
        reachable: true,
        baseUrl,
        version: discovery.version,
        devices: discovery.devices,
        nodeCount: discovery.nodeCount,
        models: discovery.models,
        templates: discovery.templates,
        installGuide: null,
        error: null,
      });
    } catch (error) {
      if (error instanceof AppError) throw error;
      return comfyStatusSchema.parse({
        reachable: false,
        baseUrl,
        version: null,
        devices: [],
        nodeCount: 0,
        models: {},
        templates: [],
        installGuide: INSTALL_GUIDE,
        error: providerFailure(error).message,
      });
    } finally {
      provider?.dispose?.();
    }
  });

  app.post('/api/comfyui/preflight', async (request) => {
    const { modelId } = comfyPreflightBodySchema.parse(request.body);
    let provider: ComfyUIProvider | null = null;
    try {
      provider = await comfyProvider(registry, vault, db);
      return preflightResultSchema.parse(await provider.preflight(modelId));
    } catch (error) {
      throw providerFailure(error);
    } finally {
      provider?.dispose?.();
    }
  });
}
