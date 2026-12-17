import { HttpException, HttpStatus, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import * as jwt from 'jsonwebtoken';

// OWASP's 32 MiB scrypt profile keeps per-request Basic authentication bounded.
const SCRYPT = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const HASH_PREFIX = 'scrypt$32768$8$3';

if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || !process.env.JWT_REFRESH_SECRET)) {
  throw new Error('JWT_SECRET and JWT_REFRESH_SECRET must be set in production');
}

const JWT_SECRET = process.env.JWT_SECRET || 'dev-chat-app-jwt-secret-key-change-in-prod';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'dev-chat-app-refresh-secret-key-change-in-prod';
const ACCESS_TOKEN_EXPIRATION = '15m';
const REFRESH_TOKEN_EXPIRATION = '30d';

const authAttempts = new Map<string, { expiresAt: number; count: number }>();
let nextAuthCleanup = 0;

export function enforceAuthRateLimit(ip: string, limit = 20, windowMs = 60_000): void {
  const now = Date.now();
  if (now >= nextAuthCleanup) {
    for (const [key, entry] of authAttempts) {
      if (entry.expiresAt <= now) authAttempts.delete(key);
    }
    nextAuthCleanup = now + windowMs;
  }
  let entry = authAttempts.get(ip);
  if (!entry || entry.expiresAt <= now) {
    if (!entry && authAttempts.size >= 10_000) {
      throw new HttpException('Too many authentication attempts. Please try again in a minute.', HttpStatus.TOO_MANY_REQUESTS);
    }
    entry = { expiresAt: now + windowMs, count: 0 };
    authAttempts.set(ip, entry);
  }
  if (++entry.count > limit) {
    throw new HttpException('Too many authentication attempts. Please try again in a minute.', HttpStatus.TOO_MANY_REQUESTS);
  }
}

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 32, SCRYPT, (error, key) => error ? reject(error) : resolve(key));
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `${HASH_PREFIX}$${salt.toString('hex')}$${key.toString('hex')}`;
}

export async function verifyPassword(password: string, encoded: string) {
  const match = /^scrypt\$32768\$8\$3\$([a-f0-9]{32})\$([a-f0-9]{64})$/.exec(encoded);
  if (!match) return false;
  const key = await derive(password, Buffer.from(match[1], 'hex'));
  return timingSafeEqual(key, Buffer.from(match[2], 'hex'));
}

export function matchesLegacyPassword(password: string, stored: string) {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(password), digest(stored));
}

export function signAccessToken(payload: { sub: string; username: string }): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: ACCESS_TOKEN_EXPIRATION });
}

export function signRefreshToken(payload: { sub: string; username: string }): string {
  const jti = randomBytes(16).toString('hex');
  return jwt.sign({ ...payload, jti }, JWT_REFRESH_SECRET, { expiresIn: REFRESH_TOKEN_EXPIRATION });
}

export function verifyAccessToken(token: string): { sub: string; username: string } {
  try {
    return jwt.verify(token, JWT_SECRET) as { sub: string; username: string };
  } catch (error) {
    throw new UnauthorizedException('Invalid or expired access token');
  }
}

export function verifyRefreshToken(token: string): { sub: string; username: string } {
  try {
    return jwt.verify(token, JWT_REFRESH_SECRET) as { sub: string; username: string };
  } catch (error) {
    throw new UnauthorizedException('Invalid or expired refresh token');
  }
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function readBearerToken(header: unknown): string {
  if (typeof header !== 'string') {
    throw new UnauthorizedException('Missing or invalid Authorization header');
  }
  const match = /^Bearer (.+)$/i.exec(header.trim());
  if (!match) {
    throw new UnauthorizedException('Authorization header must use Bearer scheme');
  }
  return match[1].trim();
}

/**
 * Legacy Basic credential parser maintained for backward compatibility during migration.
 */
export function readBasicCredentials(header: unknown) {
  const invalid = () => new UnauthorizedException('Invalid username or password');
  if (typeof header !== 'string' || header.length > 4096) throw invalid();
  const match = /^Basic (.+)$/i.exec(header);
  if (!match) throw invalid();

  let credentials = match[1];
  if (!credentials.includes(':')) {
    const bytes = Buffer.from(credentials, 'base64');
    credentials = bytes.toString('utf8');
    if (bytes.toString('base64') !== match[1] || !Buffer.from(credentials).equals(bytes)) throw invalid();
  }

  const colon = credentials.indexOf(':');
  const username = credentials.slice(0, colon).trim();
  const password = credentials.slice(colon + 1);
  if (colon < 1 || !username || /[\u0000-\u001f\u007f]/.test(username) ||
      username.length > 128 || !password.trim() || Buffer.byteLength(password) > 1024) {
    throw invalid();
  }
  return { username, password };
}
