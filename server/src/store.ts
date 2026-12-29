import { firestore, firebaseAdminReady } from './config/firebaseAdmin.js';
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';

type Data = Record<string, any>;
type LocalDatabase = Record<string, Record<string, Data>>;
const localFile = resolve(process.cwd(), '.data/store.json');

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
  if (firestore) {
    const snap = await firestore.collection(collection).doc(id).get();
    return snap.exists ? ({ id: snap.id, ...(snap.data() as Data) }) : null;
  }
  const value = (await readLocal())[collection]?.[id];
  return value ? { id, ...value } : null;
}

export async function setRecord(collection: string, id: string, data: Data, merge = true): Promise<void> {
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

export async function deleteRecord(collection: string, id: string): Promise<boolean> {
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
  if (firestore) {
    const snap = await firestore.collection(collection).limit(500).get();
    return snap.docs.map((doc) => ({ id: doc.id, ...(doc.data() as Data) }));
  }
  const records = (await readLocal())[collection] || {};
  return Object.entries(records).map(([id, data]) => ({ id, ...data }));
}

export async function listUserProjects(uid: string): Promise<Data[]> {
  if (firestore) {
    const snap = await firestore.collection('videoProjects').where('uid', '==', uid).orderBy('createdAt', 'desc').limit(50).get();
    return snap.docs.map((doc) => ({ id: doc.id, ...(doc.data() as Data) }));
  }
  return (await listRecords('videoProjects')).filter((p) => p.uid === uid).sort((a, b) => b.createdAt - a.createdAt).slice(0, 50);
}

export async function listUserSoftwareProjects(uid: string): Promise<Data[]> {
  if (firestore) {
    const snap = await firestore.collection('softwareProjects').where('uid', '==', uid).orderBy('createdAt', 'desc').limit(50).get();
    return snap.docs.map((doc) => ({ id: doc.id, ...(doc.data() as Data) }));
  }
  return (await listRecords('softwareProjects')).filter((p) => p.uid === uid).sort((a, b) => b.createdAt - a.createdAt).slice(0, 50);
}

export async function listUserChatSessions(uid: string): Promise<Data[]> {
  if (firestore) {
    const snap = await firestore.collection('chatSessions').where('uid', '==', uid).orderBy('updatedAt', 'desc').limit(50).get();
    return snap.docs.map((doc) => ({ id: doc.id, ...(doc.data() as Data) }));
  }
  return (await listRecords('chatSessions')).filter((s) => s.uid === uid).sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0)).slice(0, 50);
}

export async function claimNextVideoProject(): Promise<Data | null> {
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
  return firebaseAdminReady ? 'Cloud Firestore' : 'arquivo local server/.data/store.json (somente desenvolvimento)';
}
