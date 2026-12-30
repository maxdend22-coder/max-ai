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

export function resolveMercadoPagoTestMode(raw: string | undefined, nodeEnv: string): boolean {
  if (raw === undefined || raw.trim() === '') return nodeEnv !== 'production';
  const value = raw.trim().toLowerCase();
  if (value !== 'true' && value !== 'false') {
    throw new Error('Variável MERCADOPAGO_TEST_MODE inválida. Use true ou false.');
  }
  if (nodeEnv === 'production' && value === 'true') {
    throw new Error('MERCADOPAGO_TEST_MODE=true não pode ser usado em produção.');
  }
  return value === 'true';
}

const nodeEnv = process.env.NODE_ENV || 'development';
const mercadoPagoTestMode = resolveMercadoPagoTestMode(process.env.MERCADOPAGO_TEST_MODE, nodeEnv);
const clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const ownerOrigin = process.env.OWNER_ORIGIN || 'http://localhost:5174';

export const env = {
  nodeEnv,
  port: numberFromEnv('PORT', 8080, 1, 65535),
  serveStatic: process.env.SERVE_STATIC === 'true',
  embeddedWorker: process.env.EMBEDDED_WORKER === 'true',
  clientDistDir: process.env.CLIENT_DIST_DIR || '../apps/client/dist',
  ownerDistDir: process.env.OWNER_DIST_DIR || '../apps/owner/dist',
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseSecretKey: process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  supabasePublishableKey: process.env.SUPABASE_PUBLISHABLE_KEY || '',
  authProvider: (process.env.AUTH_PROVIDER || 'firebase').toLowerCase(),
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID || '',
  firebaseClientEmail: process.env.FIREBASE_CLIENT_EMAIL || '',
  firebasePrivateKey: (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
  ownerEmails: (process.env.OWNER_EMAILS || '').split(',').map((v) => v.trim().toLowerCase()).filter(Boolean),
  devAuthEnabled: process.env.DEV_AUTH_ENABLED === 'true',
  devMockAi: process.env.DEV_MOCK_AI === 'true',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  geminiSoftwareModel: process.env.GEMINI_SOFTWARE_MODEL || 'gemini-3.8-flash',
  freeTrialHours: numberFromEnv('FREE_TRIAL_HOURS', 5, 1, 72),
  freeTrialVideoMaxSeconds: numberFromEnv('FREE_TRIAL_VIDEO_MAX_SECONDS', 3600, 60, 3600),
  paidPriceBrl: numberFromEnv('PAID_PLAN_PRICE_BRL', 180, 1, 100000),
  paidPlanDurationHours: numberFromEnv('PAID_PLAN_DURATION_HOURS', 720, 1, 8760),
  paidVideoMaxSeconds: numberFromEnv('PAID_VIDEO_MAX_SECONDS', 86400, 60, 86400),
  pixKey: process.env.PIX_KEY || '',
  pixReceiverName: process.env.PIX_RECEIVER_NAME || '',
  pixBankName: process.env.PIX_BANK_NAME || '',
  mercadoPagoClientId: process.env.MERCADOPAGO_CLIENT_ID || '',
  mercadoPagoClientSecret: process.env.MERCADOPAGO_CLIENT_SECRET || '',
  mercadoPagoRedirectUri: process.env.MERCADOPAGO_REDIRECT_URI || '',
  mercadoPagoWebhookUrl: process.env.MERCADOPAGO_WEBHOOK_URL || '',
  mercadoPagoWebhookSecret: process.env.MERCADOPAGO_WEBHOOK_SECRET || '',
  mercadoPagoTokenEncryptionKey: process.env.MERCADOPAGO_TOKEN_ENCRYPTION_KEY || '',
  mercadoPagoTestMode,
  videoProviderMode: process.env.VIDEO_PROVIDER_MODE || 'disabled',
  videoProviderUrl: process.env.VIDEO_PROVIDER_URL || '',
  videoProviderApiKey: process.env.VIDEO_PROVIDER_API_KEY || '',
  videoSegmentSeconds: numberFromEnv('VIDEO_SEGMENT_SECONDS', 8, 2, 60),
  videoStorageDir: process.env.VIDEO_STORAGE_DIR || './storage/videos',
  mockVideoMaxSeconds: numberFromEnv('MOCK_VIDEO_MAX_SECONDS', 120, 1, 120),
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
