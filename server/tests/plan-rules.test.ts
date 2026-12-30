import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../src/config/env.js';
import { HOUR_MS, publicPlans, ensureUserAccount, assertModeAccess, activatePaidPlan, markPaidSubscriptionForReview, getSubscription, createPayment, getIntegrationsStatus } from '../src/services/subscription.js';
import { createVideoProject } from '../src/services/videoOrchestrator.js';
import { validateSoftwareProjectRequest } from '../src/services/softwareBuilder.js';
import { deleteRecord, getRecord, setRecord } from '../src/store.js';

test('um ciclo comercial padrão equivale a 30 dias exatos', () => {
  assert.equal(720 * HOUR_MS, 30 * 24 * HOUR_MS);
  assert.equal(env.paidPlanDurationHours, 720);
});

test('existe um único plano pago combinado por R$ 180 a cada 30 dias', () => {
  assert.equal(env.paidPriceBrl, 180);
  assert.equal(publicPlans.VIDEO_PRO.name, 'MAX AI Completo');
  assert.equal(publicPlans.VIDEO_PRO.priceBRL, 180);
  assert.ok(publicPlans.VIDEO_PRO.allowedModes.includes('programming'));
  assert.ok(publicPlans.VIDEO_PRO.allowedModes.includes('video'));
  assert.deepEqual(Object.keys(publicPlans).filter((id) => !['TRIAL', 'FREE_EXPIRED'].includes(id)), ['VIDEO_PRO']);
});

test('teste grátis e duração de vídeo seguem a regra configurada', () => {
  assert.equal(publicPlans.TRIAL.durationHours, 5);
  assert.equal(publicPlans.TRIAL.videoMaxSeconds, 3600);
  assert.equal(publicPlans.VIDEO_PRO.videoMaxSeconds, 86400);
});

test('login/status não iniciam o teste; vídeo indisponível também não consome as cinco horas', async () => {
  const user = { uid: `test-client-${Date.now()}`, email: 'teste@local.invalid', role: 'client' as const };
  const oldMode = env.videoProviderMode;
  env.videoProviderMode = 'disabled';
  try {
    const account = await ensureUserAccount(user);
    assert.equal(account.subscription.planId, 'TRIAL');
    assert.equal(account.subscription.status, 'not_started');
    assert.equal(account.subscription.startedAt, null);
    assert.equal(account.trialGrantedAt, null);

    // Simulate repeated billing/status reads while the user only remains logged in.
    for (let i = 0; i < 5; i++) {
      const status = await getSubscription(user);
      assert.equal(status.subscription.status, 'not_started');
      assert.equal(status.subscription.trialEndsAt, null);
    }

    await assert.rejects(
      () => createVideoProject(user, { title: 'Teste', prompt: 'Cena de teste', targetDurationSeconds: 10 }),
      (error: any) => error.status === 503 && error.code === 'VIDEO_PROVIDER_NOT_CONFIGURED',
    );
    const afterUnavailableTask = await getSubscription(user);
    assert.equal(afterUnavailableTask.subscription.status, 'not_started');
    assert.equal(afterUnavailableTask.subscription.trialGrantedAt, null);
  } finally {
    env.videoProviderMode = oldMode;
    await deleteRecord('users', user.uid);
  }
});

test('a primeira tarefa válida inicia cinco horas e leituras posteriores nunca reiniciam o relógio', async () => {
  const user = { uid: `test-first-use-${Date.now()}`, email: 'primeiro-uso@local.invalid', role: 'client' as const };
  const old = { mode: env.videoProviderMode, url: env.videoProviderUrl, key: env.videoProviderApiKey };
  env.videoProviderMode = 'http';
  env.videoProviderUrl = 'https://video-provider.test';
  env.videoProviderApiKey = 'unit-test-only';
  let projectId = '';
  try {
    await ensureUserAccount(user);
    const beforeUse = await getSubscription(user);
    assert.equal(beforeUse.subscription.status, 'not_started');

    const project = await createVideoProject(user, { title: 'Primeira tarefa', prompt: 'Cena de teste válida', targetDurationSeconds: 10 });
    projectId = project.projectId;
    const afterUse = await getSubscription(user);
    assert.equal(afterUse.subscription.status, 'trial');
    assert.ok(afterUse.subscription.startedAt > 0);
    assert.equal(afterUse.subscription.trialGrantedAt, afterUse.subscription.startedAt);
    assert.equal(afterUse.subscription.trialEndsAt, afterUse.subscription.startedAt + 5 * HOUR_MS);

    const originalStart = afterUse.subscription.startedAt;
    await setRecord('users', user.uid, { subscription: { startedAt: originalStart - 60_000, trialEndsAt: originalStart - 60_000 + 5 * HOUR_MS } }, true);
    const laterRead = await getSubscription(user);
    assert.equal(laterRead.subscription.startedAt, originalStart - 60_000);
    assert.equal(laterRead.subscription.trialEndsAt, originalStart - 60_000 + 5 * HOUR_MS);
  } finally {
    env.videoProviderMode = old.mode;
    env.videoProviderUrl = old.url;
    env.videoProviderApiKey = old.key;
    if (projectId) await deleteRecord('videoProjects', projectId);
    await deleteRecord('users', user.uid);
  }
});

test('perguntas inválidas e recursos fora do plano não iniciam o relógio', async () => {
  const user = { uid: `test-invalid-first-use-${Date.now()}`, email: 'invalid@local.invalid', role: 'client' as const };
  try {
    await ensureUserAccount(user);
    await assert.rejects(
      () => assertModeAccess(user, 'creative'),
      (error: any) => error.code === 'PLAN_UPGRADE_REQUIRED',
    );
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

test('teste grátis não aceita projeto maior que uma hora mesmo antes de verificar o provedor', async () => {
  const user = { uid: `test-limit-${Date.now()}`, email: 'limite@local.invalid', role: 'client' as const };
  await ensureUserAccount(user);
  const oldMode = env.videoProviderMode;
  env.videoProviderMode = 'disabled';
  try {
    await assert.rejects(
      () => createVideoProject(user, { title: 'Grande', prompt: 'Vídeo longo', targetDurationSeconds: 3601 }),
      (error: any) => error.status === 402 && error.code === 'VIDEO_DURATION_LIMIT',
    );
  } finally {
    env.videoProviderMode = oldMode;
    await deleteRecord('users', user.uid);
  }
});

test('assinatura paga autoriza duração-alvo de até 24 horas com provedor HTTP simulado', async () => {
  const user = { uid: `test-paid-${Date.now()}`, email: 'pago@local.invalid', role: 'client' as const };
  await ensureUserAccount(user);
  await setRecord('users', user.uid, { subscription: { planId: 'VIDEO_PRO', status: 'active', startedAt: Date.now(), expiresAt: Date.now() + 30 * HOUR_MS * 24 } }, true);
  const state = await assertModeAccess(user, 'video');
  assert.equal(state.plan.videoMaxSeconds, 86400);
  const old = { mode: env.videoProviderMode, url: env.videoProviderUrl, key: env.videoProviderApiKey };
  env.videoProviderMode = 'http';
  env.videoProviderUrl = 'https://video-provider.test';
  env.videoProviderApiKey = 'unit-test-only';
  let projectId = '';
  try {
    const oneDayProject = await createVideoProject(user, { title: 'Projeto 24h', prompt: 'Longa duração', targetDurationSeconds: 86400 });
    projectId = oneDayProject.projectId;
    assert.equal(oneDayProject.targetDurationSeconds, 86400);
    assert.equal(oneDayProject.status, 'queued');
  } finally {
    env.videoProviderMode = old.mode;
    env.videoProviderUrl = old.url;
    env.videoProviderApiKey = old.key;
    if (projectId) await deleteRecord('videoProjects', projectId);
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
    Array.from({ length: 8 }, () => activatePaidPlan(user.uid, 'payment-one')),
  );
  assert.equal(firstAttempts.filter(Boolean).length, 1);
  const first = await getRecord('users', user.uid);
  const firstExpiry = first?.subscription.expiresAt;
  assert.equal(firstExpiry, initialExpiry + 720 * HOUR_MS);

  const secondAttempts = await Promise.all(
    Array.from({ length: 6 }, () => activatePaidPlan(user.uid, 'payment-two')),
  );
  assert.equal(secondAttempts.filter(Boolean).length, 1);
  const renewed = await getRecord('users', user.uid);
  const renewedExpiry = renewed?.subscription.expiresAt;
  assert.equal(renewedExpiry, Number(firstExpiry) + 720 * HOUR_MS);
  assert.equal(renewed?.subscription.lastPaymentId, 'payment-two');

  // Um evento atrasado do primeiro pagamento não pode adicionar outro ciclo.
  assert.equal(await activatePaidPlan(user.uid, 'payment-one'), false);
  const replayed = await getRecord('users', user.uid);
  assert.equal(replayed?.subscription.expiresAt, renewedExpiry);
  assert.deepEqual(replayed?.subscription.processedPaymentIds, ['payment-one', 'payment-two']);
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

test('Pix Sicoob fica identificado como recebedor e novas cobranças seguem bloqueadas até homologação', async () => {
  const integrations = getIntegrationsStatus();
  assert.equal(integrations.paymentProvider.provider, 'sicoob');
  assert.equal(integrations.paymentProvider.ready, false);
  assert.equal(integrations.paymentProvider.connected, false);

  const pix = integrations.items.find((item) => item.id === 'sicoob');
  assert.ok(pix);
  assert.equal(pix.configured, false);
  assert.equal(pix.mode, 'implementation-pending');

  await assert.rejects(
    () => createPayment('test-sicoob-client', 'cliente@local.invalid'),
    (error: any) => error.status === 503 && error.code === 'SICOOB_PIX_NOT_READY',
  );
});
