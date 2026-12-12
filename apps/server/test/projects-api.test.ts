import { afterEach, describe, expect, it } from 'vitest';
import { projectSchema } from '@minkai/shared';
import { authHeaders, hostHeader } from './fixtures/api-helpers.js';
import { createTestApp, type TestContext } from './helpers.js';

let ctx: TestContext | undefined;

afterEach(async () => {
  await ctx?.cleanup();
  ctx = undefined;
});

describe('projects API', () => {
  it('lists projects ordered by most recent update', async () => {
    ctx = await createTestApp();
    const headers = authHeaders(ctx);
    const first = await ctx.app.inject({
      method: 'POST',
      url: '/api/projects',
      headers,
      payload: { name: 'First' },
    });
    expect(first.statusCode).toBe(201);
    const second = await ctx.app.inject({
      method: 'POST',
      url: '/api/projects',
      headers,
      payload: { name: 'Second' },
    });
    expect(second.statusCode).toBe(201);

    const response = await ctx.app.inject({
      method: 'GET',
      url: '/api/projects',
      headers: hostHeader,
    });
    expect(response.statusCode).toBe(200);
    const projects = projectSchema.array().parse(response.json());
    expect(projects).toHaveLength(2);
    expect(projects.map((project) => project.name)).toEqual(
      expect.arrayContaining(['First', 'Second']),
    );
    expect(projects[0]!.updatedAt >= projects[1]!.updatedAt).toBe(true);
  });
});
