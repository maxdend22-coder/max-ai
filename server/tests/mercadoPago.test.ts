import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import {
  decryptSecret,
  encryptSecret,
  isValidBrazilianCpf,
  verifyMercadoPagoWebhookSignature,
} from '../src/services/mercadoPago.js';

const encryptionKey = Buffer.alloc(32, 19).toString('hex');

test('tokens Mercado Pago são criptografados com AES-256-GCM e autenticados', () => {
  const secret = 'APP_USR-super-secret-access-token';
  const encrypted = encryptSecret(secret, encryptionKey);
  assert.notEqual(encrypted, secret);
  assert.equal(decryptSecret(encrypted, encryptionKey), secret);
  assert.throws(() => decryptSecret(encrypted, Buffer.alloc(32, 20).toString('hex')));
});

test('webhook exige assinatura HMAC válida e compara o identificador do evento', () => {
  const webhookSecret = 'webhook-signature-secret';
  const timestamp = String(Date.now());
  const requestId = 'd5dfb4e8-8f0d-4d65-9438-3b9f5312a123';
  const dataId = '123456789';
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${timestamp};`;
  const digest = createHmac('sha256', webhookSecret).update(manifest).digest('hex');
  const signature = `ts=${timestamp},v1=${digest}`;

  assert.equal(verifyMercadoPagoWebhookSignature(signature, requestId, dataId, webhookSecret), true);
  assert.equal(verifyMercadoPagoWebhookSignature(signature, requestId, '987654321', webhookSecret), false);
  assert.equal(verifyMercadoPagoWebhookSignature(signature, 'different-request', dataId, webhookSecret), false);
  assert.equal(verifyMercadoPagoWebhookSignature(signature, requestId, dataId, ''), false);
  assert.equal(verifyMercadoPagoWebhookSignature('ts=1,v1=invalid', requestId, dataId, webhookSecret), false);
});

test('CPF do pagador é validado também no backend', () => {
  assert.equal(isValidBrazilianCpf('52998224725'), true);
  assert.equal(isValidBrazilianCpf('52998224724'), false);
  assert.equal(isValidBrazilianCpf('11111111111'), false);
  assert.equal(isValidBrazilianCpf('123'), false);
});
