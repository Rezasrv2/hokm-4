import assert from 'node:assert/strict';
import test from 'node:test';
import {
  changeLocalOwnerCredentials,
  hasLocalOwnerSetup,
  resetLocalOwnerForTests,
  setupLocalOwner,
  verifyLocalOwnerLogin,
} from './localOwnerAuth';

function installMemoryLocalStorage() {
  const map = new Map<string, string>();
  const storage = {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
  (globalThis as unknown as { localStorage: Storage }).localStorage = storage;
  return map;
}

test('localOwnerAuth: first-run setup, salted PBKDF2 hash storage (no plaintext), login, and credential update', async () => {
  const backing = installMemoryLocalStorage();
  resetLocalOwnerForTests();

  assert.equal(hasLocalOwnerSetup(), false);

  const missingLogin = await verifyLocalOwnerLogin('owner', '123456');
  assert.equal(missingLogin.ok, false);
  if (!missingLogin.ok) {
    assert.equal(missingLogin.needsSetup, true);
  }

  const badShort = await setupLocalOwner('ab', '123456');
  assert.equal(badShort.ok, false);

  const created = await setupLocalOwner('reza_owner', 'StrongPass#2026');
  assert.equal(created.ok, true);
  assert.equal(hasLocalOwnerSetup(), true);

  // Stored JSON must NEVER contain the plaintext password
  const rawStored = Array.from(backing.values()).join('\n');
  assert.equal(rawStored.includes('StrongPass#2026'), false);

  // Second setup attempt must be rejected
  const duplicateSetup = await setupLocalOwner('attacker', 'OtherPass#999');
  assert.equal(duplicateSetup.ok, false);

  const wrongPass = await verifyLocalOwnerLogin('reza_owner', 'wrong-pass');
  assert.equal(wrongPass.ok, false);

  const wrongUser = await verifyLocalOwnerLogin('someone_else', 'StrongPass#2026');
  assert.equal(wrongUser.ok, false);

  const validLogin = await verifyLocalOwnerLogin('reza_owner', 'StrongPass#2026');
  assert.equal(validLogin.ok, true);
  if (validLogin.ok) {
    assert.equal(validLogin.username, 'reza_owner');
    assert.ok(validLogin.token.startsWith('local_owner_'));
  }

  const badChange = await changeLocalOwnerCredentials('wrong-old', 'reza_v2', 'NewPass#2027');
  assert.equal(badChange.ok, false);

  const goodChange = await changeLocalOwnerCredentials(
    'StrongPass#2026',
    'reza_v2',
    'NewPass#2027'
  );
  assert.equal(goodChange.ok, true);

  const oldCredsFail = await verifyLocalOwnerLogin('reza_owner', 'StrongPass#2026');
  assert.equal(oldCredsFail.ok, false);

  const newCredsWork = await verifyLocalOwnerLogin('reza_v2', 'NewPass#2027');
  assert.equal(newCredsWork.ok, true);

  resetLocalOwnerForTests();
});
