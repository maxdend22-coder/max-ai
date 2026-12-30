import type { App } from 'firebase-admin/app';
import type { getAuth as GetAuth } from 'firebase-admin/auth';
import type { getFirestore as GetFirestore } from 'firebase-admin/firestore';
import { env } from './env.js';

let firebaseApp: App | null = null;
let authAdmin: ReturnType<typeof GetAuth> | null = null;
let firestore: ReturnType<typeof GetFirestore> | null = null;

export function firebaseAdminRequired(authProvider: string, nodeEnv: string, isInitialized: boolean): boolean {
  return authProvider !== 'supabase' && nodeEnv === 'production' && !isInitialized;
}

const credentialsConfigured = Boolean(
  env.firebaseProjectId && env.firebaseClientEmail && env.firebasePrivateKey,
);

// Supabase is the active provider in the new Preview/Production setup. Do not even
// import firebase-admin/auth in that mode: its transitive jwks-rsa dependency loads
// jose through CommonJS require(), which fails when jose resolves to its ESM build.
if (env.authProvider !== 'supabase') {
  if (firebaseAdminRequired(env.authProvider, env.nodeEnv, credentialsConfigured)) {
    throw new Error('Firebase Admin precisa estar configurado quando Firebase Auth está selecionado em produção.');
  }

  if (credentialsConfigured) {
    const [appModule, authModule, firestoreModule] = await Promise.all([
      import('firebase-admin/app'),
      import('firebase-admin/auth'),
      import('firebase-admin/firestore'),
    ]);

    firebaseApp = appModule.getApps()[0] || appModule.initializeApp({
      credential: appModule.cert({
        projectId: env.firebaseProjectId,
        clientEmail: env.firebaseClientEmail,
        privateKey: env.firebasePrivateKey,
      }),
    });

    authAdmin = authModule.getAuth(firebaseApp);
    firestore = firestoreModule.getFirestore(firebaseApp);
  }
}

export const firebaseAdminReady = firebaseApp !== null;
export { authAdmin, firestore };
