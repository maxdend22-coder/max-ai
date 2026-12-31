import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
// The demo identity is enabled only inside this isolated test process.
// No production deployment receives these headers or this configuration.
process.env.NODE_ENV = 'test';
process.env.DEV_AUTH_ENABLED = 'true';
process.env.SICOOB_CONFIG_ENCRYPTION_KEY = 'a'.repeat(64);
process.env.MAX_AI_INFERENCE_URL = 'https://cloud-ai-test.invalid';
process.env.MAX_AI_INFERENCE_TOKEN = 'private-test-token';

const [{ default: app }, { deleteRecord, getRecord, setRecord }, { env }] = await Promise.all([
  import('../src/app.js'),
  import('../src/store.js'),
  import('../src/config/env.js'),
]);

test('cloud AI chat requires auth, persists per-user and blocks local model routes', async () => {
  const uid = `local-chat-test-${Date.now()}`;
  const otherUid = `${uid}-other`;
  const videoUid = `${uid}-video`;
  const ownerUid = `${uid}-owner`;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url.startsWith('https://cloud-ai-test.invalid/')) {
      assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer private-test-token');
      const body = JSON.parse(String(init?.body || '{}'));
      assert.equal(body.mode, 'general');
      return new Response(JSON.stringify({
        text: 'Resposta de teste processada pela nuvem.',
        provider: 'cloudflare-workers-ai',
        model: '@cf/zai-org/glm-4.7-flash',
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return originalFetch(input, init);
  }) as typeof fetch;
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${address.port}/api`;
  let savedSessionId = '';
  const headers = (userId: string) => ({
    'content-type': 'application/json',
    'x-demo-user': userId,
    'x-demo-role': 'client',
  });
  const ownerHeaders = {
    'content-type': 'application/json',
    'x-demo-user': ownerUid,
    'x-demo-role': 'owner',
  };

  try {
    const anonymous = await fetch(`${base}/ai/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'Pergunta' }),
    });
    assert.equal(anonymous.status, 401);
    assert.equal((await anonymous.json()).error, 'AUTH_REQUIRED');

    const legacyLocal = await fetch(`${base}/chat/sessions/local-message`, {
      method: 'POST',
      headers: headers(uid),
      body: JSON.stringify({ message: 'Pergunta', answer: 'Resposta local' }),
    });
    assert.equal(legacyLocal.status, 410);
    assert.equal((await legacyLocal.json()).error, 'LOCAL_AI_DISABLED');

    const saved = await fetch(`${base}/ai/chat`, {
      method: 'POST',
      headers: headers(uid),
      body: JSON.stringify({
        message: 'Explique a função deste componente.',
        history: [{ role: 'user', content: 'Olá' }, { role: 'assistant', content: 'Olá! Como posso ajudar?' }],
        mode: 'general',
      }),
    });
    assert.equal(saved.status, 200);
    const result = await saved.json() as { sessionId: string; provider: string; model: string; text: string };
    assert.ok(result.sessionId);
    savedSessionId = result.sessionId;
    assert.equal(result.provider, 'cloudflare-workers-ai');
    assert.equal(result.model, '@cf/zai-org/glm-4.7-flash');
    assert.equal(result.text, 'Resposta de teste processada pela nuvem.');

    const stored = await getRecord('chatSessions', result.sessionId);
    assert.equal(stored?.uid, uid);
    assert.equal(stored?.messages?.at(-1)?.content, result.text);
    assert.equal(stored?.messages?.at(-1)?.provider, 'cloudflare-workers-ai');

    const crossAccount = await fetch(`${base}/chat/sessions/${encodeURIComponent(result.sessionId)}`, {
      headers: headers(otherUid),
    });
    assert.equal(crossAccount.status, 404);
    assert.equal((await crossAccount.json()).error, 'CHAT_SESSION_NOT_FOUND');

    const localVideo = await fetch(`${base}/video/local/authorize`, {
      method: 'POST',
      headers: headers(videoUid),
      body: JSON.stringify({}),
    });
    assert.equal(localVideo.status, 410);
    assert.equal((await localVideo.json()).error, 'LOCAL_VIDEO_DISABLED');

    const cloudVideoBlocked = await fetch(`${base}/video/projects`, {
      method: 'POST',
      headers: headers(videoUid),
      body: JSON.stringify({ title: 'Vídeo', prompt: 'Uma cena cinematográfica de teste.' }),
    });
    assert.equal(cloudVideoBlocked.status, 503);
    assert.equal((await cloudVideoBlocked.json()).error, 'CLOUD_VIDEO_BILLING_REQUIRED');
    const userAfterVideoBlock = await getRecord('users', videoUid);
    assert.equal(userAfterVideoBlock?.subscription.status, 'not_started');
    assert.equal(userAfterVideoBlock?.subscription.trialGrantedAt, null);

    const nonOwnerConfig = await fetch(`${base}/owner/receiving-account-config`, {
      headers: headers(uid),
    });
    assert.equal(nonOwnerConfig.status, 403);

    const ownerDefault = await fetch(`${base}/owner/receiving-account-config`, {
      headers: ownerHeaders,
    });
    assert.equal(ownerDefault.status, 200);
    assert.equal((await ownerDefault.json()).institution, 'Sicoob');

    // Existing legacy data is encrypted and the plaintext record is replaced on Owner-only read.
    await setRecord('ownerIntegrations', 'sicoob', {
      institution: 'Sicoob',
      agency: 'LEGACY-123',
      accountNumber: '98765-4',
      accountType: 'corrente',
      pixKey: 'legacy@maxai.example',
      pixKeyType: 'email',
      pixAutomaticContracted: false,
      pixApiRequested: false,
    }, false);
    const legacyRead = await fetch(`${base}/owner/receiving-account-config`, { headers: ownerHeaders });
    assert.equal(legacyRead.status, 200);
    const sanitizedLegacy = await legacyRead.json();
    assert.equal(sanitizedLegacy.agency, 'LEGACY-123');
    assert.equal(sanitizedLegacy.companyName, undefined);
    assert.equal(sanitizedLegacy.cnpj, undefined);
    const migratedLegacy = await getRecord('ownerIntegrations', 'sicoob');
    assert.equal(migratedLegacy?.agency, undefined);
    assert.equal(migratedLegacy?.pixKey, undefined);
    assert.equal(migratedLegacy?.encryptedPayload?.algorithm, 'aes-256-gcm');

    const ownerSave = await fetch(`${base}/owner/receiving-account-config`, {
      method: 'PUT',
      headers: ownerHeaders,
      body: JSON.stringify({
        agency: '1234',
        accountNumber: '56789-0',
        accountType: 'corrente',
        pixKey: 'recebimentos@maxai.example',
        pixKeyType: 'email',
        pixAutomaticContracted: false,
        pixApiRequested: true,
      }),
    });
    assert.equal(ownerSave.status, 200);
    const savedAccount = await ownerSave.json();
    assert.equal(savedAccount.ok, true);
    assert.equal(savedAccount.connected, false);
    assert.equal(savedAccount.encryptedAtRest, true);
    assert.equal(savedAccount.config.pixKeyType, 'email');
    const storedAccount = await getRecord('ownerIntegrations', 'sicoob');
    assert.equal(storedAccount?.companyName, undefined);
    assert.equal(storedAccount?.cnpj, undefined);
    assert.equal(storedAccount?.agency, undefined);
    assert.equal(storedAccount?.accountNumber, undefined);
    assert.equal(storedAccount?.pixKey, undefined);
    assert.equal(storedAccount?.encryptedPayload?.algorithm, 'aes-256-gcm');
    assert.equal(storedAccount?.apiConnectionStatus, 'pending_sicoob_approval_and_backend_validation');
    assert.equal(JSON.stringify(storedAccount).includes('12345678000195'), false);
    assert.equal(JSON.stringify(storedAccount).includes('recebimentos@maxai.example'), false);

    const ownerReadBack = await fetch(`${base}/owner/receiving-account-config`, { headers: ownerHeaders });
    assert.equal(ownerReadBack.status, 200);
    const decryptedForOwner = await ownerReadBack.json();
    assert.equal(decryptedForOwner.companyName, undefined);
    assert.equal(decryptedForOwner.cnpj, undefined);
    assert.equal(decryptedForOwner.businessAccountEligible, undefined);
    assert.equal(decryptedForOwner.agency, '1234');
    assert.equal(decryptedForOwner.pixKey, 'recebimentos@maxai.example');
    assert.equal(decryptedForOwner.encryptedPayload, undefined);
    assert.equal(ownerReadBack.headers.get('cache-control'), 'private, no-store, max-age=0');

    const publicConfig = await fetch(`${base}/public-config`);
    const publicConfigText = await publicConfig.text();
    assert.equal(publicConfigText.includes('12345678000195'), false);
    assert.equal(publicConfigText.includes('recebimentos@maxai.example'), false);

    const customerPayment = await fetch(`${base}/billing/payment-method`, { headers: headers(uid) });
    assert.equal(customerPayment.status, 200);
    const customerPaymentBody = await customerPayment.json();
    assert.equal(customerPaymentBody.provider, 'customer-payment-gateways');
    assert.equal(JSON.stringify(customerPaymentBody).toLowerCase().includes('sicoob'), false);

    const activeEncryptionKey = env.sicoobConfigEncryptionKey;
    env.sicoobConfigEncryptionKey = '';
    try {
      const blockedRead = await fetch(`${base}/owner/receiving-account-config`, { headers: ownerHeaders });
      assert.equal(blockedRead.status, 503);
      assert.equal((await blockedRead.json()).error, 'SICOOB_ENCRYPTION_NOT_CONFIGURED');

      const blockedSave = await fetch(`${base}/owner/receiving-account-config`, {
        method: 'PUT',
        headers: ownerHeaders,
        body: JSON.stringify({
          agency: '4321',
          accountNumber: '99999-0',
          pixKey: 'blocked@maxai.example',
          pixKeyType: 'email',
        }),
      });
      assert.equal(blockedSave.status, 503);
      assert.equal((await getRecord('ownerIntegrations', 'sicoob'))?.agency, undefined);
    } finally {
      env.sicoobConfigEncryptionKey = activeEncryptionKey;
    }
  } finally {
    globalThis.fetch = originalFetch;
    await deleteRecord('chatSessions', savedSessionId).catch(() => false);
    await deleteRecord('ownerIntegrations', 'sicoob').catch(() => false);
    await deleteRecord('users', uid).catch(() => false);
    await deleteRecord('users', otherUid).catch(() => false);
    await deleteRecord('users', videoUid).catch(() => false);
    await deleteRecord('users', ownerUid).catch(() => false);
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${address.port}/api`;
  let savedSessionId = '';

  const headers = (userId: string) => ({
    'content-type': 'application/json',
    'x-demo-user': userId,
    'x-demo-role': 'client',
  });
  const ownerHeaders = {
    'content-type': 'application/json',
    'x-demo-user': ownerUid,
    'x-demo-role': 'owner',
  };

  try {
    const anonymous = await fetch(`${base}/chat/sessions/local-message`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'Pergunta', answer: 'Resposta local' }),
    });
    assert.equal(anonymous.status, 401);
    assert.equal((await anonymous.json()).error, 'AUTH_REQUIRED');

    const saved = await fetch(`${base}/chat/sessions/local-message`, {
      method: 'POST',
      headers: headers(uid),
      body: JSON.stringify({
        message: 'Explique a função deste componente.',
        answer: 'Este componente renderiza a interface local.',
        history: [{ role: 'user', content: 'Olá' }, { role: 'assistant', content: 'Olá! Como posso ajudar?' }],
      }),
    });
    assert.equal(saved.status, 200);
    const result = await saved.json() as { sessionId: string; provider: string; model: string; text: string };
    assert.ok(result.sessionId);
    savedSessionId = result.sessionId;
    assert.equal(result.provider, 'ollama-local');
    assert.equal(result.model, 'qwen2.5-coder:7b');
    assert.equal(result.text, 'Este componente renderiza a interface local.');

    const stored = await getRecord('chatSessions', result.sessionId);
    assert.equal(stored?.uid, uid);
    assert.equal(stored?.messages?.at(-1)?.content, result.text);
    assert.equal(stored?.messages?.at(-1)?.provider, 'ollama-local');

    const crossAccount = await fetch(`${base}/chat/sessions/${encodeURIComponent(result.sessionId)}`, {
      headers: headers(otherUid),
    });
    assert.equal(crossAccount.status, 404);
    assert.equal((await crossAccount.json()).error, 'CHAT_SESSION_NOT_FOUND');

    const cloudChat = await fetch(`${base}/ai/chat`, {
      method: 'POST',
      headers: headers(uid),
      body: JSON.stringify({ message: 'Não usar serviço em nuvem.' }),
    });
    assert.equal(cloudChat.status, 410);
    assert.equal((await cloudChat.json()).error, 'CLOUD_AI_REMOVED');

    const authorizeVideo = await fetch(`${base}/video/local/authorize`, {
      method: 'POST',
      headers: headers(videoUid),
      body: JSON.stringify({}),
    });
    assert.equal(authorizeVideo.status, 200);
    const authorization = await authorizeVideo.json() as { attemptId: string; provider: string };
    assert.ok(authorization.attemptId);
    assert.equal(authorization.provider, 'wan21-webgpu-local');
    videoAttemptId = authorization.attemptId;
    const beforeVideoCompletion = await getRecord('users', videoUid);
    assert.equal(beforeVideoCompletion?.subscription.status, 'not_started');
    assert.equal(beforeVideoCompletion?.subscription.trialGrantedAt, null);

    const completedAttemptId = videoAttemptId;
    const completeVideo = await fetch(`${base}/video/local/complete`, {
      method: 'POST',
      headers: headers(videoUid),
      body: JSON.stringify({ attemptId: completedAttemptId }),
    });
    assert.equal(completeVideo.status, 200);
    const completedRecord = await getRecord('videoLocalAttempts', completedAttemptId);
    assert.equal(completedRecord?.status, 'completed');

    // A cancel arriving late must not erase a completed video authorization.
    const lateCancel = await fetch(`${base}/video/local/cancel`, {
      method: 'POST',
      headers: headers(videoUid),
      body: JSON.stringify({ attemptId: completedAttemptId }),
    });
    assert.equal(lateCancel.status, 200);

    // Simulate a lost HTTP response: retrying completion is idempotent.
    const retryCompletion = await fetch(`${base}/video/local/complete`, {
      method: 'POST',
      headers: headers(videoUid),
      body: JSON.stringify({ attemptId: completedAttemptId }),
    });
    assert.equal(retryCompletion.status, 200);
    const retryBody = await retryCompletion.json() as { alreadyCompleted: boolean };
    assert.equal(retryBody.alreadyCompleted, true);

    const afterVideoCompletion = await getRecord('users', videoUid);
    assert.equal(afterVideoCompletion?.subscription.status, 'trial');
    assert.ok(afterVideoCompletion?.subscription.trialGrantedAt > 0);

    const nonOwnerConfig = await fetch(`${base}/owner/receiving-account-config`, {
      headers: headers(uid),
    });
    assert.equal(nonOwnerConfig.status, 403);

    const ownerDefault = await fetch(`${base}/owner/receiving-account-config`, {
      headers: ownerHeaders,
    });
    assert.equal(ownerDefault.status, 200);
    assert.equal((await ownerDefault.json()).institution, 'Sicoob');

    // Existing legacy data is encrypted and the plaintext record is replaced on Owner-only read.
    await setRecord('ownerIntegrations', 'sicoob', {
      institution: 'Sicoob',
      companyName: 'Empresa legado',
      cnpj: '12345678000195',
      agency: 'LEGACY-123',
      accountNumber: '98765-4',
      accountType: 'corrente',
      businessAccountEligible: true,
      pixKey: 'legacy@maxai.example',
      pixKeyType: 'email',
      pixAutomaticContracted: false,
      pixApiRequested: false,
    }, false);
    const legacyRead = await fetch(`${base}/owner/receiving-account-config`, { headers: ownerHeaders });
    assert.equal(legacyRead.status, 200);
    const sanitizedLegacy = await legacyRead.json();
    assert.equal(sanitizedLegacy.agency, 'LEGACY-123');
    assert.equal(sanitizedLegacy.companyName, undefined);
    assert.equal(sanitizedLegacy.cnpj, undefined);
    const migratedLegacy = await getRecord('ownerIntegrations', 'sicoob');
    assert.equal(migratedLegacy?.agency, undefined);
    assert.equal(migratedLegacy?.pixKey, undefined);
    assert.equal(migratedLegacy?.encryptedPayload?.algorithm, 'aes-256-gcm');

    const ownerSave = await fetch(`${base}/owner/receiving-account-config`, {
      method: 'PUT',
      headers: ownerHeaders,
      body: JSON.stringify({
        agency: '1234',
        accountNumber: '56789-0',
        accountType: 'corrente',
        pixKey: 'recebimentos@maxai.example',
        pixKeyType: 'email',
        pixAutomaticContracted: false,
        pixApiRequested: true,
      }),
    });
    assert.equal(ownerSave.status, 200);
    const savedAccount = await ownerSave.json();
    assert.equal(savedAccount.ok, true);
    assert.equal(savedAccount.connected, false);
    assert.equal(savedAccount.encryptedAtRest, true);
    assert.equal(savedAccount.config.pixKeyType, 'email');
    const storedAccount = await getRecord('ownerIntegrations', 'sicoob');
    assert.equal(storedAccount?.companyName, undefined);
    assert.equal(storedAccount?.cnpj, undefined);
    assert.equal(storedAccount?.agency, undefined);
    assert.equal(storedAccount?.accountNumber, undefined);
    assert.equal(storedAccount?.pixKey, undefined);
    assert.equal(storedAccount?.encryptedPayload?.algorithm, 'aes-256-gcm');
    assert.equal(storedAccount?.apiConnectionStatus, 'pending_sicoob_approval_and_backend_validation');
    assert.equal(JSON.stringify(storedAccount).includes('12345678000195'), false);
    assert.equal(JSON.stringify(storedAccount).includes('recebimentos@maxai.example'), false);

    const ownerReadBack = await fetch(`${base}/owner/receiving-account-config`, { headers: ownerHeaders });
    assert.equal(ownerReadBack.status, 200);
    const decryptedForOwner = await ownerReadBack.json();
    assert.equal(decryptedForOwner.companyName, undefined);
    assert.equal(decryptedForOwner.cnpj, undefined);
    assert.equal(decryptedForOwner.businessAccountEligible, undefined);
    assert.equal(decryptedForOwner.agency, '1234');
    assert.equal(decryptedForOwner.pixKey, 'recebimentos@maxai.example');
    assert.equal(decryptedForOwner.encryptedPayload, undefined);
    assert.equal(ownerReadBack.headers.get('cache-control'), 'private, no-store, max-age=0');

    const publicConfig = await fetch(`${base}/public-config`);
    const publicConfigText = await publicConfig.text();
    assert.equal(publicConfigText.includes('12345678000195'), false);
    assert.equal(publicConfigText.includes('recebimentos@maxai.example'), false);

    const activeEncryptionKey = env.sicoobConfigEncryptionKey;
    env.sicoobConfigEncryptionKey = '';
    try {
      const blockedRead = await fetch(`${base}/owner/receiving-account-config`, { headers: ownerHeaders });
      assert.equal(blockedRead.status, 503);
      assert.equal((await blockedRead.json()).error, 'SICOOB_ENCRYPTION_NOT_CONFIGURED');

      const blockedSave = await fetch(`${base}/owner/receiving-account-config`, {
        method: 'PUT',
        headers: ownerHeaders,
        body: JSON.stringify({
          agency: '4321',
          accountNumber: '99999-0',
          pixKey: 'blocked@maxai.example',
          pixKeyType: 'email',
        }),
      });
      assert.equal(blockedSave.status, 503);
      assert.equal((await getRecord('ownerIntegrations', 'sicoob'))?.agency, undefined);
    } finally {
      env.sicoobConfigEncryptionKey = activeEncryptionKey;
    }
  } finally {
    if (videoAttemptId) await deleteRecord('videoLocalAttempts', videoAttemptId).catch(() => false);
    if (savedSessionId) await deleteRecord('chatSessions', savedSessionId).catch(() => false);
    await deleteRecord('ownerIntegrations', 'sicoob').catch(() => false);
    await deleteRecord('users', uid).catch(() => false);
    await deleteRecord('users', otherUid).catch(() => false);
    await deleteRecord('users', videoUid).catch(() => false);
    await deleteRecord('users', ownerUid).catch(() => false);
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
