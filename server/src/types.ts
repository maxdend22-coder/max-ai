import type { Request } from 'express';

export type PlanId = 'TRIAL' | 'BRONZE' | 'SILVER' | 'GOLD' | 'DIAMOND' | 'VIDEO_PRO' | 'FREE_EXPIRED';
export type FeatureMode = 'general' | 'video' | 'programming' | 'creative' | 'master';
export interface AuthUser { uid: string; email: string; role: 'owner' | 'client'; demo?: boolean; disabled?: boolean; }
export interface AuthedRequest extends Request { user?: AuthUser; }
