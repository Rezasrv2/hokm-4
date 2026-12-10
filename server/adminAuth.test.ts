import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { Request } from 'express';
import {
  claimInitialAdminCredentials,
  clearFailedAttempts,
  createAdminSession,
  getAdminAuthStatus,
  isRateLimited,
  recordFailedAttempt,
  revokeAdminSession,
  updateAdminCredentials,
  verifyAdminCredentials,
  verifyAdminSession,
} from './adminAuth.ts';

function makeTempCredFile(): { dir: string; filePath: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hokm-auth-test-'));
  return { dir, filePath: path.join(dir, 'admin-credentials.json') };
}

test('adminAuth: atomic first-run claim, scrypt verification, and 409 lock', () => {
  const { dir, filePath } = makeTempCredFile();
  const prevUser = process.env.ADMIN_USERNAME;
  const prevPass = process.env.ADMIN_PASSWORD;
  delete process.env.ADMIN_USERNAME;
  delete process.env.ADMIN_PASSWORD;

  try {
    const initial = getAdminAuthStatus(filePath);
    assert.equal(initial.configured, false);
    assert.equal(initial.needsSetup, true);

    const shortUser = claimInitialAdminCredentials('ab', 'secret123', filePath);
    assert.equal(shortUser.ok, false);

    const shortPass = claimInitialAdminCredentials('owner1', '123', filePath);
    assert.equal(shortPass.ok, false);

    const okClaim = claimInitialAdminCredentials('owner_royal', 'RoyalPass!2026', filePath);
    assert.equal(okClaim.ok, true);

    const after = getAdminAuthStatus(filePath);
    assert.equal(after.configured, true);
    assert.equal(after.needsSetup, false);
    assert.equal(after.source, 'claimed');

    // Second claim attempt must fail with 409 Conflict
    const secondClaim = claimInitialAdminCredentials('attacker', 'OtherPass!999', filePath);
    assert.equal(secondClaim.ok, false);
    if (!secondClaim.ok) {
      assert.equal(secondClaim.status, 409);
    }

    assert.equal(verifyAdminCredentials('owner_royal', 'RoyalPass!2026', filePath), true);
    assert.equal(verifyAdminCredentials('owner_royal', 'wrong-pass', filePath), false);
    assert.equal(verifyAdminCredentials('other_user', 'RoyalPass!2026', filePath), false);

    const badUpdate = updateAdminCredentials('wrong-pass', 'owner_v2', 'NewRoyal!2027', filePath);
    assert.equal(badUpdate.ok, false);

    const goodUpdate = updateAdminCredentials('RoyalPass!2026', 'owner_v2', 'NewRoyal!2027', filePath);
    assert.equal(goodUpdate.ok, true);
    assert.equal(verifyAdminCredentials('owner_royal', 'RoyalPass!2026', filePath), false);
    assert.equal(verifyAdminCredentials('owner_v2', 'NewRoyal!2027', filePath), true);
  } finally {
    if (prevUser !== undefined) process.env.ADMIN_USERNAME = prevUser;
    if (prevPass !== undefined) process.env.ADMIN_PASSWORD = prevPass;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('adminAuth: Bearer session lifecycle and failed attempt rate-limiting', () => {
  const session = createAdminSession('owner_royal');
  assert.ok(session.token.length >= 32);

  const validReq = {
    headers: { authorization: `Bearer ${session.token}` },
  } as unknown as Request;
  const verified = verifyAdminSession(validReq);
  assert.ok(verified);
  assert.equal(verified?.username, 'owner_royal');

  revokeAdminSession(validReq);
  assert.equal(verifyAdminSession(validReq), null);

  const ipKey = '10.99.99.1';
  clearFailedAttempts(ipKey);
  assert.equal(isRateLimited(ipKey), false);
  for (let i = 0; i < 12; i++) {
    recordFailedAttempt(ipKey);
  }
  assert.equal(isRateLimited(ipKey), true);
  clearFailedAttempts(ipKey);
  assert.equal(isRateLimited(ipKey), false);
});
