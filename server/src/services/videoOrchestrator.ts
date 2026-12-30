import { listUserProjects } from '../store.js';
import type { AuthUser } from '../types.js';

/**
 * Cloud video generation has been removed. The supported engine is Wan 2.2
 * running locally through the paired MAX AI Local companion.
 */
export async function createVideoProject(_user: AuthUser, _input: {
  title?: string; prompt?: string; style?: string; targetDurationSeconds?: number;
}): Promise<never> {
  throw Object.assign(
    new Error('A geração de vídeo em nuvem foi removida. Conecte o MAX AI Local e use Wan 2.2 + ComfyUI neste computador, sem chave de API.'),
    { status: 410, code: 'LOCAL_VIDEO_REQUIRED' },
  );
}

export async function getProjectsForUser(uid: string) {
  return listUserProjects(uid);
}
