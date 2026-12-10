import { getNativeHotspotBridge } from './localHostBridge';

const LOCAL_OWNER_CRED_KEY = 'hokm_local_owner_cred_v1';
const PBKDF2_SUBTLE_ITERATIONS = 100_000;
const PBKDF2_FALLBACK_ITERATIONS = 10_000;
const MAX_LOCAL_ATTEMPTS = 8;
const LOCKOUT_MS = 5 * 60 * 1000;

export interface StoredLocalOwnerCred {
  version: 1;
  username: string;
  salt: string;
  hash: string;
  iterations: number;
  createdAt: number;
}

let failedCount = 0;
let lockoutUntil = 0;

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function safeEqualStrings(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function randomHex(byteLength: number): string {
  const buf = new Uint8Array(byteLength);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < byteLength; i++) {
      buf[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(buf);
}

// Compact pure-JS SHA-256 + PBKDF2 fallback for non-HTTPS local origins where crypto.subtle may be absent
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256Bytes(input: Uint8Array): Uint8Array {
  const bitLen = input.length * 8;
  const paddedLen = Math.ceil((input.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(input);
  padded[input.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 =
        ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^
        ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^
        (w[i - 15] >>> 3);
      const s1 =
        ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^
        ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^
        (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  outView.setUint32(20, h5, false);
  outView.setUint32(24, h6, false);
  outView.setUint32(28, h7, false);
  return out;
}

function hmacSha256(key: Uint8Array, msg: Uint8Array): Uint8Array {
  const blockKey = new Uint8Array(64);
  if (key.length > 64) {
    blockKey.set(sha256Bytes(key));
  } else {
    blockKey.set(key);
  }
  const oPad = new Uint8Array(64 + 32);
  const iPad = new Uint8Array(64 + msg.length);
  for (let i = 0; i < 64; i++) {
    oPad[i] = blockKey[i] ^ 0x5c;
    iPad[i] = blockKey[i] ^ 0x36;
  }
  iPad.set(msg, 64);
  oPad.set(sha256Bytes(iPad), 64);
  return sha256Bytes(oPad);
}

function pbkdf2Sha256Fallback(
  password: string,
  saltHex: string,
  iterations: number
): string {
  const enc = new TextEncoder();
  const passBytes = enc.encode(password);
  const saltBytes = hexToBytes(saltHex);
  const block1Input = new Uint8Array(saltBytes.length + 4);
  block1Input.set(saltBytes);
  block1Input[saltBytes.length + 3] = 1;

  let u = hmacSha256(passBytes, block1Input);
  const dk = new Uint8Array(u);
  for (let i = 1; i < iterations; i++) {
    u = hmacSha256(passBytes, u);
    for (let j = 0; j < 32; j++) {
      dk[j] ^= u[j];
    }
  }
  return bytesToHex(dk);
}

async function derivePasswordHash(
  password: string,
  saltHex: string,
  iterations: number
): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    try {
      const enc = new TextEncoder();
      const keyMaterial = await subtle.importKey(
        'raw',
        enc.encode(password),
        { name: 'PBKDF2' },
        false,
        ['deriveBits']
      );
      const saltArr = hexToBytes(saltHex);
      const saltBuffer = saltArr.buffer.slice(
        saltArr.byteOffset,
        saltArr.byteOffset + saltArr.byteLength
      ) as ArrayBuffer;
      const derived = await subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: saltBuffer,
          iterations,
          hash: 'SHA-256',
        },
        keyMaterial,
        256
      );
      return bytesToHex(new Uint8Array(derived));
    } catch {
      // Fallback below
    }
  }
  return pbkdf2Sha256Fallback(password, saltHex, iterations);
}

function parseCredJson(raw: string | null | undefined): StoredLocalOwnerCred | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredLocalOwnerCred>;
    if (
      parsed &&
      parsed.version === 1 &&
      typeof parsed.username === 'string' &&
      parsed.username.trim().length >= 3 &&
      typeof parsed.salt === 'string' &&
      parsed.salt.length >= 16 &&
      typeof parsed.hash === 'string' &&
      parsed.hash.length === 64 &&
      typeof parsed.iterations === 'number' &&
      parsed.iterations >= 1000
    ) {
      return parsed as StoredLocalOwnerCred;
    }
    return null;
  } catch {
    return null;
  }
}

export function readStoredLocalOwnerCred(): StoredLocalOwnerCred | null {
  try {
    const nativeRaw = getNativeHotspotBridge()?.getOwnerCredentialsJson?.();
    const fromNative = parseCredJson(nativeRaw);
    if (fromNative) {
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(LOCAL_OWNER_CRED_KEY, JSON.stringify(fromNative));
        } catch {
          // ignore
        }
      }
      return fromNative;
    }
  } catch {
    // ignore native read failure
  }

  if (typeof localStorage === 'undefined') return null;
  try {
    const fromLs = parseCredJson(localStorage.getItem(LOCAL_OWNER_CRED_KEY));
    if (fromLs) {
      try {
        getNativeHotspotBridge()?.saveOwnerCredentialsJson?.(JSON.stringify(fromLs));
      } catch {
        // ignore
      }
    }
    return fromLs;
  } catch {
    return null;
  }
}

function writeStoredLocalOwnerCred(record: StoredLocalOwnerCred): boolean {
  const serialized = JSON.stringify(record);
  let saved = false;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(LOCAL_OWNER_CRED_KEY, serialized);
      saved = true;
    } catch {
      // ignore storage quota errors
    }
  }
  try {
    const nativeOk = getNativeHotspotBridge()?.saveOwnerCredentialsJson?.(serialized);
    if (nativeOk) saved = true;
  } catch {
    // ignore native bridge write error
  }
  return saved;
}

export function hasLocalOwnerSetup(): boolean {
  return readStoredLocalOwnerCred() !== null;
}

export function getLocalOwnerUsernameHint(): string | null {
  return readStoredLocalOwnerCred()?.username ?? null;
}

export function createInMemoryOwnerToken(): string {
  return `local_owner_${randomHex(24)}`;
}

export async function setupLocalOwner(
  usernameInput: string,
  passwordInput: string
): Promise<
  | { ok: true; username: string; token: string }
  | { ok: false; status: number; error: string }
> {
  if (hasLocalOwnerSetup()) {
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

  const salt = randomHex(16);
  const iterations = globalThis.crypto?.subtle
    ? PBKDF2_SUBTLE_ITERATIONS
    : PBKDF2_FALLBACK_ITERATIONS;
  const hash = await derivePasswordHash(passwordInput, salt, iterations);

  const ok = writeStoredLocalOwnerCred({
    version: 1,
    username: cleanUser,
    salt,
    hash,
    iterations,
    createdAt: Date.now(),
  });
  if (!ok) {
    return {
      ok: false,
      status: 500,
      error: 'امکان ذخیره اطلاعات مالکیت روی حافظه دستگاه وجود نداشت',
    };
  }

  failedCount = 0;
  lockoutUntil = 0;
  return {
    ok: true,
    username: cleanUser,
    token: createInMemoryOwnerToken(),
  };
}

export async function verifyLocalOwnerLogin(
  usernameInput: string,
  passwordInput: string
): Promise<
  | { ok: true; username: string; token: string }
  | { ok: false; status: number; needsSetup?: boolean; error: string }
> {
  const stored = readStoredLocalOwnerCred();
  if (!stored) {
    return {
      ok: false,
      status: 428,
      needsSetup: true,
      error: 'ابتدا نام کاربری و رمز عبور مالکیت را تعریف کنید',
    };
  }

  const now = Date.now();
  if (lockoutUntil > now) {
    return {
      ok: false,
      status: 429,
      error: 'تلاش‌های ناموفق زیاد بوده است؛ چند دقیقه بعد دوباره امتحان کنید',
    };
  }

  const candidateHash = await derivePasswordHash(
    passwordInput,
    stored.salt,
    stored.iterations
  );
  const userMatch = safeEqualStrings(usernameInput.trim(), stored.username);
  const hashMatch = safeEqualStrings(candidateHash, stored.hash);

  if (!userMatch || !hashMatch) {
    failedCount += 1;
    if (failedCount >= MAX_LOCAL_ATTEMPTS) {
      lockoutUntil = now + LOCKOUT_MS;
      failedCount = 0;
    }
    return {
      ok: false,
      status: 401,
      error: 'نام کاربری یا رمز عبور اشتباه است',
    };
  }

  failedCount = 0;
  lockoutUntil = 0;
  return {
    ok: true,
    username: stored.username,
    token: createInMemoryOwnerToken(),
  };
}

export async function changeLocalOwnerCredentials(
  currentPassword: string,
  newUsernameInput: string,
  newPasswordInput: string
): Promise<{ ok: true; username: string } | { ok: false; error: string }> {
  const stored = readStoredLocalOwnerCred();
  if (!stored) {
    return { ok: false, error: 'حساب مالکیت هنوز تنظیم نشده است' };
  }

  const currentHash = await derivePasswordHash(
    currentPassword,
    stored.salt,
    stored.iterations
  );
  if (!safeEqualStrings(currentHash, stored.hash)) {
    return { ok: false, error: 'رمز عبور فعلی اشتباه است' };
  }

  const cleanUser = newUsernameInput.trim() || stored.username;
  if (cleanUser.length < 3 || cleanUser.length > 32) {
    return { ok: false, error: 'نام کاربری جدید باید بین ۳ تا ۳۲ کاراکتر باشد' };
  }
  if (newPasswordInput.length < 6 || newPasswordInput.length > 128) {
    return { ok: false, error: 'رمز عبور جدید باید حداقل ۶ کاراکتر باشد' };
  }

  const salt = randomHex(16);
  const iterations = globalThis.crypto?.subtle
    ? PBKDF2_SUBTLE_ITERATIONS
    : PBKDF2_FALLBACK_ITERATIONS;
  const hash = await derivePasswordHash(newPasswordInput, salt, iterations);

  const ok = writeStoredLocalOwnerCred({
    version: 1,
    username: cleanUser,
    salt,
    hash,
    iterations,
    createdAt: Date.now(),
  });
  if (!ok) {
    return { ok: false, error: 'خطا در ذخیره اطلاعات جدید مالکیت' };
  }

  return { ok: true, username: cleanUser };
}

export function resetLocalOwnerForTests(): void {
  failedCount = 0;
  lockoutUntil = 0;
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(LOCAL_OWNER_CRED_KEY);
  }
}
