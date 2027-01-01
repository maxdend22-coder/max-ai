import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../src/config/env.js';
import { createVideoProject } from '../src/services/videoOrchestrator.js';

test('vídeo usa provedor cloud e bloqueia geração antes de o proprietário ativar o billing', async () => {
  const owner = { uid: `video-cloud-only-${Date.now()}`, email: 'owner@test.invalid', role: 'owner' as const };
  const previous = env.maxAiVideoEnabled;
  env.maxAiVideoEnabled = false;
  try {
    await assert.rejects(
      () => createVideoProject(owner, {
        title: 'Cloud video check',
        prompt: 'A short cinematic test scene.',
        targetDurationSeconds: 2,
      }),
      (error: any) => error.status === 503 && error.code === 'CLOUD_VIDEO_BILLING_REQUIRED',
    );
  } finally {
    env.maxAiVideoEnabled = previous;
  }
});
