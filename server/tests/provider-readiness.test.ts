import test from 'node:test';
import assert from 'node:assert/strict';
import { createVideoProject } from '../src/services/videoOrchestrator.js';

test('video generation rejects legacy cloud provider and requires browser-local execution', async () => {
  const owner = { uid: `video-local-only-${Date.now()}`, email: 'owner@test.invalid', role: 'owner' as const };
  await assert.rejects(
    () => createVideoProject(owner, {
      title: 'Local video check',
      prompt: 'A short cinematic test scene.',
      targetDurationSeconds: 5,
    }),
    (error: any) => error.status === 503 && error.code === 'CLOUD_AI_NOT_CONFIGURED',
  );
});
