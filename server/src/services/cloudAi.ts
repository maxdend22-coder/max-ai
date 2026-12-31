import { env } from '../config/env.js';
export type CloudAiMode = 'general' | 'programming' | 'creative' | 'master';
type ChatTurn = { role: 'user' | 'assistant'; content: string };
async function callWorker<T>(path: string, body: unknown, timeoutMs = 120_000): Promise<T> {
  if (!env.aiInferenceUrl || !env.aiInferenceToken) throw Object.assign(new Error('O serviço de IA na nuvem ainda não está configurado.'), { status: 503, code: 'CLOUD_AI_NOT_CONFIGURED' });
  let response: Response;
  try { response = await fetch(env.aiInferenceUrl + path, { method: 'POST', headers: { authorization: 'Bearer ' + env.aiInferenceToken, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) }); }
  catch { throw Object.assign(new Error('Não foi possível acessar o serviço de IA na nuvem.'), { status: 502, code: 'CLOUD_AI_NETWORK_ERROR' }); }
  const payload = await response.json().catch(() => ({})) as any;
  if (!response.ok) throw Object.assign(new Error(String(payload?.message || 'O provedor de IA não conseguiu concluir a solicitação.')), { status: response.status === 401 ? 503 : response.status, code: String(payload?.error || 'CLOUD_AI_PROVIDER_ERROR') });
  return payload as T;
}
export async function generateCloudText(input: { prompt: string; history?: ChatTurn[]; mode?: CloudAiMode }): Promise<{text:string;provider:string;mode:string}> {
  const prompt=String(input.prompt||'').trim();
  if(!prompt||prompt.length>30000) throw Object.assign(new Error('A mensagem está vazia ou excede o limite permitido.'),{status:400,code:'INVALID_PROMPT'});
  const history=Array.isArray(input.history)?input.history.slice(-12).map(t=>({role:t.role==='assistant'?'assistant' as const:'user' as const,content:String(t.content||'').slice(0,8000)})):[];
  return callWorker('/v1/chat',{prompt,history,mode:input.mode||'general'});
}
export async function generateCloudVideo(input:{prompt:string;duration?:number;aspectRatio?:string}):Promise<{videoUrl:string;duration:number;provider:string;state:string;resolution:string}>{
  const prompt=String(input.prompt||'').trim();
  if(!prompt||prompt.length>5000)throw Object.assign(new Error('Descreva o vídeo antes de gerar.'),{status:400,code:'INVALID_VIDEO_PROMPT'});
  return callWorker('/v1/video',{prompt,duration:Math.max(1,Math.min(2,Number(input.duration)||2)),aspect_ratio:input.aspectRatio||'16:9'},240000);
}
