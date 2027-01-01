import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../src/config/env.js';
import { HOUR_MS, publicPlans, ensureUserAccount, assertModeAccess, assertPlanUsageAvailable, consumePlanUsage, activatePaidPlan, markPaidSubscriptionForReview, getSubscription, createPayment, getIntegrationsStatus } from '../src/services/subscription.js';
import { createVideoProject } from '../src/services/videoOrchestrator.js';
import { validateSoftwareProjectRequest } from '../src/services/softwareBuilder.js';
import { deleteRecord, getRecord, setRecord } from '../src/store.js';
import { encryptSicoobConfig } from '../src/services/secureConfig.js';

test('um ciclo comercial padrão equivale a 30 dias exatos', () => {
  assert.equal(720 * HOUR_MS, 30 * 24 * HOUR_MS);
  assert.equal(env.paidPlanDurationHours, 720);
});

test('catálogo de assinaturas tem Bronze, Prata, Ouro e Diamante por 30 dias', () => {
  assert.equal(env.paidPriceBrl, 180);
  assert.deepEqual(
    Object.keys(publicPlans).filter((id) => ['BRONZE', 'SILVER', 'GOLD', 'DIAMOND'].includes(id)),
    ['BRONZE', 'SILVER', 'GOLD', 'DIAMOND'],
  );
  assert.equal(publicPlans.BRONZE.priceBRL, 39.90);
  assert.equal(publicPlans.SILVER.priceBRL, 69.90);
  assert.equal(publicPlans.GOLD.priceBRL, 119.90);
  assert.equal(publicPlans.DIAMOND.priceBRL, 180);
  for (const id of ['BRONZE', 'SILVER', 'GOLD', 'DIAMOND'] as const) {
    assert.equal(publicPlans[id].durationHours, 720);
    assert.ok(publicPlans[id].allowedModes.includes('general'));
    assert.ok(publicPlans[id].allowedModes.includes('programming'));
    assert.ok(publicPlans[id].allowedModes.includes('video'));
  }
});

test('oferta de lançamento é grátis, completa e ilimitada por cinco horas', () => {
  assert.equal(publicPlans.TRIAL.priceBRL, 0);
  assert.equal(publicPlans.TRIAL.durationHours, 5);
  assert.equal(publicPlans.TRIAL.interactionLimit, null);
  assert.equal(publicPlans.TRIAL.videoLimit, null);
  assert.equal(publicPlans.TRIAL.maxActiveProjects, null);
  assert.equal(publicPlans.TRIAL.videoMaxSeconds, publicPlans.DIAMOND.videoMaxSeconds);
  assert.deepEqual(publicPlans.TRIAL.allowedModes, publicPlans.DIAMOND.allowedModes);
});

test('oferta de lançamento não inicia ao consultar limites e não consome franquia durante o período', async () => {
  const user = { uid: `test-launch-offer-${Date.now()}`, email: 'lancamento@local.invalid', role: 'client' as const };
  try {
    await ensureUserAccount(user);
    const initial = await assertPlanUsageAvailable(user, 'interactions');
    assert.equal(initial.allowed, true);
    assert.equal(initial.limit, null);
    assert.equal((await getSubscription(user)).subscription.status, 'not_started');

    const started = await assertModeAccess(user, 'general');
    assert.equal(started.subscription.status, 'trial');
    const consumed = await consumePlanUsage(user, 'interactions', 'launch-unlimited-test');
    assert.equal(consumed.consumed, false);
    assert.equal(consumed.limit, null);
    const current = await getSubscription(user);
    assert.equal(current.subscription.usage?.interactions || 0, 0);
    assert.equal(current.subscription.status, 'trial');
  } finally {
    await deleteRecord('users', user.uid);
  }
});

test('Bronze respeita franquia de interações e retry idempotente não consome duas vezes', async () => {
  const user = { uid: `test-bronze-quota-${Date.now()}`, email: 'bronze@local.invalid', role: 'client' as const };
  try {
    await ensureUserAccount(user);
    await setRecord('users', user.uid, {
      subscription: {
        planId: 'BRONZE',
        status: 'active',
        startedAt: Date.now(),
        expiresAt: Date.now() + 720 * HOUR_MS,
        cycle: 1,
        usage: { interactions: 299, videos: 5 },
      },
    }, true);

    const available = await assertPlanUsageAvailable(user, 'interactions');
    assert.equal(available.allowed, true);
    assert.equal(available.used, 299);
    assert.equal(available.limit, 300);

    const first = await consumePlanUsage(user, 'interactions', 'bronze-final-interaction');
    assert.equal(first.consumed, true);
    assert.equal(first.used, 300);

    const retry = await consumePlanUsage(user, 'interactions', 'bronze-final-interaction');
    assert.equal(retry.consumed, false);
    assert.equal(retry.duplicate, true);
    assert.equal(retry.used, 300);

    await assert.rejects(
      () => assertPlanUsageAvailable(user, 'interactions'),
      (error: any) => error.code === 'PLAN_QUOTA_EXCEEDED' && error.limit === 300,
    );
    await assert.rejects(
      () => assertPlanUsageAvailable(user, 'videos'),
      (error: any) => error.code === 'PLAN_QUOTA_EXCEEDED' && error.limit === 5,
    );
  } finally {
    await deleteRecord('integrations', 'usage_bronze-final-interaction');
    await deleteRecord('users', user.uid);
  }
});

test('login e leituras de status não iniciam o teste; vídeo cloud sem créditos permanece bloqueado', async () => {
  const user = { uid: `test-client-${Date.now()}`, email: 'teste@local.invalid', role: 'client' as const };
  try {
    const account = await ensureUserAccount(user);
    assert.equal(account.subscription.planId, 'TRIAL');
    assert.equal(account.subscription.status, 'not_started');
    assert.equal(account.subscription.startedAt, null);
    assert.equal(account.trialGrantedAt, null);

    for (let i = 0; i < 5; i++) {
      const status = await getSubscription(user);
      assert.equal(status.subscription.status, 'not_started');
      assert.equal(status.subscription.trialEndsAt, null);
    }

    await assert.rejects(
      () => createVideoProject(user, { title: 'Teste', prompt: 'Cena local', targetDurationSeconds: 2 }),
      (error: any) => error.status === 503 && error.code === 'CLOUD_VIDEO_BILLING_REQUIRED',
    );
    const afterBlockedCloudVideo = await getSubscription(user);
    assert.equal(afterBlockedCloudVideo.subscription.status, 'not_started');
    assert.equal(afterBlockedCloudVideo.subscription.trialGrantedAt, null);
  } finally {
    await deleteRecord('users', user.uid);
  }
});

test('checar elegibilidade de vídeo não inicia o teste; primeira tarefa concluída inicia cinco horas', async () => {
  const user = { uid: `test-video-first-success-${Date.now()}`, email: 'wan-local@local.invalid', role: 'client' as const };
  try {
    await ensureUserAccount(user);
    const before = await getSubscription(user);
    assert.equal(before.subscription.status, 'not_started');

    // Eligibility check does not start the trial; a failed or blocked cloud provider must not consume time.
    await assertModeAccess(user, 'video', false);
    const afterAuthorization = await getSubscription(user);
    assert.equal(afterAuthorization.subscription.status, 'not_started');
    assert.equal(afterAuthorization.subscription.trialGrantedAt, null);

    // The application calls the consuming access check only after a real provider task succeeds.
    const afterSuccessfulGeneration = await assertModeAccess(user, 'video');
    assert.equal(afterSuccessfulGeneration.subscription.status, 'trial');
    assert.ok(afterSuccessfulGeneration.subscription.startedAt > 0);
    assert.equal(afterSuccessfulGeneration.subscription.trialEndsAt, afterSuccessfulGeneration.subscription.startedAt + 5 * HOUR_MS);

    const originalStart = afterSuccessfulGeneration.subscription.startedAt;
    const laterRead = await getSubscription(user);
    assert.equal(laterRead.subscription.startedAt, originalStart);
    assert.equal(laterRead.subscription.trialEndsAt, originalStart + 5 * HOUR_MS);
  } finally {
    await deleteRecord('users', user.uid);
  }
});

test('a oferta de lançamento inclui todos os modos e verificações sem iniciar o relógio', async () => {
  const user = { uid: `test-invalid-first-use-${Date.now()}`, email: 'invalid@local.invalid', role: 'client' as const };
  try {
    await ensureUserAccount(user);
    const creativeEligibility = await assertModeAccess(user, 'creative', false);
    assert.equal(creativeEligibility.subscription.status, 'not_started');
    assert.throws(
      () => validateSoftwareProjectRequest({ title: '', projectType: 'app', objective: 'Descrição válida de pelo menos vinte caracteres.' }),
      (error: any) => error.code === 'INVALID_SOFTWARE_INPUT',
    );
    const afterInvalidRequests = await getSubscription(user);
    assert.equal(afterInvalidRequests.subscription.status, 'not_started');
    assert.equal(afterInvalidRequests.subscription.startedAt, null);
    assert.equal(afterInvalidRequests.account.trialGrantedAt, null);
  } finally {
    await deleteRecord('users', user.uid);
  }
});

test('perfil criado pela autenticação mantém o teste disponível até a primeira tarefa', async () => {
  const uid = `test-profile-backfill-${Date.now()}`;
  const user = { uid, email: 'perfil@local.invalid', role: 'client' as const };
  const createdAt = Date.now() - 60_000;

  try {
    // Simulates the basic profile created by requireAuth before billing is initialized.
    await setRecord('users', uid, {
      uid,
      email: user.email,
      role: 'client',
      disabled: false,
      createdAt,
    }, false);

    const account = await ensureUserAccount(user);
    assert.equal(account.subscription.planId, 'TRIAL');
    assert.equal(account.subscription.status, 'not_started');
    assert.equal(account.subscription.trialEndsAt, null);
    assert.equal(account.createdAt, createdAt);

    const readOnly = await getSubscription(user);
    assert.equal(readOnly.subscription.status, 'not_started');
    assert.equal(readOnly.subscription.trialEndsAt, null);

    const access = await assertModeAccess(user, 'general');
    assert.equal(access.plan.id, 'TRIAL');
    assert.equal(access.subscription.status, 'trial');
    assert.ok(access.subscription.trialEndsAt > Date.now());
    assert.ok(access.subscription.trialEndsAt <= Date.now() + 5 * HOUR_MS + 1000);
  } finally {
    await deleteRecord('users', uid);
  }
});

test('o teste grátis permite experimentar o construtor de software', async () => {
  const user = { uid: `test-software-${Date.now()}`, email: 'software@local.invalid', role: 'client' as const };
  await ensureUserAccount(user);
  const state = await assertModeAccess(user, 'programming');
  assert.equal(state.plan.id, 'TRIAL');
  assert.ok(state.plan.allowedModes.includes('programming'));
});

test('limite de geração de vídeo na nuvem é um clipe de até dois segundos', () => {
  assert.equal(publicPlans.TRIAL.videoMaxSeconds, env.maxAiVideoEnabled ? 2 : 0);
  assert.equal(publicPlans.DIAMOND.videoMaxSeconds, env.maxAiVideoEnabled ? 2 : 0);
});

test('gerador externo gratuito IMA fica disponível sem habilitar o motor nativo pago', () => {
  const integrations = getIntegrationsStatus(false);
  const video = integrations.items.find((item) => item.id === 'cloud-video');
  assert.ok(video);
  assert.equal(video.configured, true);
  assert.equal(video.mode, 'ima-oauth-zero-credit-only');
  assert.deepEqual(video.requiredEnv, []);
  assert.equal(publicPlans.TRIAL.videoMaxSeconds, 0);
  assert.equal(env.maxAiVideoEnabled, false);
});

test('assinatura paga não libera vídeo cloud enquanto o proprietário não provisionar créditos', async () => {
  const user = { uid: `test-paid-local-video-${Date.now()}`, email: 'pago@local.invalid', role: 'client' as const };
  try {
    await ensureUserAccount(user);
    await setRecord('users', user.uid, {
      subscription: {
        planId: 'VIDEO_PRO',
        status: 'active',
        startedAt: Date.now(),
        expiresAt: Date.now() + 30 * 24 * HOUR_MS,
      },
    }, true);
    const state = await assertModeAccess(user, 'video', false);
    assert.equal(state.subscription.status, 'active');
    assert.ok(state.plan.allowedModes.includes('video'));
    await assert.rejects(
      () => createVideoProject(user, { title: 'Vídeo', prompt: 'Cena local curta', targetDurationSeconds: 2 }),
      (error: any) => error.status === 503 && error.code === 'CLOUD_VIDEO_BILLING_REQUIRED',
    );
    assert.equal((await getSubscription(user)).subscription.status, 'active');
  } finally {
    await deleteRecord('users', user.uid);
  }
});

test('assinatura paga expirada não concede um segundo teste grátis', async () => {
  const user = { uid: `test-paid-expired-${Date.now()}`, email: 'renova@local.invalid', role: 'client' as const };
  const account = await ensureUserAccount(user);
  const originalTrialGrant = account.trialGrantedAt;
  await setRecord('users', user.uid, {
    subscription: {
      planId: 'VIDEO_PRO',
      status: 'active',
      startedAt: Date.now() - 30 * 24 * HOUR_MS,
      expiresAt: Date.now() - 1,
      lastPaymentId: 'expired-paid-cycle',
      processedPaymentIds: ['expired-paid-cycle'],
      cycle: 0,
    },
  }, true);

  const state = await getSubscription(user);
  assert.equal(state.subscription.planId, 'FREE_EXPIRED');
  assert.equal(state.subscription.status, 'expired');
  assert.equal(state.subscription.cycle, 1);
  assert.equal(state.account.trialGrantedAt, originalTrialGrant);
  await assert.rejects(
    () => assertModeAccess(user, 'general'),
    (error: any) => error.code === 'SUBSCRIPTION_REQUIRED',
  );

  // Repeated reads/login backfill cannot create a new free period.
  const accountAfterRead = await ensureUserAccount(user);
  assert.equal(accountAfterRead.subscription.planId, 'FREE_EXPIRED');
  assert.equal(accountAfterRead.trialGrantedAt, originalTrialGrant);
});

test('depois que o teste começou, apagar o campo de assinatura não concede outras cinco horas', async () => {
  const user = { uid: `test-trial-backfill-once-${Date.now()}`, email: 'trial-once@local.invalid', role: 'client' as const };
  await ensureUserAccount(user);
  const started = await assertModeAccess(user, 'general');
  const originalTrialGrant = started.subscription.trialGrantedAt;
  assert.ok(originalTrialGrant > 0);

  await setRecord('users', user.uid, { subscription: null }, true);
  const restored = await ensureUserAccount(user);
  assert.equal(restored.subscription.planId, 'FREE_EXPIRED');
  assert.equal(restored.subscription.status, 'expired');
  assert.equal(restored.trialGrantedAt, originalTrialGrant);
  await deleteRecord('users', user.uid);
});

test('quando o teste grátis acaba, o acesso aos modos pagos é bloqueado', async () => {
  const user = { uid: `test-trial-expired-${Date.now()}`, email: 'expirado@local.invalid', role: 'client' as const };
  await ensureUserAccount(user);
  await setRecord('users', user.uid, { subscription: { planId: 'TRIAL', status: 'trial', startedAt: Date.now() - 6 * HOUR_MS, trialEndsAt: Date.now() - 1 } }, true);
  await assert.rejects(() => assertModeAccess(user, 'general'), (error: any) => error.code === 'SUBSCRIPTION_REQUIRED');
});

test('ativação por webhook é idempotente e estende o prazo em compras distintas', async () => {
  const user = { uid: `test-payment-renewal-${Date.now()}`, email: 'pagamento@local.invalid', role: 'client' as const };
  const paymentOneId = `payment-one-${user.uid}`;
  const paymentTwoId = `payment-two-${user.uid}`;
  await ensureUserAccount(user);
  const initialExpiry = Date.now() + 5 * 24 * HOUR_MS;
  await setRecord('users', user.uid, {
    subscription: {
      planId: 'VIDEO_PRO',
      status: 'active',
      startedAt: Date.now() - HOUR_MS,
      expiresAt: initialExpiry,
      lastPaymentId: 'previous-payment',
      cycle: 0,
    },
  }, true);

  const firstAttempts = await Promise.all(
    Array.from({ length: 8 }, () => activatePaidPlan(user.uid, paymentOneId)),
  );
  assert.equal(firstAttempts.filter(Boolean).length, 1);
  const first = await getRecord('users', user.uid);
  const firstExpiry = first?.subscription.expiresAt;
  assert.equal(firstExpiry, initialExpiry + 720 * HOUR_MS);

  const secondAttempts = await Promise.all(
    Array.from({ length: 6 }, () => activatePaidPlan(user.uid, paymentTwoId)),
  );
  assert.equal(secondAttempts.filter(Boolean).length, 1);
  const renewed = await getRecord('users', user.uid);
  const renewedExpiry = renewed?.subscription.expiresAt;
  assert.equal(renewedExpiry, Number(firstExpiry) + 720 * HOUR_MS);
  assert.equal(renewed?.subscription.lastPaymentId, paymentTwoId);

  // Um evento atrasado do primeiro pagamento não pode adicionar outro ciclo.
  assert.equal(await activatePaidPlan(user.uid, paymentOneId), false);
  const replayed = await getRecord('users', user.uid);
  assert.equal(replayed?.subscription.expiresAt, renewedExpiry);
  assert.deepEqual(replayed?.subscription.processedPaymentIds, [paymentOneId, paymentTwoId]);
  await deleteRecord('integrations', `payment_activation_${paymentOneId}`);
  await deleteRecord('integrations', `payment_activation_${paymentTwoId}`);
  await deleteRecord('users', user.uid);
});

test('reembolso/chargeback do pagamento atual suspende o plano até revisão', async () => {
  const user = { uid: `test-payment-review-${Date.now()}`, email: 'revisao@local.invalid', role: 'client' as const };
  await ensureUserAccount(user);
  await setRecord('users', user.uid, {
    subscription: {
      planId: 'VIDEO_PRO',
      status: 'active',
      startedAt: Date.now() - HOUR_MS,
      expiresAt: Date.now() + 20 * 24 * HOUR_MS,
      lastPaymentId: 'refunded-payment',
      processedPaymentIds: ['refunded-payment'],
    },
  }, true);

  assert.equal(await markPaidSubscriptionForReview(user.uid, 'refunded-payment'), true);
  const state = await getSubscription(user);
  assert.equal(state.subscription.planId, 'FREE_EXPIRED');
  assert.equal(state.subscription.status, 'expired');
  await assert.rejects(
    () => assertModeAccess(user, 'general'),
    (error: any) => error.code === 'SUBSCRIPTION_REQUIRED',
  );
});

test('reembolso de pagamento antigo não suspende uma renovação mais recente', async () => {
  const user = { uid: `test-old-payment-review-${Date.now()}`, email: 'renovacao@local.invalid', role: 'client' as const };
  await ensureUserAccount(user);
  await setRecord('users', user.uid, {
    subscription: {
      planId: 'VIDEO_PRO',
      status: 'active',
      startedAt: Date.now() - HOUR_MS,
      expiresAt: Date.now() + 25 * 24 * HOUR_MS,
      lastPaymentId: 'new-payment',
      processedPaymentIds: ['old-payment', 'new-payment'],
    },
  }, true);

  assert.equal(await markPaidSubscriptionForReview(user.uid, 'old-payment'), false);
  const state = await assertModeAccess(user, 'general');
  assert.equal(state.subscription.lastPaymentId, 'new-payment');
  assert.equal(state.subscription.status, 'active');
});

test('transferência bancária Sicoob fica pendente até a conta do titular estar completa', async () => {
  const integrations = getIntegrationsStatus(false);
  assert.equal(integrations.paymentProvider.provider, 'sicoob_bank_transfer');
  assert.equal(integrations.paymentProvider.ready, false);
  assert.equal(integrations.paymentProvider.connected, false);

  const transfer = integrations.items.find((item) => item.id === 'sicoob-bank-transfer');
  assert.ok(transfer);
  assert.equal(transfer.configured, false);
  assert.equal(transfer.mode, 'bank-account-incomplete');

  await assert.rejects(
    () => createPayment('test-sicoob-client', 'cliente@local.invalid'),
    (error: any) => error.status === 503 && error.code === 'SICOOB_BANK_TRANSFER_NOT_CONFIGURED',
  );
});

test('checkout gera instruções de TED usando conta Sicoob sem chave Pix ou celular', async () => {
  const previousKey = env.sicoobConfigEncryptionKey;
  const previousRecord = await getRecord('ownerIntegrations', 'sicoob');
  env.sicoobConfigEncryptionKey = 'ab'.repeat(32);
  let createdPaymentId = '';
  try {
    const encryptedPayload = encryptSicoobConfig({
      institution: 'Sicoob',
      agency: '1234',
      accountNumber: '56789-0',
      accountType: 'corrente',
      accountHolderName: 'Titular de Teste',
      accountHolderDocument: '12345678901',
      pixKey: '',
      pixKeyType: 'aleatoria',
    });
    await setRecord('ownerIntegrations', 'sicoob', { institution: 'Sicoob', encryptedPayload }, false);
    const charge = await createPayment('test-bank-transfer-client', 'cliente@local.invalid', '', 'DIAMOND');
    createdPaymentId = charge.paymentId;
    assert.equal(charge.provider, 'sicoob_bank_transfer');
    assert.equal(charge.status, 'AWAITING_BANK_TRANSFER');
    assert.equal(charge.amount, 180);
    assert.equal(charge.bankDetails.bankCode, '756');
    assert.equal(charge.bankDetails.agency, '1234');
    assert.equal(charge.bankDetails.accountHolderName, 'Titular de Teste');
    assert.equal(charge.bankDetails.accountHolderDocument, '12345678901');
    assert.match(charge.instructions, /Não é necessário usar Pix/);

    const savedPayment = await getRecord('payments', charge.paymentId);
    assert.equal(savedPayment?.provider, 'sicoob_bank_transfer');
    assert.equal(savedPayment?.status, 'AWAITING_BANK_TRANSFER');
    assert.ok(savedPayment?.bankDetailsEncrypted);
    assert.equal(savedPayment?.bankDetails, undefined);
  } finally {
    if (createdPaymentId) await deleteRecord('payments', createdPaymentId);
    await deleteRecord('ownerIntegrations', 'sicoob');
    if (previousRecord) {
      const { id: _id, ...previousData } = previousRecord;
      await setRecord('ownerIntegrations', 'sicoob', previousData, false);
    }
    env.sicoobConfigEncryptionKey = previousKey;
  }
});
