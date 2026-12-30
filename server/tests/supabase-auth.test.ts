import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../src/config/env.js';
import { requireAuth, verifySupabaseAccessToken } from '../src/middleware/auth.js';
import { firebaseAdminRequired } from '../src/config/firebaseAdmin.js';
import { deleteRecord, getRecord, setRecord, storeMode } from '../src/store.js';

test('produção não exige Firebase Admin quando Supabase Auth é o provedor selecionado', () => {
  assert.equal(firebaseAdminRequired('supabase', 'production', false), false);
  assert.equal(firebaseAdminRequired('firebase', 'production', false), true);
  assert.equal(firebaseAdminRequired('firebase', 'production', true), false);
  assert.equal(firebaseAdminRequired('firebase', 'development', false), false);
});

function makeRequest(token: string) {
  return { header: (name: string) => name.toLowerCase() === 'authorization' ? `Bearer ${token}` : undefined } as any;
}

function makeResponse() {
  const response: any = {
    statusCode: 200,
    body: null,
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return this; },
  };
  return response;
}

const saved = {
  authProvider: env.authProvider,
  supabaseUrl: env.supabaseUrl,
  supabasePublishableKey: env.supabasePublishableKey,
  nodeEnv: env.nodeEnv,
  devAuthEnabled: env.devAuthEnabled,
  ownerEmails: [...env.ownerEmails],
};

function restoreEnv() {
  env.authProvider = saved.authProvider;
  env.supabaseUrl = saved.supabaseUrl;
  env.supabasePublishableKey = saved.supabasePublishableKey;
  env.nodeEnv = saved.nodeEnv;
  env.devAuthEnabled = saved.devAuthEnabled;
  env.ownerEmails = [...saved.ownerEmails];
}

test('Supabase access token is verified by Auth API using only the publishable key', async () => {
  const previousFetch = globalThis.fetch;
  env.supabaseUrl = 'https://example-project.supabase.co';
  env.supabasePublishableKey = 'sb_publishable_test_key';
  let requestedUrl = '';
  let requestedHeaders: Headers | undefined;
  globalThis.fetch = async (input: any, init?: RequestInit) => {
    requestedUrl = String(input);
    requestedHeaders = new Headers(init?.headers);
    return new Response(JSON.stringify({ id: 'user-123', email: 'person@example.com', user_metadata: { role: 'owner' } }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  try {
    const identity = await verifySupabaseAccessToken('valid-user-jwt');
    assert.deepEqual(identity, { uid: 'user-123', email: 'person@example.com' });
    assert.equal(requestedUrl, 'https://example-project.supabase.co/auth/v1/user');
    assert.equal(requestedHeaders?.get('apikey'), 'sb_publishable_test_key');
    assert.equal(requestedHeaders?.get('authorization'), 'Bearer valid-user-jwt');
  } finally {
    globalThis.fetch = previousFetch;
    restoreEnv();
  }
});

test('Supabase signup creates a client profile; user metadata cannot grant owner access', async () => {
  const previousFetch = globalThis.fetch;
  const uid = `supabase-auth-client-${Date.now()}`;
  env.authProvider = 'supabase';
  env.supabaseUrl = 'https://example-project.supabase.co';
  env.supabasePublishableKey = 'sb_publishable_test_key';
  env.nodeEnv = 'development';
  env.devAuthEnabled = false;
  env.ownerEmails = [];
  globalThis.fetch = async () => new Response(JSON.stringify({
    id: uid,
    email: 'new-client@example.com',
    user_metadata: { role: 'owner', owner: true },
  }), { status: 200, headers: { 'content-type': 'application/json' } });

  try {
    const req = makeRequest('valid-user-jwt');
    const res = makeResponse();
    let nextCalled = false;
    await requireAuth(req, res, () => { nextCalled = true; });
    assert.equal(nextCalled, true);
    assert.equal(res.statusCode, 200);
    assert.equal(req.user?.uid, uid);
    assert.equal(req.user?.role, 'client');
    const profile = await getRecord('users', uid);
    assert.equal(profile?.email, 'new-client@example.com');
    assert.equal(profile?.role, 'client');
  } finally {
    await deleteRecord('users', uid);
    globalThis.fetch = previousFetch;
    restoreEnv();
  }
});

test('only the server OWNER_EMAILS allowlist can bootstrap the owner profile', async () => {
  const previousFetch = globalThis.fetch;
  const uid = `supabase-auth-owner-${Date.now()}`;
  env.authProvider = 'supabase';
  env.supabaseUrl = 'https://example-project.supabase.co';
  env.supabasePublishableKey = 'sb_publishable_test_key';
  env.nodeEnv = 'development';
  env.devAuthEnabled = false;
  env.ownerEmails = ['maxdend22@gmail.com'];
  globalThis.fetch = async () => new Response(JSON.stringify({
    id: uid,
    email: 'maxdend22@gmail.com',
    user_metadata: { role: 'client' },
  }), { status: 200, headers: { 'content-type': 'application/json' } });

  try {
    const req = makeRequest('valid-owner-jwt');
    const res = makeResponse();
    let nextCalled = false;
    await requireAuth(req, res, () => { nextCalled = true; });
    assert.equal(nextCalled, true);
    assert.equal(req.user?.role, 'owner');
    assert.equal((await getRecord('users', uid))?.role, 'owner');
  } finally {
    await deleteRecord('users', uid);
    globalThis.fetch = previousFetch;
    restoreEnv();
  }
});

test('a persisted owner role cannot override OWNER_EMAILS or bypass suspension', async () => {
  const previousFetch = globalThis.fetch;
  const uid = `supabase-auth-stale-owner-${Date.now()}`;
  const email = 'former-owner@example.com';
  env.authProvider = 'supabase';
  env.supabaseUrl = 'https://example-project.supabase.co';
  env.supabasePublishableKey = 'sb_publishable_test_key';
  env.nodeEnv = 'development';
  env.devAuthEnabled = false;
  env.ownerEmails = [];
  await setRecord('users', uid, {
    uid,
    email,
    role: 'owner',
    disabled: true,
    createdAt: Date.now(),
  }, false);
  globalThis.fetch = async () => new Response(JSON.stringify({ id: uid, email }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

  try {
    const req = makeRequest('valid-former-owner-jwt');
    const res = makeResponse();
    let nextCalled = false;
    await requireAuth(req, res, () => { nextCalled = true; });
    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.error, 'ACCOUNT_SUSPENDED');
    assert.equal((await getRecord('users', uid))?.role, 'client');
  } finally {
    await deleteRecord('users', uid);
    globalThis.fetch = previousFetch;
    restoreEnv();
  }
});

test('production authentication fails closed while only ephemeral local storage is configured', async (context) => {
  if (!storeMode().startsWith('arquivo local')) {
    context.skip('Persistent storage is configured in this test environment.');
    return;
  }
  const previousFetch = globalThis.fetch;
  env.authProvider = 'supabase';
  env.supabaseUrl = 'https://example-project.supabase.co';
  env.supabasePublishableKey = 'sb_publishable_test_key';
  env.nodeEnv = 'production';
  env.devAuthEnabled = false;
  globalThis.fetch = async () => new Response(JSON.stringify({
    id: 'user-without-persistent-store',
    email: 'person@example.com',
  }), { status: 200, headers: { 'content-type': 'application/json' } });

  try {
    const req = makeRequest('valid-user-jwt');
    const res = makeResponse();
    let nextCalled = false;
    await requireAuth(req, res, () => { nextCalled = true; });
    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 503);
    assert.equal(res.body.error, 'PERSISTENT_STORAGE_NOT_CONFIGURED');
  } finally {
    globalThis.fetch = previousFetch;
    restoreEnv();
  }
});
