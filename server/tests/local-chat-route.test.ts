import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';

// Isolated test credentials. No production environment receives these values.
process.env.NODE_ENV = 'test';
process.env.DEV_AUTH_ENABLED = 'true';
process.env.SICOOB_CONFIG_ENCRYPTION_KEY = 'a'.repeat(64);
process.env.MAX_AI_INFERENCE_URL = 'https://cloud-ai-test.invalid';
process.env.MAX_AI_INFERENCE_TOKEN = 'private-test-token';

const [{ default: app }, { deleteRecord, getRecord }, { env }] = await Promise.all([
  import('../src/app.js'),
  import('../src/store.js'),
  import('../src/config/env.js'),
]);

test('cliente usa IA na nuvem, não usa motor local e não acessa configuração bancária do proprietário', async () => {
  const uid = `cloud-chat-test-${Date.now()}`;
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
        text: 'Resposta processada pela IA na nuvem.',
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
  const clientHeaders = (userId: string) => ({
    'content-type': 'application/json',
    'x-demo-user': userId,
    'x-demo-role': 'client',
  });
  const ownerHeaders = {
    'content-type': 'application/json',
    'x-demo-user': ownerUid,
    'x-demo-role': 'owner',
  };
  let savedSessionId = '';

  try {
    const anonymous = await fetch(`${base}/ai/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'Olá' }),
    });
    assert.equal(anonymous.status, 401);
    assert.equal((await anonymous.json()).error, 'AUTH_REQUIRED');

    const legacyLocal = await fetch(`${base}/chat/sessions/local-message`, {
      method: 'POST',
      headers: clientHeaders(uid),
      body: JSON.stringify({ message: 'Pergunta', answer: 'Resposta local' }),
    });
    assert.equal(legacyLocal.status, 410);
    assert.equal((await legacyLocal.json()).error, 'LOCAL_AI_DISABLED');

    const response = await fetch(`${base}/ai/chat`, {
      method: 'POST',
      headers: clientHeaders(uid),
      body: JSON.stringify({
        message: 'Explique uma função.',
        history: [{ role: 'user', content: 'Olá' }],
        mode: 'general',
        locale: 'pt-BR',
      }),
    });
    assert.equal(response.status, 200);
    const result = await response.json() as { sessionId: string; text: string; provider: string; model: string };
    assert.ok(result.sessionId);
    savedSessionId = result.sessionId;
    assert.equal(result.text, 'Resposta processada pela IA na nuvem.');
    assert.equal(result.provider, 'cloudflare-workers-ai');
    assert.equal(result.model, '@cf/zai-org/glm-4.7-flash');

    const stored = await getRecord('chatSessions', result.sessionId);
    assert.equal(stored?.uid, uid);
    assert.equal(stored?.messages?.at(-1)?.provider, 'cloudflare-workers-ai');

    const crossAccount = await fetch(`${base}/chat/sessions/${encodeURIComponent(result.sessionId)}`, {
      headers: clientHeaders(otherUid),
    });
    assert.equal(crossAccount.status, 404);

    const localVideoRoute = await fetch(`${base}/video/local/authorize`, {
      method: 'POST',
      headers: clientHeaders(videoUid),
      body: JSON.stringify({}),
    });
    assert.equal(localVideoRoute.status, 410);
    assert.equal((await localVideoRoute.json()).error, 'LOCAL_VIDEO_DISABLED');

    const cloudVideoBlocked = await fetch(`${base}/video/projects`, {
      method: 'POST',
      headers: clientHeaders(videoUid),
      body: JSON.stringify({ title: 'Teste', prompt: 'Uma cena cinematográfica de teste.' }),
    });
    assert.equal(cloudVideoBlocked.status, 503);
    assert.equal((await cloudVideoBlocked.json()).error, 'CLOUD_VIDEO_BILLING_REQUIRED');
    const videoUser = await getRecord('users', videoUid);
    assert.equal(videoUser?.subscription.status, 'not_started');
    assert.equal(videoUser?.subscription.trialGrantedAt, null);

    const nonOwnerConfig = await fetch(`${base}/owner/receiving-account-config`, { headers: clientHeaders(uid) });
    assert.equal(nonOwnerConfig.status, 403);

    const ownerConfig = await fetch(`${base}/owner/receiving-account-config`, { headers: ownerHeaders });
    assert.equal(ownerConfig.status, 200);
    assert.equal((await ownerConfig.json()).institution, 'Sicoob');

    const publicConfig = await fetch(`${base}/public-config`);
    const publicText = await publicConfig.text();
    assert.equal(publicText.includes('Sicoob'), false);
    assert.equal(publicText.includes('cloud-ai-test.invalid'), false);

    const customerPayment = await fetch(`${base}/billing/payment-method`, { headers: clientHeaders(uid) });
    assert.equal(customerPayment.status, 200);
    const customerPaymentBody = await customerPayment.json();
    assert.equal(customerPaymentBody.provider, 'sicoob_bank_transfer');
    assert.equal(customerPaymentBody.available, false);
    assert.equal(customerPaymentBody.requiresPayerIdentification, false);
    assert.equal('agency' in customerPaymentBody, false);
    assert.equal('accountNumber' in customerPaymentBody, false);
  } finally {
    globalThis.fetch = originalFetch;
    if (savedSessionId) await deleteRecord('chatSessions', savedSessionId).catch(() => false);
    await deleteRecord('users', uid).catch(() => false);
    await deleteRecord('users', otherUid).catch(() => false);
    await deleteRecord('users', videoUid).catch(() => false);
    await deleteRecord('users', ownerUid).catch(() => false);
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
