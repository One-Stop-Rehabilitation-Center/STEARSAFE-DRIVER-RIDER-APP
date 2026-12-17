/**
 * Record Michigan TNC checks you completed yourself (or review a Checkr "consider" result).
 *
 *   npx tsx scripts/record-driver-checks.ts driver@email.com --background clear
 *   npx tsx scripts/record-driver-checks.ts driver@email.com --background not_eligible
 *   npx tsx scripts/record-driver-checks.ts driver@email.com --mvr 1,0          (moving, major violations in 3 years)
 *   npx tsx scripts/record-driver-checks.ts driver@email.com --inspection 2026-12-01
 *   npx tsx scripts/record-driver-checks.ts driver@email.com --clear-zero-tolerance
 *
 * Before marking a "consider" report not_eligible, follow the FCRA adverse-action steps
 * (pre-adverse notice, copy of the report, waiting period). Checkr's dashboard does this for you.
 */
import 'dotenv/config';
import { initializeApp, cert, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

async function main() {
  const [email, flag, value] = process.argv.slice(2);
  if (!email || !flag) {
    console.log('Usage: npx tsx scripts/record-driver-checks.ts <email> --background clear|not_eligible | --mvr <moving>,<major> | --inspection YYYY-MM-DD | --clear-zero-tolerance');
    process.exit(1);
  }
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  const app = initializeApp(raw ? { credential: cert(JSON.parse(raw)) } : { credential: applicationDefault() });
  const dbId = process.env.FIREBASE_DATABASE_ID?.trim();
  const db = dbId ? getFirestore(app, dbId) : getFirestore(app);
  const user = await getAuth(app).getUserByEmail(email);
  const ref = db.collection('users').doc(user.uid);
  const now = Date.now();

  if (flag === '--background') {
    if (value !== 'clear' && value !== 'not_eligible') throw new Error('Use clear or not_eligible.');
    await ref.set({ background: { status: value, provider: 'manual', completedAtMs: value === 'clear' ? now : null } }, { merge: true });
  } else if (flag === '--mvr') {
    const [moving, major] = String(value || '').split(',').map(Number);
    if (!Number.isInteger(moving) || !Number.isInteger(major)) throw new Error('Use --mvr <moving>,<major>, e.g. --mvr 1,0');
    await ref.set({ drivingRecord: { pulledAtMs: now, movingViolations3y: moving, majorViolations3y: major, source: 'manual' } }, { merge: true });
  } else if (flag === '--inspection') {
    const at = Date.parse(`${value}T12:00:00Z`);
    if (!Number.isFinite(at) || at > now) throw new Error('Use a past date: --inspection YYYY-MM-DD');
    await ref.set({ vehicle: { inspectionAtMs: at } }, { merge: true });
  } else if (flag === '--clear-zero-tolerance') {
    await ref.set({ zeroToleranceHold: FieldValue.delete() }, { merge: true });
  } else {
    throw new Error(`Unknown option ${flag}`);
  }
  console.log(`Recorded ${flag} ${value ?? ''} for ${email}`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
