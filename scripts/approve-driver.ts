/**
 * Approve a driver after you've reviewed them (license, insurance, Checkr result).
 *
 *   npx tsx scripts/approve-driver.ts driver@email.com ride,freight,escort,medical_courier
 *   npx tsx scripts/approve-driver.ts driver@email.com --suspend
 *
 * Uses the same FIREBASE_SERVICE_ACCOUNT / FIREBASE_DATABASE_ID as the server (.env).
 */
import 'dotenv/config';
import { initializeApp, cert, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const TYPES = ['ride', 'freight', 'escort', 'medical_courier'];

async function main() {
  const [email, arg] = process.argv.slice(2);
  if (!email || !arg) {
    console.log('Usage: npx tsx scripts/approve-driver.ts <email> <types comma-separated | --suspend>');
    process.exit(1);
  }
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  const app = initializeApp(raw ? { credential: cert(JSON.parse(raw)) } : { credential: applicationDefault() });
  const dbId = process.env.FIREBASE_DATABASE_ID?.trim();
  const db = dbId ? getFirestore(app, dbId) : getFirestore(app);
  const user = await getAuth(app).getUserByEmail(email);
  const ref = db.collection('users').doc(user.uid);
  if (arg === '--suspend') {
    await ref.set({ driverStatus: 'suspended', approvedDriverTypes: [], updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    console.log(`Suspended ${email}`);
    return;
  }
  const types = arg.split(',').map((t) => t.trim()).filter((t) => TYPES.includes(t));
  if (types.length === 0) throw new Error(`No valid types. Use: ${TYPES.join(', ')}`);
  await ref.set(
    { driverStatus: 'approved', approvedDriverTypes: types, approvedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() },
    { merge: true }
  );
  console.log(`Approved ${email} for: ${types.join(', ')}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
