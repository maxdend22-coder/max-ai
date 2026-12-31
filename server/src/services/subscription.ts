import { randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
import { decryptSicoobConfig, encryptSicoobConfig } from './secureConfig.js';
import { firebaseAdminReady } from '../config/firebaseAdmin.js';
import { activatePaidSubscription, consumeStoredPlanUsage, getRecord, listRecords, setRecord, storeMode, supabaseStoreReady } from '../store.js';
import type { AuthUser, FeatureMode, PlanId } from '../types.js';

export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;

const ALL_PAID_MODES: FeatureMode[] = ['general', 'video', 'programming', 'creative', 'master'];

export const publicPlans = {
  TRIAL: {
    id: 'TRIAL', name: 'Oferta de lançamento', tier: 'launch', badge: 'GRÁTIS · 5 HORAS', priceBRL: 0,
    durationHours: env.freeTrialHours, videoMaxSeconds: env.maxAiVideoEnabled ? env.paidVideoMaxSeconds : 0,
    interactionLimit: null as number | null, videoLimit: null as number | null,
    maxActiveProjects: null as number | null,
    allowedModes: ALL_PAID_MODES,
    features: [
      'Chat, voz e programação',
      'Fábrica de sites, SaaS e aplicativos',
      'Sem limite de interações ou projetos durante o teste',
      ...(env.maxAiVideoEnabled ? ['Geração de vídeos online pela infraestrutura da Tavunor AI, sem limite durante o teste'] : []),
      'Sem cartão e sem cobrança',
    ],
  },
  BRONZE: {
    id: 'BRONZE', name: 'Bronze', tier: 'bronze', priceBRL: 39.90,
    durationHours: 720, videoMaxSeconds: env.maxAiVideoEnabled ? 2 : 0,
    interactionLimit: 300, videoLimit: 5, maxActiveProjects: 1,
    allowedModes: ALL_PAID_MODES,
    features: ['Chat com IA e comandos por voz', 'Programação e exportação de projetos', ...(env.maxAiVideoEnabled ? ['Até 5 vídeos curtos por ciclo'] : [])],
  },
  SILVER: {
    id: 'SILVER', name: 'Prata', tier: 'silver', priceBRL: 69.90,
    durationHours: 720, videoMaxSeconds: 2,
    interactionLimit: 800, videoLimit: 15, maxActiveProjects: 3,
    allowedModes: ALL_PAID_MODES,
    features: ['Tudo do Bronze', 'Até 3 projetos ativos', ...(env.maxAiVideoEnabled ? ['Até 15 vídeos curtos por ciclo'] : [])],
  },
  GOLD: {
    id: 'GOLD', name: 'Ouro', tier: 'gold', priceBRL: 119.90,
    durationHours: 720, videoMaxSeconds: 2,
    interactionLimit: 1800, videoLimit: 35, maxActiveProjects: 10,
    allowedModes: ALL_PAID_MODES,
    features: ['Tudo do Prata', 'Até 10 projetos ativos', ...(env.maxAiVideoEnabled ? ['Até 35 vídeos curtos por ciclo'] : [])],
  },
  DIAMOND: {
    id: 'DIAMOND', name: 'Diamante', tier: 'diamond', priceBRL: 180,
    durationHours: env.paidPlanDurationHours, videoMaxSeconds: env.maxAiVideoEnabled ? env.paidVideoMaxSeconds : 0,
    interactionLimit: 3500, videoLimit: 60, maxActiveProjects: null as number | null,
    allowedModes: ALL_PAID_MODES,
    features: ['Chat, voz e programação na nuvem', 'Até 3.500 interações por ciclo', ...(env.maxAiVideoEnabled ? ['Até 60 vídeos curtos por ciclo'] : []), 'Projetos ativos sem limite comercial fixo, sujeito a uso justo'],
  },
  FREE_EXPIRED: {
    id: 'FREE_EXPIRED', name: 'Plano expirado', tier: 'expired', priceBRL: 0,
    durationHours: 0, videoMaxSeconds: 0, interactionLimit: 0,
    videoLimit: 0, maxActiveProjects: 0, allowedModes: [] as FeatureMode[], features: [],
  },
};

const PAID_PLAN_IDS = ['BRONZE', 'SILVER', 'GOLD', 'DIAMOND'] as const;
export type PaidPlanId = typeof PAID_PLAN_IDS[number];

export function normalizePlanId(planId: unknown): keyof typeof publicPlans {
  if (planId === 'VIDEO_PRO') return 'DIAMOND';
  if (typeof planId === 'string' && Object.prototype.hasOwnProperty.call(publicPlans, planId)) {
    return planId as keyof typeof publicPlans;
  }
  return 'FREE_EXPIRED';
}

export function isPaidPlanId(planId: unknown): planId is PaidPlanId | 'VIDEO_PRO' {
  return planId === 'BRONZE' || planId === 'SILVER' || planId === 'GOLD' || planId === 'DIAMOND' || planId === 'VIDEO_PRO';
}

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
  const canonicalPlanId = normalizePlanId(subscription.planId);

  // Preserve existing Diamond subscribers created under the legacy VIDEO_PRO ID.
  if (subscription.planId === 'VIDEO_PRO') {
    subscription = { ...subscription, planId: 'DIAMOND', usage: subscription.usage || { interactions: 0, videos: 0 } };
    await setRecord('users', user.uid, { subscription }, true);
  }

  if (isPaidPlanId(canonicalPlanId) && subscription.expiresAt && now >= subscription.expiresAt) {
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

  const plan = publicPlans[normalizePlanId(subscription.planId)];
  const usage = {
    interactions: Math.max(0, Number(subscription.usage?.interactions || 0)),
    videos: Math.max(0, Number(subscription.usage?.videos || 0)),
  };
  return { account, subscription: { ...subscription, usage }, plan };
}

export async function assertModeAccess(user: AuthUser, mode: FeatureMode, startTrial = true) {
  if (user.role === 'owner') {
    return { plan: publicPlans.DIAMOND, subscription: { planId: 'DIAMOND', status: 'owner', usage: { interactions: 0, videos: 0 } } };
  }

  let state = await getSubscription(user);
  let subscription = state.subscription || {};

  if (!state.plan.allowedModes.includes(mode) && subscription.status !== 'expired') {
    const error = Object.assign(new Error(`O modo ${mode} não está disponível no seu plano atual.`), { status: 402, code: 'PLAN_UPGRADE_REQUIRED' });
    throw error;
  }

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

  if (subscription.status === 'not_started' && !startTrial) return state;
  if (!['trial', 'active', 'owner'].includes(String(subscription.status)) || state.plan.allowedModes.length === 0) {
    const error = Object.assign(new Error('Seu período de teste/assinatura terminou. Escolha um plano para continuar.'), { status: 402, code: 'SUBSCRIPTION_REQUIRED' });
    throw error;
  }
  return state;
}

export async function assertPlanUsageAvailable(user: AuthUser, metric: 'interactions' | 'videos') {
  const state = await getSubscription(user);
  if (user.role === 'owner' || state.subscription.status === 'owner') {
    return { allowed: true, used: 0, limit: null as number | null, plan: state.plan };
  }
  if (state.subscription.planId === 'TRIAL' && state.subscription.status === 'not_started') {
    return { allowed: true, used: 0, limit: null as number | null, plan: state.plan };
  }
  if (!['trial', 'active', 'owner'].includes(String(state.subscription.status))) {
    throw Object.assign(new Error('Seu período de teste/assinatura terminou. Escolha um plano para continuar.'), { status: 402, code: 'SUBSCRIPTION_REQUIRED' });
  }
  const limit = metric === 'interactions' ? state.plan.interactionLimit : state.plan.videoLimit;
  const used = Math.max(0, Number(state.subscription.usage?.[metric] || 0));
  if (limit !== null && used >= limit) {
    throw Object.assign(new Error(`Você atingiu o limite de ${metric === 'videos' ? 'vídeos' : 'interações'} do plano ${state.plan.name}. Escolha um plano com mais recursos para continuar.`), {
      status: 402, code: 'PLAN_QUOTA_EXCEEDED', metric, used, limit, planId: state.subscription.planId,
    });
  }
  return { allowed: true, used, limit, plan: state.plan };
}

export async function consumePlanUsage(user: AuthUser, metric: 'interactions' | 'videos', idempotencyKey: string) {
  const state = await getSubscription(user);
  if (user.role === 'owner' || state.subscription.status === 'owner') {
    return { allowed: true, used: 0, limit: null as number | null, plan: state.plan, consumed: false };
  }
  if (!['trial', 'active'].includes(String(state.subscription.status))) {
    throw Object.assign(new Error('Seu período de teste/assinatura terminou. Escolha um plano para continuar.'), { status: 402, code: 'SUBSCRIPTION_REQUIRED' });
  }
  const limit = metric === 'interactions' ? state.plan.interactionLimit : state.plan.videoLimit;
  if (limit === null) {
    return { allowed: true, used: 0, limit: null as number | null, plan: state.plan, consumed: false };
  }
  // Let the atomic storage/RPC check the idempotency ledger before enforcing the quota.
  // A retry of an already-counted task must not consume another slot or fail at the limit.
  const result = await consumeStoredPlanUsage(user.uid, metric, limit, idempotencyKey);
  if (!result.allowed) {
    throw Object.assign(new Error(`Você atingiu o limite de ${metric === 'videos' ? 'vídeos' : 'interações'} do plano ${state.plan.name}. Escolha um plano com mais recursos para continuar.`), {
      status: 402, code: 'PLAN_QUOTA_EXCEEDED', metric, used: result.used, limit: result.limit,
    });
  }
  return { ...result, plan: state.plan, consumed: !result.duplicate };
}

export async function activatePaidPlan(uid: string, paymentId: string, planId: PaidPlanId = 'DIAMOND') {
  return activatePaidSubscription(uid, paymentId, env.paidPlanDurationHours, planId);
}
export async function markPaidSubscriptionForReview(uid: string, paymentId: string) {
  const user = await getRecord('users', uid);
  const current = user?.subscription || {};
  if (!isPaidPlanId(current.planId) || current.lastPaymentId !== paymentId) return false;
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

  if (updates.role === 'owner' && !env.ownerEmails.includes(String(existing.email || '').trim().toLowerCase())) {
    throw Object.assign(new Error('Somente e-mails autorizados em OWNER_EMAILS podem ter papel de proprietário.'), { status: 403, code: 'OWNER_ROLE_ALLOWLIST_ONLY' });
  }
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
    if (isPaidPlanId(updates.planId)) {
      const planId = normalizePlanId(updates.planId) as PaidPlanId;
      const hours = Number.isFinite(updates.durationHours) && Number(updates.durationHours) > 0
        ? Math.min(Number(updates.durationHours), 8760)
        : publicPlans[planId].durationHours;
      patch.subscription = {
        planId,
        status: 'active',
        startedAt: now,
        expiresAt: now + hours * HOUR_MS,
        lastPaymentId: oldSub.lastPaymentId || 'OWNER_MANUAL',
        cycle: Number(oldSub.cycle || 0) + 1,
        usage: { interactions: 0, videos: 0 },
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
        usage: { interactions: 0, videos: 0 },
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

export type SicoobBankTransferDetails = {
  bankName: 'Sicoob';
  bankCode: '756';
  agency: string;
  accountNumber: string;
  accountType: 'corrente';
  accountHolderName: string;
  accountHolderDocument: string;
};

/** Lê somente o cadastro criptografado do proprietário. Transferência não exige chave Pix nem celular. */
export async function getSicoobBankTransferDetails(): Promise<SicoobBankTransferDetails | null> {
  const stored = await getRecord('ownerIntegrations', 'sicoob');
  if (!stored?.encryptedPayload) return null;
  const config = decryptSicoobConfig(stored.encryptedPayload);
  const agency = String(config.agency || '').trim();
  const accountNumber = String(config.accountNumber || '').trim();
  const accountHolderName = String(config.accountHolderName || '').trim();
  const accountHolderDocument = String(config.accountHolderDocument || '').replace(/\D/g, '');
  if (!agency || !accountNumber || !accountHolderName || ![11, 14].includes(accountHolderDocument.length)) return null;
  return {
    bankName: 'Sicoob',
    bankCode: '756',
    agency,
    accountNumber,
    accountType: 'corrente',
    accountHolderName,
    accountHolderDocument,
  };
}

export async function isSicoobBankTransferReady(): Promise<boolean> {
  return Boolean(await getSicoobBankTransferDetails());
}

export function getIntegrationsStatus(sicoobBankTransferReady = false) {
  return {
    environment: {
      nodeEnv: env.nodeEnv,
      serveStatic: env.serveStatic,
      demoAuthEnabled: env.devAuthEnabled,
      demoMockAi: env.devMockAi,
      storageMode: storeMode(),
      authProvider: env.authProvider,
      persistentStorageConfigured: !storeMode().startsWith('arquivo local'),
    },
    paymentProvider: {
      provider: 'sicoob_bank_transfer',
      credentialsConfigured: sicoobBankTransferReady,
      webhookConfigured: false,
      connected: false,
      ready: sicoobBankTransferReady,
      canConnect: sicoobBankTransferReady,
      mode: sicoobBankTransferReady ? 'manual-bank-transfer' : 'bank-account-incomplete',
    },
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
        configured: supabaseStoreReady(),
        mode: supabaseStoreReady() ? 'postgresql-brasil' : 'missing',
        requiredEnv: ['SUPABASE_URL', 'SUPABASE_SECRET_KEY (ou SUPABASE_SERVICE_ROLE_KEY legado)'],
        note: supabaseStoreReady()
          ? 'Banco PostgreSQL no Brasil conectado por canal privado autenticado do backend; nenhuma credencial administrativa é enviada ao Cliente.'
          : 'Banco criado no Brasil. Falta configurar o canal privado de armazenamento do backend para ativar a persistência.',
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
        id: 'cloud-ai',
        name: 'Tavunor AI Cloud Inference',
        category: 'Inteligência Artificial',
        configured: Boolean(env.maxAiInferenceUrl && env.maxAiInferenceToken),
        mode: env.maxAiInferenceUrl && env.maxAiInferenceToken ? 'server-side-cloud' : 'missing',
        requiredEnv: ['MAX_AI_INFERENCE_URL (backend)', 'MAX_AI_INFERENCE_TOKEN (secret do backend)'],
        note: env.maxAiInferenceUrl && env.maxAiInferenceToken
          ? 'Chat geral e programação são processados por modelos hospedados na nuvem. Nenhum cliente precisa instalar modelos, conectar chaves ou executar agente local.'
          : 'Configure o endpoint e o segredo privado de inferência no backend. Nunca disponibilize essas variáveis no aplicativo Cliente.',
      },
      {
        id: 'cloud-video',
        name: 'Geração de vídeo na nuvem',
        category: 'Geração de vídeo',
        configured: env.maxAiVideoEnabled,
        mode: env.maxAiVideoEnabled ? 'cloud-provider-enabled' : 'awaiting-owner-billing',
        requiredEnv: ['Créditos Cloudflare AI Gateway e forma de pagamento do proprietário', 'MAX_AI_VIDEO_ENABLED=true (backend após ativação)'],
        note: env.maxAiVideoEnabled
          ? 'Geração em nuvem habilitada no backend, sem download de modelos ou chaves por cliente.'
          : 'Integração de vídeo permanece independente e bloqueada até o proprietário provisionar créditos. Isso não bloqueia planos, transferências bancárias nem assinaturas.',
      },
      {
        id: 'sicoob-bank-transfer',
        name: 'Sicoob • transferência bancária (TED)',
        category: 'Pagamentos',
        configured: sicoobBankTransferReady,
        mode: sicoobBankTransferReady ? 'manual-bank-transfer' : 'bank-account-incomplete',
        requiredEnv: ['Agência e conta corrente', 'Nome e CPF/CNPJ do titular'],
        note: sicoobBankTransferReady
          ? 'Recebimento por transferência bancária para a conta Sicoob. Não exige chave Pix, celular, API ou certificado. Cada renovação é paga pelo cliente e só é ativada depois que o proprietário confirma o crédito no extrato.'
          : 'Complete no Painel do Proprietário agência, conta, nome e CPF/CNPJ do titular. Chave Pix e celular não são necessários para este método.',
      },
    ],
  };
}

export async function getPublicConfig() {
  const saved = await getRecord('appConfig', 'public');
  const savedBrandName = String(saved?.brand?.name || '').trim();
  const savedPrimaryColor = String(saved?.brand?.primaryColor || '').trim();
  const brandName = !savedBrandName || ['max ia', 'max ai'].includes(savedBrandName.toLowerCase()) ? 'Tavunor AI' : savedBrandName;
  const primaryColor = !savedPrimaryColor || /^#06b6d4$/i.test(savedPrimaryColor) ? '#315B91' : savedPrimaryColor;
  return {
    brand: {
      name: brandName, tagline: saved?.brand?.tagline || 'Sua inteligência artificial de criação',
      personality: saved?.brand?.personality || 'Analítica, criativa e em português brasileiro.',
      primaryColor, voiceLang: saved?.brand?.voiceLang || 'pt-BR',
    },
    plans: publicPlans,
    trial: { hours: env.freeTrialHours, videoMaxSeconds: env.maxAiVideoEnabled ? env.freeTrialVideoMaxSeconds : 0 },
    paid: { priceBRL: env.paidPriceBrl, durationHours: env.paidPlanDurationHours, videoMaxSeconds: env.maxAiVideoEnabled ? env.paidVideoMaxSeconds : 0 },
    launchOffer: { enabled: true, hours: env.freeTrialHours, requiresPaymentMethod: false, limits: { interactions: null, videos: null, projects: null } },
    videoMode: env.maxAiVideoEnabled ? 'cloud-ltx-2-3-fast' : 'cloud-provider-awaiting-owner-billing',
    aiMode: env.maxAiInferenceUrl && env.maxAiInferenceToken ? 'cloud-server' : 'cloud-not-configured',
    capabilities: {
      chat: Boolean(env.maxAiInferenceUrl && env.maxAiInferenceToken),
      programming: Boolean(env.maxAiInferenceUrl && env.maxAiInferenceToken),
      video: env.maxAiVideoEnabled,
    },
  };
}

export async function createPayment(uid: string, email: string, _payerCpf = '', planId: PaidPlanId | 'VIDEO_PRO' = 'DIAMOND') {
  const bankDetails = await getSicoobBankTransferDetails();
  if (!bankDetails) {
    throw Object.assign(
      new Error('O recebimento por transferência ainda não está liberado. O proprietário precisa salvar agência, conta, nome e CPF/CNPJ do titular no Painel Privado.'),
      { status: 503, code: 'SICOOB_BANK_TRANSFER_NOT_CONFIGURED' },
    );
  }

  const normalizedPlanId = planId === 'VIDEO_PRO' ? 'DIAMOND' : planId;
  if (!isPaidPlanId(normalizedPlanId)) {
    throw Object.assign(new Error('Plano inválido para cobrança.'), { status: 400, code: 'INVALID_PLAN' });
  }
  const plan = publicPlans[normalizedPlanId];
  const paymentId = randomUUID();
  const createdAt = Date.now();
  const amount = Number(plan.priceBRL);
  const reference = paymentId.slice(0, 8).toUpperCase();
  const instructions = `Faça uma transferência bancária/TED de R$ ${amount.toFixed(2).replace('.', ',')} para a conta Sicoob informada. Não é necessário usar Pix. No campo de descrição, informe a referência ${reference}. A assinatura de 30 dias será liberada somente depois que o proprietário confirmar o crédito no extrato bancário.`;

  await setRecord('payments', paymentId, {
    paymentId,
    uid,
    email,
    planId: normalizedPlanId,
    planName: plan.name,
    amount,
    provider: 'sicoob_bank_transfer',
    status: 'AWAITING_BANK_TRANSFER',
    createdAt,
    reference,
    instructions,
    bankDetailsEncrypted: encryptSicoobConfig(bankDetails),
    confirmationMethod: 'owner-bank-statement',
  }, false);

  return {
    paymentId,
    planId: normalizedPlanId,
    planName: plan.name,
    amount,
    provider: 'sicoob_bank_transfer',
    status: 'AWAITING_BANK_TRANSFER',
    reference,
    createdAt,
    instructions,
    bankDetails,
  };
}
