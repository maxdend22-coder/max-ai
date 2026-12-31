import { Router } from 'express';
import { access, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { requireAuth, requireOwner } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import type { AuthedRequest, PlanId } from '../types.js';
import { env } from '../config/env.js';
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
  adminUpdateUser,
  getIntegrationsStatus,
} from '../services/subscription.js';
import { createVideoProject, getProjectsForUser } from '../services/videoOrchestrator.js';
import { generateCloudText } from '../services/cloudAi.js';
import { createCloudSoftwareProject, exportSoftwareProject, validateSoftwareProjectRequest, type SoftwareProject } from '../services/softwareBuilder.js';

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

apiRouter.post('/chat/sessions/message', requireAuth, aiLimiter, async (req, res) => {
  try {
    const user = (req as AuthedRequest).user!;
    const prompt = String(req.body?.prompt || req.body?.message || '').trim();
    if (!prompt || prompt.length > 30000) return res.status(400).json({ error: 'INVALID_PROMPT', message: 'Escreva uma mensagem de até 30.000 caracteres.' });
    const mode = ['general', 'programming', 'creative', 'master'].includes(req.body?.mode) ? req.body.mode as 'general' | 'programming' | 'creative' | 'master' : 'general';
    await assertModeAccess(user, mode === 'programming' ? 'programming' : 'general', false);
    await assertPlanUsageAvailable(user, 'interactions');
    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-12).map((entry: any) => ({
      role: entry?.role === 'assistant' ? 'assistant' as const : 'user' as const,
      content: String(entry?.content || '').slice(0, 8000),
    })) : [];
    const result = await generateCloudText({ prompt, history, mode });
    const answer = String(result.text || '').trim();
    if (!answer) throw Object.assign(new Error('A IA na nuvem não retornou uma resposta válida.'), { status: 502, code: 'EMPTY_AI_RESPONSE' });
    let sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim().slice(0, 80) : '';
    let existing: any = null;
    if (sessionId) {
      existing = await getRecord('chatSessions', sessionId);
      if (!existing || existing.uid !== user.uid) { sessionId = ''; existing = null; }
    }
    const now = Date.now();
    const turn = [
      { role: 'user', content: prompt, at: now },
      { role: 'assistant', content: answer, provider: 'cloudflare-workers-ai', mode, at: Date.now() },
    ];
    if (existing && sessionId) {
      const prior = Array.isArray(existing.messages) ? existing.messages : [];
      const title = !existing.title || existing.title === 'Nova conversa' ? prompt.slice(0, 60) : existing.title;
      await setRecord('chatSessions', sessionId, { title, messages: [...prior, ...turn].slice(-100), updatedAt: Date.now() }, true);
    } else {
      sessionId = randomUUID();
      await setRecord('chatSessions', sessionId, { sessionId, uid: user.uid, title: prompt.slice(0, 60) || 'Nova conversa', messages: turn, createdAt: now, updatedAt: Date.now() }, false);
    }
    await consumePlanUsage(user, 'interactions', 'chat_' + randomUUID());
    return res.json({ sessionId, answer, provider: result.provider, mode });
  } catch (error: any) {
    return res.status(error.status || 500).json({ error: error.code || 'CLOUD_AI_ERROR', message: error.message || 'Não foi possível concluir sua solicitação com a IA na nuvem.' });
  }
});

apiRouter.post('/ai/chat', requireAuth, aiLimiter, async (_req, res) => res.status(410).json({
  error: 'LEGACY_AI_ROUTE', message: 'Use /api/chat/sessions/message. A inferência é executada no backend da MAX AI.',
}));

/* ---------------- Software Builder / Project Factory ---------------- */

apiRouter.post('/software/projects', requireAuth, factoryLimiter, async (req, res) => {
  try {
    const user = (req as AuthedRequest).user!;
    const input = validateSoftwareProjectRequest(req.body || {});
    await assertModeAccess(user, 'programming', false);
    await assertPlanUsageAvailable(user, 'interactions');
    await assertActiveProjectSlot(user);
    const audience = String(req.body?.audience || '').trim().slice(0, 600);
    const features = Array.isArray(req.body?.features) ? req.body.features.slice(0, 12).map((v: unknown) => String(v).slice(0, 140)) : String(req.body?.features || '').slice(0, 1800);
    const stack = String(req.body?.stack || 'HTML, CSS e JavaScript').slice(0, 100);
    const prompt = [
      'Você é o engenheiro de software sênior da MAX AI. Crie um starter funcional, responsivo e editável.',
      'Responda SOMENTE com um objeto JSON válido. Não use Markdown nem cercas de código.',
      'Formato obrigatório: {"summary":"...","architecture":["..."],"steps":[{"title":"...","description":"..."}],"files":[{"path":"index.html","content":"..."}],"runInstructions":["..."],"deployInstructions":["..."],"limitations":["..."]}.',
      'Entregue de 4 a 8 arquivos completos, incluindo README.md e arquivos de configuração necessários.',
      'Não invente chaves, credenciais nem serviços conectados. Informe integrações que ainda dependam de backend/credenciais.',
      'Tipo: ' + input.projectType + '. Nome: ' + input.title + '. Objetivo: ' + input.objective + '. Público: ' + (audience || 'Público geral') + '. Recursos: ' + (typeof features === 'string' ? features : features.join(', ')) + '. Stack: ' + stack + '.',
    ].join('\n');
    const generated = await generateCloudText({ prompt, mode: 'programming' });
    const project = await createCloudSoftwareProject(user, { ...req.body, title: input.title, projectType: input.projectType, objective: input.objective, generated: generated.text });
    await consumePlanUsage(user, 'interactions', 'project_' + project.projectId);
    return res.status(201).json(project);
  } catch (error: any) {
    return res.status(error.status || 500).json({ error: error.code || 'SOFTWARE_PROJECT_ERROR', message: error.message || 'Falha ao gerar projeto com IA na nuvem.' });
  }
});

apiRouter.post('/software/projects/import-local', requireAuth, factoryLimiter, async (_req, res) => res.status(410).json({
  error: 'LOCAL_AI_REMOVED', message: 'Geração local removida. Use /api/software/projects; a MAX AI gera os projetos na nuvem.',
}));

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

/* ---------------- Video Projects ---------------- */

apiRouter.post('/video/projects', requireAuth, videoLimiter, async (req, res) => {
  try {
    const user = (req as AuthedRequest).user!;
    await assertModeAccess(user, 'video', false);
    await assertPlanUsageAvailable(user, 'videos');
    const project = await createVideoProject(user, req.body || {});
    await consumePlanUsage(user, 'videos', 'video_' + project.projectId);
    return res.status(201).json(project);
  } catch (error: any) {
    return res.status(error.status || 500).json({ error: error.code || 'VIDEO_ERROR', message: error.message || 'Falha ao gerar vídeo na nuvem.' });
  }
});

apiRouter.get('/video/projects', requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user!;
  res.json(await getProjectsForUser(user.uid));
});

apiRouter.post('/video/local/authorize', requireAuth, (_req, res) => res.status(410).json({ error: 'LOCAL_VIDEO_REMOVED', message: 'O Estúdio de Vídeos usa processamento na nuvem; não instale modelos no seu dispositivo.' }));
apiRouter.post('/video/local/complete', requireAuth, (_req, res) => res.status(410).json({ error: 'LOCAL_VIDEO_REMOVED', message: 'O Estúdio de Vídeos usa processamento na nuvem.' }));
apiRouter.post('/video/local/cancel', requireAuth, (_req, res) => res.status(410).json({ error: 'LOCAL_VIDEO_REMOVED', message: 'O Estúdio de Vídeos usa processamento na nuvem.' }));

/* ---------------- Billing & Pix ---------------- */

apiRouter.get('/billing/payment-method', requireAuth, requireOwner, async (_req, res) => {
  res.json({
    provider: 'sicoob',
    available: false,
    ready: false,
    requiresPayerIdentification: false,
    message: 'A integração Pix direta com o Sicoob ainda não foi implementada e homologada.',
  });
});

apiRouter.post('/billing/create-charge', requireAuth, requireOwner, billingLimiter, async (req, res) => {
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
    return res.json({ paymentId, status: payment.status, provider: payment.provider || 'manual_pix' });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.code || 'PAYMENT_STATUS_ERROR', message: error.message || 'Não foi possível consultar o pagamento.' });
  }
});

apiRouter.post('/billing/submit-proof', requireAuth, async (_req, res) => {
  return res.status(409).json({
    error: 'AUTOMATIC_PAYMENT_ONLY',
    message: 'Envio de comprovante manual está desativado. O Pix será conciliado diretamente com o Sicoob após a integração ser homologada.',
  });
});

/* ---------------- Owner Admin Panel ---------------- */

apiRouter.get('/owner/overview', requireAuth, requireOwner, async (_req, res) => {
  const [payments, users, projects, softwareProjects] = await Promise.all([
    listRecords('payments'), listRecords('users'), listRecords('videoProjects'), listRecords('softwareProjects'),
  ]);
  const config = await getPublicConfig();
  const integrations = getIntegrationsStatus();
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
  res.json(getIntegrationsStatus());
});

// Dados bancários da empresa existem somente no Console Owner.
// O banco recebe apenas um envelope AES-256-GCM; a descriptografia ocorre após requireOwner.
const defaultSicoobConfig = {
  institution: 'Sicoob',
  agency: '',
  accountNumber: '',
  accountType: 'corrente' as const,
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
  const pixKey = String(req.body?.pixKey || '').trim().slice(0, 140);
  const pixKeyType = ['cpf', 'email', 'telefone', 'aleatoria'].includes(String(req.body?.pixKeyType))
    ? String(req.body.pixKeyType) : 'aleatoria';
  const pixAutomaticContracted = req.body?.pixAutomaticContracted === true;
  const pixApiRequested = req.body?.pixApiRequested === true;

  if (!agency || !accountNumber) {
    return res.status(400).json({
      error: 'SICOOB_ACCOUNT_FIELDS_REQUIRED',
      message: 'Informe a agência/cooperativa e o número da conta. A chave Pix é opcional.',
    });
  }

  const config = {
    institution: 'Sicoob',
    agency,
    accountNumber,
    accountType,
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

apiRouter.post('/owner/payments/:paymentId/verify', requireAuth, requireOwner, async (_req, res) => {
  return res.status(409).json({
    error: 'AUTOMATIC_PAYMENT_ONLY',
    message: 'A MAX AI não aprova comprovantes manualmente. O plano só será ativado após conciliação automática e confirmação bancária do Sicoob.',
  });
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
