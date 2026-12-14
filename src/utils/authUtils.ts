import { User, DEFAULT_USER_PASSWORD, SUPER_ADMIN_EMAIL } from '../types';

export interface AuthValidationResult {
  valid: boolean;
  error?: string;
  matchedUser?: User;
}

/**
 * Validates sign-in email and password against format requirements and team directory status.
 */
export function validateSignInAttempt(
  email: string,
  password: string,
  users: User[]
): AuthValidationResult {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) {
    return { valid: false, error: 'Please enter your work email address.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }
  if (!password) {
    return { valid: false, error: 'Please enter your password.' };
  }

  const matchedUser = users.find(u => u.email.toLowerCase() === cleanEmail);
  if (matchedUser && !matchedUser.active) {
    return {
      valid: false,
      error: 'Your account has been deactivated. Please contact an Administrator or Boss.'
    };
  }

  return { valid: true, matchedUser };
}

/**
 * Checks whether an unauthenticated visit should bypass the home page via ?autostart=1
 */
export function shouldAutoStartFromQuery(search: string): boolean {
  if (!search) return false;
  const params = new URLSearchParams(search);
  return params.get('autostart') === '1';
}

/**
 * Determines initial authentication state from stored session flag and query string.
 */
export function resolveInitialAuthState(
  storedSignedInFlag: string | null,
  search: string
): boolean {
  if (shouldAutoStartFromQuery(search)) {
    return true;
  }
  return storedSignedInFlag === 'true';
}

/**
 * Validates forgot-password email input.
 */
export function validateForgotPasswordEmail(email: string): { valid: boolean; cleanEmail: string; error?: string } {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) {
    return { valid: false, cleanEmail, error: 'Please enter your work email address.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { valid: false, cleanEmail, error: 'Please enter a valid email address.' };
  }
  return { valid: true, cleanEmail };
}

/**
 * Checks if a fallback local sign-in is allowed when Firebase Auth Email/Password provider is unavailable
 * or the seed user hasn't been provisioned in Firebase Auth yet.
 */
export function verifyLocalCredentialFallback(
  password: string,
  matchedUser?: User,
  localPasswordOverrides: Record<string, string> = {}
): boolean {
  if (!matchedUser || !matchedUser.active) return false;
  const emailKey = matchedUser.email.toLowerCase();
  const customPassword = localPasswordOverrides[emailKey];
  if (customPassword) {
    return password === customPassword;
  }
  return password === DEFAULT_USER_PASSWORD;
}

export function isSuperAdminEmail(email?: string): boolean {
  return Boolean(email && email.trim().toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase());
}

/**
 * Ensures the Super Admin account (aishti@gmail.com) is always present and active with admin role
 * in any team directory loaded from Firestore or local cache.
 */
export function ensureSuperAdminInUsers(users: User[], superAdminTemplate: User): User[] {
  const existingIdx = users.findIndex(u => isSuperAdminEmail(u.email));
  if (existingIdx === -1) {
    return [superAdminTemplate, ...users];
  }
  const existing = users[existingIdx];
  if (existing.role !== 'admin' || !existing.active) {
    return users.map((u, i) => (i === existingIdx ? { ...u, role: 'admin', active: true } : u));
  }
  return users;
}
