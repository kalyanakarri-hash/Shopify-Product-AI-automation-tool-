import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';
import { AuthUser, UserRole } from '../types/index.js';

interface StoredUser extends AuthUser {
  passwordHash: string;
}

const DEFAULT_USERS: StoredUser[] = [
  {
    id: 'usr-admin',
    email: 'admin@storeops.local',
    name: 'Catalog Admin',
    role: 'admin',
    passwordHash: bcrypt.hashSync('admin123', 8),
  },
  {
    id: 'usr-ops',
    email: 'ops@storeops.local',
    name: 'Project Manager (Ops)',
    role: 'ops',
    passwordHash: bcrypt.hashSync('ops123', 8),
  },
  {
    id: 'usr-dev',
    email: 'dev@storeops.local',
    name: 'Shopify Developer',
    role: 'developer',
    passwordHash: bcrypt.hashSync('dev123', 8),
  },
  {
    id: 'usr-viewer',
    email: 'viewer@storeops.local',
    name: 'Export Viewer',
    role: 'viewer',
    passwordHash: bcrypt.hashSync('viewer123', 8),
  },
];

export function authenticateCredentials(
  email: string,
  password: string
): { token: string; user: AuthUser } | null {
  const user = DEFAULT_USERS.find(
    (u) => u.email.toLowerCase() === email.trim().toLowerCase()
  );
  if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
    return null;
  }
  const safeUser: AuthUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };
  const token = jwt.sign(safeUser, env.jwtSecret, { expiresIn: '24h' });
  return { token, user: safeUser };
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
    req.user = decoded;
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
