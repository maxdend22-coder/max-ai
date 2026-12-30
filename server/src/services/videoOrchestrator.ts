import { listUserProjects } from '../store.js';
import type { AuthUser } from '../types.js';

/**
 * Server-side video generation has been removed. The supported studio runs
 * Wan 2.1 locally in the client's browser through WebGPU.
 */
export async function createVideoProject(_user: AuthUser, _input: {
  title?: string; prompt?: string; style?: string; targetDurationSeconds?: number;
}): Promise<never> {
  throw Object.assign(
    new Error('A geração de vídeo é executada no navegador do cliente com Wan 2.1 + WebGPU. Use o Estúdio de Vídeos; não é necessário ComfyUI nem chave de API.'),
    { status: 410, code: 'LOCAL_VIDEO_REQUIRED' },
  );
}

export async function getProjectsForUser(uid: string) {
  return listUserProjects(uid);
}
