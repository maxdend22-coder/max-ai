import { spawnSync } from 'node:child_process';
import { env } from '../config/env.js';
import { firebaseAdminReady } from '../config/firebaseAdmin.js';
import { activatePaidSubscription, getRecord, listRecords, setRecord, storeMode } from '../store.js';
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

  // Creating/logging into an account does not start the free-trial clock.
  // The five-hour trial begins only when assertModeAccess is called for a valid user task.
  const initialSubscription = {
    planId: 'TRIAL',
    status: 'not_started',
    startedAt: null,
    trialGrantedAt: null,
    trialEndsAt: null,
    expiresAt: null,
    cycle: 0,
  };

  const accountFields = {
    email: existing?.email || user.email,
    role: existing?.role || user.role,
    disabled: Boolean(existing?.disabled),
    trialGrantedAt: null,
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

export async function assertModeAccess(user: AuthUser, mode: FeatureMode, startTrial = true) {
  if (user.role === 'owner') return { plan: publicPlans.VIDEO_PRO, subscription: { planId: 'VIDEO_PRO', status: 'owner' } };

  let state = await getSubscription(user);
  let subscription = state.subscription || {};

  // A disallowed mode or invalid task must never start a trial.
  if (!state.plan.allowedModes.includes(mode) && subscription.status !== 'expired') {
    const error = Object.assign(new Error(`O modo ${mode} não está disponível no seu plano atual.`), { status: 402, code: 'PLAN_UPGRADE_REQUIRED' });
    throw error;
  }

  // Callers may check eligibility first (e.g. a video provider that is currently offline)
  // without starting the clock. Valid task endpoints use the default startTrial=true.
  if (subscription.planId === 'TRIAL' && subscription.status === 'not_started' && startTrial) {
    const now = Date.now();
    const latest = await getRecord('users', user.uid);
    const current = latest?.subscription || subscription;
    if (current.planId === 'TRIAL' && current.status === 'not_started') {
      await setRecord('users', user.uid, {
        trialGrantedAt: now,
        subscription: {
          ...current,
          planId: 'TRIAL',
          status: 'trial',
          startedAt: now,
          trialGrantedAt: now,
          trialEndsAt: now + env.freeTrialHours * HOUR_MS,
        },
      }, true);
    }
    state = await getSubscription(user);
    subscription = state.subscription || {};
  }

  if (subscription.status === 'not_started' && !startTrial) {
    if (!state.plan.allowedModes.includes(mode)) {
      const error = Object.assign(new Error(`O modo ${mode} não está disponível no seu plano atual.`), { status: 402, code: 'PLAN_UPGRADE_REQUIRED' });
      throw error;
    }
    return state;
  }

  if (!['trial', 'active'].includes(String(subscription.status)) || state.plan.allowedModes.length === 0) {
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

export function getIntegrationsStatus() {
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
    paymentProvider: { provider: 'sicoob', credentialsConfigured: false, webhookConfigured: false, connected: false, ready: false, canConnect: false, mode: 'implementation-pending' },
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
        id: 'sicoob',
        name: 'Sicoob Pix (API Pix Recebimentos)',
        category: 'Pagamentos',
        configured: false,
        mode: 'implementation-pending',
        requiredEnv: [
          'Client ID e credenciais conforme contrato oficial do Sicoob',
          'Certificado digital e chave privada para mTLS',
          'Chave Pix da conta recebedora',
          'URLs e escopos oficiais da API Pix Recebimentos',
          'Webhook com autenticação mTLS e conciliação bancária',
        ],
        note: 'Sicoob é a instituição recebedora escolhida. A integração de API Pix, certificado/mTLS, webhook seguro e homologação ainda estão pendentes; novas cobranças permanecem bloqueadas. O cliente poderá pagar por qualquer banco via Pix.',
      },
    ],
  };
}

export async function getPublicConfig() {
  const saved = await getRecord('appConfig', 'public');
  const savedBrandName = String(saved?.brand?.name || '').trim();
  const savedPrimaryColor = String(saved?.brand?.primaryColor || '').trim();
  const brandName = !savedBrandName || savedBrandName.toLowerCase() === 'max ia' ? 'MAX AI' : savedBrandName;
  const primaryColor = !savedPrimaryColor || /^#06b6d4$/i.test(savedPrimaryColor) ? '#315B91' : savedPrimaryColor;
  return {
    brand: {
      name: brandName, tagline: saved?.brand?.tagline || 'Sua inteligência artificial de criação',
      personality: saved?.brand?.personality || 'Analítica, criativa e em português brasileiro.',
      primaryColor, voiceLang: saved?.brand?.voiceLang || 'pt-BR',
    },
    plans: publicPlans,
    trial: { hours: env.freeTrialHours, videoMaxSeconds: env.freeTrialVideoMaxSeconds },
    paid: { priceBRL: env.paidPriceBrl, durationHours: env.paidPlanDurationHours, videoMaxSeconds: env.paidVideoMaxSeconds },
    videoProviderMode: env.videoProviderMode,
    aiConfigured: Boolean(env.geminiApiKey),
  };
}

export async function createPayment(_uid: string, _email: string, _payerCpf = '') {
  throw Object.assign(
    new Error('A integração Pix do Sicoob ainda não foi implementada e homologada. Nenhuma cobrança pode ser emitida neste momento.'),
    { status: 503, code: 'SICOOB_PIX_NOT_READY' },
  );
}
