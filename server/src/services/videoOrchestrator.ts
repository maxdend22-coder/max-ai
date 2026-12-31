import { randomUUID } from 'node:crypto';
import { listUserProjects, setRecord } from '../store.js';
import type { AuthUser } from '../types.js';
import { generateCloudVideo } from './cloudAi.js';

export async function createVideoProject(user: AuthUser, input: {
  title?: string; prompt?: string; style?: string; targetDurationSeconds?: number; aspectRatio?: string;
}) {
  const prompt = String(input.prompt || '').trim();
  if (!prompt) throw Object.assign(new Error('Descreva o vídeo que deseja gerar.'), { status: 400, code: 'INVALID_VIDEO_PROMPT' });
  const duration = Math.max(1, Math.min(2, Number(input.targetDurationSeconds) || 2));
  const generated = await generateCloudVideo({ prompt, duration, aspectRatio: input.aspectRatio || '16:9' });
  const now = Date.now();
  const project = {
    projectId: randomUUID(), uid: user.uid,
    title: String(input.title || prompt.slice(0, 70) || 'Novo vídeo').slice(0, 90),
    prompt, style: String(input.style || 'cinematic').slice(0, 40),
    targetDurationSeconds: generated.duration || duration,
    status: 'completed', progress: 100, videoUrl: generated.videoUrl,
    provider: generated.provider, resolution: generated.resolution,
    createdAt: now, updatedAt: now,
  };
  await setRecord('videoProjects', project.projectId, project as any, false);
  return project;
}
export async function getProjectsForUser(uid: string) { return listUserProjects(uid); }
