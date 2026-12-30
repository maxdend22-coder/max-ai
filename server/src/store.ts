import { firestore, firebaseAdminReady } from './config/firebaseAdmin.js';
import { env } from './config/env.js';
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';

type Data = Record<string, any>;
type LocalDatabase = Record<string, Record<string, Data>>;
const localFile = resolve(process.cwd(), '.data/store.json');
const supabaseReady = Boolean(env.supabaseUrl && env.supabaseSecretKey);
const supabaseBase = env.supabaseUrl.replace(/\/$/, '');

async function supabaseRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!supabaseReady) throw new Error('Supabase não configurado no backend.');
  const response = await fetch(`${supabaseBase}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: env.supabaseSecretKey,
      authorization: `Bearer ${env.supabaseSecretKey}`,
      'content-type': 'application/json',
      ...(init.headers || {}),
    },
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    // Do not echo database credentials or raw provider responses to clients/logs.
    throw new Error(`Falha no armazenamento Supabase (HTTP ${response.status}): ${detail.slice(0, 500)}`);
  }
  if (response.status === 204) return undefined as T;
  const raw = await response.text();
  return (raw ? JSON.parse(raw) : undefined) as T;
}

// Serialize local file writes inside this process so concurrent requests do not race or lose updates.
let writeQueue: Promise<unknown> = Promise.resolve();
function withLocalLock<T>(operation: () => Promise<T>): Promise<T> {
  const result = writeQueue.then(operation, operation);
  writeQueue = result.then(() => undefined, () => undefined);
  return result;
}

async function readLocal(): Promise<LocalDatabase> {
  try {
    const raw = await readFile(localFile, 'utf8');
    return JSON.parse(raw) as LocalDatabase;
  } catch (error: any) {
    if (error?.code === 'ENOENT') return {};
    throw new Error('O armazenamento local está inválido. Faça backup de server/.data/store.json antes de tentar corrigir.');
  }
}

async function writeLocal(database: LocalDatabase) {
  await mkdir(dirname(localFile), { recursive: true });
  const temporary = `${localFile}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(temporary, JSON.stringify(database, null, 2), 'utf8');
  await rename(temporary, localFile);
}

export async function getRecord(collection: string, id: string): Promise<Data | null> {
  if (supabaseReady) {
    const query = `max_ai_records?select=record_id,data&collection=eq.${encodeURIComponent(collection)}&record_id=eq.${encodeURIComponent(id)}&limit=1`;
    const rows = await supabaseRequest<Array<{ record_id: string; data: Data }>>(query);
    return rows[0] ? { id: rows[0].record_id, ...(rows[0].data || {}) } : null;
  }
  if (firestore) {
    const snap = await firestore.collection(collection).doc(id).get();
    return snap.exists ? ({ id: snap.id, ...(snap.data() as Data) }) : null;
  }
  const value = (await readLocal())[collection]?.[id];
  return value ? { id, ...value } : null;
}

export async function setRecord(collection: string, id: string, data: Data, merge = true): Promise<void> {
  if (supabaseReady) {
    await supabaseRequest('rpc/max_ai_upsert_record', {
      method: 'POST',
      body: JSON.stringify({ p_collection: collection, p_record_id: id, p_data: data, p_merge: merge }),
      headers: { prefer: 'return=minimal' },
    });
    return;
  }
  if (firestore) {
    await firestore.collection(collection).doc(id).set(data, { merge });
    return;
  }
  await withLocalLock(async () => {
    const database = await readLocal();
    database[collection] ||= {};
    const old = merge ? database[collection][id] || {} : {};
    database[collection][id] = { ...old, ...data };
    await writeLocal(database);
  });
}

function buildNextPaidSubscription(
  oldSubscription: Data,
  paymentId: string,
  durationHours: number,
  now: number,
): Data | null {
  const processedPaymentIds = Array.isArray(oldSubscription.processedPaymentIds)
    ? oldSubscription.processedPaymentIds.map(String)
    : [];
  if (processedPaymentIds.includes(paymentId) || oldSubscription.lastPaymentId === paymentId) return null;

  const priorExpiry = oldSubscription.planId === 'VIDEO_PRO' && oldSubscription.status === 'active'
    ? Number(oldSubscription.expiresAt || 0)
    : 0;
  const baseTime = Math.max(now, Number.isFinite(priorExpiry) ? priorExpiry : 0);
  return {
    planId: 'VIDEO_PRO',
    status: 'active',
    startedAt: priorExpiry > now ? Number(oldSubscription.startedAt || now) : now,
    expiresAt: baseTime + durationHours * 60 * 60 * 1000,
    lastPaymentId: paymentId,
    processedPaymentIds: [...processedPaymentIds, paymentId],
    cycle: Number(oldSubscription.cycle || 0),
  };
}

/**
 * Atomically activates a paid cycle once per provider payment ID.
 * Supabase uses a Postgres RPC/unique ledger; Firestore uses a transaction;
 * the local development store serializes writes with its process lock.
 */
export async function activatePaidSubscription(
  uid: string,
  paymentId: string,
  durationHours: number,
): Promise<boolean> {
  if (!uid || !paymentId || !Number.isInteger(durationHours) || durationHours < 1 || durationHours > 8760) {
    throw new Error('Dados inválidos para ativar a assinatura paga.');
  }

  if (supabaseReady) {
    return supabaseRequest<boolean>('rpc/max_ai_activate_paid_plan', {
      method: 'POST',
      body: JSON.stringify({
        p_uid: uid,
        p_payment_id: paymentId,
        p_duration_hours: durationHours,
      }),
      headers: { prefer: 'return=representation' },
    });
  }

  const now = Date.now();
  const activationRecordId = 'payment_activation_' + paymentId;
  if (firestore) {
    const userRef = firestore.collection('users').doc(uid);
    const activationRef = firestore.collection('integrations').doc(activationRecordId);
    return firestore.runTransaction(async (transaction) => {
      const [activationSnapshot, userSnapshot] = await Promise.all([
        transaction.get(activationRef),
        transaction.get(userRef),
      ]);
      if (activationSnapshot.exists) return false;
      if (!userSnapshot.exists) throw new Error('Conta do usuário não encontrada para ativar a assinatura.');
      const current = (userSnapshot.data() as Data)?.subscription || {};
      const next = buildNextPaidSubscription(current, paymentId, durationHours, now);
      transaction.create(activationRef, { uid, paymentId, activatedAt: now });
      if (!next) return false;
      transaction.set(userRef, { subscription: next }, { merge: true });
      return true;
    });
  }

  return withLocalLock(async () => {
    const database = await readLocal();
    database.users ||= {};
    database.integrations ||= {};
    if (database.integrations[activationRecordId]) return false;
    const user = database.users[uid];
    if (!user) throw new Error('Conta do usuário não encontrada para ativar a assinatura.');
    const current = user.subscription || {};
    const next = buildNextPaidSubscription(current, paymentId, durationHours, now);
    database.integrations[activationRecordId] = { uid, paymentId, activatedAt: now };
    if (next) user.subscription = next;
    await writeLocal(database);
    return Boolean(next);
  });
}

export async function deleteRecord(collection: string, id: string): Promise<boolean> {
  if (supabaseReady) {
    const rows = await supabaseRequest<Array<{ record_id: string }>>(
      `max_ai_records?select=record_id&collection=eq.${encodeURIComponent(collection)}&record_id=eq.${encodeURIComponent(id)}`,
      { method: 'DELETE', headers: { prefer: 'return=representation' } },
    );
    return rows.length > 0;
  }
  if (firestore) {
    const ref = firestore.collection(collection).doc(id);
    const snap = await ref.get();
    if (!snap.exists) return false;
    await ref.delete();
    return true;
  }
  return withLocalLock(async () => {
    const database = await readLocal();
    if (!database[collection]?.[id]) return false;
    delete database[collection][id];
    await writeLocal(database);
    return true;
  });
}

export async function listRecords(collection: string): Promise<Data[]> {
  if (supabaseReady) {
    const all: Data[] = [];
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const rows = await supabaseRequest<Array<{ record_id: string; data: Data }>>(
        `max_ai_records?select=record_id,data&collection=eq.${encodeURIComponent(collection)}&order=record_id.asc&limit=${pageSize}`,
        { headers: { range: `${offset}-${offset + pageSize - 1}`, 'range-unit': 'items' } },
      );
      all.push(...rows.map((row) => ({ id: row.record_id, ...(row.data || {}) })));
      if (rows.length < pageSize) break;
    }
    return all;
  }
  if (firestore) {
    const snap = await firestore.collection(collection).limit(500).get();
    return snap.docs.map((doc) => ({ id: doc.id, ...(doc.data() as Data) }));
  }
  const records = (await readLocal())[collection] || {};
  return Object.entries(records).map(([id, data]) => ({ id, ...data }));
}

export async function listUserProjects(uid: string): Promise<Data[]> {
  if (firestore && !supabaseReady) {
    const snap = await firestore.collection('videoProjects').where('uid', '==', uid).orderBy('createdAt', 'desc').limit(50).get();
    return snap.docs.map((doc) => ({ id: doc.id, ...(doc.data() as Data) }));
  }
  return (await listRecords('videoProjects')).filter((p) => p.uid === uid).sort((a, b) => b.createdAt - a.createdAt).slice(0, 50);
}

export async function listUserSoftwareProjects(uid: string): Promise<Data[]> {
  if (firestore && !supabaseReady) {
    const snap = await firestore.collection('softwareProjects').where('uid', '==', uid).orderBy('createdAt', 'desc').limit(50).get();
    return snap.docs.map((doc) => ({ id: doc.id, ...(doc.data() as Data) }));
  }
  return (await listRecords('softwareProjects')).filter((p) => p.uid === uid).sort((a, b) => b.createdAt - a.createdAt).slice(0, 50);
}

export async function listUserChatSessions(uid: string): Promise<Data[]> {
  if (firestore && !supabaseReady) {
    const snap = await firestore.collection('chatSessions').where('uid', '==', uid).orderBy('updatedAt', 'desc').limit(50).get();
    return snap.docs.map((doc) => ({ id: doc.id, ...(doc.data() as Data) }));
  }
  return (await listRecords('chatSessions')).filter((s) => s.uid === uid).sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0)).slice(0, 50);
}

export async function claimNextVideoProject(): Promise<Data | null> {
  if (supabaseReady) {
    const claimed = await supabaseRequest<Data | null>('rpc/max_ai_claim_video_project', {
      method: 'POST',
      body: '{}',
      headers: { prefer: 'return=representation' },
    });
    return claimed;
  }
  if (firestore) {
    const query = firestore.collection('videoProjects').where('status', '==', 'queued').orderBy('createdAt', 'asc').limit(1);
    const snapshot = await query.get();
    if (snapshot.empty) return null;
    const ref = snapshot.docs[0].ref;
    return firestore.runTransaction(async (transaction) => {
      const current = await transaction.get(ref);
      if (!current.exists || current.data()?.status !== 'queued') return null;
      transaction.update(ref, { status: 'processing', startedAt: Date.now(), updatedAt: Date.now() });
      return { id: current.id, ...(current.data() as Data), status: 'processing' };
    });
  }
  return withLocalLock(async () => {
    const database = await readLocal();
    const records = database.videoProjects || {};
    const next = Object.entries(records).filter(([, p]) => p.status === 'queued').sort((a, b) => a[1].createdAt - b[1].createdAt)[0];
    if (!next) return null;
    const [id, project] = next;
    records[id] = { ...project, status: 'processing', startedAt: Date.now(), updatedAt: Date.now() };
    database.videoProjects = records;
    await writeLocal(database);
    return { id, ...records[id] };
  });
}

export function storeMode() {
  if (supabaseReady) return 'Supabase PostgreSQL (Brasil)';
  return firebaseAdminReady ? 'Cloud Firestore' : 'arquivo local server/.data/store.json (somente desenvolvimento)';
}
