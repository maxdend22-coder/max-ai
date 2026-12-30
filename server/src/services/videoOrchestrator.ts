import { randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
import { setRecord, listUserProjects } from '../store.js';
import { assertModeAccess } from './subscription.js';
import type { AuthUser } from '../types.js';

export async function createVideoProject(user: AuthUser, input: {
  title?: string; prompt?: string; style?: string; targetDurationSeconds?: number;
}) {
  const title = String(input.title || '').trim().slice(0, 120);
  const prompt = String(input.prompt || '').trim().slice(0, 12000);
  const duration = Number(input.targetDurationSeconds || 60);
  if (!title || !prompt) throw Object.assign(new Error('Informe o título e a descrição do vídeo.'), { status: 400, code: 'INVALID_VIDEO_INPUT' });
  if (!Number.isInteger(duration) || duration < 5 || duration > 86400) {
    throw Object.assign(new Error('A duração deve ser um número inteiro entre 5 segundos e 24 horas.'), { status: 400, code: 'INVALID_VIDEO_DURATION' });
  }
  const state = await assertModeAccess(user, 'video');

  // Never enqueue a user-visible project when no real cloud video provider is ready.
  // The mock provider is reserved for automated tests and must not be presented as AI generation.
  if (env.videoProviderMode === 'disabled') {
    throw Object.assign(
      new Error('A geração de vídeo em nuvem está temporariamente indisponível. O provedor real ainda não foi conectado.'),
      { status: 503, code: 'VIDEO_PROVIDER_NOT_CONFIGURED' },
    );
  }
  if (env.videoProviderMode === 'http' && (!env.videoProviderUrl || !env.videoProviderApiKey)) {
    throw Object.assign(
      new Error('O provedor de vídeo foi selecionado, mas faltam a URL e a chave de API no servidor.'),
      { status: 503, code: 'VIDEO_PROVIDER_CREDENTIALS_MISSING' },
    );
  }
  if (env.videoProviderMode === 'mock') {
    throw Object.assign(
      new Error('O modo de vídeo sintético está restrito a testes automatizados e não gera vídeo por inteligência artificial.'),
      { status: 503, code: 'VIDEO_MOCK_NOT_PUBLIC' },
    );
  }
  if (env.videoProviderMode === 'mock' && duration > env.mockVideoMaxSeconds) {
    throw Object.assign(new Error(`O modo de demonstração só aceita vídeos de até ${env.mockVideoMaxSeconds} segundos. Configure um provedor real para testes maiores.`), { status: 400, code: 'MOCK_DURATION_LIMIT' });
  }
  const maxSeconds = user.role === 'owner' ? 86400 : state.plan.videoMaxSeconds;
  if (duration > maxSeconds) {
    throw Object.assign(new Error(`Seu plano permite vídeos de até ${Math.floor(maxSeconds / 60)} minutos.`), { status: 402, code: 'VIDEO_DURATION_LIMIT' });
  }

  const projectId = randomUUID();
  const segmentSeconds = env.videoSegmentSeconds;
  const segmentCount = Math.ceil(duration / segmentSeconds);
  const providerConfigured = env.videoProviderMode !== 'disabled';
  const project = {
    projectId, uid: user.uid, email: user.email,
    title, prompt, style: input.style || 'cinematic',
    targetDurationSeconds: duration, segmentSeconds, segmentCount,
    status: providerConfigured ? 'queued' : 'waiting_provider',
    progress: 0, createdAt: Date.now(), updatedAt: Date.now(),
    providerMode: env.videoProviderMode,
    providerWarning: providerConfigured
      ? (env.videoProviderMode === 'mock' ? 'Modo de teste: será criado um vídeo sintético, sem conteúdo gerado por IA.' : null)
      : 'O projeto foi salvo. Para iniciar a geração real, configure um provedor de vídeo e reinicie o worker.',
  };
  await setRecord('videoProjects', projectId, project, false);
  return project;
}

export async function getProjectsForUser(uid: string) {
  return listUserProjects(uid);
}
