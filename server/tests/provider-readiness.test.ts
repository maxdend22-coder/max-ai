import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../src/config/env.js';
import { createVideoProject } from '../src/services/videoOrchestrator.js';

const saved = {
  nodeEnv: env.nodeEnv,
  devMockAi: env.devMockAi,
  videoProviderMode: env.videoProviderMode,
  videoProviderUrl: env.videoProviderUrl,
  videoProviderApiKey: env.videoProviderApiKey,
};

function restore() {
  Object.assign(env, saved);
}

test('cloud text generation is removed from the MAX AI server configuration', () => {
  assert.equal('geminiApiKey' in env, false);
  assert.equal('geminiModel' in env, false);
  assert.equal('geminiSoftwareModel' in env, false);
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
