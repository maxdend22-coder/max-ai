import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import type { RequestHandler } from 'express';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { env } from './config/env.js';
import { apiRouter } from './routes/index.js';
import { storeMode, getRecord } from './store.js';
import { firebaseAdminReady } from './config/firebaseAdmin.js';

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

const helmetFactory = helmet as unknown as (options: Record<string, unknown>) => RequestHandler;
app.use(helmetFactory({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: false,
}));

app.use(cors({
  origin(origin, callback) {
    // Allow same-origin / server-to-server requests with no Origin header.
    if (!origin) return callback(null, true);
    const normalized = origin.replace(/\/$/, '');
    if (env.allowedOrigins.includes(normalized)) return callback(null, true);
    if (env.nodeEnv !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(normalized)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true,
}));

app.use(express.json({ limit: '1mb' }));

app.get('/health', async (_req, res) => {
  const storageMode = storeMode();
  const persistentStorageConfigured = !storageMode.startsWith('arquivo local');
  let persistentStorageReachable = false;
  if (persistentStorageConfigured) {
    try {
      await getRecord('appConfig', 'public');
      persistentStorageReachable = true;
    } catch {
      // Report readiness without leaking provider/database errors from a public endpoint.
    }
  }
  res.json({
    ok: true,
    service: 'max-ia-api',
    version: '1.1.0',
    storage: storageMode,
    persistentStorageConfigured,
    persistentStorageReachable,
    authProvider: env.authProvider,
    authConfigured: env.authProvider === 'supabase'
      ? Boolean(env.supabaseUrl && env.supabasePublishableKey)
      : firebaseAdminReady,
    videoMode: env.maxAiVideoEnabled ? 'cloud-ltx-2-3-fast' : 'cloud-provider-awaiting-owner-billing',
    videoExecution: 'server-side-cloud-provider',
    aiMode: env.maxAiInferenceUrl && env.maxAiInferenceToken ? 'cloud-server' : 'cloud-not-configured',
    capabilities: {
      chat: Boolean(env.maxAiInferenceUrl && env.maxAiInferenceToken),
      programming: Boolean(env.maxAiInferenceUrl && env.maxAiInferenceToken),
      video: env.maxAiVideoEnabled,
    },
    time: new Date().toISOString(),
  });
});

app.use('/api', apiRouter);

const storage = resolve(process.cwd(), env.videoStorageDir);
await mkdir(storage, { recursive: true });

if (env.serveStatic) {
  const ownerDist = resolve(process.cwd(), env.ownerDistDir);
  const clientDist = resolve(process.cwd(), env.clientDistDir);

  // O Console Owner nunca é servido pelo servidor público em Production.
  // O bundle administrativo só pode ser acessado em desenvolvimento local.
  if (env.nodeEnv !== 'production' && existsSync(ownerDist)) {
    app.use('/owner', express.static(ownerDist));
    app.get(/^\/owner(\/.*)?$/, (_req, res) => {
      res.sendFile(join(ownerDist, 'index.html'));
    });
  }

  if (existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get(/^(?!\/api(\/|$)|\/owner(\/|$)|\/health$).*/, (_req, res) => {
      res.sendFile(join(clientDist, 'index.html'));
    });
  }
}

app.use((error: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const status = Number(error.status) || 500;
  res.status(status).json({ error: 'INTERNAL_ERROR', message: status < 500 ? error.message : 'Erro interno do servidor.' });
});

export default app;
