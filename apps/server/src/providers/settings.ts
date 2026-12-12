import { providerSettingsSchema, type ProviderSettings } from '@minkai/shared';
import type { Db } from '../db/index.js';
import { readSetting, writeSetting } from '../db/settings.js';

const keyFor = (providerId: string): string => `provider-settings:${providerId}`;

export async function readProviderSettings(db: Db, providerId: string): Promise<ProviderSettings> {
  const raw = await readSetting(db, keyFor(providerId));
  if (raw === null) return {};
  try {
    return providerSettingsSchema.parse(JSON.parse(raw));
  } catch {
    // Stored settings are server-controlled; a corrupt row falls back to
    // defaults rather than breaking provider creation on every engine tick.
    return {};
  }
}

export async function writeProviderSettings(
  db: Db,
  providerId: string,
  settings: ProviderSettings,
): Promise<ProviderSettings> {
  const parsed = providerSettingsSchema.parse(settings);
  await writeSetting(db, keyFor(providerId), JSON.stringify(parsed));
  return parsed;
}
