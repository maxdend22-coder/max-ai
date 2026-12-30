import { Router } from 'express';
import { access, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { requireAuth, requireOwner } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import type { AuthedRequest, PlanId } from '../types.js';
import { env } from '../config/env.js';
import { deleteRecord, getRecord, listRecords, listUserChatSessions, listUserSoftwareProjects, setRecord } from '../store.js';
import {
  assertModeAccess,
  createPayment,
  getPublicConfig,
  getSubscription,
  activatePaidPlan,
  adminUpdateUser,
  getIntegrationsStatus,
  markPaidSubscriptionForReview,
} from '../services/subscription.js';
import { generateText } from '../providers/gemini.js';
import {
  completeMercadoPagoOAuth,
  createMercadoPagoConnectUrl,
  getMercadoPagoConnectionStatus,
  getMercadoPagoConnectedAccountId,
  getMercadoPagoPayment,
  verifyMercadoPagoWebhookSignature,
} from '../services/mercadoPago.js';
import { createVideoProject, getProjectsForUser } from '../services/videoOrchestrator.js';
import { createSoftwareProject, importLocalSoftwareProject, exportSoftwareProject, type SoftwareProject } from '../services/softwareBuilder.js';

export const apiRouter = Router();

const aiLimiter = createRateLimiter({ windowMs: 60_000, max: 30, keyPrefix: 'ai' });
const factoryLimiter = createRateLimiter({ windowMs: 60_000, max: 12, keyPrefix: 'factory' });
const videoLimiter = createRateLimiter({ windowMs: 60_000, max: 10, keyPrefix: 'video' });
const billingLimiter = createRateLimiter({ windowMs: 60_000, max: 10, keyPrefix: 'billing' });

function mercadoPagoOwnerReturnUrl(result: 'connected' | 'error') {
  const target = new URL(env.ownerOrigin);
  const isLocal = target.hostname === 'localhost' || target.hostname === '127.0.0.1';
  if (target.protocol !== 'https:' && !(env.nodeEnv !== 'production' && isLocal)) {
    throw new Error('OWNER_ORIGIN precisa ser uma origem HTTPS válida para retornar do Mercado Pago.');
  }
  if (!env.allowedOrigins.includes(target.origin)) {
    throw new Error('OWNER_ORIGIN não está na lista de origens autorizadas.');
  }
  target.searchParams.set('mercadopago', result);
  return target.toString();
}

async function reconcileMercadoPagoPayment(localPaymentId: string, providerPayment: Record<string, any>) {
  const payment = await getRecord('payments', localPaymentId);
  if (!payment || payment.provider !== 'mercadopago') {
    throw Object.assign(new Error('Cobrança Mercado Pago não encontrada.'), { status: 404, code: 'PAYMENT_NOT_FOUND' });
  }
  if (String(providerPayment.id) !== String(payment.providerPaymentId)
    || String(providerPayment.external_reference || '') !== String(payment.paymentId)) {
    throw Object.assign(new Error('A transação não corresponde à cobrança criada pela MAX AI.'), { status: 409, code: 'PAYMENT_REFERENCE_MISMATCH' });
  }
  const accountId = await getMercadoPagoConnectedAccountId();
  if (!accountId || String(providerPayment.collector_id || '') !== accountId) {
    throw Object.assign(new Error('O pagamento não pertence à conta de recebimento conectada.'), { status: 409, code: 'PAYMENT_RECEIVER_MISMATCH' });
  }
  const amountCents = Math.round(Number(providerPayment.transaction_amount) * 100);
  const expectedCents = Math.round(Number(payment.amount) * 100);
  if (amountCents !== expectedCents || providerPayment.currency_id !== 'BRL'
    || String(providerPayment.payment_method_id || '').toLowerCase() !== 'pix') {
    throw Object.assign(new Error('Valor, moeda ou meio de pagamento divergente. A assinatura não foi ativada.'), { status: 409, code: 'PAYMENT_AMOUNT_MISMATCH' });
  }

  const providerStatus = String(providerPayment.status || '').toLowerCase();
  if (providerStatus === 'refunded' || providerStatus === 'charged_back') {
    await setRecord('payments', localPaymentId, { status: 'REVIEW_REQUIRED', providerStatus, updatedAt: Date.now() }, true);
    await markPaidSubscriptionForReview(payment.uid, payment.paymentId);
    return { status: 'REVIEW_REQUIRED' };
  }
  if (providerStatus === 'rejected' || providerStatus === 'cancelled') {
    await setRecord('payments', localPaymentId, { status: 'REJECTED', providerStatus, updatedAt: Date.now() }, true);
    return { status: 'REJECTED' };
  }
  if (providerStatus === 'approved') {
    await activatePaidPlan(payment.uid, payment.paymentId);
    await setRecord('payments', localPaymentId, {
      status: 'APPROVED',
      providerStatus,
      approvedAt: payment.approvedAt || Date.now(),
      planActivatedAt: payment.planActivatedAt || Date.now(),
    }, true);
    return { status: 'APPROVED' };
  }
  if (payment.status === 'APPROVED') return { status: 'APPROVED' };
  await setRecord('payments', localPaymentId, { providerStatus, lastCheckedAt: Date.now() }, true);
  return { status: payment.status || 'PENDING', providerStatus };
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

apiRouter.post('/billing/mercadopago/webhook', async (req, res) => {
  const dataId = String(req.query['data.id'] || req.body?.data?.id || '');
  const valid = verifyMercadoPagoWebhookSignature(
    req.get('x-signature'),
    req.get('x-request-id'),
    dataId,
  );
  if (!valid) return res.status(401).json({ error: 'INVALID_WEBHOOK_SIGNATURE' });
  try {
    const details = await getMercadoPagoPayment(dataId);
    const localPaymentId = String(details.external_reference || '');
    if (!localPaymentId) return res.status(200).json({ received: true });
    const payment = await getRecord('payments', localPaymentId);
    if (!payment || payment.provider !== 'mercadopago' || String(payment.providerPaymentId) !== dataId) {
      return res.status(200).json({ received: true });
    }
    await reconcileMercadoPagoPayment(localPaymentId, details);
    return res.status(200).json({ received: true });
  } catch {
    return res.status(500).json({ error: 'WEBHOOK_PROCESSING_FAILED' });
  }
});

apiRouter.get('/owner/payments/mercadopago/callback', async (req, res) => {
  try {
    if (req.query.error) throw new Error('O acesso à conta Mercado Pago foi cancelado.');
    await completeMercadoPagoOAuth(String(req.query.code || ''), String(req.query.state || ''));
    return res.redirect(303, mercadoPagoOwnerReturnUrl('connected'));
  } catch {
    try {
      return res.redirect(303, mercadoPagoOwnerReturnUrl('error'));
    } catch {
      return res.status(503).send('Autorização retornada, mas OWNER_ORIGIN não está configurado para redirecionamento seguro.');
    }
  }
});

apiRouter.get('/billing/status', requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user!;
  const state = await getSubscription(user);
  res.json({ role: user.role, email: user.email, subscription: state.subscription, plan: state.plan, paidPriceBRL: env.paidPriceBrl });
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

apiRouter.post('/chat/sessions/local-message', requireAuth, aiLimiter, async (req, res) => {
  try {
    const user = (req as AuthedRequest).user!;
    await assertModeAccess(user, 'general');
    const prompt = String(req.body?.message || '').trim();
    const answer = String(req.body?.answer || '').trim();
    if (!prompt || prompt.length > 30000 || !answer || answer.length > 50000) {
      return res.status(400).json({ error: 'INVALID_LOCAL_CHAT_TURN', message: 'A mensagem ou a resposta local está vazia ou excede o limite permitido.' });
    }

    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-20).map((entry: any) => ({
      role: entry.role === 'assistant' ? 'assistant' as const : 'user' as const,
      content: String(entry.content || '').slice(0, 10000),
    })) : [];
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

    const turn = [
      { role: 'user', content: prompt, at: now },
      { role: 'assistant', content: answer, provider: 'ollama-local', model: 'qwen2.5-coder:7b', at: Date.now() },
    ];
    if (existing && sessionId) {
      const previousMessages = Array.isArray(existing.messages) ? existing.messages : [];
      const updatedMessages = [...previousMessages, ...turn].slice(-100);
      const title = existing.title === 'Nova conversa' || !existing.title ? prompt.slice(0, 60) : existing.title;
      await setRecord('chatSessions', sessionId, { title, messages: updatedMessages, updatedAt: Date.now() }, true);
    } else {
      sessionId = randomUUID();
      const title = prompt.slice(0, 60) || 'Conversa local';
      const messages = [
        ...history,
        ...turn,
      ].slice(-100);
      await setRecord('chatSessions', sessionId, {
        sessionId, uid: user.uid, title, messages, createdAt: now, updatedAt: Date.now(),
      }, false);
    }

    res.json({ sessionId, provider: 'ollama-local', model: 'qwen2.5-coder:7b', text: answer });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.code || 'LOCAL_CHAT_PERSIST_ERROR', message: error.message || 'Não foi possível salvar a resposta da IA local.' });
  }
});

apiRouter.post('/ai/chat', requireAuth, aiLimiter, async (req, res) => {
  try {
    const user = (req as AuthedRequest).user!;
    await assertModeAccess(user, 'general');
    const prompt = String(req.body?.message || '').trim();
    if (!prompt || prompt.length > 30000) {
      return res.status(400).json({ error: 'INVALID_MESSAGE', message: 'Envie uma mensagem de até 30.000 caracteres.' });
    }
    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-20).map((entry: any) => ({
      role: entry.role === 'assistant' ? 'assistant' as const : 'user' as const,
      content: String(entry.content || '').slice(0, 10000),
    })) : [];
    const useMemory = req.body?.useMemory === true;
    const savedMemories = useMemory ? (await listRecords('memories')).filter((entry) => entry.uid === user.uid && !entry.deleted).slice(0, 15) : [];
    const memoryContext = savedMemories.map((entry) => String(entry.content || '')).join('\n');
    const result = await generateText(prompt, history, memoryContext);

    // Optional backend chat history persistence.
    let sessionId = typeof req.body?.sessionId === 'string' && req.body.sessionId.trim() ? req.body.sessionId.trim().slice(0, 80) : '';
    const now = Date.now();
    if (sessionId) {
      const existing = await getRecord('chatSessions', sessionId);
      if (existing && existing.uid === user.uid) {
        const previousMessages = Array.isArray(existing.messages) ? existing.messages : [];
        const updatedMessages = [
          ...previousMessages,
          { role: 'user', content: prompt, at: now },
          { role: 'assistant', content: result.text, demo: result.demo, at: Date.now() },
        ].slice(-100);
        const title = existing.title === 'Nova conversa' || !existing.title ? prompt.slice(0, 60) : existing.title;
        await setRecord('chatSessions', sessionId, { title, messages: updatedMessages, updatedAt: Date.now() }, true);
      } else {
        sessionId = '';
      }
    }
    if (!sessionId && req.body?.persist !== false) {
      sessionId = randomUUID();
      const title = prompt.slice(0, 60) || 'Nova conversa';
      const messages = [
        ...history.map((m: { role: 'user' | 'assistant'; content: string }) => ({ ...m, at: now })),
        { role: 'user', content: prompt, at: now },
        { role: 'assistant', content: result.text, demo: result.demo, at: Date.now() },
      ].slice(-100);
      await setRecord('chatSessions', sessionId, { sessionId, uid: user.uid, title, messages, createdAt: now, updatedAt: Date.now() }, false);
    }

    res.json({ ...result, sessionId: sessionId || undefined });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.code || 'AI_ERROR', message: error.message || 'Falha na IA.' });
  }
});

/* ---------------- Software Builder / Project Factory ---------------- */

apiRouter.post('/software/projects', requireAuth, factoryLimiter, async (req, res) => {
  try {
    const user = (req as AuthedRequest).user!;
    await assertModeAccess(user, 'programming');
    const project = await createSoftwareProject(user, req.body || {});
    res.status(201).json(project);
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.code || 'SOFTWARE_PROJECT_ERROR', message: error.message || 'Falha ao criar projeto de software.' });
  }
});

apiRouter.post('/software/projects/import-local', requireAuth, factoryLimiter, async (req, res) => {
  try {
    const user = (req as AuthedRequest).user!;
    await assertModeAccess(user, 'programming');
    const project = await importLocalSoftwareProject(user, req.body || {});
    res.status(201).json(project);
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.code || 'LOCAL_SOFTWARE_IMPORT_ERROR', message: error.message || 'Falha ao importar o projeto gerado localmente.' });
  }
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

/* ---------------- Video Projects ---------------- */

apiRouter.post('/video/projects', requireAuth, videoLimiter, async (req, res) => {
  try {
    const user = (req as AuthedRequest).user!;
    const project = await createVideoProject(user, req.body || {});
    res.status(202).json(project);
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.code || 'VIDEO_ERROR', message: error.message || 'Falha ao criar projeto.' });
  }
});

apiRouter.get('/video/projects', requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user!;
  res.json(await getProjectsForUser(user.uid));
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
  const provider = await getMercadoPagoConnectionStatus();
  const manualPixAvailable = !provider.connected && Boolean(env.pixKey && env.pixReceiverName);
  const mercadoPagoAvailable = provider.ready;
  res.json({
    // Only expose manual Pix destination details when manual Pix is the active option.
    pixKey: manualPixAvailable ? env.pixKey : null,
    receiverName: manualPixAvailable ? env.pixReceiverName : null,
    bankName: manualPixAvailable ? (env.pixBankName || null) : null,
    provider: mercadoPagoAvailable ? 'mercadopago' : (provider.connected ? 'mercadopago-pending' : (manualPixAvailable ? 'manual_pix' : 'unavailable')),
    requiresPayerIdentification: provider.connected,
    available: mercadoPagoAvailable || manualPixAvailable,
  });
});

apiRouter.post('/billing/create-charge', requireAuth, billingLimiter, async (req, res) => {
  try {
    const user = (req as AuthedRequest).user!;
    if (req.body?.planId !== 'VIDEO_PRO') return res.status(400).json({ error: 'INVALID_PLAN', message: 'Plano não disponível.' });
    const payerCpf = String(req.body?.payerIdentification?.number || '');
    res.status(201).json(await createPayment(user.uid, user.email, payerCpf));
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
    if (payment.provider === 'mercadopago' && payment.providerPaymentId) {
      const details = await getMercadoPagoPayment(String(payment.providerPaymentId));
      const result = await reconcileMercadoPagoPayment(paymentId, details);
      const updated = await getRecord('payments', paymentId);
      return res.json({
        paymentId,
        status: result.status,
        provider: 'mercadopago',
        providerStatus: result.providerStatus || updated?.providerStatus || details.status,
      });
    }
    return res.json({ paymentId, status: payment.status, provider: payment.provider || 'manual_pix' });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.code || 'PAYMENT_STATUS_ERROR', message: error.message || 'Não foi possível consultar o pagamento.' });
  }
});

apiRouter.post('/billing/submit-proof', requireAuth, async (req, res) => {
  const user = (req as AuthedRequest).user!;
  const paymentId = String(req.body?.paymentId || '');
  const proofReference = String(req.body?.proofReference || '').trim().slice(0, 200);
  if (!paymentId || !proofReference) return res.status(400).json({ error: 'INVALID_PROOF', message: 'Informe o identificador do pagamento e do comprovante.' });
  const payment = await getRecord('payments', paymentId);
  if (!payment || payment.uid !== user.uid || payment.status !== 'PENDING') return res.status(404).json({ error: 'PAYMENT_NOT_FOUND', message: 'Cobrança não encontrada ou já processada.' });
  if (payment.provider === 'mercadopago') {
    return res.status(409).json({ error: 'AUTOMATIC_PAYMENT_ONLY', message: 'Este Pix é confirmado automaticamente pelo Mercado Pago. Não é necessário enviar comprovante.' });
  }
  await setRecord('payments', paymentId, { proofReference, proofSentAt: Date.now(), status: 'PROOF_SENT' }, true);
  res.json({ ok: true, message: 'Comprovante enviado para análise do proprietário.' });
});

/* ---------------- Owner Admin Panel ---------------- */

apiRouter.get('/owner/overview', requireAuth, requireOwner, async (_req, res) => {
  const [payments, users, projects, softwareProjects] = await Promise.all([
    listRecords('payments'), listRecords('users'), listRecords('videoProjects'), listRecords('softwareProjects'),
  ]);
  const config = await getPublicConfig();
  const paymentProvider = await getMercadoPagoConnectionStatus();
  const integrations = getIntegrationsStatus(paymentProvider);
  const activeProUsers = users.filter((u) => u.subscription?.planId === 'VIDEO_PRO' && u.subscription?.status === 'active').length;
  const suspendedUsers = users.filter((u) => u.disabled === true).length;
  res.json({
    config,
    stats: {
      users: users.length,
      activeProUsers,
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
    if (planId === 'TRIAL' || planId === 'VIDEO_PRO' || planId === 'FREE_EXPIRED') updates.planId = planId;
    if (durationHours !== undefined) updates.durationHours = Number(durationHours);
    const updated = await adminUpdateUser(targetUid, updates, actor.uid);
    res.json({ ok: true, user: updated });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.code || 'USER_UPDATE_ERROR', message: error.message || 'Falha ao atualizar usuário.' });
  }
});

apiRouter.get('/owner/integrations', requireAuth, requireOwner, async (_req, res) => {
  const paymentProvider = await getMercadoPagoConnectionStatus();
  res.json(getIntegrationsStatus(paymentProvider));
});

apiRouter.post('/owner/payments/mercadopago/connect', requireAuth, requireOwner, async (req, res) => {
  try {
    const owner = (req as AuthedRequest).user!;
    const authorizationUrl = await createMercadoPagoConnectUrl(owner.uid);
    res.json({ authorizationUrl });
  } catch (error: any) {
    res.status(error.status || 500).json({ error: error.code || 'MERCADOPAGO_CONNECT_ERROR', message: error.message || 'Não foi possível iniciar a conexão.' });
  }
});

apiRouter.post('/owner/payments/:paymentId/verify', requireAuth, requireOwner, async (req, res) => {
  const paymentId = String(req.params.paymentId);
  const approved = req.body?.approved === true;
  const payment = await getRecord('payments', paymentId);
  if (!payment) return res.status(404).json({ error: 'PAYMENT_NOT_FOUND', message: 'Pagamento não encontrado.' });
  if (payment.provider === 'mercadopago') {
    return res.status(409).json({ error: 'AUTOMATIC_PAYMENT_ONLY', message: 'Pagamentos Mercado Pago são conciliados automaticamente pelo webhook e pela consulta de status.' });
  }
  if (payment.status === 'APPROVED' || payment.status === 'REJECTED') return res.status(409).json({ error: 'PAYMENT_ALREADY_PROCESSED', message: 'Este pagamento já foi processado.' });
  if (approved && payment.status !== 'PROOF_SENT') return res.status(400).json({ error: 'PROOF_REQUIRED', message: 'O cliente precisa enviar o comprovante antes da aprovação.' });
  if (approved) {
    // Activate first: if the payment-record write fails, a retry is safe because
    // activatePaidPlan is idempotent for each payment ID.
    await activatePaidPlan(payment.uid, paymentId);
    await setRecord('payments', paymentId, { status: 'APPROVED', approvedAt: Date.now(), approvedBy: (req as AuthedRequest).user!.uid }, true);
  } else {
    await setRecord('payments', paymentId, { status: 'REJECTED', rejectedAt: Date.now(), rejectedBy: (req as AuthedRequest).user!.uid }, true);
  }
  res.json({ ok: true, status: approved ? 'APPROVED' : 'REJECTED' });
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
    videoProviderMode: env.videoProviderMode,
    demoAuth: env.devAuthEnabled,
    aiConfigured: Boolean(env.geminiApiKey),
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
