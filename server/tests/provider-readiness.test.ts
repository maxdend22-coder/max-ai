import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../src/config/env.js';
import { generateText } from '../src/providers/gemini.js';
import { createVideoProject } from '../src/services/videoOrchestrator.js';

const saved = {
  geminiApiKey: env.geminiApiKey,
  geminiModel: env.geminiModel,
  nodeEnv: env.nodeEnv,
  devMockAi: env.devMockAi,
  videoProviderMode: env.videoProviderMode,
  videoProviderUrl: env.videoProviderUrl,
  videoProviderApiKey: env.videoProviderApiKey,
};

function restore() {
  Object.assign(env, saved);
}

test('Gemini adapter sends localized chat context and parses a provider response', async () => {
  const previousFetch = globalThis.fetch;
  let requestedUrl = '';
  let requestBody: any = null;
  env.geminiApiKey = 'unit-test-key';
  env.geminiModel = 'gemini-test-model';
  globalThis.fetch = async (input: any, init?: RequestInit) => {
    requestedUrl = String(input);
    requestBody = JSON.parse(String(init?.body || '{}'));
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: 'Hello from the MAX AI test provider.' }] } }],
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };

  try {
    const result = await generateText(
      'Say hello.',
      [{ role: 'user', content: 'Earlier context' }, { role: 'assistant', content: 'Earlier answer' }],
      'User prefers concise replies.',
      undefined,
      false,
      'en-US',
    );
    assert.equal(result.text, 'Hello from the MAX AI test provider.');
    assert.equal(result.provider, 'google-gemini');
    assert.equal(result.demo, false);
    assert.match(requestedUrl, /models\/gemini-test-model:generateContent/);
    assert.match(requestBody.systemInstruction.parts[0].text, /English/);
    assert.match(requestBody.systemInstruction.parts[0].text, /User prefers concise replies/);
    assert.equal(requestBody.contents[0].role, 'user');
    assert.equal(requestBody.contents[1].role, 'model');
    assert.equal(requestBody.contents[2].parts[0].text, 'Say hello.');
  } finally {
    globalThis.fetch = previousFetch;
    restore();
  }
});

test('Gemini adapter fails clearly without a real API key instead of returning a fake answer', async () => {
  const previousFetch = globalThis.fetch;
  let called = false;
  env.geminiApiKey = '';
  env.devMockAi = false;
  env.nodeEnv = 'production';
  globalThis.fetch = async () => {
    called = true;
    throw new Error('A provider call must not happen without a key.');
  };

  try {
    await assert.rejects(
      () => generateText('Test prompt'),
      (error: any) => error.status === 503 && error.code === 'AI_PROVIDER_NOT_CONFIGURED',
    );
    assert.equal(called, false);
  } finally {
    globalThis.fetch = previousFetch;
    restore();
  }
});

test('video project is not queued while cloud video provider is disabled', async () => {
  env.videoProviderMode = 'disabled';
  const owner = { uid: `video-disabled-owner-${Date.now()}`, email: 'owner@test.invalid', role: 'owner' as const };
  try {
    await assert.rejects(
      () => createVideoProject(owner, {
        title: 'Readiness test',
        prompt: 'A short cinematic test scene.',
        targetDurationSeconds: 5,
      }),
      (error: any) => error.status === 503 && error.code === 'VIDEO_PROVIDER_NOT_CONFIGURED',
    );
  } finally { restore(); }
});

test('video HTTP provider requires both URL and API key before creating a project', async () => {
  env.videoProviderMode = 'http';
  env.videoProviderUrl = '';
  env.videoProviderApiKey = '';
  const owner = { uid: `video-missing-credentials-${Date.now()}`, email: 'owner@test.invalid', role: 'owner' as const };
  try {
    await assert.rejects(
      () => createVideoProject(owner, {
        title: 'Credentials test',
        prompt: 'A short cinematic test scene.',
        targetDurationSeconds: 5,
      }),
      (error: any) => error.status === 503 && error.code === 'VIDEO_PROVIDER_CREDENTIALS_MISSING',
    );
  } finally { restore(); }
});

test('synthetic video mock cannot be exposed as public AI video generation', async () => {
  env.videoProviderMode = 'mock';
  const owner = { uid: `video-mock-owner-${Date.now()}`, email: 'owner@test.invalid', role: 'owner' as const };
  try {
    await assert.rejects(
      () => createVideoProject(owner, {
        title: 'Mock must be blocked',
        prompt: 'A short cinematic test scene.',
        targetDurationSeconds: 5,
      }),
      (error: any) => error.status === 503 && error.code === 'VIDEO_MOCK_NOT_PUBLIC',
    );
  } finally { restore(); }
});
