import type { Request, Response, NextFunction } from 'express';
import { authAdmin } from '../config/firebaseAdmin.js';
import { env } from '../config/env.js';
import { getRecord, setRecord, storeMode } from '../store.js';
import type { AuthUser, AuthedRequest } from '../types.js';

export async function verifySupabaseAccessToken(token: string): Promise<{ uid: string; email: string }> {
  if (!env.supabaseUrl || !env.supabasePublishableKey) {
    throw Object.assign(new Error('Supabase Auth não está configurado no backend.'), { status: 503, code: 'AUTH_NOT_CONFIGURED' });
  }
  const response = await fetch(`${env.supabaseUrl.replace(/\/$/, '')}/auth/v1/user`, {
    method: 'GET',
    headers: {
      apikey: env.supabasePublishableKey,
      authorization: `Bearer ${token}`,
    },
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 401 || response.status === 403) {
    throw Object.assign(new Error('Sua sessão expirou. Entre novamente.'), { status: 401, code: 'INVALID_AUTH' });
  }
  if (!response.ok) {
    throw Object.assign(new Error('O serviço de autenticação está indisponível no momento.'), { status: 503, code: 'AUTH_PROVIDER_UNAVAILABLE' });
  }
  const data = await response.json() as { id?: unknown; email?: unknown };
  if (typeof data.id !== 'string' || !data.id || typeof data.email !== 'string' || !data.email) {
    throw Object.assign(new Error('A autenticação não retornou uma identidade válida.'), { status: 401, code: 'INVALID_AUTH' });
  }
  return { uid: data.id, email: data.email.toLowerCase() };
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const demoUid = req.header('x-demo-user');
    let user: AuthUser | null = null;

    if (env.nodeEnv !== 'production' && env.devAuthEnabled && demoUid) {
      const demoRole = req.header('x-demo-role') === 'owner' ? 'owner' : 'client';
      user = {
        uid: demoUid.slice(0, 80),
        email: demoRole === 'owner' ? 'owner@demo.local' : 'cliente@demo.local',
        role: demoRole,
        demo: true,
      };
    } else {
      const header = req.header('authorization') || '';
      const token = header.startsWith('Bearer ') ? header.slice(7) : '';
      if (!token) return res.status(401).json({ error: 'AUTH_REQUIRED', message: 'Entre na sua conta para continuar.' });

      if (env.authProvider === 'supabase') {
        const identity = await verifySupabaseAccessToken(token);
        const ownerClaim = env.ownerEmails.includes(identity.email);
        user = { uid: identity.uid, email: identity.email, role: ownerClaim ? 'owner' : 'client' };
      } else {
        if (!authAdmin) return res.status(503).json({ error: 'AUTH_NOT_CONFIGURED', message: 'Configure Firebase Authentication no backend.' });
        const decoded = await authAdmin.verifyIdToken(token);
        const email = (decoded.email || '').toLowerCase();
        // Somente a allowlist gerenciada no backend pode conceder o painel; claims antigos não bastam.
        const ownerClaim = env.ownerEmails.includes(email);
        user = { uid: decoded.uid, email, role: ownerClaim ? 'owner' : 'client' };
      }
    }

    // Never authenticate against ephemeral filesystem storage in a hosted production deployment.
    if (!user.demo && env.nodeEnv === 'production' && storeMode().startsWith('arquivo local')) {
      return res.status(503).json({
        error: 'PERSISTENT_STORAGE_NOT_CONFIGURED',
        message: 'O armazenamento persistente ainda não está configurado. Tente novamente após a configuração do backend.',
      });
    }

    // Profile lookup is security-sensitive: storage errors must fail closed, not silently bypass suspensions.
    let stored: Record<string, any> | null;
    try {
      stored = await getRecord('users', user.uid);
    } catch {
      return res.status(503).json({ error: 'USER_PROFILE_UNAVAILABLE', message: 'Não foi possível validar o perfil da conta. Tente novamente.' });
    }

    // O perfil persistido nunca concede privilégio. Somente token assinado e OWNER_EMAILS
    // determinam o papel; alinhe o registro para evitar que um owner antigo sobreviva à allowlist.
    if (!user.demo && stored && stored.role !== user.role) {
      try {
        await setRecord('users', user.uid, { role: user.role }, true);
        stored = { ...stored, role: user.role };
      } catch {
        return res.status(503).json({ error: 'USER_PROFILE_ROLE_SYNC_FAILED', message: 'Não foi possível sincronizar as permissões da conta. Tente novamente.' });
      }
    }
    if (stored?.disabled === true && user.role !== 'owner') {
      return res.status(403).json({ error: 'ACCOUNT_SUSPENDED', message: 'Sua conta foi suspensa pelo administrador.' });
    }
    user.disabled = Boolean(stored?.disabled);

    // Create the initial user record only after the identity provider has verified the account.
    // A public signup is always a client; only the server-side OWNER_EMAILS allowlist grants owner.
    if (!user.demo && !stored) {
      try {
        await setRecord('users', user.uid, {
          uid: user.uid,
          email: user.email,
          role: user.role,
          disabled: false,
          createdAt: Date.now(),
        }, false);
      } catch {
        return res.status(503).json({ error: 'USER_PROFILE_CREATE_FAILED', message: 'Não foi possível inicializar o perfil da conta. Tente novamente.' });
      }
    }

    (req as AuthedRequest).user = user;
    next();
  } catch (error: any) {
    const status = Number(error?.status) || 401;
    const code = typeof error?.code === 'string' ? error.code : 'INVALID_AUTH';
    const message = status >= 500
      ? (error?.message || 'O serviço de autenticação está indisponível.')
      : 'Sua sessão expirou. Entre novamente.';
    res.status(status).json({ error: code, message });
  }
}

export function requireOwner(req: Request, res: Response, next: NextFunction) {
  if ((req as AuthedRequest).user?.role !== 'owner') {
    return res.status(403).json({ error: 'OWNER_ONLY', message: 'Acesso reservado ao proprietário.' });
  }
  next();
}
