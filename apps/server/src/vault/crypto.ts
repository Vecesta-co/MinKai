import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { VaultError } from './errors.js';

const envelopeSchema = z.object({
  v: z.literal(1),
  iv: z.string().min(1),
  tag: z.string().min(1),
  // Empty plaintext legitimately produces empty ciphertext; the GCM tag still authenticates it.
  data: z.string(),
});

export const MASTER_KEY_BYTES = 32;
const IV_BYTES = 12;

export function encryptSecret(plaintext: string, masterKey: Buffer): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', masterKey, iv);
  const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return JSON.stringify({
    v: 1,
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: data.toString('base64'),
  });
}

export function decryptSecret(envelope: string, masterKey: Buffer): string {
  let parsed: z.infer<typeof envelopeSchema>;
  try {
    parsed = envelopeSchema.parse(JSON.parse(envelope));
  } catch (error) {
    throw new VaultError('bad-envelope', 'Stored secret envelope is malformed.', { cause: error });
  }
  try {
    const decipher = createDecipheriv('aes-256-gcm', masterKey, Buffer.from(parsed.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(parsed.tag, 'base64'));
    return Buffer.concat([
      decipher.update(Buffer.from(parsed.data, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  } catch (error) {
    // GCM authentication failure: wrong master key or tampered ciphertext.
    throw new VaultError(
      'decrypt-failed',
      'Secret could not be decrypted with the current master key.',
      {
        cause: error,
      },
    );
  }
}
