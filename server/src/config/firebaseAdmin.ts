import admin from 'firebase-admin';
import { env } from './env.js';

let initialized = false;
if (env.firebaseProjectId && env.firebaseClientEmail && env.firebasePrivateKey) {
  if (!admin.apps.length) {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: env.firebaseProjectId,
        clientEmail: env.firebaseClientEmail,
        privateKey: env.firebasePrivateKey,
      }),
    });
  }
  initialized = true;
}

if (env.nodeEnv === 'production' && !initialized) {
  throw new Error('Firebase Admin precisa estar configurado em produção.');
}

export const firebaseAdminReady = initialized;
export const authAdmin = initialized ? admin.auth() : null;
export const firestore = initialized ? admin.firestore() : null;
export { admin };
