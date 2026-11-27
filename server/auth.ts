import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { getAtlasDb, getMongoConfig } from './db.ts';

export type StaffRole = 'admin' | 'staff';

interface StoredUserCredential {
  _id: string; // normalized lowercase username
  username: string;
  fullName: string;
  role: StaffRole;
  salt: string;
  passwordHash: string;
  createdAt: number;
}

interface SessionTokenPayload {
  sub: string;
  name: string;
  role: StaffRole;
  jti: string;
  iat: number;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  authUser?: {
    username: string;
    fullName: string;
    role: StaffRole;
    jti: string;
  };
}

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOGIN_RATE_LIMIT_MAX = 15;
const REGISTER_RATE_LIMIT_MAX = 10;

// Ephemeral fallback signing key in memory if SESSION_SECRET is unset
const SIGNING_KEY =
  (process.env.SESSION_SECRET ?? '').trim() || crypto.randomBytes(32).toString('hex');

// In-memory account store when MongoDB Atlas is not yet configured (also serves as local cache)
const memoryUsers = new Map<string, StoredUserCredential>();

// Revoked token JTIs (pruned automatically as tokens expire)
const revokedJtis = new Map<string, number>();

// Per-IP rate limiters
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const registerAttempts = new Map<string, { count: number; resetAt: number }>();

export const AuthRegisterSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(60, 'Full name must be 60 characters or fewer'),
  username: z
    .string()
    .trim()
    .min(2, 'Username must be at least 2 characters')
    .max(40, 'Username must be 40 characters or fewer')
    .regex(
      /^[a-zA-Z0-9._-]+$/,
      'Username can only contain letters, numbers, dots, underscores, and hyphens',
    ),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters')
    .max(128, 'Password is too long'),
});

export const AuthLoginSchema = z.object({
  username: z.string().trim().min(1, 'Username is required').max(40),
  password: z.string().min(1, 'Password is required').max(128),
});

function getEnvAdminConfig(): { configured: boolean; username: string; passcode: string } {
  const passcode = (process.env.ADMIN_PASSCODE ?? '').trim();
  const username = (process.env.ADMIN_USERNAME ?? 'admin').trim() || 'admin';
  return {
    configured: passcode.length > 0,
    username,
    passcode,
  };
}

function hashPasswordScrypt(password: string, salt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(derivedKey.toString('hex'));
    });
  });
}

function timingSafeCompareText(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

async function verifyScryptPassword(
  password: string,
  salt: string,
  expectedHexHash: string,
): Promise<boolean> {
  const actualHex = await hashPasswordScrypt(password, salt);
  const actualBuf = Buffer.from(actualHex, 'hex');
  const expectedBuf = Buffer.from(expectedHexHash, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

async function findStoredUser(usernameLower: string): Promise<StoredUserCredential | null> {
  const { configured } = getMongoConfig();
  if (configured) {
    try {
      const db = await getAtlasDb();
      const doc = await db.collection<StoredUserCredential>('auth_users').findOne({
        _id: usernameLower,
      });
      if (doc) {
        memoryUsers.set(usernameLower, doc);
        return doc;
      }
    } catch {
      // Fall back to in-memory cache if Atlas is temporarily unreachable
    }
  }

  return memoryUsers.get(usernameLower) ?? null;
}

async function countStoredUsers(): Promise<number> {
  const { configured } = getMongoConfig();
  if (configured) {
    try {
      const db = await getAtlasDb();
      const count = await db.collection<StoredUserCredential>('auth_users').countDocuments();
      return Math.max(count, memoryUsers.size);
    } catch {
      // Fall back to in-memory count
    }
  }

  return memoryUsers.size;
}

export async function getAuthStatus(): Promise<{
  hasAccounts: boolean;
  envAdminConfigured: boolean;
}> {
  const envCfg = getEnvAdminConfig();
  const userCount = await countStoredUsers();

  return {
    hasAccounts: envCfg.configured || userCount > 0,
    envAdminConfigured: envCfg.configured,
  };
}

export async function registerUserAccount(
  fullName: string,
  username: string,
  password: string,
): Promise<
  | { ok: true; username: string; fullName: string; role: StaffRole }
  | { ok: false; status: number; error: string }
> {
  const normalizedId = username.toLowerCase();
  const envCfg = getEnvAdminConfig();

  if (envCfg.configured && normalizedId === envCfg.username.toLowerCase()) {
    return {
      ok: false,
      status: 409,
      error: 'That username is reserved for the server admin account.',
    };
  }

  const existing = await findStoredUser(normalizedId);
  if (existing) {
    return {
      ok: false,
      status: 409,
      error: 'That username is already taken. Please choose another.',
    };
  }

  const existingCount = await countStoredUsers();
  const role: StaffRole = existingCount === 0 && !envCfg.configured ? 'admin' : 'staff';

  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = await hashPasswordScrypt(password, salt);

  const record: StoredUserCredential = {
    _id: normalizedId,
    username,
    fullName,
    role,
    salt,
    passwordHash,
    createdAt: Date.now(),
  };

  const { configured } = getMongoConfig();
  if (configured) {
    try {
      const db = await getAtlasDb();
      // Atomic insertOne prevents duplicate username races
      await db.collection<StoredUserCredential>('auth_users').insertOne(record);
    } catch (err: unknown) {
      const code = (err as { code?: number } | null)?.code;
      if (code === 11000) {
        return {
          ok: false,
          status: 409,
          error: 'That username is already taken. Please choose another.',
        };
      }
      // If Atlas is unreachable right now, keep the account in memory for this session
    }
  }

  memoryUsers.set(normalizedId, record);

  return {
    ok: true,
    username: record.username,
    fullName: record.fullName,
    role: record.role,
  };
}

export async function verifyCredentials(
  username: string,
  password: string,
): Promise<
  | { ok: true; username: string; fullName: string; role: StaffRole }
  | { ok: false; error: string }
> {
  const normalizedId = username.toLowerCase();
  const envCfg = getEnvAdminConfig();

  // Configured ADMIN_PASSCODE always takes precedence for the admin username
  if (envCfg.configured && normalizedId === envCfg.username.toLowerCase()) {
    const passMatches = timingSafeCompareText(password, envCfg.passcode);
    if (passMatches) {
      return {
        ok: true,
        username: envCfg.username,
        fullName: 'Administrator',
        role: 'admin',
      };
    }
    return { ok: false, error: 'Invalid username or password.' };
  }

  const stored = await findStoredUser(normalizedId);
  if (!stored) {
    return { ok: false, error: 'Invalid username or password.' };
  }

  const passMatches = await verifyScryptPassword(password, stored.salt, stored.passwordHash);
  if (passMatches) {
    return {
      ok: true,
      username: stored.username,
      fullName: stored.fullName,
      role: stored.role,
    };
  }

  return { ok: false, error: 'Invalid username or password.' };
}

export function issueSessionToken(user: {
  username: string;
  fullName: string;
  role: StaffRole;
}): { token: string; expiresAt: number } {
  const now = Date.now();
  const payload: SessionTokenPayload = {
    sub: user.username,
    name: user.fullName,
    role: user.role,
    jti: crypto.randomUUID(),
    iat: now,
    exp: now + TOKEN_TTL_MS,
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SIGNING_KEY)
    .update(encodedPayload)
    .digest('base64url');

  return {
    token: `${encodedPayload}.${signature}`,
    expiresAt: payload.exp,
  };
}

export function verifySessionToken(token: string): SessionTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SIGNING_KEY)
    .update(encodedPayload)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8'),
    ) as Partial<SessionTokenPayload>;

    if (
      typeof parsed.sub !== 'string' ||
      typeof parsed.name !== 'string' ||
      (parsed.role !== 'admin' && parsed.role !== 'staff') ||
      typeof parsed.jti !== 'string' ||
      typeof parsed.exp !== 'number' ||
      typeof parsed.iat !== 'number'
    ) {
      return null;
    }

    const now = Date.now();
    if (parsed.exp <= now) return null;
    if (revokedJtis.has(parsed.jti)) return null;

    return {
      sub: parsed.sub,
      name: parsed.name,
      role: parsed.role,
      jti: parsed.jti,
      iat: parsed.iat,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function revokeSessionToken(jti: string, expiresAt: number): void {
  const now = Date.now();
  for (const [id, exp] of revokedJtis.entries()) {
    if (exp <= now) revokedJtis.delete(id);
  }
  revokedJtis.set(jti, expiresAt);
}

function checkRateLimit(
  bucket: Map<string, { count: number; resetAt: number }>,
  ip: string,
  maxAttempts: number,
): { allowed: boolean; retryAfterSeconds?: number } {
  const now = Date.now();
  const entry = bucket.get(ip);

  if (!entry || entry.resetAt <= now) {
    bucket.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true };
  }

  if (entry.count >= maxAttempts) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }

  entry.count += 1;
  return { allowed: true };
}

export function checkLoginRateLimit(ip: string): { allowed: boolean; retryAfterSeconds?: number } {
  return checkRateLimit(loginAttempts, ip, LOGIN_RATE_LIMIT_MAX);
}

export function clearLoginRateLimit(ip: string): void {
  loginAttempts.delete(ip);
}

export function checkRegisterRateLimit(
  ip: string,
): { allowed: boolean; retryAfterSeconds?: number } {
  return checkRateLimit(registerAttempts, ip, REGISTER_RATE_LIMIT_MAX);
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.get('authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const rawToken = authHeader.slice('Bearer '.length).trim();
  const payload = verifySessionToken(rawToken);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session' });
    return;
  }

  req.authUser = {
    username: payload.sub,
    fullName: payload.name,
    role: payload.role,
    jti: payload.jti,
  };
  next();
}
