import { spawn } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('agente local: health, pareamento e validação de chat', async () => {
  const port = randomInt(44000, 49000);
  const child = spawn(process.execPath, ['src/server.mjs'], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, MAX_AI_LOCAL_PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let stdout = '';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', chunk => { stdout += chunk; });
  const base = `http://127.0.0.1:${port}`;
  const headers = { origin: 'https://max-ai-cliente.pages.dev', host: `127.0.0.1:${port}` };
  try {
    let health;
    for (let attempt = 0; attempt < 40; attempt += 1) {
      try {
        health = await fetch(`${base}/health`, { headers, signal: AbortSignal.timeout(1000) });
        break;
      } catch { await delay(150); }
    }
    assert.ok(health, 'servidor deve iniciar e responder');
    assert.equal(health.status, 200);
    const healthData = await health.json();
    assert.equal(healthData.agent, 'max-ai-local');

    const denied = await fetch(`${base}/v1/status`, { headers });
    assert.equal(denied.status, 401);

    let code = '';
    for (let attempt = 0; attempt < 20 && !code; attempt += 1) {
      code = stdout.match(/Código de pareamento de uso único: (\d{6})/)?.[1] || '';
      if (!code) await delay(50);
    }
    assert.match(code, /^\d{6}$/);

    const paired = await fetch(`${base}/v1/pair`, {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ code })
    });
    assert.equal(paired.status, 200);
    const { token } = await paired.json();
    assert.equal(typeof token, 'string');

    const invalidChat = await fetch(`${base}/v1/chat`, {
      method: 'POST',
      headers: { ...headers, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ messages: [] })
    });

    assert.equal(invalidChat.status, 400);

    const deniedModel = await fetch(`${base}/v1/models/pull`, {
      method: 'POST',
      headers: { ...headers, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'unknown-model' })
    });
    assert.equal(deniedModel.status, 400);

    const noWanConsent = await fetch(`${base}/v1/video/models/install`, {
      method: 'POST',
      headers: { ...headers, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ confirm: false })
    });
    assert.equal(noWanConsent.status, 400);

  } finally {
    child.kill('SIGTERM');
  }
});
