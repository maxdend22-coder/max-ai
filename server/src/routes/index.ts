import { Router } from 'express';
import { access, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { requireAuth, requireOwner } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import type { AuthedRequest, PlanId, FeatureMode } from '../types.js';
import { env } from '../config/env.js';
import { runCloudChat } from '../services/cloudAI.js';
import { decryptSicoobConfig, encryptSicoobConfig } from '../services/secureConfig.js';
import { deleteRecord, getRecord, listRecords, listUserChatSessions, listUserSoftwareProjects, setRecord } from '../store.js';
import {
  assertModeAccess,
  assertPlanUsageAvailable,
  consumePlanUsage,
  isPaidPlanId,
  publicPlans,
  createPayment,
  getPublicConfig,
  getSubscription,
  activatePaidPlan,
  isSicoobBankTransferReady,
  adminUpdateUser,
  getIntegrationsStatus,
} from '../services/subscription.js';
import { createVideoProject, getProjectsForUser } from '../services/videoOrchestrator.js';
import {
  beginImaOAuth,
  finishImaOAuth,
  getImaConnectionStatus,
  disconnectIma,
  createImaVideoProject,
  refreshImaVideoProject,
} from '../services/imaMcp.js';
import { createSoftwareProject, importLocalSoftwareProject, exportSoftwareProject, validateSoftwareProjectRequest, validateLocalSoftwareProjectRequest, type SoftwareProject } from '../services/softwareBuilder.js';

export const apiRouter = Router();

const aiLimiter = createRateLimiter({ windowMs: 60_000, max: 30, keyPrefix: 'ai' });
const factoryLimiter = createRateLimiter({ windowMs: 60_000, max: 12, keyPrefix: 'factory' });
const videoLimiter = createRateLimiter({ windowMs: 60_000, max: 10, keyPrefix: 'video' });
const billingLimiter = createRateLimiter({ windowMs: 60_000, max: 10, keyPrefix: 'billing' });

async function assertActiveProjectSlot(user: { uid: string; role: 'owner' | 'client' }) {
  if (user.role === 'owner') return;
  const state = await getSubscription(user as any);
  const limit = state.plan.maxActiveProjects;
  if (limit === null) return;
  const projects = await listUserSoftwareProjects(user.uid);
  if (projects.length >= limit) {
    throw Object.assign(new Error(`Seu plano ${state.plan.name} permite até ${limit} projeto(s) ativo(s). Exclua um projeto ou escolha um plano superior para criar outro.`), {
      status: 402, code: 'PLAN_PROJECT_LIMIT', used: projects.length, limit,
    });
  }
}

function sanitizeFilename(raw: string): string {
  return String(raw || 'projeto')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || 'projeto';
}

apiRouter.get('/public-config', async (_req, res) => res.json(await getPublicConfig()));

apiRouter.get('/billing/status', requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user!;
  const state = await getSubscription(user);
  res.json({ role: user.role, email: user.email, subscription: state.subscription, plan: state.plan, availablePlans: Object.values(publicPlans).filter((plan) => !['TRIAL', 'FREE_EXPIRED'].includes(plan.id)), paidPriceBRL: env.paidPriceBrl });
});

apiRouter.get('/billing/usage/check', requireAuth, async (req, res) => {
  try {
    const user = (req as AuthedRequest).user!;
    const metric = String(req.query.metric || 'interactions');
    if (metric !== 'interactions' && metric !== 'videos') {
      return res.status(400).json({ error: 'INVALID_USAGE_METRIC', message: 'Tipo de consumo inválido.' });
    }
    const usage = await assertPlanUsageAvailable(user, metric);
    return res.json(usage);
  } catch (error: any) {
    return res.status(error.status || 500).json({ error: error.code || 'USAGE_CHECK_ERROR', message: error.message || 'Não foi possível consultar sua franquia.' });
  }
});

/* ---------------- Chat Sessions & AI ---------------- */

apiRouter.get('/chat/sessions', requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user!;
  const sessions = await listUserChatSessions(user.uid);
  res.json(sessions.map((s) => ({
    id: s.sessionId || s.id,
    title: s.title || 'Nova conversa',
    messageCount: Array.isArray(s.messages) ? s.messages.length : 0,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt || s.createdAt,
  })));
});

apiRouter.post('/chat/sessions', requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user!;
  const sessionId = randomUUID();
  const now = Date.now();
  const title = String(req.body?.title || 'Nova conversa').trim().slice(0, 80) || 'Nova conversa';
  const session = { sessionId, uid: user.uid, title, messages: [], createdAt: now, updatedAt: now };
  await setRecord('chatSessions', sessionId, session, false);
  res.status(201).json(session);
});

apiRouter.get('/chat/sessions/:sessionId', requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user!;
  const session = await getRecord('chatSessions', String(req.params.sessionId));
  if (!session || session.uid !== user.uid) {
    return res.status(404).json({ error: 'CHAT_SESSION_NOT_FOUND', message: 'Conversa não encontrada.' });
  }
  res.json({
    id: session.sessionId || session.id,
    title: session.title || 'Conversa',
    messages: Array.isArray(session.messages) ? session.messages : [],
    createdAt: session.createdAt,
    updatedAt: session.updatedAt || session.createdAt,
  });
});

apiRouter.delete('/chat/sessions/:sessionId', requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user!;
  const sessionId = String(req.params.sessionId);
  const session = await getRecord('chatSessions', sessionId);
  if (!session || session.uid !== user.uid) {
    return res.status(404).json({ error: 'CHAT_SESSION_NOT_FOUND', message: 'Conversa não encontrada.' });
  }
  await deleteRecord('chatSessions', sessionId);
  res.json({ ok: true });
});

apiRouter.post('/chat/sessions/local-message', requireAuth, aiLimiter, async (_req, res) => {
  return res.status(410).json({
    error: 'LOCAL_AI_DISABLED',
    message: 'A Tavunor AI processa as respostas exclusivamente na nuvem. Atualize o aplicativo para a versão online.',
  });
});

apiRouter.post('/ai/chat', requireAuth, aiLimiter, async (req, res) => {
  try {
    const user = (req as AuthedRequest).user!;
    const prompt = String(req.body?.message || '').trim();
    if (!prompt || prompt.length > 30000) {
      return res.status(400).json({ error: 'INVALID_CHAT_MESSAGE', message: 'Escreva uma mensagem de até 30.000 caracteres.' });
    }
    const requestedMode = String(req.body?.mode || 'general');
    const allowedModes: FeatureMode[] = ['general', 'programming', 'creative', 'master', 'video'];
    const mode: FeatureMode = allowedModes.includes(requestedMode as FeatureMode)
      ? requestedMode as FeatureMode
      : 'general';
    if (mode === 'video') {
      return res.status(400).json({ error: 'USE_VIDEO_STUDIO', message: 'Use o Estúdio de Vídeos para gerar vídeos.' });
    }
    await assertModeAccess(user, mode, false);
    await assertPlanUsageAvailable(user, 'interactions');

    const history = Array.isArray(req.body?.history)
      ? req.body.history.slice(-16).map((entry: any) => ({
          role: entry?.role === 'assistant' ? 'assistant' as const : 'user' as const,
          content: entry?.role === 'assistant' ? String(entry?.content || '').slice(0, 6000).replace(/MAX AI/gi, 'Tavunor AI') : String(entry?.content || '').slice(0, 6000),
        })).filter((entry: { content: string }) => entry.content.trim())
      : [];
    const language = String(req.body?.locale || 'pt-BR').slice(0, 16);
    const memoryContext = req.body?.useMemory && Array.isArray(req.body?.memoryContext)
      ? req.body.memoryContext.slice(0, 12).map((item: unknown) => String(item || '').slice(0, 500)).join('\n')
      : '';
    const result = await runCloudChat({
      prompt,
      mode: mode === 'programming' ? 'programming' : 'general',
      history,
      system: [
        `Responda no idioma/locale solicitado: ${language}.`,
        'Você é a Tavunor AI, uma assistente online. O processamento acontece nos servidores da plataforma.',
        'Identidade pública obrigatória: seu nome é Tavunor AI. MAX AI é apenas o nome antigo do projeto; nunca se apresente como MAX AI nem diga que é assistente da MAX AI. Use sempre Tavunor AI para nomear a assistente e a plataforma.',
        'Não solicite ao cliente chaves de API, downloads de modelos, Ollama, ComfyUI ou agentes locais.',
        memoryContext ? `Memórias que o usuário autorizou nesta solicitação:\n${memoryContext}` : '',
      ].filter(Boolean).join('\n\n'),
    });

    // Start the free-trial clock and debit only after the cloud provider has returned a valid answer.
    await assertModeAccess(user, mode);
    await consumePlanUsage(user, 'interactions', `chat_${randomUUID()}`);

    const now = Date.now();
    let sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim().slice(0, 80) : '';
    let existing: any = null;
    if (sessionId) {
      existing = await getRecord('chatSessions', sessionId);
      if (!existing || existing.uid !== user.uid) {
        sessionId = '';
        existing = null;
      }
    }
    const previousMessages = existing && Array.isArray(existing.messages)
      ? existing.messages
      : history;
    const messages = [
      ...previousMessages.slice(-96),
      { role: 'user', content: prompt, at: now },
      { role: 'assistant', content: result.text, provider: result.provider, model: result.model, at: Date.now() },
    ].slice(-100);
    if (!sessionId) sessionId = randomUUID();
    const title = existing?.title && existing.title !== 'Nova conversa'
      ? existing.title
      : prompt.slice(0, 60) || 'Nova conversa';
    await setRecord('chatSessions', sessionId, {
      sessionId, uid: user.uid, title, messages,
      createdAt: existing?.createdAt || now, updatedAt: Date.now(),
    }, Boolean(existing));

    return res.json({ sessionId, text: result.text, provider: result.provider, model: result.model });
  } catch (error: any) {
    return res.status(error.status || 500).json({
      error: error.code || 'CLOUD_CHAT_ERROR',
      message: error.message || 'Não foi possível concluir sua solicitação na nuvem.',
    });
  }
});

/* ---------------- Software Builder / Project Factory ---------------- */

apiRouter.post('/software/projects', requireAuth, factoryLimiter, async (req, res) => {
  try {
    const user = (req as AuthedRequest).user!;
    validateSoftwareProjectRequest(req.body || {});
    await assertModeAccess(user, 'programming', false);
    await assertPlanUsageAvailable(user, 'interactions');
    await assertActiveProjectSlot(user);
    const project = await createSoftwareProject(user, req.body || {});
    await assertModeAccess(user, 'programming');
    await consumePlanUsage(user, 'interactions', `project_${project.projectId}`);
    res.status(201).json(project);
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.code || 'SOFTWARE_PROJECT_ERROR', message: error.message || 'Falha ao criar projeto de software.' });
  }
});

apiRouter.post('/software/projects/import-local', requireAuth, factoryLimiter, async (_req, res) => {
  return res.status(410).json({
    error: 'LOCAL_AI_DISABLED',
    message: 'A Fábrica de Projetos gera e valida o código diretamente na nuvem da Tavunor AI.',
  });
});

apiRouter.get('/software/projects', requireAuth, async (req, res) => {
  try {
    const user = (req as AuthedRequest).user!;
    const projects = (await listUserSoftwareProjects(user.uid))
      .slice(0, 50)
      .map(({ files, ...project }) => ({ ...project, fileCount: Array.isArray(files) ? files.length : 0 }));
    res.json(projects);
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.code || 'SOFTWARE_PROJECTS_ERROR', message: error.message || 'Falha ao listar projetos.' });
  }
});

apiRouter.get('/software/projects/:projectId', requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user!;
  const project = await getRecord('softwareProjects', String(req.params.projectId));
  if (!project || (project.uid !== user.uid && user.role !== 'owner')) {
    return res.status(404).json({ error: 'SOFTWARE_PROJECT_NOT_FOUND', message: 'Projeto não encontrado.' });
  }
  res.json(project);
});

apiRouter.put('/software/projects/:projectId/files', requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user!;
  const projectId = String(req.params.projectId);
  const project = await getRecord('softwareProjects', projectId) as SoftwareProject | null;
  if (!project || (project.uid !== user.uid && user.role !== 'owner')) {
    return res.status(404).json({ error: 'SOFTWARE_PROJECT_NOT_FOUND', message: 'Projeto não encontrado.' });
  }
  const path = String(req.body?.path || '').trim().replace(/\\/g, '/').replace(/^\/+/, '');
  const content = String(req.body?.content ?? '');
  if (!path || path.includes(':') || path.split('/').some((p) => p === '..' || p === '.')) {
    return res.status(400).json({ error: 'INVALID_FILE_PATH', message: 'Caminho de arquivo inválido.' });
  }
  if (Buffer.byteLength(content, 'utf8') > 120_000) {
    return res.status(400).json({ error: 'FILE_TOO_LARGE', message: 'Arquivo muito grande (limite de 120 KB).' });
  }
  const files = Array.isArray(project.files) ? [...project.files] : [];
  const existingIndex = files.findIndex((f) => f.path === path);
  if (existingIndex >= 0) files[existingIndex] = { path, content };
  else if (files.length < 24) files.push({ path, content });
  else return res.status(400).json({ error: 'TOO_MANY_FILES', message: 'Limite de 24 arquivos por projeto atingido.' });

  const totalBytes = files.reduce((sum, f) => sum + Buffer.byteLength(f.content, 'utf8'), 0);
  if (totalBytes > 400_000) {
    return res.status(400).json({ error: 'PROJECT_TOO_LARGE', message: 'O projeto excedeu o limite total permitido (400 KB).' });
  }

  await setRecord('softwareProjects', projectId, { files, updatedAt: Date.now() }, true);
  res.json({ ok: true, files });
});

apiRouter.delete('/software/projects/:projectId', requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user!;
  const projectId = String(req.params.projectId);
  const project = await getRecord('softwareProjects', projectId);
  if (!project || (project.uid !== user.uid && user.role !== 'owner')) {
    return res.status(404).json({ error: 'SOFTWARE_PROJECT_NOT_FOUND', message: 'Projeto não encontrado.' });
  }
  await deleteRecord('softwareProjects', projectId);
  res.json({ ok: true });
});

apiRouter.get('/software/projects/:projectId/export', requireAuth, async (req, res) => {
  try {
    const user = (req as AuthedRequest).user!;
    const project = await getRecord('softwareProjects', String(req.params.projectId)) as SoftwareProject | null;
    if (!project || (project.uid !== user.uid && user.role !== 'owner')) {
      return res.status(404).json({ error: 'SOFTWARE_PROJECT_NOT_FOUND', message: 'Projeto não encontrado.' });
    }
    const archive = exportSoftwareProject(project);
    const safeName = sanitizeFilename(project.title);
    res.setHeader('content-type', 'application/zip');
    res.setHeader('content-disposition', `attachment; filename="max-ia-${safeName}.zip"`);
    res.setHeader('content-length', archive.length);
    res.send(archive);
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.code || 'SOFTWARE_EXPORT_ERROR', message: error.message || 'Falha ao exportar projeto.' });
  }
});

/* ---------------- IMA per-customer OAuth + zero-credit video generation ---------------- */

apiRouter.get('/integrations/ima/oauth/callback', async (req, res) => {
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const issuer = typeof req.query.iss === 'string' ? req.query.iss : undefined;
  if (!state || !code || req.query.error) {
    return res.redirect(302, `${env.clientOrigin}/?ima=error&view=video`);
  }
  try {
    await finishImaOAuth(state, code, issuer);
    return res.redirect(302, `${env.clientOrigin}/?ima=connected&view=video`);
  } catch {
    return res.redirect(302, `${env.clientOrigin}/?ima=error&view=video`);
  }
});

apiRouter.post('/integrations/ima/connect', requireAuth, async (req, res) => {
  try {
    const user = (req as AuthedRequest).user!;
    const result = await beginImaOAuth(user.uid);
    return res.json(result);
  } catch (error: any) {
    return res.status(error.status || 502).json({
      error: error.code || 'IMA_OAUTH_START_FAILED',
      message: error.message || 'Não foi possível iniciar a conexão segura com o IMA.',
    });
  }
});

apiRouter.get('/video/ima/status', requireAuth, async (req, res) => {
  try {
    const user = (req as AuthedRequest).user!;
    return res.json(await getImaConnectionStatus(user.uid));
  } catch (error: any) {
    return res.status(error.status || 502).json({
      error: error.code || 'IMA_STATUS_FAILED',
      message: error.message || 'Não foi possível consultar a conexão do IMA.',
    });
  }
});

apiRouter.delete('/video/ima/connection', requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user!;
  return res.json(await disconnectIma(user.uid));
});

apiRouter.post('/video/ima/projects', requireAuth, videoLimiter, async (req, res) => {
  try {
    const user = (req as AuthedRequest).user!;
    await assertModeAccess(user, 'video', false);
    await assertPlanUsageAvailable(user, 'videos');
    const project = await createImaVideoProject(user.uid, req.body || {});
    if (project.status === 'completed') {
      await consumePlanUsage(user, 'videos', `video_${project.projectId}`);
      await setRecord('videoProjects', project.projectId, { usageDebited: true }, true);
      project.usageDebited = true;
    }
    return res.status(201).json(project);
  } catch (error: any) {
    return res.status(error.status || 502).json({
      error: error.code || 'IMA_VIDEO_CREATE_FAILED',
      message: error.message || 'Não foi possível criar o vídeo pela conexão IMA.',
    });
  }
});

apiRouter.get('/video/ima/projects/:projectId/status', requireAuth, videoLimiter, async (req, res) => {
  try {
    const user = (req as AuthedRequest).user!;
    const project = await refreshImaVideoProject(user.uid, String(req.params.projectId));
    if (!project) return res.status(404).json({ error: 'VIDEO_PROJECT_NOT_FOUND', message: 'Projeto de vídeo não encontrado.' });
    if (project.status === 'completed' && !project.usageDebited) {
      try {
        await consumePlanUsage(user, 'videos', `video_${project.projectId}`);
        await setRecord('videoProjects', project.projectId, { usageDebited: true }, true);
        project.usageDebited = true;
      } catch {
        project.providerWarning = 'O IMA concluiu o vídeo, mas a franquia do plano não pôde ser atualizada. Entre em contato com o suporte antes de iniciar outro vídeo.';
      }
    }
    return res.json(project);
  } catch (error: any) {
    return res.status(error.status || 502).json({
      error: error.code || 'IMA_VIDEO_STATUS_FAILED',
      message: error.message || 'Não foi possível atualizar o andamento do vídeo.',
    });
  }
});

/* ---------------- Video Projects ---------------- */

apiRouter.post('/video/projects', requireAuth, videoLimiter, async (req, res) => {
  try {
    const user = (req as AuthedRequest).user!;
    // The account must have an available video allowance before contacting the paid provider.
    await assertModeAccess(user, 'video', false);
    await assertPlanUsageAvailable(user, 'videos');
    const project = await createVideoProject(user, req.body || {});
    // Start the launch trial and debit one video only after the provider returns a completed asset.
    await assertModeAccess(user, 'video');
    await consumePlanUsage(user, 'videos', `video_${project.projectId}`);
    return res.status(201).json(project);
  } catch (error: any) {
    return res.status(error.status || 500).json({
      error: error.code || 'CLOUD_VIDEO_ERROR',
      message: error.message || 'Não foi possível gerar o vídeo na nuvem.',
    });
  }
});

apiRouter.get('/video/projects', requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user!;
  return res.json(await getProjectsForUser(user.uid));
});

apiRouter.post('/video/local/authorize', requireAuth, async (_req, res) => {
  return res.status(410).json({ error: 'LOCAL_VIDEO_DISABLED', message: 'A Tavunor AI gera vídeos pela nuvem; o cliente não baixa modelos nem processa vídeo no aparelho.' });
});
apiRouter.post('/video/local/complete', requireAuth, async (_req, res) => {
  return res.status(410).json({ error: 'LOCAL_VIDEO_DISABLED', message: 'A geração local de vídeo foi desativada.' });
});
apiRouter.post('/video/local/cancel', requireAuth, async (_req, res) => {
  return res.status(410).json({ error: 'LOCAL_VIDEO_DISABLED', message: 'A geração local de vídeo foi desativada.' });
});

apiRouter.delete('/video/projects/:projectId', requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user!;
  const projectId = String(req.params.projectId);
  const project = await getRecord('videoProjects', projectId);
  if (!project || (project.uid !== user.uid && user.role !== 'owner')) {
    return res.status(404).json({ error: 'VIDEO_NOT_FOUND', message: 'Vídeo não encontrado.' });
  }
  await deleteRecord('videoProjects', projectId);
  const safeId = projectId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (safeId) {
    const filePath = resolve(process.cwd(), env.videoStorageDir, `${safeId}.mp4`);
    await unlink(filePath).catch(() => undefined);
  }
  res.json({ ok: true });
});

apiRouter.get('/video/projects/:projectId/download', requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user!;
  const project = await getRecord('videoProjects', String(req.params.projectId));
  if (!project || (project.uid !== user.uid && user.role !== 'owner')) {
    return res.status(404).json({ error: 'VIDEO_NOT_FOUND', message: 'Vídeo não encontrado.' });
  }
  if (project.status !== 'completed') {
    return res.status(409).json({ error: 'VIDEO_NOT_READY', message: 'Este vídeo ainda não está pronto.' });
  }
  const safeId = String(project.projectId || project.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) return res.status(404).json({ error: 'VIDEO_NOT_FOUND', message: 'Vídeo não encontrado.' });
  const filePath = resolve(process.cwd(), env.videoStorageDir, `${safeId}.mp4`);
  try {
    await access(filePath);
  } catch {
    return res.status(404).json({ error: 'VIDEO_FILE_MISSING', message: 'O arquivo de vídeo não está disponível no armazenamento.' });
  }
  res.download(filePath, `max-ia-${safeId}.mp4`, (error) => {
    if (error && !res.headersSent) res.status(404).json({ error: 'VIDEO_DOWNLOAD_FAILED', message: 'Não foi possível baixar o vídeo.' });
  });
});

/* ---------------- Billing & Pix ---------------- */

apiRouter.get('/billing/payment-method', requireAuth, async (_req, res) => {
  try {
    const ready = await isSicoobBankTransferReady();
    return res.json({
      provider: 'sicoob_bank_transfer',
      available: ready,
      ready,
      method: 'bank-transfer',
      requiresPayerIdentification: false,
      message: ready
        ? 'Pague por transferência bancária/TED para a conta Sicoob. Não precisa de Pix nem de aplicativo de celular. O acesso é liberado depois que o proprietário confirmar o crédito.'
        : 'O proprietário ainda precisa completar e salvar os dados da conta recebedora no Painel Privado.',
    });
  } catch {
    return res.status(503).json({
      provider: 'sicoob_bank_transfer',
      available: false,
      ready: false,
      requiresPayerIdentification: false,
      message: 'Não foi possível validar os dados da conta recebedora. Tente novamente mais tarde.',
    });
  }
});

apiRouter.post('/billing/create-charge', requireAuth, billingLimiter, async (req, res) => {
  try {
    const user = (req as AuthedRequest).user!;
    const planId = String(req.body?.planId || '');
    if (!isPaidPlanId(planId)) return res.status(400).json({ error: 'INVALID_PLAN', message: 'Plano não disponível.' });
    const payerCpf = String(req.body?.payerIdentification?.number || '');
    res.status(201).json(await createPayment(user.uid, user.email, payerCpf, planId));
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.code || 'PAYMENT_CREATE_ERROR', message: error.message || 'Não foi possível iniciar o pagamento.' });
  }
});

apiRouter.get('/billing/payments/:paymentId', requireAuth, billingLimiter, async (req, res) => {
  try {
    const user = (req as AuthedRequest).user!;
    const paymentId = String(req.params.paymentId);
    const payment = await getRecord('payments', paymentId);
    if (!payment || (payment.uid !== user.uid && user.role !== 'owner')) {
      return res.status(404).json({ error: 'PAYMENT_NOT_FOUND', message: 'Cobrança não encontrada.' });
    }
    const bankDetails = payment.bankDetailsEncrypted ? decryptSicoobConfig(payment.bankDetailsEncrypted) : undefined;
    return res.json({
      paymentId,
      status: payment.status,
      provider: payment.provider,
      amount: payment.amount,
      planId: payment.planId,
      planName: payment.planName,
      reference: payment.reference,
      instructions: payment.instructions,
      bankDetails,
    });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.code || 'PAYMENT_STATUS_ERROR', message: error.message || 'Não foi possível consultar o pagamento.' });
  }
});
apiRouter.post('/billing/payments/:paymentId/submit-transfer', requireAuth, billingLimiter, async (req, res) => {
  try {
    const user = (req as AuthedRequest).user!;
    const paymentId = String(req.params.paymentId);
    const payment = await getRecord('payments', paymentId);
    if (!payment || payment.uid !== user.uid) {
      return res.status(404).json({ error: 'PAYMENT_NOT_FOUND', message: 'Cobrança não encontrada.' });
    }
    if (payment.provider !== 'sicoob_bank_transfer') {
      return res.status(409).json({ error: 'PAYMENT_METHOD_MISMATCH', message: 'Esta cobrança não usa transferência bancária.' });
    }
    if (payment.status === 'APPROVED') return res.json({ ok: true, status: 'APPROVED' });
    if (payment.status === 'REVIEW_REQUIRED') return res.json({ ok: true, status: 'REVIEW_REQUIRED' });
    if (payment.status !== 'AWAITING_BANK_TRANSFER') {
      return res.status(409).json({ error: 'PAYMENT_NOT_PENDING', message: 'Esta cobrança não está aguardando transferência.' });
    }
    await setRecord('payments', paymentId, { status: 'REVIEW_REQUIRED', customerReportedTransferAt: Date.now() }, true);
    return res.json({
      ok: true,
      status: 'REVIEW_REQUIRED',
      message: 'Aviso enviado. O acesso só será liberado quando o proprietário confirmar o crédito no extrato bancário.',
    });
  } catch (error: any) {
    return res.status(error.status || 500).json({ error: error.code || 'TRANSFER_SUBMISSION_ERROR', message: error.message || 'Não foi possível avisar sobre a transferência.' });
  }
});


apiRouter.post('/billing/submit-proof', requireAuth, async (_req, res) => {
  return res.status(409).json({
    error: 'AUTOMATIC_PAYMENT_ONLY',
    message: 'Envio de comprovante manual está desativado. Os pagamentos serão confirmados pelo provedor compatível com o país do cliente após a integração ser homologada.',
  });
});

/* ---------------- Owner Admin Panel ---------------- */

apiRouter.get('/owner/overview', requireAuth, requireOwner, async (_req, res) => {
  const [payments, users, projects, softwareProjects] = await Promise.all([
    listRecords('payments'), listRecords('users'), listRecords('videoProjects'), listRecords('softwareProjects'),
  ]);
  const config = await getPublicConfig();
  const bankTransferReady = await isSicoobBankTransferReady();
  const integrations = getIntegrationsStatus(bankTransferReady);
  const activePaidUsers = users.filter((u) => ['BRONZE', 'SILVER', 'GOLD', 'DIAMOND', 'VIDEO_PRO'].includes(u.subscription?.planId) && u.subscription?.status === 'active').length;
  const suspendedUsers = users.filter((u) => u.disabled === true).length;
  res.json({
    config,
    stats: {
      users: users.length,
      activePaidUsers,
      suspendedUsers,
      projects: projects.length,
      softwareProjects: softwareProjects.length,
      pendingPayments: payments.filter((p) => p.status !== 'APPROVED' && p.status !== 'REJECTED').length,
      configuredIntegrations: integrations.items.filter((i) => i.configured).length,
      totalIntegrations: integrations.items.length,
    },
    payments: payments.sort((a, b) => b.createdAt - a.createdAt).slice(0, 100),
    projects: projects.sort((a, b) => b.createdAt - a.createdAt).slice(0, 40),
    softwareProjects: softwareProjects.sort((a, b) => b.createdAt - a.createdAt).slice(0, 40).map(({ files, ...project }) => ({
      ...project,
      fileCount: Array.isArray(files) ? files.length : 0,
    })),
    integrations,
  });
});

apiRouter.get('/owner/users', requireAuth, requireOwner, async (_req, res) => {
  const users = await listRecords('users');
  const sanitized = users
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .slice(0, 200)
    .map((u) => ({
      uid: u.uid || u.id,
      email: u.email || '',
      role: u.role === 'owner' ? 'owner' : 'client',
      disabled: Boolean(u.disabled),
      createdAt: u.createdAt || null,
      updatedAt: u.updatedAt || null,
      subscription: u.subscription || { planId: 'TRIAL', status: 'trial' },
    }));
  res.json(sanitized);
});

apiRouter.patch('/owner/users/:uid', requireAuth, requireOwner, async (req, res) => {
  try {
    const actor = (req as AuthedRequest).user!;
    const targetUid = String(req.params.uid);
    const { role, disabled, planId, durationHours } = req.body || {};
    const updates: { role?: 'owner' | 'client'; disabled?: boolean; planId?: PlanId; durationHours?: number } = {};
    if (role === 'owner' || role === 'client') updates.role = role;
    if (typeof disabled === 'boolean') updates.disabled = disabled;
    if (['TRIAL', 'BRONZE', 'SILVER', 'GOLD', 'DIAMOND', 'VIDEO_PRO', 'FREE_EXPIRED'].includes(String(planId))) updates.planId = planId as PlanId;
    if (durationHours !== undefined) updates.durationHours = Number(durationHours);
    const updated = await adminUpdateUser(targetUid, updates, actor.uid);
    res.json({ ok: true, user: updated });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.code || 'USER_UPDATE_ERROR', message: error.message || 'Falha ao atualizar usuário.' });
  }
});

apiRouter.get('/owner/integrations', requireAuth, requireOwner, async (_req, res) => {
  const bankTransferReady = await isSicoobBankTransferReady();
  res.json(getIntegrationsStatus(bankTransferReady));
});

// Dados bancários da empresa existem somente no Console Owner.
// O banco recebe apenas um envelope AES-256-GCM; a descriptografia ocorre após requireOwner.
const defaultSicoobConfig = {
  institution: 'Sicoob',
  agency: '',
  accountNumber: '',
  accountType: 'corrente' as const,
  accountHolderName: '',
  accountHolderDocument: '',
  pixKey: '',
  pixKeyType: 'aleatoria' as const,
  pixAutomaticContracted: false,
  pixApiRequested: false,
  connected: false,
};

function sicoobConfigError(res: any, error: any) {
  const missingKey = error?.message === 'SICOOB_ENCRYPTION_KEY_MISSING_OR_INVALID';
  return res.status(missingKey ? 503 : 500).json({
    error: missingKey ? 'SICOOB_ENCRYPTION_NOT_CONFIGURED' : 'SICOOB_CONFIG_READ_FAILED',
    message: missingKey
      ? 'O cofre criptográfico do Sicoob ainda não está configurado no backend. O cadastro foi bloqueado para não salvar dados bancários sem criptografia.'
      : 'Não foi possível acessar a configuração bancária protegida.',
  });
}

apiRouter.get('/owner/receiving-account-config', requireAuth, requireOwner, async (_req, res) => {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  try {
    const stored = await getRecord('ownerIntegrations', 'sicoob');
    if (!stored) return res.json(defaultSicoobConfig);

    if (stored.encryptedPayload) {
      const decryptedConfig = decryptSicoobConfig(stored.encryptedPayload);
      const removedLegacyIdentity = ['companyName', 'cnpj', 'businessAccountEligible']
        .some((key) => Object.prototype.hasOwnProperty.call(decryptedConfig, key));
      const accountConfig = Object.fromEntries(
        Object.entries(decryptedConfig).filter(([key]) => !['companyName', 'cnpj', 'businessAccountEligible'].includes(key)),
      );
      const pixKeyType = ['cpf', 'email', 'telefone', 'aleatoria'].includes(String(accountConfig.pixKeyType))
        ? String(accountConfig.pixKeyType) as 'cpf' | 'email' | 'telefone' | 'aleatoria'
        : 'aleatoria';
      const normalizedConfig = {
        ...defaultSicoobConfig,
        ...accountConfig,
        pixKeyType,
      };
      const updatedAt = Number(stored.updatedAt || accountConfig.updatedAt || Date.now());

      // Remove previously collected company identity from the encrypted payload too,
      // replacing the record instead of merely hiding those fields in the Owner UI.
      if (removedLegacyIdentity) {
        const encryptedPayload = encryptSicoobConfig(normalizedConfig);
        await setRecord('ownerIntegrations', 'sicoob', {
          institution: 'Sicoob',
          encryptedPayload,
          updatedAt,
          configuredForReceiving: true,
          connected: stored.connected === true,
          apiConnectionStatus: 'pending_sicoob_approval_and_backend_validation',
        }, false);
      }

      return res.json({
        ...normalizedConfig,
        updatedAt,
        connected: stored.connected === true,
      });
    }

    // One-time migration of legacy Owner-only plaintext records: encrypt, replace (not merge),
    // and return only to the authenticated Owner. No plaintext copy is retained in storage.
    const legacyConfig = Object.fromEntries(Object.keys(defaultSicoobConfig).map((key) => [key,
      key === 'institution' ? 'Sicoob' : (stored[key] ?? (defaultSicoobConfig as any)[key]),
    ]));
    const encrypted = encryptSicoobConfig(legacyConfig);
    const migratedAt = Number(stored.updatedAt || Date.now());
    await setRecord('ownerIntegrations', 'sicoob', {
      institution: 'Sicoob',
      encryptedPayload: encrypted,
      updatedAt: migratedAt,
      configuredForReceiving: true,
      connected: false,
      apiConnectionStatus: 'pending_sicoob_approval_and_backend_validation',
    }, false);
    return res.json({ ...legacyConfig, updatedAt: migratedAt, connected: false });
  } catch (error: any) {
    return sicoobConfigError(res, error);
  }
});

apiRouter.put('/owner/receiving-account-config', requireAuth, requireOwner, async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  const agency = String(req.body?.agency || '').trim().slice(0, 20);
  const accountNumber = String(req.body?.accountNumber || '').trim().slice(0, 30);
  const accountType = 'corrente';
  const accountHolderName = String(req.body?.accountHolderName || '').trim().slice(0, 120);
  const accountHolderDocument = String(req.body?.accountHolderDocument || '').replace(/\D/g, '').slice(0, 14);
  const pixKey = String(req.body?.pixKey || '').trim().slice(0, 140);
  const pixKeyType = ['cpf', 'email', 'telefone', 'aleatoria'].includes(String(req.body?.pixKeyType))
    ? String(req.body.pixKeyType) : 'aleatoria';
  const pixAutomaticContracted = req.body?.pixAutomaticContracted === true;
  const pixApiRequested = req.body?.pixApiRequested === true;

  if (!agency || !accountNumber || !accountHolderName || ![11, 14].includes(accountHolderDocument.length)) {
    return res.status(400).json({
      error: 'SICOOB_BANK_TRANSFER_FIELDS_REQUIRED',
      message: 'Para receber por transferência, informe agência, número da conta, nome e CPF/CNPJ do titular. Chave Pix e celular não são necessários.',
    });
  }

  const config = {
    institution: 'Sicoob',
    agency,
    accountNumber,
    accountType,
    accountHolderName,
    accountHolderDocument,
    pixKey,
    pixKeyType,
    pixAutomaticContracted,
    pixApiRequested,
    updatedAt: Date.now(),
    connected: false,
  };

  try {
    const encryptedPayload = encryptSicoobConfig(config);
    await setRecord('ownerIntegrations', 'sicoob', {
      institution: 'Sicoob',
      encryptedPayload,
      updatedAt: config.updatedAt,
      configuredForReceiving: true,
      connected: false,
      apiConnectionStatus: 'pending_sicoob_approval_and_backend_validation',
    }, false);
    return res.json({ ok: true, config, connected: false, encryptedAtRest: true });
  } catch (error: any) {
    return sicoobConfigError(res, error);
  }
});

apiRouter.post('/owner/payments/:paymentId/verify', requireAuth, requireOwner, async (req, res) => {
  try {
    const owner = (req as AuthedRequest).user!;
    const paymentId = String(req.params.paymentId);
    const payment = await getRecord('payments', paymentId);
    if (!payment) return res.status(404).json({ error: 'PAYMENT_NOT_FOUND', message: 'Pagamento não encontrado.' });
    if (payment.provider !== 'sicoob_bank_transfer') {
      return res.status(409).json({ error: 'PAYMENT_METHOD_MISMATCH', message: 'Somente transferências bancárias Sicoob podem ser confirmadas por este fluxo.' });
    }
    if (payment.status === 'APPROVED') return res.json({ ok: true, status: 'APPROVED', alreadyApproved: true });
    if (payment.status !== 'REVIEW_REQUIRED') {
      return res.status(409).json({ error: 'TRANSFER_NOT_REPORTED', message: 'O cliente ainda não avisou que realizou a transferência. Confira o crédito no extrato antes de confirmar.' });
    }
    const planId = String(payment.planId || '');
    if (!isPaidPlanId(planId)) return res.status(400).json({ error: 'INVALID_PAYMENT_PLAN', message: 'O plano desta cobrança não é válido.' });

    const activated = await activatePaidPlan(String(payment.uid), paymentId, planId as any);
    if (!activated) {
      const user = await getRecord('users', String(payment.uid));
      if (user?.subscription?.lastPaymentId !== paymentId) {
        return res.status(409).json({ error: 'PAYMENT_ACTIVATION_CONFLICT', message: 'A ativação não foi confirmada. Confira o cadastro do cliente antes de tentar novamente.' });
      }
    }
    await setRecord('payments', paymentId, {
      status: 'APPROVED',
      approvedAt: Date.now(),
      approvedBy: owner.uid,
      confirmationMethod: 'owner-confirmed-bank-statement',
    }, true);
    return res.json({ ok: true, status: 'APPROVED', activated });
  } catch (error: any) {
    return res.status(error.status || 500).json({ error: error.code || 'BANK_TRANSFER_CONFIRMATION_ERROR', message: error.message || 'Não foi possível confirmar o crédito bancário.' });
  }
});

apiRouter.put('/owner/brand', requireAuth, requireOwner, async (req, res) => {
  const current = await getPublicConfig();
  const name = String(req.body?.name || '').trim().slice(0, 60);
  const tagline = String(req.body?.tagline || '').trim().slice(0, 120);
  const personality = String(req.body?.personality ?? current.brand.personality).trim().slice(0, 300);
  const primaryColorRaw = String(req.body?.primaryColor ?? current.brand.primaryColor).trim();
  const primaryColor = /^#[0-9a-fA-F]{6}$/.test(primaryColorRaw) ? primaryColorRaw : current.brand.primaryColor;
  const voiceLang = String(req.body?.voiceLang ?? current.brand.voiceLang).trim().slice(0, 16) || 'pt-BR';
  if (!name) return res.status(400).json({ error: 'INVALID_BRAND', message: 'Informe o nome da marca.' });
  await setRecord('appConfig', 'public', { brand: { ...current.brand, name, tagline, personality, primaryColor, voiceLang } }, true);
  res.json({ ok: true });
});

apiRouter.get('/owner/health', requireAuth, requireOwner, (_req, res) => {
  res.json({
    ok: true,
    nodeEnv: env.nodeEnv,
    videoMode: 'wan22-local',
    demoAuth: env.devAuthEnabled,
    aiMode: 'local-only',
  });
});

/* ---------------- Authorized Memory ---------------- */

apiRouter.post('/memory', requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user!;
  const content = String(req.body?.content || '').trim().slice(0, 4000);
  if (!content) return res.status(400).json({ error: 'INVALID_MEMORY', message: 'Informe um conteúdo para salvar.' });
  const id = randomUUID();
  await setRecord('memories', id, { uid: user.uid, content, createdAt: Date.now() }, false);
  res.status(201).json({ id, content });
});

apiRouter.get('/memory', requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user!;
  const records = await listRecords('memories');
  res.json(records.filter((entry) => entry.uid === user.uid && !entry.deleted).sort((a, b) => b.createdAt - a.createdAt).slice(0, 50));
});

apiRouter.delete('/memory/:id', requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user!;
  const entry = await getRecord('memories', String(req.params.id));
  if (!entry || entry.uid !== user.uid) return res.status(404).json({ error: 'MEMORY_NOT_FOUND', message: 'Memória não encontrada.' });
  await setRecord('memories', String(req.params.id), { deleted: true }, true);
  res.json({ ok: true });
});
