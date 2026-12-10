import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request } from 'express';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_ATTEMPTS = 12;
const ATTEMPT_WINDOW_MS = 10 * 60 * 1000;

export interface AdminSession {
  username: string;
  createdAt: number;
  expiresAt: number;
}

interface StoredAdminCredentialFile {
  version: 1;
  username: string;
  salt: string;
  passwordHash: string;
  createdAt: number;
}

export interface AdminAuthStatus {
  configured: boolean;
  needsSetup: boolean;
  source: 'env' | 'claimed' | 'none';
}

const DEFAULT_CREDENTIAL_FILE = path.resolve(
  process.cwd(),
  '.data',
  'admin-credentials.json'
);

const activeSessions = new Map<string, AdminSession>();
const failedAttempts = new Map<string, { count: number; resetAt: number }>();

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function hashPasswordScrypt(password: string, saltHex: string): string {
  return scryptSync(password, saltHex, 64).toString('hex');
}

function readClaimedCredentials(
  credentialFilePath: string = DEFAULT_CREDENTIAL_FILE
): StoredAdminCredentialFile | null {
  try {
    if (!fs.existsSync(credentialFilePath)) return null;
    const raw = fs.readFileSync(credentialFilePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredAdminCredentialFile>;
    if (
      parsed &&
      parsed.version === 1 &&
      typeof parsed.username === 'string' &&
      parsed.username.trim().length >= 3 &&
      typeof parsed.salt === 'string' &&
      parsed.salt.length >= 16 &&
      typeof parsed.passwordHash === 'string' &&
      parsed.passwordHash.length === 128
    ) {
      return parsed as StoredAdminCredentialFile;
    }
    return null;
  } catch {
    return null;
  }
}

function hasEnvCredentials(): boolean {
  const user = (process.env.ADMIN_USERNAME || '').trim();
  const pass = (process.env.ADMIN_PASSWORD || '').trim();
  return Boolean(user && pass);
}

function pruneExpiredSessions() {
  const now = Date.now();
  for (const [token, session] of activeSessions.entries()) {
    if (session.expiresAt <= now) {
      activeSessions.delete(token);
    }
  }
  for (const [ip, rec] of failedAttempts.entries()) {
    if (rec.resetAt <= now) {
      failedAttempts.delete(ip);
    }
  }
}

export function getAdminAuthStatus(
  credentialFilePath: string = DEFAULT_CREDENTIAL_FILE
): AdminAuthStatus {
  if (hasEnvCredentials()) {
    return { configured: true, needsSetup: false, source: 'env' };
  }
  if (readClaimedCredentials(credentialFilePath)) {
    return { configured: true, needsSetup: false, source: 'claimed' };
  }
  return { configured: false, needsSetup: true, source: 'none' };
}

export function isAdminAuthConfigured(
  credentialFilePath: string = DEFAULT_CREDENTIAL_FILE
): boolean {
  return getAdminAuthStatus(credentialFilePath).configured;
}

export function claimInitialAdminCredentials(
  usernameInput: string,
  passwordInput: string,
  credentialFilePath: string = DEFAULT_CREDENTIAL_FILE
): { ok: true; username: string } | { ok: false; status: number; error: string } {
  const status = getAdminAuthStatus(credentialFilePath);
  if (status.configured) {
    return {
      ok: false,
      status: 409,
      error: 'حساب مالکیت قبلاً تنظیم شده است؛ لطفاً با نام کاربری و رمز عبور وارد شوید',
    };
  }

  const cleanUser = usernameInput.trim();
  if (cleanUser.length < 3 || cleanUser.length > 32) {
    return {
      ok: false,
      status: 400,
      error: 'نام کاربری باید بین ۳ تا ۳۲ کاراکتر باشد',
    };
  }
  if (passwordInput.length < 6 || passwordInput.length > 128) {
    return {
      ok: false,
      status: 400,
      error: 'رمز عبور باید حداقل ۶ کاراکتر باشد',
    };
  }

  const salt = randomBytes(16).toString('hex');
  const passwordHash = hashPasswordScrypt(passwordInput, salt);
  const record: StoredAdminCredentialFile = {
    version: 1,
    username: cleanUser,
    salt,
    passwordHash,
    createdAt: Date.now(),
  };

  try {
    const dir = path.dirname(credentialFilePath);
    fs.mkdirSync(dir, { recursive: true });
    // Atomic exclusive write prevents two simultaneous setup races
    const fd = fs.openSync(credentialFilePath, 'wx', 0o600);
    try {
      fs.writeFileSync(fd, JSON.stringify(record, null, 2), 'utf8');
    } finally {
      fs.closeSync(fd);
    }
    return { ok: true, username: cleanUser };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'EEXIST') {
      return {
        ok: false,
        status: 409,
        error: 'حساب مالکیت قبلاً تنظیم شده است',
      };
    }
    return {
      ok: false,
      status: 500,
      error: 'خطا در ذخیره امن اطلاعات مالکیت',
    };
  }
}

export function isRateLimited(clientKey: string): boolean {
  pruneExpiredSessions();
  const rec = failedAttempts.get(clientKey);
  if (!rec) return false;
  return rec.count >= MAX_ATTEMPTS && rec.resetAt > Date.now();
}

export function recordFailedAttempt(clientKey: string) {
  const now = Date.now();
  const existing = failedAttempts.get(clientKey);
  if (!existing || existing.resetAt <= now) {
    failedAttempts.set(clientKey, { count: 1, resetAt: now + ATTEMPT_WINDOW_MS });
  } else {
    existing.count += 1;
  }
}

export function clearFailedAttempts(clientKey: string) {
  failedAttempts.delete(clientKey);
}

export function verifyAdminCredentials(
  usernameInput: string,
  passwordInput: string,
  credentialFilePath: string = DEFAULT_CREDENTIAL_FILE
): boolean {
  if (hasEnvCredentials()) {
    const expectedUser = (process.env.ADMIN_USERNAME || '').trim();
    const expectedPass = (process.env.ADMIN_PASSWORD || '').trim();
    return (
      safeEqualStrings(usernameInput.trim(), expectedUser) &&
      safeEqualStrings(passwordInput, expectedPass)
    );
  }

  const claimed = readClaimedCredentials(credentialFilePath);
  if (!claimed) return false;

  const candidateHash = hashPasswordScrypt(passwordInput, claimed.salt);
  return (
    safeEqualStrings(usernameInput.trim(), claimed.username) &&
    safeEqualStrings(candidateHash, claimed.passwordHash)
  );
}

export function createAdminSession(username: string): { token: string; expiresAt: number } {
  pruneExpiredSessions();
  const token = randomBytes(32).toString('hex');
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  activeSessions.set(token, { username, createdAt: now, expiresAt });
  return { token, expiresAt };
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const match = header.match(/^Bearer\s+([A-Za-z0-9._-]+)$/);
  return match ? match[1] : null;
}

export function verifyAdminSession(req: Request): AdminSession | null {
  pruneExpiredSessions();
  const token = extractBearerToken(req);
  if (!token) return null;
  const session = activeSessions.get(token);
  if (!session || session.expiresAt <= Date.now()) {
    if (session) activeSessions.delete(token);
    return null;
  }
  return session;
}

export function revokeAdminSession(req: Request): void {
  const token = extractBearerToken(req);
  if (token) {
    activeSessions.delete(token);
  }
}

export function updateAdminCredentials(
  currentPasswordInput: string,
  newUsernameInput: string,
  newPasswordInput: string,
  credentialFilePath: string = DEFAULT_CREDENTIAL_FILE
): { ok: true; username: string } | { ok: false; status: number; error: string } {
  if (hasEnvCredentials()) {
    return {
      ok: false,
      status: 400,
      error: 'نام کاربری و رمز عبور از طریق متغیرهای محیطی سرور تنظیم شده‌اند',
    };
  }

  const claimed = readClaimedCredentials(credentialFilePath);
  if (!claimed) {
    return {
      ok: false,
      status: 428,
      error: 'حساب مالکیت هنوز تنظیم نشده است',
    };
  }

  const currentHash = hashPasswordScrypt(currentPasswordInput, claimed.salt);
  if (!safeEqualStrings(currentHash, claimed.passwordHash)) {
    return {
      ok: false,
      status: 401,
      error: 'رمز عبور فعلی اشتباه است',
    };
  }

  const cleanUser = newUsernameInput.trim() || claimed.username;
  if (cleanUser.length < 3 || cleanUser.length > 32) {
    return {
      ok: false,
      status: 400,
      error: 'نام کاربری جدید باید بین ۳ تا ۳۲ کاراکتر باشد',
    };
  }
  if (newPasswordInput.length < 6 || newPasswordInput.length > 128) {
    return {
      ok: false,
      status: 400,
      error: 'رمز عبور جدید باید حداقل ۶ کاراکتر باشد',
    };
  }

  const salt = randomBytes(16).toString('hex');
  const passwordHash = hashPasswordScrypt(newPasswordInput, salt);
  const updated: StoredAdminCredentialFile = {
    version: 1,
    username: cleanUser,
    salt,
    passwordHash,
    createdAt: Date.now(),
  };

  try {
    const dir = path.dirname(credentialFilePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${credentialFilePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(updated, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, credentialFilePath);
    return { ok: true, username: cleanUser };
  } catch {
    return {
      ok: false,
      status: 500,
      error: 'خطا در بروزرسانی اطلاعات مالکیت',
    };
  }
}

