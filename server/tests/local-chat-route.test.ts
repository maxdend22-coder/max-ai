import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';

process.env.NODE_ENV = 'test';
process.env.DEV_AUTH_ENABLED = 'true';
process.env.SICOOB_CONFIG_ENCRYPTION_KEY = 'a'.repeat(64);
process.env.MAX_AI_INFERENCE_URL = 'https://cloud-ai.test';
process.env.MAX_AI_INFERENCE_TOKEN = 'test-server-secret';

const [{ default: app }, { getRecord }] = await Promise.all([
  import('../src/app.js'),
  import('../src/store.js'),
]);

test('chat usa inferência cloud autenticada, persiste por usuário e bloqueia leitura cruzada', async () => {
  const uid = 'cloud-chat-' + Date.now();
  const otherUid = uid + '-other';
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input);
    if (url.startsWith('https://cloud-ai.test/')) {
      assert.equal(init?.headers?.authorization, 'Bearer test-server-secret');
      return new Response(JSON.stringify({
        text: 'Resposta gerada pela IA hospedada na nuvem.',
        provider: 'cloudflare-workers-ai',
        mode: 'general',
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address() as AddressInfo;
  const base = 'http://127.0.0.1:' + address.port + '/api';
  const headers = (userId: string) => ({
    'content-type': 'application/json',
    'x-demo-user': userId,
    'x-demo-role': 'owner',
  });

  try {
    const anonymous = await fetch(base + '/chat/sessions/message', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: 'Pergunta' }),
    });
    assert.equal(anonymous.status, 401);
    assert.equal((await anonymous.json() as any).error, 'AUTH_REQUIRED');

    const saved = await fetch(base + '/chat/sessions/message', {
      method: 'POST',
      headers: headers(uid),
      body: JSON.stringify({
        prompt: 'Explique a função deste componente.',
        history: [{ role: 'user', content: 'Olá' }],
        mode: 'general',
      }),
    });
    assert.equal(saved.status, 200, await saved.clone().text());
    const result = await saved.json() as { sessionId: string; answer: string; provider: string };
    assert.ok(result.sessionId);
    assert.equal(result.provider, 'cloudflare-workers-ai');
    assert.equal(result.answer, 'Resposta gerada pela IA hospedada na nuvem.');

    const stored = await getRecord('chatSessions', result.sessionId);
    assert.equal(stored?.uid, uid);
    assert.equal(stored?.messages?.at(-1)?.content, result.answer);
    assert.equal(stored?.messages?.at(-1)?.provider, 'cloudflare-workers-ai');

    const crossAccount = await fetch(base + '/chat/sessions/' + encodeURIComponent(result.sessionId), {
      headers: headers(otherUid),
    });
    assert.equal(crossAccount.status, 404);
    assert.equal((await crossAccount.json() as any).error, 'CHAT_SESSION_NOT_FOUND');
  } finally {
    globalThis.fetch = originalFetch;
    server.close();
  }
});
