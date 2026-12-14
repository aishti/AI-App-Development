/**
 * Standalone seed script to populate Firestore or Firebase Emulator with initial data.
 * Run with: npm run seed
 */
import { initializeApp } from 'firebase/app';
import {
  getFirestore,
  doc,
  setDoc,
  connectFirestoreEmulator
} from 'firebase/firestore';
import {
  SEED_USERS,
  SEED_BUS,
  SEED_PROJECTS,
  SEED_RATES,
  SEED_HOLIDAYS,
  SEED_TASKS,
  SEED_AUDIT_LOGS
} from '../src/data/seedData';
import dotenv from 'dotenv';

dotenv.config();

const firebaseConfig = {
  apiKey: process.env.VITE_FIREBASE_API_KEY || 'dummy-api-key',
  authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN || 'localhost',
  projectId: process.env.VITE_FIREBASE_PROJECT_ID || 'demo-project',
  storageBucket: process.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.VITE_FIREBASE_APP_ID || '1:123456:web:abcdef'
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

if (process.env.USE_EMULATORS === 'true' || process.env.VITE_USE_EMULATORS === 'true') {
  const host = process.env.VITE_FIRESTORE_EMULATOR_HOST || 'localhost:8080';
  const [h, p] = host.split(':');
  connectFirestoreEmulator(db, h, parseInt(p, 10) || 8080);
  console.log(`[Seed] Connected to Firestore emulator at ${host}`);
}

async function runSeed() {
  console.log('🌱 Starting database seeding...');

  // Users
  for (const user of SEED_USERS) {
    await setDoc(doc(db, 'users', user.id), user);
  }
  console.log(`✓ Seeded ${SEED_USERS.length} users`);

  // Business Units
  for (const bu of SEED_BUS) {
    await setDoc(doc(db, 'businessUnits', bu.id), bu);
  }
  console.log(`✓ Seeded ${SEED_BUS.length} business units`);

  // Projects
  for (const proj of SEED_PROJECTS) {
    await setDoc(doc(db, 'projects', proj.id), proj);
  }
  console.log(`✓ Seeded ${SEED_PROJECTS.length} projects`);

  // Rates
  for (const rate of SEED_RATES) {
    await setDoc(doc(db, 'rates', rate.id), rate);
  }
  console.log(`✓ Seeded ${SEED_RATES.length} billing rates`);

  // Holidays
  for (const hol of SEED_HOLIDAYS) {
    await setDoc(doc(db, 'holidays', hol.id), hol);
  }
  console.log(`✓ Seeded ${SEED_HOLIDAYS.length} holidays`);

  // Tasks
  for (const task of SEED_TASKS) {
    await setDoc(doc(db, 'tasks', task.id), task);
  }
  console.log(`✓ Seeded ${SEED_TASKS.length} tasks`);

  // Audit Logs
  for (const log of SEED_AUDIT_LOGS) {
    await setDoc(doc(db, 'auditLog', log.id), log);
  }
  console.log(`✓ Seeded ${SEED_AUDIT_LOGS.length} audit logs`);

  console.log('🎉 Seeding successfully completed!');
}

runSeed().catch(err => {
  console.error('Seeding failed:', err);
  process.exit(1);
});
