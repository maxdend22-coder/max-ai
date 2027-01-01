import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../src/config/env.js';
import { decryptUserIntegrationPayload, encryptUserIntegrationPayload } from '../src/services/secureConfig.js';

test('tokens de integrações são cifrados por usuário e não podem ser lidos por outra conta', () => {
  const previous = env.userIntegrationsEncryptionKey;
  env.userIntegrationsEncryptionKey = '11'.repeat(32);
  try {
    const payload = encryptUserIntegrationPayload('cliente-a', {
      provider: 'ima',
      accessToken: 'token-de-teste',
      refreshToken: 'refresh-de-teste',
    });
    assert.equal(decryptUserIntegrationPayload('cliente-a', payload).accessToken, 'token-de-teste');
    assert.throws(
      () => decryptUserIntegrationPayload('cliente-b', payload),
      (error: any) => error.message === 'USER_INTEGRATION_PAYLOAD_INVALID',
    );
    assert.throws(
      () => decryptUserIntegrationPayload('cliente-a', { ...payload, ciphertext: 'invalid' }),
      (error: any) => error.message === 'USER_INTEGRATION_PAYLOAD_INVALID',
    );
  } finally {
    env.userIntegrationsEncryptionKey = previous;
  }
});
