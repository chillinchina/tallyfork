import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PASSWORD_MIN_LENGTH,
  accountStoragePrefix,
  isOnboarded,
  listAccounts,
  loadSession,
  setOnboardedFlag,
  signIn,
  signOut,
  signUp,
  validateEmail,
  validatePassword,
  type StorageLike,
} from '../src/lib/account';

class MemoryStorage implements StorageLike {
  readonly map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

test('sign up creates a local account, hashes the password, and starts a session', async () => {
  const storage = new MemoryStorage();
  const account = await signUp({ name: '  Alex Rivera ', email: 'Alex@Example.com', password: 'correct horse battery' }, { storage });
  assert.equal(account.name, 'Alex Rivera');
  assert.equal(account.email, 'alex@example.com');
  assert.ok(account.id.length >= 12);
  assert.notEqual(account.hash, 'correct horse battery');
  assert.ok(!JSON.stringify(account).includes('correct horse battery'), 'the password is never stored in clear text');
  assert.ok(account.salt.length > 0);
  assert.ok(account.iterations >= 100_000);

  const raw = storage.getItem('tallyfork.v1.accounts') ?? '';
  assert.ok(!raw.includes('correct horse battery'), 'the stored account list does not contain the password');

  const accounts = listAccounts(storage);
  assert.equal(accounts.length, 1);
  const session = loadSession({ storage });
  assert.equal(session?.account.id, account.id);
  assert.equal(session?.onboarded, false, 'a new account still has to finish the setup survey');
  assert.equal(isOnboarded(account.id, storage), false);
});

test('the same password gets a different hash for each account (salted)', async () => {
  const storage = new MemoryStorage();
  const first = await signUp({ name: 'One', email: 'one@example.com', password: 'same password 123' }, { storage });
  const second = await signUp({ name: 'Two', email: 'two@example.com', password: 'same password 123' }, { storage });
  assert.notEqual(first.salt, second.salt);
  assert.notEqual(first.hash, second.hash);
  assert.equal(listAccounts(storage).length, 2);
  // The newest sign-up becomes the active session.
  assert.equal(loadSession({ storage })?.account.id, second.id);
});

test('sign up rejects duplicate emails and bad input', async () => {
  const storage = new MemoryStorage();
  await signUp({ name: 'Alex', email: 'alex@example.com', password: 'longenough1' }, { storage });
  await assert.rejects(
    () => signUp({ name: 'Alex Again', email: 'ALEX@example.com', password: 'longenough2' }, { storage }),
    /already exists/i,
  );
  await assert.rejects(() => signUp({ name: '', email: 'new@example.com', password: 'longenough1' }, { storage }), /name/i);
  await assert.rejects(() => signUp({ name: 'New', email: 'not-an-email', password: 'longenough1' }, { storage }), /email/i);
  await assert.rejects(() => signUp({ name: 'New', email: 'new@example.com', password: 'short' }, { storage }), /at least/i);
  assert.equal(listAccounts(storage).length, 1);
  assert.equal(validateEmail('you@example.com'), null);
  assert.ok(validateEmail('you@example'));
  assert.equal(validatePassword('a'.repeat(PASSWORD_MIN_LENGTH)), null);
  assert.ok(validatePassword('a'.repeat(PASSWORD_MIN_LENGTH - 1)));
});

test('sign in checks the password and sign out clears the session', async () => {
  const storage = new MemoryStorage();
  const account = await signUp({ name: 'Sam', email: 'sam@example.com', password: 'my secret words' }, { storage });
  signOut({ storage });
  assert.equal(loadSession({ storage }), null);

  await assert.rejects(() => signIn('sam@example.com', 'wrong password', { storage }), /do not match/i);
  await assert.rejects(() => signIn('nobody@example.com', 'my secret words', { storage }), /do not match/i);
  assert.equal(loadSession({ storage }), null, 'a failed sign in leaves no session');

  const signedIn = await signIn(' SAM@example.com ', 'my secret words', { storage });
  assert.equal(signedIn.id, account.id);
  assert.equal(loadSession({ storage })?.account.email, 'sam@example.com');
});

test('the setup survey flag is stored per account and data keys are namespaced per account', async () => {
  const storage = new MemoryStorage();
  const first = await signUp({ name: 'First', email: 'first@example.com', password: 'password one' }, { storage });
  const second = await signUp({ name: 'Second', email: 'second@example.com', password: 'password two' }, { storage });

  setOnboardedFlag(first.id, true, storage);
  assert.equal(isOnboarded(first.id, storage), true);
  assert.equal(isOnboarded(second.id, storage), false, 'finishing setup for one account does not mark another');
  assert.equal(loadSession({ storage })?.onboarded, false);

  await signIn('first@example.com', 'password one', { storage });
  assert.equal(loadSession({ storage })?.onboarded, true);

  setOnboardedFlag(first.id, false, storage);
  assert.equal(isOnboarded(first.id, storage), false);

  assert.notEqual(accountStoragePrefix(first.id), accountStoragePrefix(second.id));
  assert.ok(accountStoragePrefix(first.id).startsWith('tallyfork.v1.u.'));
  assert.ok(accountStoragePrefix(first.id).endsWith('.'));
});
