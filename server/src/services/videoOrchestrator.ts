import { randomUUID } from 'node:crypto';
import { listUserProjects, setRecord } from '../store.js';
import type { AuthUser } from '../types.js';
import { runCloudVideo } from './cloudAI.js';

export type CloudVideoProject = {
  projectId: string;
  uid: string;
  title: string;
  prompt: string;
  style: string;
  targetDurationSeconds: number;
  status: 'completed';
  progress: 100;
  provider: string;
  videoUrl: string;
  resolution: string;
  createdAt: number;
  updatedAt: number;
};

export async function createVideoProject(user: AuthUser, input: {
  title?: string; prompt?: string; style?: string; targetDurationSeconds?: number; aspectRatio?: string;
}): Promise<CloudVideoProject> {
  const title = String(input.title || 'Meu vídeo').trim().slice(0, 100) || 'Meu vídeo';
  const prompt = String(input.prompt || '').trim().slice(0, 8000);
  if (prompt.length < 8) {
    throw Object.assign(new Error('Descreva o vídeo com pelo menos 8 caracteres.'), {
      status: 400, code: 'VIDEO_PROMPT_TOO_SHORT',
    });
  }
  const duration = Math.max(1, Math.min(2, Math.floor(Number(input.targetDurationSeconds) || 2)));
  const style = String(input.style || 'cinematic').trim().slice(0, 40);
  const generated = await runCloudVideo({ prompt, duration, aspectRatio: input.aspectRatio });
  const now = Date.now();
  const project: CloudVideoProject = {
    projectId: randomUUID(),
    uid: user.uid,
    title,
    prompt,
    style,
    targetDurationSeconds: generated.duration,
    status: 'completed',
    progress: 100,
    provider: generated.provider,
    videoUrl: generated.videoUrl,
    resolution: generated.resolution,
    createdAt: now,
    updatedAt: now,
  };
  await setRecord('videoProjects', project.projectId, project as any, false);
  return project;
}

export async function getProjectsForUser(uid: string) {
  return listUserProjects(uid);
}
