import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { env } from './env.js';

let firebaseApp: App | null = null;
if (env.firebaseProjectId && env.firebaseClientEmail && env.firebasePrivateKey) {
  firebaseApp = getApps()[0] || initializeApp({
    credential: cert({
      projectId: env.firebaseProjectId,
      clientEmail: env.firebaseClientEmail,
      privateKey: env.firebasePrivateKey,
    }),
  });
}

const initialized = firebaseApp !== null;
if (env.nodeEnv === 'production' && !initialized) {
  throw new Error('Firebase Admin precisa estar configurado em produção.');
}

export const firebaseAdminReady = initialized;
export const authAdmin = firebaseApp ? getAuth(firebaseApp) : null;
export const firestore = firebaseApp ? getFirestore(firebaseApp) : null;
