import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../src/config/env.js';
import { HOUR_MS, publicPlans, ensureUserAccount, assertModeAccess, activatePaidPlan } from '../src/services/subscription.js';
import { createVideoProject } from '../src/services/videoOrchestrator.js';
import { getRecord, setRecord } from '../src/store.js';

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

test('cliente novo recebe período de teste e pode iniciar projeto curto', async () => {
  const user = { uid: `test-client-${Date.now()}`, email: 'teste@local.invalid', role: 'client' as const };
  const account = await ensureUserAccount(user);
  assert.equal(account.subscription.planId, 'TRIAL');
  const project = await createVideoProject(user, { title: 'Teste', prompt: 'Cena de teste', targetDurationSeconds: 10 });
  assert.equal(project.uid, user.uid);
  assert.equal(project.targetDurationSeconds, 10);
  assert.ok(['waiting_provider', 'queued'].includes(project.status));
});

test('o teste grátis permite experimentar o construtor de software', async () => {
  const user = { uid: `test-software-${Date.now()}`, email: 'software@local.invalid', role: 'client' as const };
  await ensureUserAccount(user);
  const state = await assertModeAccess(user, 'programming');
  assert.equal(state.plan.id, 'TRIAL');
  assert.ok(state.plan.allowedModes.includes('programming'));
});

test('teste grátis não aceita projeto maior que uma hora', async () => {
  const user = { uid: `test-limit-${Date.now()}`, email: 'limite@local.invalid', role: 'client' as const };
  await ensureUserAccount(user);
  await assert.rejects(
    () => createVideoProject(user, { title: 'Grande', prompt: 'Vídeo longo', targetDurationSeconds: 3601 }),
    (error: any) => error.code === 'VIDEO_DURATION_LIMIT',
  );
});

test('assinatura paga permite duração-alvo de até 24 horas', async () => {
  const user = { uid: `test-paid-${Date.now()}`, email: 'pago@local.invalid', role: 'client' as const };
  await ensureUserAccount(user);
  await setRecord('users', user.uid, { subscription: { planId: 'VIDEO_PRO', status: 'active', startedAt: Date.now(), expiresAt: Date.now() + 30 * HOUR_MS * 24 } }, true);
  const state = await assertModeAccess(user, 'video');
  assert.equal(state.plan.videoMaxSeconds, 86400);
  const oldMode = env.videoProviderMode;
  env.videoProviderMode = 'disabled';
  try {
    const oneDayProject = await createVideoProject(user, { title: 'Projeto 24h', prompt: 'Longa duração', targetDurationSeconds: 86400 });
    assert.equal(oneDayProject.targetDurationSeconds, 86400);
  } finally {
    env.videoProviderMode = oldMode;
  }
  const stored = await getRecord('users', user.uid);
  assert.equal(stored?.subscription.planId, 'VIDEO_PRO');
});

test('quando a assinatura paga completa 720 horas, volta ao teste grátis', async () => {
  const user = { uid: `test-renew-${Date.now()}`, email: 'renova@local.invalid', role: 'client' as const };
  await ensureUserAccount(user);
  await setRecord('users', user.uid, { subscription: { planId: 'VIDEO_PRO', status: 'active', startedAt: Date.now() - 30 * 24 * HOUR_MS, expiresAt: Date.now() - 1, cycle: 0 } }, true);
  const state = await (await import('../src/services/subscription.js')).getSubscription(user);
  assert.equal(state.subscription.planId, 'TRIAL');
  assert.equal(state.subscription.cycle, 1);
  assert.ok(state.subscription.trialEndsAt > Date.now());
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

  await activatePaidPlan(user.uid, 'payment-one');
  const first = await getRecord('users', user.uid);
  const firstExpiry = first?.subscription.expiresAt;
  assert.equal(firstExpiry, initialExpiry + 720 * HOUR_MS);

  await activatePaidPlan(user.uid, 'payment-one');
  const duplicate = await getRecord('users', user.uid);
  assert.equal(duplicate?.subscription.expiresAt, firstExpiry);

  await activatePaidPlan(user.uid, 'payment-two');
  const renewed = await getRecord('users', user.uid);
  const renewedExpiry = renewed?.subscription.expiresAt;
  assert.equal(renewedExpiry, Number(firstExpiry) + 720 * HOUR_MS);
  assert.equal(renewed?.subscription.lastPaymentId, 'payment-two');

  // Um evento atrasado do primeiro pagamento não pode adicionar outro ciclo.
  await activatePaidPlan(user.uid, 'payment-one');
  const replayed = await getRecord('users', user.uid);
  assert.equal(replayed?.subscription.expiresAt, renewedExpiry);
  assert.deepEqual(replayed?.subscription.processedPaymentIds, ['payment-one', 'payment-two']);
});
