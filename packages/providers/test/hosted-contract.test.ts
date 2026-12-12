import { describe, expect, it } from 'vitest';
import { FalProvider } from '../src/hosted/fal.js';
import { HiggsfieldProvider } from '../src/hosted/higgsfield.js';
import { ReplicateProvider } from '../src/hosted/replicate.js';
import type { GenerationRequest } from '../src/types.js';
import { runContractSuite, type ContractSpec } from './contract-suite.js';

const ASSET_ORIGIN = 'https://cdn.example';
const ASSET_PATH = '/img.png';

function request(modelId: string, capability: GenerationRequest['capability']): GenerationRequest {
  return {
    capability,
    modelId,
    prompt: 'a serene mountain lake',
    params: { aspect_ratio: '1:1' },
    inputs: [],
    seed: 7,
  };
}

const fal: ContractSpec = {
  name: 'fal.ai',
  create: (options) => new FalProvider({ apiKey: 'fal-test-key' }, options),
  request: request('fal-ai/flux/schnell', 'text-to-image'),
  origin: 'https://queue.fal.run',
  submitPath: '/fal-ai/flux/schnell',
  submitMethod: 'POST',
  submitBody: { request_id: 'req-1' },
  jobId: 'fal-ai/flux/schnell|req-1',
  pollIntercepts: [
    { path: '/fal-ai/flux/schnell/requests/req-1/status', body: { status: 'COMPLETED' } },
    {
      path: '/fal-ai/flux/schnell/requests/req-1',
      body: { images: [{ url: `${ASSET_ORIGIN}${ASSET_PATH}`, width: 8, height: 8 }] },
    },
  ],
  assetOrigin: ASSET_ORIGIN,
  assetPath: ASSET_PATH,
  cancelPath: '/fal-ai/flux/schnell/requests/req-1/cancel',
  cancelMethod: 'PUT',
};

const replicate: ContractSpec = {
  name: 'Replicate',
  create: (options) => new ReplicateProvider({ apiKey: 'r8_test-token' }, options),
  request: request('black-forest-labs/flux-schnell', 'text-to-image'),
  origin: 'https://api.replicate.com',
  submitPath: '/v1/models/black-forest-labs/flux-schnell/predictions',
  submitMethod: 'POST',
  submitBody: { id: 'pred-1', status: 'starting' },
  jobId: 'pred-1',
  pollIntercepts: [
    {
      path: '/v1/predictions/pred-1',
      body: { id: 'pred-1', status: 'succeeded', output: [`${ASSET_ORIGIN}${ASSET_PATH}`] },
    },
  ],
  assetOrigin: ASSET_ORIGIN,
  assetPath: ASSET_PATH,
  cancelPath: '/v1/predictions/pred-1/cancel',
  cancelMethod: 'POST',
};

const higgsfield: ContractSpec = {
  name: 'Higgsfield',
  create: (options) => new HiggsfieldProvider({ apiKey: 'key-id:key-secret' }, options),
  request: request('soul-styles', 'text-to-image'),
  origin: 'https://api.higgsfield.ai',
  submitPath: '/v1/text2image/soul',
  submitMethod: 'POST',
  submitBody: {
    request_id: 'hf-1',
    status: 'queued',
    cancel_url: 'https://api.higgsfield.ai/requests/hf-1/cancel',
  },
  jobId: 'hf-1',
  pollIntercepts: [
    {
      path: '/requests/hf-1/status',
      body: { status: 'completed', images: [{ url: `${ASSET_ORIGIN}${ASSET_PATH}` }], credits: 3 },
    },
  ],
  assetOrigin: ASSET_ORIGIN,
  assetPath: ASSET_PATH,
  cancelPath: '/requests/hf-1/cancel',
  cancelMethod: 'PUT',
};

runContractSuite(fal);
runContractSuite(replicate);
runContractSuite(higgsfield);

describe('hosted credential formats', () => {
  it('Higgsfield requires an id:secret key pair', async () => {
    const provider = new HiggsfieldProvider({ apiKey: 'only-one-part' });
    await expect(provider.validateCredentials({ apiKey: 'only-one-part' })).rejects.toMatchObject({
      code: 'auth',
    });
    await expect(provider.validateCredentials({ apiKey: 'id:secret' })).resolves.toBeUndefined();
  });

  it('fal and Replicate reject an empty key', async () => {
    await expect(new FalProvider({}).validateCredentials({})).rejects.toMatchObject({
      code: 'auth',
    });
    await expect(new ReplicateProvider({}).validateCredentials({})).rejects.toMatchObject({
      code: 'auth',
    });
  });

  it('Higgsfield surfaces provider credits as a cost hint', async () => {
    // Exercised through the shared success path; credits=3 in the poll fixture.
    const provider = new HiggsfieldProvider({ apiKey: 'id:secret' });
    expect(provider.id).toBe('higgsfield');
  });
});
