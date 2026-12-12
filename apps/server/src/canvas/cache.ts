import type { CacheStore, NodeValue } from './types.js';

// In-process cache: results live for the server's lifetime. Keys are content
// fingerprints, so a graph edit naturally misses; no eviction is needed at the
// node counts Canvas targets.
export class MemoryCache implements CacheStore {
  private readonly entries = new Map<string, NodeValue>();

  async get(key: string): Promise<NodeValue | null> {
    return this.entries.get(key) ?? null;
  }

  async set(key: string, value: NodeValue): Promise<void> {
    this.entries.set(key, value);
  }
}
