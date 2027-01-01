import dotenv from 'dotenv';
import { resolve } from 'node:path';
// Workspace commands run with cwd=server; read the root .env first, then a local server/.env.
dotenv.config({ path: resolve(process.cwd(), '../.env') });
dotenv.config();

function numberFromEnv(name: string, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) throw new Error(`Variável ${name} inválida.`);
  return parsed;
}

function parseOrigins(...values: Array<string | undefined>): string[] {
  const origins = new Set<string>();
  for (const value of values) {
    if (!value) continue;
    for (const item of value.split(',')) {
      const clean = item.trim().replace(/\/$/, '');
      if (!clean) continue;
      origins.add(clean.startsWith('http://') || clean.startsWith('https://') ? clean : `https://${clean}`);
    }
  }
  return Array.from(origins);
}

const nodeEnv = process.env.NODE_ENV || 'development';
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const ownerOrigin = process.env.OWNER_ORIGIN || 'http://localhost:5174';

export const env = {
  nodeEnv,
  port: numberFromEnv('PORT', 8080, 1, 65535),
  serveStatic: process.env.SERVE_STATIC === 'true',
  publicApiUrl: process.env.PUBLIC_API_URL || 'https://max-ai-api-jarvis-a327.vercel.app',
  clientDistDir: process.env.CLIENT_DIST_DIR || '../apps/client/dist',
  ownerDistDir: process.env.OWNER_DIST_DIR || '../apps/owner/dist',
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseSecretKey: process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  supabaseStoreBridgeUrl: process.env.SUPABASE_STORE_BRIDGE_URL || '',
  supabaseStoreBridgeToken: process.env.SUPABASE_STORE_BRIDGE_TOKEN || '',
  supabasePublishableKey: process.env.SUPABASE_PUBLISHABLE_KEY || '',
  // AES-256-GCM key for Owner-only Sicoob account details. Keep as a Vercel Secret; never prefix with VITE_.
  sicoobConfigEncryptionKey: process.env.SICOOB_CONFIG_ENCRYPTION_KEY || '',
  userIntegrationsEncryptionKey: process.env.USER_INTEGRATIONS_ENCRYPTION_KEY || '',
  authProvider: (process.env.AUTH_PROVIDER || 'firebase').toLowerCase(),
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID || '',
  firebaseClientEmail: process.env.FIREBASE_CLIENT_EMAIL || '',
  firebasePrivateKey: (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
  ownerEmails: (process.env.OWNER_EMAILS || '').split(',').map((v) => v.trim().toLowerCase()).filter(Boolean),
  devAuthEnabled: process.env.DEV_AUTH_ENABLED === 'true',
  devMockAi: process.env.DEV_MOCK_AI === 'true',
  freeTrialHours: numberFromEnv('FREE_TRIAL_HOURS', 5, 1, 72),
  freeTrialVideoMaxSeconds: numberFromEnv('FREE_TRIAL_VIDEO_MAX_SECONDS', 2, 1, 2),
  paidPriceBrl: numberFromEnv('PAID_PLAN_PRICE_BRL', 180, 1, 100000),
  paidPlanDurationHours: numberFromEnv('PAID_PLAN_DURATION_HOURS', 720, 1, 8760),
  paidVideoMaxSeconds: numberFromEnv('PAID_VIDEO_MAX_SECONDS', 2, 1, 2),
  videoStorageDir: process.env.VIDEO_STORAGE_DIR || './storage/videos',
  maxAiInferenceUrl: process.env.MAX_AI_INFERENCE_URL || '',
  maxAiInferenceToken: process.env.MAX_AI_INFERENCE_TOKEN || '',
  maxAiVideoEnabled: process.env.MAX_AI_VIDEO_ENABLED === 'true',
  clientOrigin,
  ownerOrigin,
  allowedOrigins: parseOrigins(
    clientOrigin,
    ownerOrigin,
    process.env.CORS_ORIGINS,
    process.env.REPLIT_DOMAINS,
    process.env.REPLIT_DEV_DOMAIN,
    'http://localhost:4173',
    'http://localhost:4174',
  ),
};

if (env.nodeEnv === 'production' && env.devAuthEnabled) throw new Error('DEV_AUTH_ENABLED não pode ser true em produção.');
