import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { env } from '../config/env.js';
import { firebaseAdminReady } from '../config/firebaseAdmin.js';
import { activatePaidSubscription, getRecord, listRecords, setRecord, storeMode } from '../store.js';
import { createMercadoPagoPixPayment, getMercadoPagoConnectionStatus } from './mercadoPago.js';
import type { AuthUser, FeatureMode, PlanId } from '../types.js';

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

export const publicPlans = {
  TRIAL: {
    id: 'TRIAL', name: 'Teste grátis', priceBRL: 0,
    durationHours: env.freeTrialHours, videoMaxSeconds: env.freeTrialVideoMaxSeconds,
    allowedModes: ['general', 'video', 'programming'] as FeatureMode[],
  },
  VIDEO_PRO: {
    id: 'VIDEO_PRO', name: 'MAX AI Completo', priceBRL: env.paidPriceBrl,
    durationHours: env.paidPlanDurationHours, videoMaxSeconds: env.paidVideoMaxSeconds,
    allowedModes: ['general', 'video', 'programming', 'creative', 'master'] as FeatureMode[],
  },
  FREE_EXPIRED: {
    id: 'FREE_EXPIRED', name: 'Plano expirado', priceBRL: 0,
    durationHours: 0, videoMaxSeconds: 0, allowedModes: [] as FeatureMode[],
  },
};

export async function ensureUserAccount(user: AuthUser) {
  const existing = await getRecord('users', user.uid);
  const existingSubscription = existing?.subscription || {};
  if (existing && existingSubscription.planId) return existing;

  const now = Date.now();
  const previousTrialGrant = Number(
    existing?.trialGrantedAt
      || existingSubscription.trialGrantedAt
      || existingSubscription.trialEndsAt && Number(existingSubscription.startedAt || 0)
      || 0,
  );

  if (previousTrialGrant > 0) {
    const expiredSubscription = {
      ...existingSubscription,
      planId: 'FREE_EXPIRED',
      status: 'expired',
      startedAt: Number(existingSubscription.startedAt || previousTrialGrant),
      trialGrantedAt: previousTrialGrant,
      trialEndsAt: Number(existingSubscription.trialEndsAt || previousTrialGrant + env.freeTrialHours * HOUR_MS),
      expiredAt: Number(existingSubscription.expiredAt || now),
      expiresAt: null,
      cycle: Number(existingSubscription.cycle || 0),
    };
    await setRecord('users', user.uid, {
      email: existing?.email || user.email,
      role: existing?.role || user.role,
      disabled: Boolean(existing?.disabled),
      trialGrantedAt: previousTrialGrant,
      subscription: expiredSubscription,
    }, true);
    return (await getRecord('users', user.uid)) || {
      ...existing,
      trialGrantedAt: previousTrialGrant,
      subscription: expiredSubscription,
    };
  }

  const initialSubscription = {
    planId: 'TRIAL',
    status: 'trial',
    startedAt: now,
    trialGrantedAt: now,
    trialEndsAt: now + env.freeTrialHours * HOUR_MS,
    expiresAt: null,
    cycle: 0,
  };

  const accountFields = {
    email: existing?.email || user.email,
    role: existing?.role || user.role,
    disabled: Boolean(existing?.disabled),
    trialGrantedAt: now,
    subscription: initialSubscription,
  };

  if (existing) {
    // Auth may create an identity profile before billing initializes it.
    // Grant the trial exactly once and preserve the profile's original identity data.
    await setRecord('users', user.uid, accountFields, true);
    return (await getRecord('users', user.uid)) || {
      ...existing,
      ...accountFields,
    };
  }

  const fresh = {
    uid: user.uid,
    ...accountFields,
    disabled: false,
    createdAt: now,
  };
  await setRecord('users', user.uid, fresh, false);
  return { id: user.uid, ...fresh };
}

export async function getSubscription(user: AuthUser) {
  const account = await ensureUserAccount(user);
  let subscription = account?.subscription || {};
  const now = Date.now();

  if (subscription.planId === 'VIDEO_PRO' && subscription.expiresAt && now >= subscription.expiresAt) {
    subscription = {
      ...subscription,
      planId: 'FREE_EXPIRED',
      status: 'expired',
      expiredAt: now,
      cycle: Number(subscription.cycle || 0) + 1,
    };
    await setRecord('users', user.uid, { subscription }, true);
  } else if (subscription.planId === 'TRIAL' && subscription.trialEndsAt && now >= subscription.trialEndsAt) {
    subscription = { ...subscription, planId: 'FREE_EXPIRED', status: 'expired', expiredAt: now };
    await setRecord('users', user.uid, {
      trialGrantedAt: account?.trialGrantedAt || subscription.trialGrantedAt || subscription.startedAt || now,
      subscription,
    }, true);
  }

  const plan = publicPlans[subscription.planId as keyof typeof publicPlans] || publicPlans.FREE_EXPIRED;
  return { account, subscription, plan };
}

export async function assertModeAccess(user: AuthUser, mode: FeatureMode) {
  if (user.role === 'owner') return { plan: publicPlans.VIDEO_PRO, subscription: { planId: 'VIDEO_PRO', status: 'owner' } };
  const state = await getSubscription(user);
  if (!['trial', 'active'].includes(String(state.subscription.status)) || state.plan.allowedModes.length === 0) {
    const error = Object.assign(new Error('Seu período de teste/assinatura terminou. Escolha um plano para continuar.'), { status: 402, code: 'SUBSCRIPTION_REQUIRED' });
    throw error;
  }
  if (!state.plan.allowedModes.includes(mode)) {
    const error = Object.assign(new Error(`O modo ${mode} não está disponível no seu plano atual.`), { status: 402, code: 'PLAN_UPGRADE_REQUIRED' });
    throw error;
  }
  return state;
}

export async function activatePaidPlan(uid: string, paymentId: string) {
  return activatePaidSubscription(uid, paymentId, env.paidPlanDurationHours);
}

export async function markPaidSubscriptionForReview(uid: string, paymentId: string) {
  const user = await getRecord('users', uid);
  const current = user?.subscription || {};
  if (current.planId !== 'VIDEO_PRO' || current.lastPaymentId !== paymentId) return false;
  const now = Date.now();
  await setRecord('users', uid, {
    subscription: {
      planId: 'FREE_EXPIRED',
      status: 'expired',
      startedAt: Number(current.startedAt || now),
      expiresAt: now,
      expiredAt: now,
      reviewPaymentId: paymentId,
      reviewRequiredAt: now,
      cycle: Number(current.cycle || 0),
    },
  }, true);
  return true;
}

export async function adminUpdateUser(
  uid: string,
  updates: { role?: 'owner' | 'client'; disabled?: boolean; planId?: PlanId; durationHours?: number },
  actorUid: string,
) {
  const existing = await getRecord('users', uid);
  if (!existing) {
    throw Object.assign(new Error('Usuário não encontrado.'), { status: 404, code: 'USER_NOT_FOUND' });
  }
  const now = Date.now();
  const patch: Record<string, any> = { updatedAt: now, updatedBy: actorUid };

  if (updates.role === 'owner' || updates.role === 'client') {
    if (uid === actorUid && updates.role !== 'owner') {
      throw Object.assign(new Error('Você não pode remover sua própria permissão de proprietário.'), { status: 400, code: 'CANNOT_DEMOTE_SELF' });
    }
    patch.role = updates.role;
  }

  if (typeof updates.disabled === 'boolean') {
    if (uid === actorUid && updates.disabled) {
      throw Object.assign(new Error('Você não pode suspender sua própria conta.'), { status: 400, code: 'CANNOT_SUSPEND_SELF' });
    }
    patch.disabled = updates.disabled;
  }

  if (updates.planId) {
    const oldSub = existing.subscription || {};
    if (updates.planId === 'VIDEO_PRO') {
      const hours = Number.isFinite(updates.durationHours) && Number(updates.durationHours) > 0
        ? Math.min(Number(updates.durationHours), 8760)
        : env.paidPlanDurationHours;
      patch.subscription = {
        planId: 'VIDEO_PRO',
        status: 'active',
        startedAt: now,
        expiresAt: now + hours * HOUR_MS,
        lastPaymentId: oldSub.lastPaymentId || 'OWNER_MANUAL',
        cycle: Number(oldSub.cycle || 0),
      };
    } else if (updates.planId === 'TRIAL') {
      const hours = Number.isFinite(updates.durationHours) && Number(updates.durationHours) > 0
        ? Math.min(Number(updates.durationHours), 168)
        : env.freeTrialHours;
      patch.subscription = {
        planId: 'TRIAL',
        status: 'trial',
        startedAt: now,
        trialEndsAt: now + hours * HOUR_MS,
        expiresAt: null,
        cycle: Number(oldSub.cycle || 0),
      };
    } else if (updates.planId === 'FREE_EXPIRED') {
      patch.subscription = {
        ...oldSub,
        planId: 'FREE_EXPIRED',
        status: 'expired',
        expiredAt: now,
      };
    } else {
      throw Object.assign(new Error('Plano inválido.'), { status: 400, code: 'INVALID_PLAN' });
    }
  }

  await setRecord('users', uid, patch, true);
  return { ...(await getRecord('users', uid)) };
}

export function checkFfmpegAvailable(): boolean {
  try {
    const result = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore', timeout: 3000 });
    return result.status === 0;
  } catch {
    return false;
  }
}

export function getIntegrationsStatus(paymentProvider?: Awaited<ReturnType<typeof getMercadoPagoConnectionStatus>>) {
  const ffmpegAvailable = checkFfmpegAvailable();
  return {
    environment: {
      nodeEnv: env.nodeEnv,
      serveStatic: env.serveStatic,
      embeddedWorker: env.embeddedWorker,
      demoAuthEnabled: env.devAuthEnabled,
      demoMockAi: env.devMockAi,
      storageMode: storeMode(),
      authProvider: env.authProvider,
      persistentStorageConfigured: !storeMode().startsWith('arquivo local'),
    },
    paymentProvider: paymentProvider || null,
    items: [
      {
        id: 'auth',
        name: env.authProvider === 'supabase' ? 'Supabase Auth' : 'Firebase Authentication',
        category: 'Banco e Autenticação',
        configured: env.authProvider === 'supabase'
          ? Boolean(env.supabaseUrl && env.supabasePublishableKey)
          : firebaseAdminReady,
        mode: env.authProvider === 'supabase'
          ? (env.supabaseUrl && env.supabasePublishableKey ? 'supabase-auth' : 'missing')
          : (firebaseAdminReady ? 'firebase-admin' : 'missing'),
        requiredEnv: env.authProvider === 'supabase'
          ? ['AUTH_PROVIDER=supabase', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY']
          : ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY', 'VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_AUTH_DOMAIN', 'VITE_FIREBASE_PROJECT_ID', 'VITE_FIREBASE_APP_ID'],
        note: env.authProvider === 'supabase'
          ? (env.supabaseUrl && env.supabasePublishableKey
            ? 'Supabase Auth configurado. O backend verifica cada access token diretamente no serviço Auth e aplica o OWNER_EMAILS do servidor.'
            : 'Configure SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY no backend e VITE_SUPABASE_URL/VITE_SUPABASE_PUBLISHABLE_KEY nos dois frontends.')
          : (firebaseAdminReady
            ? 'Firebase Admin disponível para validar as sessões e tokens de login.'
            : 'Firebase Admin não configurado. Configure Firebase ou selecione Supabase Auth no ambiente Preview.'),
      },
      {
        id: 'supabase',
        name: 'Supabase PostgreSQL (armazenamento)',
        category: 'Banco de Dados',
        configured: Boolean(env.supabaseUrl && env.supabaseSecretKey),
        mode: env.supabaseUrl && env.supabaseSecretKey ? 'postgresql-brasil' : 'missing',
        requiredEnv: ['SUPABASE_URL', 'SUPABASE_SECRET_KEY (ou SUPABASE_SERVICE_ROLE_KEY legado)'],
        note: env.supabaseUrl && env.supabaseSecretKey
          ? 'Banco PostgreSQL no Brasil conectado pelo backend; acesso protegido por chave secreta.'
          : 'Banco criado no Brasil. Falta configurar URL e chave secreta de serviço no backend para ativar a persistência.',
      },
      {
        id: 'owner',
        name: 'Permissão de Proprietário',
        category: 'Segurança',
        configured: env.ownerEmails.length > 0,
        mode: env.ownerEmails.length > 0 ? 'allowlist-active' : 'missing',
        requiredEnv: ['OWNER_EMAILS'],
        note: env.ownerEmails.length > 0
          ? `${env.ownerEmails.length} e-mail(s) de proprietário configurado(s).`
          : 'Cadastre seu e-mail em OWNER_EMAILS para proteger o acesso administrativo em produção.',
      },
      {
        id: 'gemini',
        name: 'Google Gemini (Chat & Fábrica de Projetos)',
        category: 'Inteligência Artificial',
        configured: Boolean(env.geminiApiKey),
        mode: env.geminiApiKey ? `models: ${env.geminiModel} / ${env.geminiSoftwareModel}` : (env.devMockAi ? 'demo-local' : 'missing'),
        requiredEnv: ['GEMINI_API_KEY', 'GEMINI_MODEL', 'GEMINI_SOFTWARE_MODEL'],
        note: env.geminiApiKey
          ? `Chave presente no backend (chat: ${env.geminiModel}, software: ${env.geminiSoftwareModel}).`
          : 'Adicione GEMINI_API_KEY nos segredos do backend para respostas e projetos gerados por IA real.',
      },
      {
        id: 'video',
        name: 'Provedor de Vídeo IA',
        category: 'Geração Audiovisual',
        configured: env.videoProviderMode === 'http' && Boolean(env.videoProviderUrl && env.videoProviderApiKey),
        mode: env.videoProviderMode,
        requiredEnv: ['VIDEO_PROVIDER_MODE', 'VIDEO_PROVIDER_URL', 'VIDEO_PROVIDER_API_KEY', 'VIDEO_STORAGE_DIR'],
        note: env.videoProviderMode === 'http' && env.videoProviderUrl && env.videoProviderApiKey
          ? 'Gateway HTTP de vídeo configurado.'
          : env.videoProviderMode === 'mock'
            ? 'Modo mock ativo (gera vídeo sintético com FFmpeg para teste). Conecte um gateway real conforme docs/VIDEO_PROVIDER.md.'
            : 'Desativado: projetos ficam em aguardando provedor até configurar VIDEO_PROVIDER_MODE=http, URL e chave.',
      },
      {
        id: 'ffmpeg',
        name: 'FFmpeg (Montagem de MP4)',
        category: 'Processamento de Mídia',
        configured: ffmpegAvailable,
        mode: ffmpegAvailable ? 'installed' : 'missing',
        requiredEnv: [],
        note: ffmpegAvailable
          ? 'FFmpeg encontrado no servidor e pronto para concatenar clipes MP4.'
          : 'FFmpeg não encontrado neste ambiente. No Replit/Docker ele já está incluído via replit.nix e Dockerfile.',
      },
      {
        id: 'pix',
        name: 'Pix Manual (alternativa)',
        category: 'Pagamentos',
        configured: Boolean(env.pixKey && env.pixReceiverName),
        mode: env.pixKey ? 'manual-approval' : 'missing',
        requiredEnv: ['PIX_KEY', 'PIX_RECEIVER_NAME', 'PIX_BANK_NAME'],
        note: env.pixKey
          ? 'Alternativa manual habilitada. O proprietário confere o crédito no banco antes de aprovar o comprovante.'
          : 'Alternativa manual desativada. Conecte o Mercado Pago para emitir Pix com confirmação automática.',
      },
      {
        id: 'mercadopago',
        name: 'Mercado Pago (Pix automático)',
        category: 'Pagamentos',
        configured: Boolean(paymentProvider?.ready),
        mode: paymentProvider?.ready
          ? (paymentProvider.liveMode ? 'connected-live' : 'connected-test')
          : paymentProvider?.connected
            ? 'connected-webhook-pending'
            : paymentProvider?.credentialsConfigured
              ? 'ready-to-connect'
              : 'missing-app-credentials',
        requiredEnv: [
          'MERCADOPAGO_CLIENT_ID',
          'MERCADOPAGO_CLIENT_SECRET',
          'MERCADOPAGO_REDIRECT_URI',
          'MERCADOPAGO_WEBHOOK_URL',
          'MERCADOPAGO_WEBHOOK_SECRET',
          'MERCADOPAGO_TOKEN_ENCRYPTION_KEY',
        ],
        note: paymentProvider?.ready
          ? 'Conta de recebimento conectada. Pix automático, webhook assinado e confirmação server-side habilitados.'
          : paymentProvider?.connected
            ? 'Conta vinculada. Conclua a configuração do webhook HTTPS e sua chave de assinatura para liberar cobranças automáticas.'
            : paymentProvider?.credentialsConfigured
              ? 'Aplicativo Mercado Pago pronto. Entre no painel do proprietário e conecte a conta que receberá os valores.'
              : 'Integração preparada. Cadastre as credenciais do aplicativo Mercado Pago nos Secrets do backend para habilitar o botão de conexão.',
      },
    ],
  };
}

export async function getPublicConfig() {
  const saved = await getRecord('appConfig', 'public');
  return {
    brand: {
      name: saved?.brand?.name || 'max IA', tagline: saved?.brand?.tagline || 'Sua inteligência artificial de criação',
      personality: saved?.brand?.personality || 'Analítica, criativa e em português brasileiro.',
      primaryColor: saved?.brand?.primaryColor || '#06b6d4', voiceLang: saved?.brand?.voiceLang || 'pt-BR',
    },
    plans: publicPlans,
    trial: { hours: env.freeTrialHours, videoMaxSeconds: env.freeTrialVideoMaxSeconds },
    paid: { priceBRL: env.paidPriceBrl, durationHours: env.paidPlanDurationHours, videoMaxSeconds: env.paidVideoMaxSeconds },
    videoProviderMode: env.videoProviderMode,
    aiConfigured: Boolean(env.geminiApiKey),
  };
}

export async function createPayment(uid: string, email: string, payerCpf = '') {
  const now = Date.now();
  const recentPending = (await listRecords('payments'))
    .filter((entry) => entry.uid === uid && entry.planId === 'VIDEO_PRO' && entry.status === 'PENDING'
      && Number(entry.expiresAt || entry.createdAt + 30 * 60 * 1000) > now)
    .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0))[0];
  if (recentPending) {
    return {
      paymentId: recentPending.paymentId,
      amount: recentPending.amount,
      status: recentPending.status,
      provider: recentPending.provider || 'manual_pix',
      pixKey: recentPending.provider === 'mercadopago' ? null : (env.pixKey || null),
      receiverName: recentPending.provider === 'mercadopago' ? null : (env.pixReceiverName || null),
      bankName: recentPending.provider === 'mercadopago' ? null : (env.pixBankName || null),
      qrCode: recentPending.qrCode || null,
      qrCodeBase64: recentPending.qrCodeBase64 || null,
      ticketUrl: recentPending.ticketUrl || null,
      instructions: recentPending.provider === 'mercadopago'
        ? 'Use o QR Code ou Pix Copia e Cola abaixo. O pagamento será confirmado pelo Mercado Pago.'
        : 'Faça o Pix para a chave indicada e envie o identificador do comprovante.',
    };
  }

  const paymentId = randomUUID();
  const payment = {
    paymentId,
    uid,
    email,
    planId: 'VIDEO_PRO',
    amount: env.paidPriceBrl,
    status: 'PENDING',
    createdAt: now,
    proofReference: '',
    approvedAt: null,
  };
  const providerStatus = await getMercadoPagoConnectionStatus();
  if (providerStatus.connected) {
    if (!providerStatus.ready) {
      throw Object.assign(new Error('A conta Mercado Pago já está vinculada, mas falta concluir a configuração do webhook seguro. A cobrança está bloqueada até isso ficar pronto.'), {
        status: 503,
        code: 'MERCADOPAGO_NOT_READY',
      });
    }
    const cpf = String(payerCpf || '').replace(/\D/g, '');
    if (!/^\d{11}$/.test(cpf)) {
      throw Object.assign(new Error('Informe um CPF válido para gerar o Pix.'), {
        status: 400,
        code: 'INVALID_PAYER_IDENTIFICATION',
      });
    }
    await setRecord('payments', paymentId, { ...payment, provider: 'mercadopago' }, false);
    try {
      const pix = await createMercadoPagoPixPayment({
        paymentId,
        amount: payment.amount,
        email,
        cpf,
      });
      await setRecord('payments', paymentId, {
        provider: 'mercadopago',
        providerPaymentId: pix.providerPaymentId,
        providerStatus: pix.providerStatus,
        qrCode: pix.qrCode,
        qrCodeBase64: pix.qrCodeBase64,
        ticketUrl: pix.ticketUrl,
        expiresAt: pix.expiresAt,
      }, true);
      return {
        paymentId,
        amount: payment.amount,
        status: 'PENDING',
        provider: 'mercadopago',
        providerPaymentId: pix.providerPaymentId,
        qrCode: pix.qrCode,
        qrCodeBase64: pix.qrCodeBase64,
        ticketUrl: pix.ticketUrl,
        expiresAt: pix.expiresAt,
        instructions: 'Pague usando o QR Code ou Pix Copia e Cola. A MAX AI confirmará o pagamento automaticamente.',
      };
    } catch (error) {
      await setRecord('payments', paymentId, { status: 'FAILED', failedAt: Date.now() }, true);
      throw error;
    }
  }

  if (!env.pixKey || !env.pixReceiverName) {
    throw Object.assign(new Error('O proprietário ainda não conectou uma conta de recebimento. A emissão de cobranças está temporariamente indisponível.'), {
      status: 503,
      code: 'PAYMENT_METHOD_NOT_CONFIGURED',
    });
  }
  await setRecord('payments', paymentId, { ...payment, provider: 'manual_pix' }, false);
  return {
    paymentId,
    amount: payment.amount,
    status: payment.status,
    provider: 'manual_pix',
    pixKey: env.pixKey,
    receiverName: env.pixReceiverName,
    bankName: env.pixBankName || null,
    instructions: 'Faça o Pix para a chave indicada e depois informe o identificador do comprovante. O proprietário fará a conferência manual.',
  };
}
