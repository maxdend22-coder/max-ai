import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import {
  decryptSecret,
  encryptSecret,
  isValidBrazilianCpf,
  verifyMercadoPagoWebhookSignature,
} from '../src/services/mercadoPago.js';

const encryptionKey = 'a'.repeat(64);

test('tokens do Mercado Pago são criptografados com autenticação e podem ser recuperados', () => {
  const original = JSON.stringify({
    access_token: 'APP_USR_access_token_example',
    refresh_token: 'TG-000000-example',
  });
  const encrypted = encryptSecret(original, encryptionKey);

  assert.notEqual(encrypted, original);
  assert.equal(decryptSecret(encrypted, encryptionKey), original);
  assert.throws(() => decryptSecret(encrypted, 'b'.repeat(64)));
});

test('credenciais criptografadas rejeitam conteúdo adulterado', () => {
  const encrypted = encryptSecret('token protegido', encryptionKey);
  const [iv, tag, ciphertext] = encrypted.split('.');
  const replacement = (ciphertext[0] === 'A' ? 'B' : 'A') + ciphertext.slice(1);

  assert.throws(() => decryptSecret([iv, tag, replacement].join('.'), encryptionKey));
});

test('validação de CPF aceita um número válido e recusa sequências e dígitos incorretos', () => {
  assert.equal(isValidBrazilianCpf('529.982.247-25'), true);
  assert.equal(isValidBrazilianCpf('111.111.111-11'), false);
  assert.equal(isValidBrazilianCpf('529.982.247-24'), false);
  assert.equal(isValidBrazilianCpf('123'), false);
});

test('webhook Mercado Pago exige assinatura HMAC válida e vincula id e request-id', () => {
  const dataId = '123456789';
  const requestId = 'request-abc-123';
  const timestamp = '1798630000';
  const secret = 'webhook-secret-for-test-only';
  const manifest = `id:${dataId};request-id:${requestId};ts:${timestamp};`;
  const v1 = createHmac('sha256', secret).update(manifest).digest('hex');
  const signature = `ts=${timestamp},v1=${v1}`;

  assert.equal(verifyMercadoPagoWebhookSignature(signature, requestId, dataId, secret), true);
  assert.equal(verifyMercadoPagoWebhookSignature(signature, 'different-request', dataId, secret), false);
  assert.equal(verifyMercadoPagoWebhookSignature(signature, requestId, '987654321', secret), false);
  assert.equal(verifyMercadoPagoWebhookSignature(signature, requestId, dataId, ''), false);
  assert.equal(verifyMercadoPagoWebhookSignature('v1=not-a-signature', requestId, dataId, secret), false);
});
