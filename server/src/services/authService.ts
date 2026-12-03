import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuid } from 'uuid';
import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';
import { stateStore } from '../store/stateStore.js';
import { AuthUser, StoredUser, UserRole } from '../types/index.js';

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 10;
const failedLoginMap = new Map<string, { count: number; firstAttemptAt: number }>();

export function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

export function checkLoginRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
  const entry = failedLoginMap.get(ip);
  if (!entry) return { allowed: true };
  const elapsed = Date.now() - entry.firstAttemptAt;
  if (elapsed > LOGIN_WINDOW_MS) {
    failedLoginMap.delete(ip);
    return { allowed: true };
  }
  if (entry.count >= MAX_FAILED_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((LOGIN_WINDOW_MS - elapsed) / 1000),
    };
  }
  return { allowed: true };
}

export function recordFailedLogin(ip: string) {
  const now = Date.now();
  const entry = failedLoginMap.get(ip);
  if (!entry || now - entry.firstAttemptAt > LOGIN_WINDOW_MS) {
    failedLoginMap.set(ip, { count: 1, firstAttemptAt: now });
  } else {
    entry.count += 1;
  }
}

export function clearFailedLogins(ip: string) {
  failedLoginMap.delete(ip);
}

export function sanitizeUser(u: StoredUser) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    active: u.active,
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt,
  };
}

export function authenticateCredentials(
  email: string,
  password: string
): { token: string; user: AuthUser } | { error: string } {
  const user = stateStore.getUserByEmail(email);
  if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
    return { error: 'Invalid credentials.' };
  }
  if (!user.active) {
    return { error: 'Account is disabled. Contact an administrator.' };
  }

  user.lastLoginAt = new Date().toISOString();
  stateStore.upsertUser(user);

  const safeUser: AuthUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };
  const token = jwt.sign(safeUser, env.jwtSecret, { expiresIn: '12h' });
  return { token, user: safeUser };
}

export function createUserAccount(input: {
  email: string;
  name: string;
  role: UserRole;
  password: string;
}): StoredUser {
  const existing = stateStore.getUserByEmail(input.email);
  if (existing) {
    throw new Error('A user with this email already exists.');
  }
  const user: StoredUser = {
    id: `usr-${uuid().slice(0, 8)}`,
    email: input.email.trim().toLowerCase(),
    name: input.name.trim(),
    role: input.role,
    passwordHash: bcrypt.hashSync(input.password, 10),
    active: true,
    createdAt: new Date().toISOString(),
  };
  return stateStore.upsertUser(user);
}

export function updateUserAccount(
  userId: string,
  patch: { name?: string; role?: UserRole; active?: boolean; newPassword?: string }
): StoredUser {
  const existing = stateStore.getUserById(userId);
  if (!existing) {
    throw new Error('User not found.');
  }
  const updated: StoredUser = {
    ...existing,
    name: patch.name !== undefined ? patch.name.trim() : existing.name,
    role: patch.role !== undefined ? patch.role : existing.role,
    active: patch.active !== undefined ? patch.active : existing.active,
    passwordHash: patch.newPassword
      ? bcrypt.hashSync(patch.newPassword, 10)
      : existing.passwordHash,
  };
  return stateStore.upsertUser(updated);
}

export function changeUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string
): void {
  const existing = stateStore.getUserById(userId);
  if (!existing) {
    throw new Error('User not found.');
  }
  if (!bcrypt.compareSync(currentPassword, existing.passwordHash)) {
    throw new Error('Current password is incorrect.');
  }
  existing.passwordHash = bcrypt.hashSync(newPassword, 10);
  stateStore.upsertUser(existing);
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  const tokenFromHeader = header.startsWith('Bearer ') ? header.slice(7) : '';
  const tokenFromQuery = typeof req.query.token === 'string' ? req.query.token : '';
  const token = tokenFromHeader || tokenFromQuery;

  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please log in.' });
    return;
  }

  try {
    const decoded = jwt.verify(token, env.jwtSecret) as AuthUser;
    const stored = stateStore.getUserById(decoded.id);
    if (!stored || !stored.active) {
      res.status(401).json({ error: 'Account disabled or no longer active.' });
      return;
    }
    req.user = {
      id: stored.id,
      email: stored.email,
      name: stored.name,
      role: stored.role,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session token.' });
  }
}

export function requireRoles(...allowed: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowed.includes(req.user.role)) {
      res.status(403).json({
        error: `Insufficient permissions. Required role: ${allowed.join(' or ')}.`,
      });
      return;
    }
    next();
  };
}
