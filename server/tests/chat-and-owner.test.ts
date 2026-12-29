import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureUserAccount, adminUpdateUser, getIntegrationsStatus } from '../src/services/subscription.js';
import { setRecord, getRecord, deleteRecord, listUserChatSessions, listUserSoftwareProjects } from '../src/store.js';
import { createSoftwareProject, exportSoftwareProject } from '../src/services/softwareBuilder.js';
import { env } from '../src/config/env.js';

test('proprietário pode atualizar plano, papel e suspender usuário com segurança', async () => {
  const owner = { uid: `test-admin-${Date.now()}`, email: 'admin@local.invalid', role: 'owner' as const };
  const client = { uid: `test-target-${Date.now()}`, email: 'alvo@local.invalid', role: 'client' as const };
  await ensureUserAccount(owner);
  await ensureUserAccount(client);

  // Cannot demote or suspend self
  await assert.rejects(() => adminUpdateUser(owner.uid, { role: 'client' }, owner.uid), (e: any) => e.code === 'CANNOT_DEMOTE_SELF');
  await assert.rejects(() => adminUpdateUser(owner.uid, { disabled: true }, owner.uid), (e: any) => e.code === 'CANNOT_SUSPEND_SELF');

  // Activate Video Pro for 30 days
  const proUser = await adminUpdateUser(client.uid, { planId: 'VIDEO_PRO', durationHours: 720 }, owner.uid);
  assert.equal(proUser.subscription.planId, 'VIDEO_PRO');
  assert.equal(proUser.subscription.status, 'active');

  // Suspend user
  const suspended = await adminUpdateUser(client.uid, { disabled: true }, owner.uid);
  assert.equal(suspended.disabled, true);

  // Reactivate & grant fresh trial
  const reactivated = await adminUpdateUser(client.uid, { disabled: false, planId: 'TRIAL', durationHours: 5 }, owner.uid);
  assert.equal(reactivated.disabled, false);
  assert.equal(reactivated.subscription.planId, 'TRIAL');
});

test('diagnóstico de integrações nunca expõe valores secretos', () => {
  const status = getIntegrationsStatus();
  assert.ok(Array.isArray(status.items));
  assert.ok(status.items.length >= 5);
  const serialized = JSON.stringify(status);
  if (env.geminiApiKey) assert.ok(!serialized.includes(env.geminiApiKey));
  if (env.firebasePrivateKey) assert.ok(!serialized.includes(env.firebasePrivateKey));
  if (env.videoProviderApiKey) assert.ok(!serialized.includes(env.videoProviderApiKey));
});

test('sessões de chat são persistidas e removidas corretamente', async () => {
  const uid = `test-chat-uid-${Date.now()}`;
  const sessionId = `session-${Date.now()}`;
  await setRecord('chatSessions', sessionId, {
    sessionId, uid, title: 'Plano de vídeo',
    messages: [{ role: 'user', content: 'Oi', at: Date.now() }],
    createdAt: Date.now(), updatedAt: Date.now(),
  }, false);

  const list = await listUserChatSessions(uid);
  assert.equal(list.length, 1);
  assert.equal(list[0].title, 'Plano de vídeo');

  const deleted = await deleteRecord('chatSessions', sessionId);
  assert.equal(deleted, true);
  assert.equal(await getRecord('chatSessions', sessionId), null);
});

test('fábrica de projetos gera starter demo e exporta ZIP válido em modo local', async () => {
  const prevMockAi = env.devMockAi;
  const prevKey = env.geminiApiKey;
  env.devMockAi = true;
  env.geminiApiKey = '';
  try {
    const user = { uid: `test-factory-${Date.now()}`, email: 'factory@local.invalid', role: 'client' as const };
    await ensureUserAccount(user);
    const project = await createSoftwareProject(user, {
      title: 'Agenda Express',
      projectType: 'app',
      objective: 'Aplicativo web PWA para agendamento de horários de barbearia com confirmação.',
      audience: 'Clientes e barbeiros',
      features: ['Agenda diária', 'Serviços', 'Confirmação'],
      stack: 'HTML, CSS e JavaScript',
    });
    assert.equal(project.generationMode, 'demo-template');
    assert.ok(project.files.some((f) => f.path === 'index.html'));
    assert.ok(project.files.some((f) => f.path === 'manifest.webmanifest'));

    const list = await listUserSoftwareProjects(user.uid);
    assert.ok(list.some((p) => p.projectId === project.projectId));

    const zip = exportSoftwareProject(project);
    assert.equal(zip.readUInt32LE(0), 0x04034b50);
    assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
  } finally {
    env.devMockAi = prevMockAi;
    env.geminiApiKey = prevKey;
  }
});
