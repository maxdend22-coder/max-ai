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

export function firebaseAdminRequired(authProvider: string, nodeEnv: string, isInitialized: boolean): boolean {
  return authProvider !== 'supabase' && nodeEnv === 'production' && !isInitialized;
}

// Firebase credentials are mandatory only when Firebase is the selected auth provider.
// Supabase Preview/Production must not crash during module import just because legacy
// Firebase credentials are intentionally absent from that environment.
if (firebaseAdminRequired(env.authProvider, env.nodeEnv, initialized)) {
  throw new Error('Firebase Admin precisa estar configurado quando Firebase Auth está selecionado em produção.');
}

export const firebaseAdminReady = initialized;
export const authAdmin = firebaseApp ? getAuth(firebaseApp) : null;
export const firestore = firebaseApp ? getFirestore(firebaseApp) : null;
