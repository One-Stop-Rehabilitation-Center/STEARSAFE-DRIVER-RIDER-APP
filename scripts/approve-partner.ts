/**
 * Approve an insurer, lender or city agency as a Vehicle Guard partner, after you've checked who they are
 * and signed a partner agreement with them.
 *
 *   npx tsx scripts/approve-partner.ts staff@insurer.com insurer "Great Lakes Mutual"
 *   npx tsx scripts/approve-partner.ts staff@lender.com lender "Motor City Auto Credit"
 *   npx tsx scripts/approve-partner.ts officer@detroitmi.gov city "Detroit Police Auto Theft Unit"
 *   npx tsx scripts/approve-partner.ts staff@insurer.com --remove
 *
 * Partners never get access by themselves: each vehicle owner still chooses whether to share with them.
 */
import 'dotenv/config';
import { initializeApp, cert, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const TYPES = ['insurer', 'lender', 'city'];

async function main() {
  const [email, type, ...nameParts] = process.argv.slice(2);
  if (!email || !type) {
    console.log('Usage: npx tsx scripts/approve-partner.ts <staff email> <insurer|lender|city> "<organization name>"');
    process.exit(1);
  }
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  const app = initializeApp(raw ? { credential: cert(JSON.parse(raw)) } : { credential: applicationDefault() });
  const dbId = process.env.FIREBASE_DATABASE_ID?.trim();
  const db = dbId ? getFirestore(app, dbId) : getFirestore(app);
  const user = await getAuth(app).getUserByEmail(email);
  const userRef = db.collection('users').doc(user.uid);
  if (type === '--remove') {
    await userRef.set({ partnerOrgId: FieldValue.delete() }, { merge: true });
    console.log(`Removed partner access for ${email}`);
    return;
  }
  if (!TYPES.includes(type)) throw new Error(`Type must be one of: ${TYPES.join(', ')}`);
  const name = nameParts.join(' ').trim();
  if (!name) throw new Error('Give the organization name in quotes.');
  const orgId = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  await db.collection('partnerOrgs').doc(orgId).set({ name, type, approved: true, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  await userRef.set({ partnerOrgId: orgId, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  console.log(`Approved ${email} for ${name} (${type})`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
