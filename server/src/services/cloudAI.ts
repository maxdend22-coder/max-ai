import { env } from '../config/env.js';

export type CloudChatMode = 'general' | 'programming';
export type CloudChatTurn = { role: 'user' | 'assistant'; content: string };

function providerError(status: number, code: string, message: string) {
  return Object.assign(new Error(message), { status, code });
}

export async function runCloudChat(input: {
  prompt: string;
  mode?: CloudChatMode;
  history?: CloudChatTurn[];
  system?: string;
}) {
  const baseUrl = env.maxAiInferenceUrl.replace(/\/+$/, '');
  if (!baseUrl || !env.maxAiInferenceToken) {
    throw providerError(503, 'CLOUD_AI_NOT_CONFIGURED', 'A IA em nuvem da Tavunor AI ainda não está configurada no servidor.');
  }
  const response = await fetch(`${baseUrl}/v1/chat`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${env.maxAiInferenceToken}`,
    },
    body: JSON.stringify({
      prompt: input.prompt,
      mode: input.mode === 'programming' ? 'programming' : 'general',
      history: (input.history || []).slice(-16).map((turn) => ({
        role: turn.role === 'assistant' ? 'assistant' : 'user',
        content: String(turn.content || '').slice(0, 6000),
      })),
      system: String(input.system || '').slice(0, 5000),
    }),
    signal: AbortSignal.timeout(120_000),
  });
  const payload: any = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw providerError(
      response.status === 402 ? 503 : 502,
      payload.error || 'CLOUD_AI_PROVIDER_ERROR',
      payload.message || 'O provedor de IA na nuvem não conseguiu concluir sua solicitação.',
    );
  }
  if (typeof payload.text !== 'string' || !payload.text.trim()) {
    throw providerError(502, 'CLOUD_AI_EMPTY_RESPONSE', 'O provedor de IA não retornou uma resposta válida.');
  }
  return {
    text: payload.text.trim(),
    provider: String(payload.provider || 'cloudflare-workers-ai'),
    model: String(payload.model || (input.mode === 'programming' ? 'qwen2.5-coder-32b-instruct' : 'glm-4.7-flash')),
  };
}

export async function runCloudVideo(input: {
  prompt: string;
  duration: number;
  aspectRatio?: string;
}) {
  const baseUrl = env.maxAiInferenceUrl.replace(/\/+$/, '');
  if (!env.maxAiVideoEnabled) {
    throw providerError(503, 'CLOUD_VIDEO_BILLING_REQUIRED', 'A API nativa de vídeo está desativada para evitar cobranças de infraestrutura. Use o Estúdio de vídeos da Tavunor AI, que abre o modo gratuito IMA Video em uma nova aba.');
  }
  if (!baseUrl || !env.maxAiInferenceToken) {
    throw providerError(503, 'CLOUD_VIDEO_NOT_CONFIGURED', 'O serviço de vídeo na nuvem ainda não está configurado.');
  }
  const response = await fetch(`${baseUrl}/v1/video`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${env.maxAiInferenceToken}`,
    },
    body: JSON.stringify({
      prompt: input.prompt,
      duration: Math.max(1, Math.min(2, Math.floor(input.duration || 2))),
      aspect_ratio: input.aspectRatio || '16:9',
    }),
    signal: AbortSignal.timeout(180_000),
  });
  const payload: any = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw providerError(
      response.status === 402 ? 503 : 502,
      payload.error || 'CLOUD_VIDEO_PROVIDER_ERROR',
      payload.message || 'O provedor de vídeo na nuvem não conseguiu concluir sua solicitação.',
    );
  }
  if (typeof payload.videoUrl !== 'string' || !/^https:\/\//i.test(payload.videoUrl)) {
    throw providerError(502, 'CLOUD_VIDEO_INVALID_RESULT', 'O provedor não retornou um endereço de vídeo válido.');
  }
  return {
    videoUrl: payload.videoUrl,
    provider: String(payload.provider || 'vidu/q3-turbo'),
    duration: Number(payload.duration) || input.duration,
    resolution: String(payload.resolution || '540p'),
  };
}
