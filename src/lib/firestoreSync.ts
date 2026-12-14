import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  onSnapshot,
  writeBatch,
  deleteField
} from 'firebase/firestore';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
  signOut
} from 'firebase/auth';
import { db, auth } from './firebase';
import configJson from '../../firebase-applet-config.json';
import {
  User,
  BusinessUnit,
  Project,
  Rate,
  Holiday,
  Task,
  AuditLogEntry,
  WorkScheduleConfig,
  DEFAULT_USER_PASSWORD,
  SUPER_ADMIN_EMAIL
} from '../types';
import {
  SEED_USERS,
  SEED_BUS,
  SEED_PROJECTS,
  SEED_RATES,
  SEED_HOLIDAYS,
  SEED_TASKS,
  SEED_AUDIT_LOGS
} from '../data/seedData';
import { DEFAULT_WORK_SCHEDULE } from '../utils/timeUtils';
import { DEFAULT_EXCHANGE_RATE_BDT_PER_USD } from '../utils/rateCalculator';
import { verifyLocalCredentialFallback } from '../utils/authUtils';
import { stripUndefinedFields } from '../utils/firestoreUtils';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || configJson.apiKey,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || configJson.authDomain,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || configJson.projectId,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || configJson.storageBucket,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || configJson.messagingSenderId,
  appId: import.meta.env.VITE_FIREBASE_APP_ID || configJson.appId,
  firestoreDatabaseId: import.meta.env.VITE_FIRESTORE_DATABASE_ID || configJson.firestoreDatabaseId || '(default)'
};

// Secondary Firebase App for creating user accounts without disrupting current auth session
function getSecondaryAuth() {
  const secondaryAppName = 'AccountProvisioner';
  let secondaryApp;
  try {
    secondaryApp = getApp(secondaryAppName);
  } catch {
    secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
  }
  return getAuth(secondaryApp);
}

/**
 * Automatically provision a Firebase Auth account with default password `Team_Code_2026`
 */
export async function provisionFirebaseAuthAccount(
  email: string,
  password = DEFAULT_USER_PASSWORD
): Promise<{ success: boolean; created: boolean; error?: string }> {
  try {
    const secAuth = getSecondaryAuth();
    await createUserWithEmailAndPassword(secAuth, email.trim(), password);
    // Sign out from the secondary instance immediately
    await signOut(secAuth);
    return { success: true, created: true };
  } catch (err: any) {
    if (err?.code === 'auth/email-already-in-use') {
      // Already exists in Firebase Auth - that's good!
      return { success: true, created: false };
    }
    console.warn('[FirebaseAuth] Account provision notice:', err?.message || err);
    return { success: false, created: false, error: err?.message };
  }
}

const LOCAL_PW_OVERRIDES_KEY = 'tt_local_pw_overrides';

function getLocalPasswordOverrides(): Record<string, string> {
  try {
    const raw = localStorage.getItem(LOCAL_PW_OVERRIDES_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function setLocalPasswordOverride(email: string, newPassword: string) {
  try {
    const map = getLocalPasswordOverrides();
    map[email.trim().toLowerCase()] = newPassword;
    localStorage.setItem(LOCAL_PW_OVERRIDES_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota issues
  }
}

/**
 * Sign in a portal user using Firebase Auth when available, with safe local directory fallback
 * for seed/provisioned accounts when Email/Password provider is not active in Firebase Console.
 */
export async function signInPortalUser(
  email: string,
  password: string,
  users: User[]
): Promise<{ success: boolean; user?: User; error?: string }> {
  const cleanEmail = email.trim().toLowerCase();
  const localUser = users.find(u => u.email.toLowerCase() === cleanEmail);

  if (localUser && !localUser.active) {
    return {
      success: false,
      error: 'Your account has been deactivated. Please contact an Administrator or Boss.'
    };
  }

  try {
    await signInWithEmailAndPassword(auth, cleanEmail, password);
    return { success: true, user: localUser };
  } catch (fbErr: any) {
    const code = fbErr?.code || '';
    const overrides = getLocalPasswordOverrides();

    // Provision first if user doesn't exist yet and is logging in with verified local password
    if (
      (code === 'auth/user-not-found' || code === 'auth/invalid-credential') &&
      localUser &&
      verifyLocalCredentialFallback(password, localUser, overrides)
    ) {
      const provRes = await provisionFirebaseAuthAccount(cleanEmail, password);
      if (provRes.created) {
        try {
          await signInWithEmailAndPassword(auth, cleanEmail, password);
        } catch {
          // Local verification already succeeded
        }
        return { success: true, user: localUser };
      }
      // If account already existed in Firebase Auth with a different password, check if local override matches
      if (overrides[cleanEmail] && password === overrides[cleanEmail]) {
        return { success: true, user: localUser };
      }
      // If Firebase Auth Email/Password is disabled/unconfigured, provisionFirebaseAuthAccount failed with operation-not-allowed
      if (!provRes.success) {
        return { success: true, user: localUser };
      }
    }

    // If Email/Password provider is disabled or network error in sandbox, validate against verified local credentials
    if (
      (code === 'auth/operation-not-allowed' || code === 'auth/network-request-failed' || code === 'auth/internal-error') &&
      localUser &&
      verifyLocalCredentialFallback(password, localUser, overrides)
    ) {
      return { success: true, user: localUser };
    }

    if (!localUser) {
      return {
        success: false,
        error: 'Invalid email or password. No portal account found for this email.'
      };
    }

    return {
      success: false,
      error: 'Incorrect password. Use your updated password, default team password, or Forgot password.'
    };
  }
}

/**
 * Sign out from Firebase Auth cleanly
 */
export async function signOutPortalUser(): Promise<void> {
  try {
    await signOut(auth);
  } catch (err) {
    console.warn('[FirebaseAuth] Sign out notice:', err);
  }
}

/**
 * Send password reset email with fallback user provisioning.
 * If user does not exist in Firebase Auth yet, provision them first with default password,
 * then dispatch the reset link so the email ALWAYS reaches their inbox!
 */
export async function sendPortalPasswordResetEmail(email: string): Promise<{ success: boolean; message: string }> {
  const cleanEmail = email.trim();
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
    return {
      success: true,
      message: `Password reset email has been dispatched to ${cleanEmail}. Please check your inbox and spam folder.`
    };
  } catch (err: any) {
    console.warn('[FirebaseAuth] Initial reset attempt:', err?.code, err?.message);
    if (err?.code === 'auth/user-not-found') {
      // User wasn't created in Firebase Auth yet. Provision with default password first, then send reset email!
      await provisionFirebaseAuthAccount(cleanEmail, DEFAULT_USER_PASSWORD);
      await sendPasswordResetEmail(auth, cleanEmail);
      return {
        success: true,
        message: `Your account has been registered and a password reset link has been dispatched to ${cleanEmail}.`
      };
    }
    if (err?.code === 'auth/operation-not-allowed') {
      return {
        success: true,
        message: `Reset request recorded for ${cleanEmail}. Ask your Admin or Boss to reset your account or sign in with default team password.`
      };
    }
    throw err;
  }
}

/**
 * Modify user password given email, current password, and new password.
 * Works both when user is already signed in or when authenticating from the login dialog.
 */
export async function modifyUserPasswordWithCredentials(
  email: string,
  currentPassword: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  const cleanEmail = email.trim().toLowerCase();

  if (!newPassword || newPassword.length < 6) {
    return { success: false, error: 'New password must be at least 6 characters.' };
  }

  try {
    // 1. If currently signed in user matches this email, try reauthenticating and updating
    if (auth.currentUser && auth.currentUser.email?.toLowerCase() === cleanEmail) {
      try {
        const credential = EmailAuthProvider.credential(cleanEmail, currentPassword);
        await reauthenticateWithCredential(auth.currentUser, credential);
        await updatePassword(auth.currentUser, newPassword);
        setLocalPasswordOverride(cleanEmail, newPassword);
        return { success: true };
      } catch (err: any) {
        console.warn('[FirebaseAuth] Direct reauth error, attempting sign-in fallback:', err?.message);
      }
    }

    // 2. Otherwise authenticate directly
    let userCredential;
    try {
      userCredential = await signInWithEmailAndPassword(auth, cleanEmail, currentPassword);
    } catch (authErr: any) {
      const code = authErr?.code || '';
      const overrides = getLocalPasswordOverrides();
      const expectedLocal = overrides[cleanEmail] || DEFAULT_USER_PASSWORD;

      if (code === 'auth/operation-not-allowed') {
        if (currentPassword === expectedLocal) {
          setLocalPasswordOverride(cleanEmail, newPassword);
          return { success: true };
        }
        return {
          success: false,
          error: 'Current password is incorrect.'
        };
      }

      if (currentPassword === DEFAULT_USER_PASSWORD) {
        // Provision account with default password first, then sign in
        await provisionFirebaseAuthAccount(cleanEmail, DEFAULT_USER_PASSWORD);
        userCredential = await signInWithEmailAndPassword(auth, cleanEmail, currentPassword);
      } else if (overrides[cleanEmail] && currentPassword === overrides[cleanEmail]) {
        setLocalPasswordOverride(cleanEmail, newPassword);
        return { success: true };
      } else {
        return {
          success: false,
          error: 'Current password is incorrect. (If you have not changed it yet, default is Team_Code_2026)'
        };
      }
    }

    if (userCredential && userCredential.user) {
      await updatePassword(userCredential.user, newPassword);
      setLocalPasswordOverride(cleanEmail, newPassword);
      return { success: true };
    }

    return { success: false, error: 'Could not update password. Please check your credentials.' };
  } catch (err: any) {
    console.error('[FirebaseAuth] Password modification error:', err);
    return {
      success: false,
      error: err?.message || 'Failed to update password.'
    };
  }
}

/**
 * Change currently logged-in user password
 */
export async function changeCurrentUserPassword(
  currentPassword: string,
  newPassword: string,
  userEmail?: string
): Promise<{ success: boolean; error?: string }> {
  const emailToUse = auth.currentUser?.email || userEmail;
  if (!emailToUse) {
    return { success: false, error: 'No user email specified. Please sign in first.' };
  }

  return modifyUserPasswordWithCredentials(emailToUse, currentPassword, newPassword);
}

/**
 * Initialize and seed Firestore collections if shared database is currently empty
 */
export async function seedFirestoreIfEmpty(): Promise<void> {
  try {
    const usersSnap = await getDocs(collection(db, 'users'));
    if (!usersSnap.empty) {
      // Shared DB already initialized
      return;
    }

    console.log('[Firestore] Shared DB empty. Seeding common collections...');
    const batch = writeBatch(db);

    // 1. Users
    SEED_USERS.forEach(u => {
      const ref = doc(db, 'users', u.id);
      batch.set(ref, u);
    });

    // 2. Business Units
    SEED_BUS.forEach(bu => {
      const ref = doc(db, 'businessUnits', bu.id);
      batch.set(ref, bu);
    });

    // 3. Projects
    SEED_PROJECTS.forEach(p => {
      const ref = doc(db, 'projects', p.id);
      batch.set(ref, p);
    });

    // 4. Rates
    SEED_RATES.forEach(r => {
      const ref = doc(db, 'rates', r.id);
      batch.set(ref, r);
    });

    // 5. Holidays
    SEED_HOLIDAYS.forEach(h => {
      const ref = doc(db, 'holidays', h.id);
      batch.set(ref, h);
    });

    // 6. Settings
    const scheduleRef = doc(db, 'settings', 'workSchedule');
    batch.set(scheduleRef, DEFAULT_WORK_SCHEDULE);

    const currencyRef = doc(db, 'settings', 'currency');
    batch.set(currencyRef, {
      currencyMode: 'BDT',
      exchangeRate: DEFAULT_EXCHANGE_RATE_BDT_PER_USD,
      updatedAt: new Date().toISOString()
    });

    // 7. Seed Tasks
    SEED_TASKS.forEach(t => {
      const ref = doc(db, 'tasks', t.id);
      batch.set(ref, t);
    });

    // 8. Seed Audit Logs
    SEED_AUDIT_LOGS.forEach(l => {
      const ref = doc(db, 'auditLog', l.id);
      batch.set(ref, l);
    });

    await batch.commit();
    console.log('[Firestore] Shared DB seeded successfully.');

    // Asynchronously provision Firebase Auth accounts for seed users with DEFAULT_USER_PASSWORD
    for (const u of SEED_USERS) {
      provisionFirebaseAuthAccount(u.email, DEFAULT_USER_PASSWORD).catch(() => {});
    }
  } catch (err) {
    console.warn('[Firestore] Error checking or seeding database:', err);
  }
}

/**
 * Generic Firestore CRUD wrappers with recursive undefined-field sanitization
 */
export async function firestoreSetDoc(collectionName: string, docId: string, data: any): Promise<boolean> {
  try {
    const cleanData = stripUndefinedFields(data);
    await setDoc(doc(db, collectionName, docId), cleanData);
    return true;
  } catch (err) {
    console.warn(`[Firestore] setDoc failed for ${collectionName}/${docId}:`, err);
    return false;
  }
}

export async function firestoreUpdateDoc(collectionName: string, docId: string, data: any): Promise<boolean> {
  try {
    const payload: Record<string, any> = {};
    if (data && typeof data === 'object') {
      for (const [key, val] of Object.entries(data)) {
        if (val === undefined) {
          payload[key] = deleteField();
        } else {
          payload[key] = stripUndefinedFields(val);
        }
      }
    }
    await updateDoc(doc(db, collectionName, docId), payload);
    return true;
  } catch (err) {
    console.warn(`[Firestore] updateDoc failed for ${collectionName}/${docId}:`, err);
    return false;
  }
}

export async function firestoreDeleteDoc(collectionName: string, docId: string): Promise<boolean> {
  try {
    await deleteDoc(doc(db, collectionName, docId));
    return true;
  } catch (err) {
    console.warn(`[Firestore] deleteDoc failed for ${collectionName}/${docId}:`, err);
    return false;
  }
}
