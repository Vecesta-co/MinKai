import { eq } from 'drizzle-orm';
import type { Db } from '../db/index.js';
import { providerKeys } from '../db/schema.js';
import { decryptSecret, encryptSecret } from './crypto.js';

export interface MaskedKey {
  providerId: string;
  last4: string;
  updatedAt: string;
}

// The only component that ever sees plaintext keys. Callers outside the server
// process get MaskedKey (last 4) exclusively; getKey is for adapter use only.
export class KeyVault {
  constructor(
    private readonly db: Db,
    private readonly masterKey: Buffer,
  ) {}

  async setKey(providerId: string, apiKey: string): Promise<MaskedKey> {
    const envelope = encryptSecret(apiKey, this.masterKey);
    const last4 = apiKey.slice(-4);
    const now = new Date().toISOString();
    await this.db
      .insert(providerKeys)
      .values({ providerId, envelope, last4, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({
        target: providerKeys.providerId,
        set: { envelope, last4, updatedAt: now },
      });
    return { providerId, last4, updatedAt: now };
  }

  async getKey(providerId: string): Promise<string | null> {
    const row = await this.findRow(providerId);
    return row === null ? null : decryptSecret(row.envelope, this.masterKey);
  }

  async getMasked(providerId: string): Promise<MaskedKey | null> {
    const row = await this.findRow(providerId);
    return row === null
      ? null
      : { providerId: row.providerId, last4: row.last4, updatedAt: row.updatedAt };
  }

  async listMasked(): Promise<MaskedKey[]> {
    const rows = await this.db.select().from(providerKeys);
    return rows.map((row) => ({
      providerId: row.providerId,
      last4: row.last4,
      updatedAt: row.updatedAt,
    }));
  }

  async deleteKey(providerId: string): Promise<boolean> {
    const existing = await this.findRow(providerId);
    if (existing === null) return false;
    await this.db.delete(providerKeys).where(eq(providerKeys.providerId, providerId));
    return true;
  }

  // Re-encrypts every row under newMasterKey. Decrypts all rows before writing
  // anything, so a wrong old key fails fast without partial updates. This vault
  // keeps its original key; construct a new KeyVault with newMasterKey after.
  async rotate(newMasterKey: Buffer): Promise<number> {
    const rows = await this.db.select().from(providerKeys);
    const reencrypted = rows.map((row) => ({
      providerId: row.providerId,
      envelope: encryptSecret(decryptSecret(row.envelope, this.masterKey), newMasterKey),
    }));
    const now = new Date().toISOString();
    await this.db.transaction(async (tx) => {
      for (const item of reencrypted) {
        await tx
          .update(providerKeys)
          .set({ envelope: item.envelope, updatedAt: now })
          .where(eq(providerKeys.providerId, item.providerId));
      }
    });
    return reencrypted.length;
  }

  private async findRow(providerId: string): Promise<typeof providerKeys.$inferSelect | null> {
    const rows = await this.db
      .select()
      .from(providerKeys)
      .where(eq(providerKeys.providerId, providerId))
      .limit(1);
    return rows[0] ?? null;
  }
}
