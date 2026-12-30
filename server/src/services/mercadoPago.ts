import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { env } from '../config/env.js';
import { deleteRecord, getRecord, setRecord } from '../store.js';

type MercadoPagoTokenBundle = {
  access_token: string;
  refresh_token: string;
  user_id: string | number;
  expires_in: number;
  public_key?: string;
  live_mode?: boolean;
  expires_at?: number;
};

type MercadoPagoConnection = {
  provider: 'mercadopago';
  accountId: string;
  liveMode: boolean;
  encryptedTokens: string;
  expiresAt: number;
  connectedAt: number;
  updatedAt: number;
};

function getEncryptionKey(value = env.mercadoPagoTokenEncryptionKey): Buffer {
  if (!/^[a-f0-9]{64}$/i.test(value)) {
    throw new Error('A chave de criptografia do Mercado Pago não está configurada corretamente no backend.');
  }
  return Buffer.from(value, 'hex');
}

export function encryptSecret(value: string, keyHex = env.mercadoPagoTokenEncryptionKey): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', getEncryptionKey(keyHex), iv);
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString('base64url'), tag.toString('base64url'), ciphertext.toString('base64url')].join('.');
}

export function decryptSecret(value: string, keyHex = env.mercadoPagoTokenEncryptionKey): string {
  const [ivValue, tagValue, ciphertextValue] = String(value || '').split('.');
  if (!ivValue || !tagValue || !ciphertextValue) throw new Error('Credencial do Mercado Pago armazenada em formato inválido.');
  const decipher = createDecipheriv('aes-256-gcm', getEncryptionKey(keyHex), Buffer.from(ivValue, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagValue, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextValue, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}

export function verifyMercadoPagoWebhookSignature(
  signature: string | undefined,
  requestId: string | undefined,
  dataId: string | undefined,
  secret = env.mercadoPagoWebhookSecret,
): boolean {
  if (!signature || !requestId || !dataId || !secret) return false;
  const fields = new Map<string, string>();
  for (const piece of signature.split(',')) {
    const separator = piece.indexOf('=');
    if (separator < 1) continue;
    fields.set(piece.slice(0, separator).trim(), piece.slice(separator + 1).trim());
  }
  const timestamp = fields.get('ts');
  const provided = fields.get('v1');
  if (!timestamp || !provided || !/^[a-f0-9]{64}$/i.test(provided)) return false;
  const manifest = 'id:' + String(dataId).toLowerCase() + ';request-id:' + requestId + ';ts:' + timestamp + ';';
  const expected = createHmac('sha256', secret).update(manifest).digest();
  const received = Buffer.from(provided, 'hex');
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export function isValidBrazilianCpf(value: string): boolean {
  const cpf = String(value || '').replace(/\D/g, '');
  if (!/^\d{11}$/.test(cpf) || /(\d)\1{10}/.test(cpf)) return false;
  const digits = cpf.split('').map(Number);
  const firstSum = digits.slice(0, 9).reduce((sum, digit, index) => sum + digit * (10 - index), 0);
  const firstCheck = (firstSum * 10) % 11 % 10;
  const secondSum = digits.slice(0, 10).reduce((sum, digit, index) => sum + digit * (11 - index), 0);
  const secondCheck = (secondSum * 10) % 11 % 10;
  return firstCheck === digits[9] && secondCheck === digits[10];
}

function credentialsConfigured() {
  return Boolean(
    env.mercadoPagoClientId
    && env.mercadoPagoClientSecret
    && env.mercadoPagoRedirectUri.startsWith('https://')
    && /^[a-f0-9]{64}$/i.test(env.mercadoPagoTokenEncryptionKey),
  );
}

export async function getMercadoPagoConnectionStatus() {
  const connection = await getRecord('integrations', 'mercadopago_connection') as MercadoPagoConnection | null;
  const connected = Boolean(connection?.encryptedTokens && connection.accountId);
  const configured = credentialsConfigured();
  const webhookConfigured = Boolean(
    env.mercadoPagoWebhookSecret
    && env.mercadoPagoWebhookUrl.startsWith('https://'),
  );
  return {
    provider: 'mercadopago',
    credentialsConfigured: configured,
    webhookConfigured,
    connected,
    ready: configured && webhookConfigured && connected,
    canConnect: configured,
    accountId: connection?.accountId || null,
    liveMode: typeof connection?.liveMode === 'boolean' ? connection.liveMode : null,
    connectedAt: connection?.connectedAt || null,
  };
}

export function buildMercadoPagoAuthorizationUrl(input: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}): string {
  const authorization = new URL('https://auth.mercadopago.com/authorization');
  authorization.searchParams.set('client_id', input.clientId);
  authorization.searchParams.set('response_type', 'code');
  authorization.searchParams.set('platform_id', 'mp');
  authorization.searchParams.set('redirect_uri', input.redirectUri);
  authorization.searchParams.set('state', input.state);
  authorization.searchParams.set('scope', 'offline_access');
  authorization.searchParams.set('code_challenge', input.codeChallenge);
  authorization.searchParams.set('code_challenge_method', 'S256');
  return authorization.toString();
}

export async function createMercadoPagoConnectUrl(ownerUid: string): Promise<string> {
  if (!credentialsConfigured()) {
    throw Object.assign(new Error('Faltam as credenciais seguras do aplicativo Mercado Pago no backend.'), {
      status: 503,
      code: 'MERCADOPAGO_APP_NOT_CONFIGURED',
    });
  }
  const state = randomBytes(32).toString('base64url');
  const codeVerifier = randomBytes(32).toString('base64url');
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
  const createdAt = Date.now();
  await setRecord('integrations', 'mercadopago_oauth_state_' + state, {
    state,
    ownerUid,
    codeVerifier,
    createdAt,
    expiresAt: createdAt + 10 * 60 * 1000,
  }, false);

  return buildMercadoPagoAuthorizationUrl({
    clientId: env.mercadoPagoClientId,
    redirectUri: env.mercadoPagoRedirectUri,
    state,
    codeChallenge,
  });
}

async function requestOAuthToken(payload: Record<string, string>): Promise<MercadoPagoTokenBundle> {
  const response = await fetch('https://api.mercadopago.com/oauth/token', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15_000),
  });
  const data = await response.json().catch(() => ({})) as Record<string, any>;
  if (!response.ok) {
    throw Object.assign(new Error('O Mercado Pago recusou a autorização. Confira as credenciais e a URL de redirecionamento cadastrada.'), {
      status: 502,
      code: 'MERCADOPAGO_OAUTH_FAILED',
    });
  }
  if (!data.access_token || !data.refresh_token || !data.user_id || !Number(data.expires_in)) {
    throw Object.assign(new Error('O Mercado Pago retornou uma autorização incompleta.'), {
      status: 502,
      code: 'MERCADOPAGO_OAUTH_INVALID_RESPONSE',
    });
  }
  return data as MercadoPagoTokenBundle;
}

export async function completeMercadoPagoOAuth(code: string, state: string): Promise<{ ownerUid: string }> {
  if (!code || !state || !credentialsConfigured()) {
    throw Object.assign(new Error('Retorno OAuth inválido ou aplicativo Mercado Pago não configurado.'), {
      status: 400,
      code: 'MERCADOPAGO_OAUTH_INVALID',
    });
  }
  const stateId = 'mercadopago_oauth_state_' + state;
  const pending = await getRecord('integrations', stateId);
  if (!pending || pending.state !== state || !pending.ownerUid || !pending.codeVerifier || Number(pending.expiresAt) < Date.now()) {
    await deleteRecord('integrations', stateId);
    throw Object.assign(new Error('A autorização expirou ou não corresponde a uma solicitação iniciada neste painel. Tente conectar novamente.'), {
      status: 400,
      code: 'MERCADOPAGO_OAUTH_STATE_INVALID',
    });
  }
  const owner = await getRecord('users', String(pending.ownerUid));
  if (!owner || owner.role !== 'owner' || owner.disabled === true) {
    await deleteRecord('integrations', stateId);
    throw Object.assign(new Error('A conta que iniciou a conexão não possui mais permissão de proprietário.'), {
      status: 403,
      code: 'MERCADOPAGO_OWNER_NOT_AUTHORIZED',
    });
  }
  await deleteRecord('integrations', stateId);

  const tokens = await requestOAuthToken({
    client_id: env.mercadoPagoClientId,
    client_secret: env.mercadoPagoClientSecret,
    code,
    code_verifier: String(pending.codeVerifier),
    grant_type: 'authorization_code',
    redirect_uri: env.mercadoPagoRedirectUri,
    test_token: env.mercadoPagoTestMode ? 'true' : 'false',
  });
  const now = Date.now();
  const bundle: MercadoPagoTokenBundle = {
    ...tokens,
    expires_at: now + Number(tokens.expires_in) * 1000,
  };
  const connection: MercadoPagoConnection = {
    provider: 'mercadopago',
    accountId: String(tokens.user_id),
    liveMode: tokens.live_mode === true,
    encryptedTokens: encryptSecret(JSON.stringify(bundle)),
    expiresAt: Number(bundle.expires_at),
    connectedAt: now,
    updatedAt: now,
  };
  await setRecord('integrations', 'mercadopago_connection', connection, true);
  return { ownerUid: String(pending.ownerUid) };
}

async function getStoredConnection(): Promise<{ connection: MercadoPagoConnection; tokens: MercadoPagoTokenBundle }> {
  const connection = await getRecord('integrations', 'mercadopago_connection') as MercadoPagoConnection | null;
  if (!connection?.encryptedTokens) {
    throw Object.assign(new Error('A conta de recebimento do Mercado Pago ainda não foi conectada pelo proprietário.'), {
      status: 503,
      code: 'MERCADOPAGO_NOT_CONNECTED',
    });
  }
  const tokens = JSON.parse(decryptSecret(connection.encryptedTokens)) as MercadoPagoTokenBundle;
  return { connection, tokens };
}

export async function getMercadoPagoAccessToken(): Promise<string> {
  const { connection, tokens } = await getStoredConnection();
  if (Number(tokens.expires_at || connection.expiresAt) > Date.now() + 120_000) return tokens.access_token;
  if (!tokens.refresh_token || !credentialsConfigured()) {
    throw Object.assign(new Error('A autorização do Mercado Pago expirou. Reconecte a conta pelo painel do proprietário.'), {
      status: 503,
      code: 'MERCADOPAGO_REAUTH_REQUIRED',
    });
  }
  const refreshed = await requestOAuthToken({
    client_id: env.mercadoPagoClientId,
    client_secret: env.mercadoPagoClientSecret,
    refresh_token: tokens.refresh_token,
    grant_type: 'refresh_token',
  });
  const now = Date.now();
  const bundle: MercadoPagoTokenBundle = {
    ...refreshed,
    expires_at: now + Number(refreshed.expires_in) * 1000,
  };
  await setRecord('integrations', 'mercadopago_connection', {
    ...connection,
    accountId: String(refreshed.user_id),
    liveMode: refreshed.live_mode === true,
    encryptedTokens: encryptSecret(JSON.stringify(bundle)),
    expiresAt: Number(bundle.expires_at),
    updatedAt: now,
  }, false);
  return bundle.access_token;
}

async function mercadoPagoRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const accessToken = await getMercadoPagoAccessToken();
  const response = await fetch('https://api.mercadopago.com' + path, {
    ...init,
    headers: {
      authorization: 'Bearer ' + accessToken,
      accept: 'application/json',
      'content-type': 'application/json',
      ...(init.headers || {}),
    },
    signal: init.signal || AbortSignal.timeout(20_000),
  });
  const data = await response.json().catch(() => ({})) as Record<string, any>;
  if (!response.ok) {
    throw Object.assign(new Error('Falha ao consultar o Mercado Pago (HTTP ' + response.status + '). Confira a conexão da conta de recebimento.'), {
      status: 502,
      code: 'MERCADOPAGO_API_ERROR',
    });
  }
  return data as T;
}

export async function createMercadoPagoPixPayment(input: {
  paymentId: string;
  amount: number;
  email: string;
  cpf: string;
}) {
  const status = await getMercadoPagoConnectionStatus();
  if (!status.ready) {
    throw Object.assign(new Error('A conta Mercado Pago está conectada, mas a configuração segura de notificações ainda não foi concluída.'), {
      status: 503,
      code: 'MERCADOPAGO_NOT_READY',
    });
  }
  const cpf = String(input.cpf || '').replace(/\D/g, '');
  if (!isValidBrazilianCpf(cpf)) {
    throw Object.assign(new Error('Informe um CPF válido para emitir o Pix.'), {
      status: 400,
      code: 'INVALID_PAYER_IDENTIFICATION',
    });
  }
  const expiration = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const data = await mercadoPagoRequest<Record<string, any>>('/v1/payments', {
    method: 'POST',
    headers: { 'X-Idempotency-Key': input.paymentId },
    body: JSON.stringify({
      transaction_amount: Number(input.amount.toFixed(2)),
      description: 'Assinatura MAX AI Completo - 30 dias',
      payment_method_id: 'pix',
      external_reference: input.paymentId,
      notification_url: env.mercadoPagoWebhookUrl,
      date_of_expiration: expiration,
      payer: {
        email: input.email,
        identification: { type: 'CPF', number: cpf },
      },
    }),
  });
  const transaction = data.point_of_interaction?.transaction_data || {};
  if (!data.id || !transaction.qr_code || !transaction.qr_code_base64) {
    throw Object.assign(new Error('O Mercado Pago não retornou os dados do Pix. Nenhuma ativação foi realizada.'), {
      status: 502,
      code: 'MERCADOPAGO_PIX_RESPONSE_INVALID',
    });
  }
  return {
    providerPaymentId: String(data.id),
    providerStatus: String(data.status || 'pending'),
    qrCode: String(transaction.qr_code),
    qrCodeBase64: String(transaction.qr_code_base64),
    ticketUrl: transaction.ticket_url ? String(transaction.ticket_url) : null,
    expiresAt: data.date_of_expiration ? Date.parse(data.date_of_expiration) : Date.parse(expiration),
  };
}

export async function getMercadoPagoPayment(paymentId: string): Promise<Record<string, any>> {
  if (!/^\d{1,30}$/.test(String(paymentId))) {
    throw Object.assign(new Error('Identificador de pagamento Mercado Pago inválido.'), { status: 400, code: 'INVALID_PROVIDER_PAYMENT_ID' });
  }
  return mercadoPagoRequest<Record<string, any>>('/v1/payments/' + encodeURIComponent(paymentId), { method: 'GET' });
}

export async function getMercadoPagoConnectedAccountId(): Promise<string | null> {
  const connection = await getRecord('integrations', 'mercadopago_connection') as MercadoPagoConnection | null;
  return connection?.accountId || null;
}
