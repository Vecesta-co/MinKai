import { describe, expect, it } from 'vitest';
import type { ZodType } from 'zod';
import {
  apiErrorSchema,
  assetSchema,
  bootstrapSchema,
  capabilitySchema,
  configureKeyBodySchema,
  createProjectBodySchema,
  healthSchema,
  jobSchema,
  jobStatusSchema,
  maskedKeySchema,
  modelInfoSchema,
  projectSchema,
  providerInfoSchema,
  providerTestResultSchema,
  uploadAssetBodySchema,
} from '../src/index.js';

const now = '2026-11-12T08:30:00.000Z';

function roundTrip<T>(schema: ZodType<T>, value: T): void {
  const encoded: unknown = JSON.parse(JSON.stringify(value));
  expect(schema.parse(encoded)).toEqual(value);
}

describe('capabilitySchema', () => {
  it('accepts every capability', () => {
    for (const capability of capabilitySchema.options) {
      expect(capabilitySchema.parse(capability)).toBe(capability);
    }
    expect(capabilitySchema.options).toContain('text');
  });

  it('rejects unknown capabilities', () => {
    expect(capabilitySchema.safeParse('txt2img').success).toBe(false);
  });
});

describe('jobStatusSchema', () => {
  it('accepts every status', () => {
    for (const status of ['queued', 'running', 'succeeded', 'failed', 'canceled']) {
      expect(jobStatusSchema.parse(status)).toBe(status);
    }
  });

  it('rejects unknown statuses', () => {
    expect(jobStatusSchema.safeParse('pending').success).toBe(false);
  });
});

describe('apiErrorSchema', () => {
  it('round-trips the envelope', () => {
    roundTrip(apiErrorSchema, {
      error: { code: 'VALIDATION_ERROR', message: 'bad input', details: { field: 'name' } },
    });
  });

  it('round-trips without details', () => {
    roundTrip(apiErrorSchema, { error: { code: 'NOT_FOUND', message: 'missing' } });
  });

  it('rejects a bare error object', () => {
    expect(apiErrorSchema.safeParse({ code: 'X', message: 'y' }).success).toBe(false);
  });

  it('rejects an empty code', () => {
    expect(apiErrorSchema.safeParse({ error: { code: '', message: 'y' } }).success).toBe(false);
  });
});

describe('projectSchema', () => {
  it('round-trips', () => {
    roundTrip(projectSchema, { id: 'p1', name: 'Demo', createdAt: now, updatedAt: now });
  });

  it('rejects empty names', () => {
    const result = projectSchema.safeParse({
      id: 'p1',
      name: '',
      createdAt: now,
      updatedAt: now,
    });
    expect(result.success).toBe(false);
  });

  it('rejects invalid timestamps', () => {
    const result = projectSchema.safeParse({
      id: 'p1',
      name: 'Demo',
      createdAt: 'yesterday',
      updatedAt: now,
    });
    expect(result.success).toBe(false);
  });
});

describe('createProjectBodySchema', () => {
  it('accepts a valid name', () => {
    expect(createProjectBodySchema.parse({ name: 'Demo' })).toEqual({ name: 'Demo' });
  });

  it('rejects names over 200 chars', () => {
    expect(createProjectBodySchema.safeParse({ name: 'x'.repeat(201) }).success).toBe(false);
  });
});

describe('jobSchema', () => {
  it('round-trips', () => {
    roundTrip(jobSchema, {
      id: 'j1',
      projectId: 'p1',
      providerId: 'mock-local',
      modelId: 'sd-1.5',
      capability: 'text-to-image',
      status: 'queued',
      progress: 0,
      attempts: 0,
      input: { prompt: 'a cat' },
      error: null,
      errorCode: null,
      cost: { amount: 2, currency: 'credits' },
      createdAt: now,
      updatedAt: now,
    });
  });

  it('round-trips a failed job without a project', () => {
    roundTrip(jobSchema, {
      id: 'j2',
      projectId: null,
      providerId: 'mock-hosted',
      modelId: 'mock-image',
      capability: 'upscale',
      status: 'failed',
      progress: 0,
      attempts: 3,
      input: {},
      error: 'provider unavailable',
      errorCode: 'provider-down',
      cost: null,
      createdAt: now,
      updatedAt: now,
    });
  });

  it('rejects an unknown status', () => {
    const result = jobSchema.safeParse({
      id: 'j1',
      projectId: null,
      providerId: 'mock-local',
      modelId: 'sd-1.5',
      capability: 'audio',
      status: 'paused',
      progress: 0,
      attempts: 0,
      input: {},
      error: null,
      errorCode: null,
      createdAt: now,
      updatedAt: now,
    });
    expect(result.success).toBe(false);
  });
});

describe('assetSchema', () => {
  it('round-trips', () => {
    roundTrip(assetSchema, {
      id: 'a1',
      projectId: 'p1',
      jobId: 'j1',
      kind: 'image',
      mimeType: 'image/png',
      path: 'assets/a1.png',
      bytes: 1024,
      width: 512,
      height: 512,
      durationMs: null,
      favorite: false,
      createdAt: now,
    });
  });

  it('round-trips a video asset', () => {
    roundTrip(assetSchema, {
      id: 'a2',
      projectId: null,
      jobId: null,
      kind: 'video',
      mimeType: 'video/mp4',
      path: 'assets/a2.mp4',
      bytes: null,
      width: null,
      height: null,
      durationMs: 4000,
      favorite: true,
      createdAt: now,
    });
  });

  it('rejects negative byte counts', () => {
    const result = assetSchema.safeParse({
      id: 'a1',
      projectId: null,
      jobId: null,
      kind: 'audio',
      mimeType: 'audio/wav',
      path: 'assets/a1.wav',
      bytes: -1,
      width: null,
      height: null,
      durationMs: null,
      favorite: false,
      createdAt: now,
    });
    expect(result.success).toBe(false);
  });
});

describe('uploadAssetBodySchema', () => {
  it('accepts the base64 size ceiling and rejects larger reference uploads', () => {
    expect(
      uploadAssetBodySchema.safeParse({ mimeType: 'image/png', dataBase64: 'A'.repeat(14_000_000) })
        .success,
    ).toBe(true);
    expect(
      uploadAssetBodySchema.safeParse({ mimeType: 'image/png', dataBase64: 'A'.repeat(14_000_001) })
        .success,
    ).toBe(false);
  });
});

describe('healthSchema', () => {
  it('round-trips', () => {
    roundTrip(healthSchema, { status: 'ok', version: '0.0.0', uptimeSeconds: 12.5 });
  });

  it('rejects a non-ok status', () => {
    expect(
      healthSchema.safeParse({ status: 'down', version: '0.0.0', uptimeSeconds: 1 }).success,
    ).toBe(false);
  });
});

describe('bootstrapSchema', () => {
  it('round-trips', () => {
    roundTrip(bootstrapSchema, { token: 'abc123' });
  });

  it('rejects an empty token', () => {
    expect(bootstrapSchema.safeParse({ token: '' }).success).toBe(false);
  });
});

describe('providerInfoSchema', () => {
  it('round-trips a keyed provider with a masked key', () => {
    roundTrip(providerInfoSchema, {
      id: 'mock-hosted',
      displayName: 'Mock Hosted API',
      kind: 'hosted',
      requiresKey: true,
      capabilities: ['text-to-image'],
      models: [{ id: 'mock-image', name: 'Mock Image 1.0', capability: 'text-to-image' }],
      key: { providerId: 'mock-hosted', last4: '1234', updatedAt: now },
      status: 'ready',
      verification: 'contract',
    });
  });

  it('rejects an unknown kind and a non-masked key field', () => {
    expect(
      providerInfoSchema.safeParse({
        id: 'x',
        displayName: 'X',
        kind: 'cloud',
        requiresKey: false,
        capabilities: [],
        models: [],
        key: null,
        status: 'ready',
      }).success,
    ).toBe(false);
  });
});

describe('maskedKeySchema', () => {
  it('round-trips and rejects an empty last4', () => {
    roundTrip(maskedKeySchema, { providerId: 'p', last4: 'abcd', updatedAt: now });
    expect(maskedKeySchema.safeParse({ providerId: 'p', last4: '', updatedAt: now }).success).toBe(
      false,
    );
  });
});

describe('configureKeyBodySchema', () => {
  it('accepts a key and rejects an empty or oversized one', () => {
    expect(configureKeyBodySchema.parse({ apiKey: 'mock-abcd1234' }).apiKey).toBe('mock-abcd1234');
    expect(configureKeyBodySchema.safeParse({ apiKey: '' }).success).toBe(false);
    expect(configureKeyBodySchema.safeParse({ apiKey: 'x'.repeat(513) }).success).toBe(false);
  });
});

describe('providerTestResultSchema', () => {
  it('round-trips success and failure results', () => {
    roundTrip(providerTestResultSchema, { ok: true });
    roundTrip(providerTestResultSchema, {
      ok: false,
      code: 'auth',
      message: 'No API key configured.',
    });
  });
});

describe('modelInfoSchema', () => {
  it('round-trips a model with JSON-schema params and a requirement', () => {
    roundTrip(modelInfoSchema, {
      id: 'sd-1.5',
      name: 'Stable Diffusion 1.5',
      provider: 'mock-local',
      capabilities: ['text-to-image'],
      params: { type: 'object', properties: { width: { type: 'integer' } } },
      defaults: { width: 512, height: 512 },
      requirement: { minVramGb: 4, recommendedVramGb: 6, minRamGb: 8, diskGb: 5 },
    });
  });

  it('accepts a null requirement', () => {
    const parsed = modelInfoSchema.parse({
      id: 'm',
      name: 'M',
      provider: 'p',
      capabilities: ['text'],
      params: {},
      defaults: {},
      requirement: null,
    });
    expect(parsed.requirement).toBeNull();
  });
});
