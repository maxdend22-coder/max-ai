import type { Request, Response, NextFunction } from 'express';
import { authAdmin } from '../config/firebaseAdmin.js';
import { env } from '../config/env.js';
import { getRecord } from '../store.js';
import type { AuthUser, AuthedRequest } from '../types.js';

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
      if (!authAdmin) return res.status(503).json({ error: 'AUTH_NOT_CONFIGURED', message: 'Configure Firebase Authentication no backend.' });
      const header = req.header('authorization') || '';
      const token = header.startsWith('Bearer ') ? header.slice(7) : '';
      if (!token) return res.status(401).json({ error: 'AUTH_REQUIRED', message: 'Entre na sua conta para continuar.' });
      const decoded = await authAdmin.verifyIdToken(token);
      const email = (decoded.email || '').toLowerCase();
      const ownerClaim = decoded.role === 'owner' || decoded.owner === true || env.ownerEmails.includes(email);
      user = { uid: decoded.uid, email, role: ownerClaim ? 'owner' : 'client' };
    }

    // Apply owner-managed role or suspension state from database (never lets a non-owner escalate themselves via client headers).
    const stored = await getRecord('users', user.uid).catch(() => null);
    if (stored) {
      if (stored.disabled === true && user.role !== 'owner' && stored.role !== 'owner') {
        return res.status(403).json({ error: 'ACCOUNT_SUSPENDED', message: 'Sua conta foi suspensa pelo administrador.' });
      }
      if (!user.demo && stored.role === 'owner') {
        user.role = 'owner';
      }
      user.disabled = Boolean(stored.disabled);
    }

    (req as AuthedRequest).user = user;
    next();
  } catch {
    res.status(401).json({ error: 'INVALID_AUTH', message: 'Sua sessão expirou. Entre novamente.' });
  }
}

export function requireOwner(req: Request, res: Response, next: NextFunction) {
  if ((req as AuthedRequest).user?.role !== 'owner') {
    return res.status(403).json({ error: 'OWNER_ONLY', message: 'Acesso reservado ao proprietário.' });
  }
  next();
}
