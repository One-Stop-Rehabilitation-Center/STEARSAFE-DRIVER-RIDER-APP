/**
 * Create a franchise territory and link its operator's STEARSafe account.
 *
 *   npx tsx scripts/add-franchise.ts operator@email.com "Detroit East" 42.3800 -82.9600 8 40
 *        (operator email, territory name, centre latitude, centre longitude, radius in miles, operator's % of platform fee)
 *   npx tsx scripts/add-franchise.ts --deactivate <franchiseId>
 *
 * LEGAL: do not offer or sell a franchise until you have a Franchise Disclosure Document (FTC Franchise Rule)
 * and have filed Michigan's annual franchise notice ($250). Have a franchise attorney prepare both.
 */
import 'dotenv/config';
import { initializeApp, cert, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { validateTerritory } from '../shared/franchise/territory.ts';

async function main() {
  const args = process.argv.slice(2);
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  const app = initializeApp(raw ? { credential: cert(JSON.parse(raw)) } : { credential: applicationDefault() });
  const dbId = process.env.FIREBASE_DATABASE_ID?.trim();
  const db = dbId ? getFirestore(app, dbId) : getFirestore(app);

  if (args[0] === '--deactivate') {
    await db.collection('franchises').doc(args[1]).update({ active: false });
    console.log(`Deactivated ${args[1]}`);
    return;
  }
  const [email, name, lat, lng, radius, share] = args;
  const t = { name, centre: { lat: Number(lat), lng: Number(lng) }, radiusMiles: Number(radius), sharePct: Number(share), active: true };
  const bad = validateTerritory(t);
  if (!email || bad) {
    console.log(bad ?? 'Usage: npx tsx scripts/add-franchise.ts <email> "<name>" <lat> <lng> <radiusMiles> <sharePct>');
    process.exit(1);
  }
  const user = await getAuth(app).getUserByEmail(email);
  const doc = await db.collection('franchises').add({ ...t, ownerUid: user.uid, createdAtMs: Date.now() });
  await db.collection('users').doc(user.uid).set({ franchiseId: doc.id }, { merge: true });
  console.log(`Created territory ${doc.id} "${name}" for ${email}: ${radius} miles, ${share}% of the platform fee.`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
