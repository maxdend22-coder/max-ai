import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
// The demo identity is enabled only inside this isolated test process.
// No production deployment receives these headers or this configuration.
process.env.NODE_ENV = 'test';
process.env.DEV_AUTH_ENABLED = 'true';

const [{ default: app }, { deleteRecord, getRecord }] = await Promise.all([
  import('../src/app.js'),
  import('../src/store.js'),
]);

test('local Qwen chat history requires auth, persists per-user and blocks cross-account reads', async () => {
  const uid = `local-chat-test-${Date.now()}`;
  const otherUid = `${uid}-other`;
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
  } finally {
    if (savedSessionId) await deleteRecord('chatSessions', savedSessionId).catch(() => false);
    await deleteRecord('users', uid).catch(() => false);
    await deleteRecord('users', otherUid).catch(() => false);
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
