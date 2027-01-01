import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { env } from '../config/env.js';

const AAD = Buffer.from('max-ai:ownerIntegrations:sicoob:v1', 'utf8');

export type EncryptedSicoobPayload = {
  version: 1;
  algorithm: 'aes-256-gcm';
  iv: string;
  authTag: string;
  ciphertext: string;
};

function encryptionKey(): Buffer {
  const configured = env.sicoobConfigEncryptionKey.trim();
  if (/^[0-9a-fA-F]{64}$/.test(configured)) {
    return Buffer.from(configured, 'hex');
  }

  if (/^[A-Za-z0-9+/]{43}=$/.test(configured)) {
    const decoded = Buffer.from(configured, 'base64');
    if (decoded.length === 32 && decoded.toString('base64') === configured) return decoded;
  }

  throw new Error('SICOOB_ENCRYPTION_KEY_MISSING_OR_INVALID');
}

/** Encrypt owner-only bank details before they enter the persistent store. */
export function encryptSicoobConfig(value: Record<string, unknown>): EncryptedSicoobPayload {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  cipher.setAAD(AAD);
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(value), 'utf8'),
    cipher.final(),
  ]);
  return {
    version: 1,
    algorithm: 'aes-256-gcm',
    iv: iv.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
    ciphertext: ciphertext.toString('base64'),
  };
}

/** Decrypt only inside the server route after requireAuth + requireOwner. */
export function decryptSicoobConfig(payload: EncryptedSicoobPayload): Record<string, unknown> {
  if (!payload || payload.version !== 1 || payload.algorithm !== 'aes-256-gcm') {
    throw new Error('SICOOB_ENCRYPTED_PAYLOAD_INVALID');
  }
  const key = encryptionKey();
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(payload.iv, 'base64'));
    decipher.setAAD(AAD);
    decipher.setAuthTag(Buffer.from(payload.authTag, 'base64'));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(payload.ciphertext, 'base64')),
      decipher.final(),
    ]).toString('utf8');
    const parsed = JSON.parse(plaintext);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('SICOOB_ENCRYPTED_PAYLOAD_INVALID');
    }
    return parsed as Record<string, unknown>;
  } catch {
    // Keep cryptographic failures generic; never leak plaintext or key details.
    throw new Error('SICOOB_ENCRYPTED_PAYLOAD_INVALID');
  }
}


/** Per-user encrypted vault for third-party integration tokens. */
export type EncryptedUserIntegrationPayload = EncryptedSicoobPayload;
function userIntegrationEncryptionKey(): Buffer {
  const configured = env.userIntegrationsEncryptionKey.trim();
  if (/^[0-9a-fA-F]{64}$/.test(configured)) return Buffer.from(configured, 'hex');
  if (/^[A-Za-z0-9+/]{43}=$/.test(configured)) {
    const decoded = Buffer.from(configured, 'base64');
    if (decoded.length === 32 && decoded.toString('base64') === configured) return decoded;
  }
  throw new Error('USER_INTEGRATIONS_ENCRYPTION_KEY_MISSING_OR_INVALID');
}

function userIntegrationAad(uid: string): Buffer {
  if (!uid || uid.length > 256) throw new Error('USER_INTEGRATION_UID_INVALID');
  return Buffer.from(`max-ai:userIntegrations:${uid}:v1`, 'utf8');
}
export function encryptUserIntegrationPayload(uid: string, value: Record<string, unknown>): EncryptedUserIntegrationPayload {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', userIntegrationEncryptionKey(), iv);
  cipher.setAAD(userIntegrationAad(uid));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return { version: 1, algorithm: 'aes-256-gcm', iv: iv.toString('base64'), authTag: cipher.getAuthTag().toString('base64'), ciphertext: ciphertext.toString('base64') };
}
export function decryptUserIntegrationPayload(uid: string, payload: EncryptedUserIntegrationPayload): Record<string, unknown> {
  if (!payload || payload.version !== 1 || payload.algorithm !== 'aes-256-gcm') throw new Error('USER_INTEGRATION_PAYLOAD_INVALID');
  try {
    const decipher = createDecipheriv('aes-256-gcm', userIntegrationEncryptionKey(), Buffer.from(payload.iv, 'base64'));
    decipher.setAAD(userIntegrationAad(uid));
    decipher.setAuthTag(Buffer.from(payload.authTag, 'base64'));
    const plaintext = Buffer.concat([decipher.update(Buffer.from(payload.ciphertext, 'base64')), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(plaintext);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('USER_INTEGRATION_PAYLOAD_INVALID');
    return parsed as Record<string, unknown>;
  } catch { throw new Error('USER_INTEGRATION_PAYLOAD_INVALID'); }
}
