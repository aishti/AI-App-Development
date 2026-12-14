import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateSignInAttempt,
  shouldAutoStartFromQuery,
  resolveInitialAuthState,
  validateForgotPasswordEmail,
  verifyLocalCredentialFallback,
  isSuperAdminEmail,
  ensureSuperAdminInUsers
} from './authUtils';
import { User, DEFAULT_USER_PASSWORD, SUPER_ADMIN_EMAIL } from '../types';

const sampleUsers: User[] = [
  {
    id: 'u1',
    name: 'Aishti (PM)',
    email: 'aishti@gmail.com',
    role: 'admin',
    active: true
  },
  {
    id: 'u2',
    name: 'Inactive Member',
    email: 'inactive@company.com',
    role: 'member',
    active: false
  }
];

test('authUtils: validateSignInAttempt checks email, password, and active status', () => {
  assert.equal(validateSignInAttempt('', 'pass', sampleUsers).valid, false);
  assert.equal(validateSignInAttempt('bad-email', 'pass', sampleUsers).valid, false);
  assert.equal(validateSignInAttempt('aishti@gmail.com', '', sampleUsers).valid, false);
  assert.equal(validateSignInAttempt('inactive@company.com', DEFAULT_USER_PASSWORD, sampleUsers).valid, false);

  const ok = validateSignInAttempt('  AISHTI@gmail.com ', DEFAULT_USER_PASSWORD, sampleUsers);
  assert.equal(ok.valid, true);
  assert.equal(ok.matchedUser?.id, 'u1');
});

test('authUtils: resolveInitialAuthState shows home page by default unless signed in or autostart=1', () => {
  assert.equal(resolveInitialAuthState(null, ''), false);
  assert.equal(resolveInitialAuthState('false', ''), false);
  assert.equal(resolveInitialAuthState('true', ''), true);
  assert.equal(resolveInitialAuthState(null, '?autostart=1'), true);
  assert.equal(shouldAutoStartFromQuery('?tab=home'), false);
});

test('authUtils: validateForgotPasswordEmail rejects invalid email and normalizes valid email', () => {
  assert.equal(validateForgotPasswordEmail('').valid, false);
  assert.equal(validateForgotPasswordEmail('not-an-email').valid, false);
  const res = validateForgotPasswordEmail('  Aishti@Gmail.COM ');
  assert.equal(res.valid, true);
  assert.equal(res.cleanEmail, 'aishti@gmail.com');
});

test('authUtils: verifyLocalCredentialFallback honors default password and updated overrides', () => {
  assert.equal(verifyLocalCredentialFallback(DEFAULT_USER_PASSWORD, sampleUsers[0]), true);
  assert.equal(verifyLocalCredentialFallback('WrongPass', sampleUsers[0]), false);
  assert.equal(verifyLocalCredentialFallback(DEFAULT_USER_PASSWORD, sampleUsers[1]), false);

  const overrides = { 'aishti@gmail.com': 'NewSecurePass123' };
  assert.equal(verifyLocalCredentialFallback(DEFAULT_USER_PASSWORD, sampleUsers[0], overrides), false);
  assert.equal(verifyLocalCredentialFallback('NewSecurePass123', sampleUsers[0], overrides), true);
  assert.equal(isSuperAdminEmail(SUPER_ADMIN_EMAIL), true);
});

test('authUtils: ensureSuperAdminInUsers inserts or restores aishti@gmail.com as active admin', () => {
  const withoutAdmin: User[] = [sampleUsers[1]];
  const restored = ensureSuperAdminInUsers(withoutAdmin, sampleUsers[0]);
  assert.equal(restored.length, 2);
  assert.equal(restored[0].email, 'aishti@gmail.com');
  assert.equal(restored[0].role, 'admin');

  const demotedAdmin: User[] = [{ ...sampleUsers[0], role: 'member', active: false }];
  const normalized = ensureSuperAdminInUsers(demotedAdmin, sampleUsers[0]);
  assert.equal(normalized[0].role, 'admin');
  assert.equal(normalized[0].active, true);
});
