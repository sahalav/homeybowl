import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import {
  clearStaffSession,
  getStaffSession,
  saveStaffSession,
} from './staffSession.js';

const originalStorage = Object.getOwnPropertyDescriptor(
  globalThis,
  'sessionStorage',
);

beforeEach(() => {
  const entries = new Map();
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: {
      getItem: (key) => entries.get(key) ?? null,
      setItem: (key, value) => entries.set(key, String(value)),
      removeItem: (key) => entries.delete(key),
    },
  });
});

afterEach(() => {
  if (originalStorage) {
    Object.defineProperty(globalThis, 'sessionStorage', originalStorage);
  } else {
    delete globalThis.sessionStorage;
  }
});

test('staff session can be reused across admin page navigation', () => {
  const session = {
    access: 'short-lived-access-token',
    user: { username: 'admin', role: 'admin' },
  };

  saveStaffSession(session);

  assert.deepEqual(getStaffSession(), session);
  const saved = JSON.parse(
    sessionStorage.getItem('homey_bowl_staff_session'),
  );
  assert.deepEqual(saved, session);
  assert.equal('password' in saved, false);
  assert.equal('refresh' in saved, false);
});

test('sign out clears the shared staff session', () => {
  saveStaffSession({
    access: 'short-lived-access-token',
    user: { username: 'admin', role: 'admin' },
  });

  clearStaffSession();

  assert.equal(getStaffSession(), null);
});

test('invalid saved staff data is cleared instead of reused', () => {
  sessionStorage.setItem('homey_bowl_staff_session', '{invalid-json');

  assert.equal(getStaffSession(), null);
  assert.equal(
    sessionStorage.getItem('homey_bowl_staff_session'),
    null,
  );
});
