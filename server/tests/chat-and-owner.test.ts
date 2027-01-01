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
  assert.equal(proUser.subscription.planId, 'DIAMOND');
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
  assert.equal('geminiApiKey' in env, false);
  assert.equal('geminiModel' in env, false);
  assert.equal('geminiSoftwareModel' in env, false);
  assert.ok(!serialized.toLowerCase().includes('gemini'));
  if (env.firebasePrivateKey) assert.ok(!serialized.includes(env.firebasePrivateKey));
  assert.ok(!serialized.toLowerCase().includes('videoprovider'));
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

test('fábrica de projetos gera e persiste arquivos usando o modelo de programação na nuvem', async () => {
  const user = { uid: `test-factory-cloud-${Date.now()}`, email: 'factory@local.invalid', role: 'client' as const };
  const previousUrl = env.maxAiInferenceUrl;
  const previousToken = env.maxAiInferenceToken;
  const originalFetch = globalThis.fetch;
  env.maxAiInferenceUrl = 'https://cloud-ai-test.invalid';
  env.maxAiInferenceToken = 'private-test-token';
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url.startsWith('https://cloud-ai-test.invalid/')) {
      assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer private-test-token');
      return new Response(JSON.stringify({
        text: JSON.stringify({
          summary: 'Aplicativo PWA de agendamento.',
          architecture: ['Frontend responsivo'],
          steps: [{ title: 'Executar', description: 'Instale as dependências e inicie o projeto.' }],
          files: [{ path: 'index.html', content: '<!doctype html><html lang="pt-BR"><body><h1>Agenda Express</h1></body></html>' }],
          runInstructions: ['Abra index.html em um servidor HTTPS.'],
          deployInstructions: ['Publique em hospedagem HTTPS.'],
          limitations: ['Configure backend e persistência antes de produção.'],
        }),
        provider: 'cloudflare-workers-ai',
        model: '@cf/qwen/qwen2.5-coder-32b-instruct',
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return originalFetch(input, init);
  }) as typeof fetch;
  try {
    await ensureUserAccount(user);
    const project = await createSoftwareProject(user, {
      title: 'Agenda Express',
      projectType: 'app',
      objective: 'Aplicativo web PWA para agendamento de horários de barbearia com confirmação.',
      audience: 'Clientes e barbeiros',
      features: ['Agenda diária', 'Serviços', 'Confirmação'],
      stack: 'HTML, CSS e JavaScript',
    });
    assert.equal(project.generationMode, 'cloud-ai');
    assert.equal(project.files[0].path, 'index.html');
    const list = await listUserSoftwareProjects(user.uid);
    assert.equal(list.length, 1);
    assert.equal(list[0].projectId, project.projectId);
    assert.equal('geminiApiKey' in env, false);
    assert.equal('videoProviderApiKey' in env, false);
  } finally {
    env.maxAiInferenceUrl = previousUrl;
    env.maxAiInferenceToken = previousToken;
    globalThis.fetch = originalFetch;
    await deleteRecord('users', user.uid);
  }
});
