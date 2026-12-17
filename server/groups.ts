// Family and company ride groups: one card pays, admins approve rides over $50 and set monthly limits.
//
// Firestore:
//   groups/{id}        { kind, name, ownerUid, employeeCount, monthlyLimitCents, spentMonth, spentCents,
//                        stripeCustomerId, paymentMethodId, cardLast4, members: [{ uid, role, name, monthlyLimitCents, spentMonth, spentCents }] }
//   groupInvites/{tok} { groupId, role, invitedBy, note, expiresAtMs, usedBy }
//   users/{uid}.groupId
// Jobs billed to a group carry billing: { groupId, approval?: { requestedAtMs, decidedBy?, decision? } }.
//
// STEARSafe does not send the invite itself: the admin gets a link to text or email from their own phone.
import type { Express, Request, Response } from 'express';
import crypto from 'crypto';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { firebase, send, requireUser, stripe, clean, num } from './v1.ts';
import { isPriorityJob } from '../shared/safety/dispatchPriority.ts';
import { tripDeadlines } from '../shared/privacy/retention.ts';
import { canAddMember, canChangeRole, rideDecision, approvalExpired, isAdmin, memberCap, GROUP_RULES, type Group, type Member, type Role, type GroupKind } from '../shared/groups/groups.ts';

const appUrl = () => (process.env.PUBLIC_APP_URL || '').replace(/\/+$/, '');
const INVITE_DAYS = 7;
export const monthKey = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 7);
const spentNow = (x: { spentMonth?: string; spentCents?: number }, month = monthKey()) => (x.spentMonth === month ? x.spentCents ?? 0 : 0);
const limit = (v: unknown): number | null => {
  if (v === null || v === '' || v === undefined) return null;
  const n = num(v);
  return n !== null && n >= 0 && n <= 10_000_000 ? Math.round(n) : null;
};

type GroupDoc = Omit<Group, 'id' | 'members' | 'spentThisMonthCents'> & {
  members: (Member & { spentMonth?: string; spentCents?: number })[];
  spentMonth?: string;
  spentCents?: number;
  stripeCustomerId?: string;
  paymentMethodId?: string;
  cardLast4?: string;
};

/** The group as the shared rules see it, with this month's spending filled in. */
export function asRules(id: string, g: GroupDoc): Group {
  return {
    id,
    kind: g.kind,
    name: g.name,
    ownerUid: g.ownerUid,
    employeeCount: g.employeeCount,
    monthlyLimitCents: g.monthlyLimitCents ?? null,
    spentThisMonthCents: spentNow(g),
    members: g.members.map((m) => ({ uid: m.uid, role: m.role, name: m.name, monthlyLimitCents: m.monthlyLimitCents ?? null, perRideLimitCents: m.perRideLimitCents ?? null, teen: m.teen === true, spentThisMonthCents: spentNow(m) })),
  };
}

async function myGroup(db: Firestore, uid: string) {
  const gid = (await db.collection('users').doc(uid).get()).data()?.groupId;
  if (!gid) return null;
  const ref = db.collection('groups').doc(String(gid));
  const data = (await ref.get()).data() as GroupDoc | undefined;
  if (!data || !data.members?.some((m) => m.uid === uid)) return null;
  return { ref, id: ref.id, data };
}

/** Adds (or, with a negative amount, takes back) spending for a member and the group this month. */
export async function addGroupSpend(db: Firestore, groupId: string, uid: string, cents: number) {
  const ref = db.collection('groups').doc(groupId);
  await db.runTransaction(async (tx) => {
    const g = (await tx.get(ref)).data() as GroupDoc | undefined;
    if (!g) return;
    const month = monthKey();
    const bump = (x: { spentMonth?: string; spentCents?: number }) => ({ spentMonth: month, spentCents: Math.max(0, spentNow(x, month) + cents) });
    tx.update(ref, { ...bump(g), members: g.members.map((m) => (m.uid === uid ? { ...m, ...bump(m) } : m)), updatedAt: FieldValue.serverTimestamp() });
  });
}

/** Charges the group's saved card for a job and marks the job paid and requested. */
export async function chargeGroupForJob(db: Firestore, jobId: string): Promise<{ ok: true } | { ok: false; why: string }> {
  const jobRef = db.collection('jobs').doc(jobId);
  const job = (await jobRef.get()).data();
  if (!job?.billing?.groupId) return { ok: false, why: 'This ride is not billed to a group.' };
  const g = (await db.collection('groups').doc(job.billing.groupId).get()).data() as GroupDoc | undefined;
  if (!g?.stripeCustomerId || !g.paymentMethodId) return { ok: false, why: 'Your group has no card on file yet. Ask the owner to add one, or pay with your own card.' };
  try {
    const pi = await stripe('payment_intents', {
      amount: String(job.fareCents),
      currency: 'usd',
      customer: g.stripeCustomerId,
      payment_method: g.paymentMethodId,
      off_session: 'true',
      confirm: 'true',
      description: `STEARSafe ride for ${job.riderName ?? 'a group member'} (${g.name})`.slice(0, 200),
      'metadata[jobId]': jobId,
      'metadata[kind]': 'group_ride',
      'metadata[groupId]': job.billing.groupId,
    }, `group-ride-${jobId}`);
    if (pi.status !== 'succeeded') return { ok: false, why: 'The group card needs the owner to confirm this payment. Pay with your own card for now.' };
    await jobRef.update({
      status: 'requested',
      requestedAtMs: Date.now(),
      priority: isPriorityJob({ type: job.type, pickup: job.pickup, dropoff: job.dropoff, safeWayHome: job.safeWayHome === true }),
      paymentStatus: 'paid',
      paymentIntentId: String(pi.id),
      paidAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    await addGroupSpend(db, job.billing.groupId, job.riderId, job.fareCents);
    return { ok: true };
  } catch (err) {
    console.error('[groups] charge failed:', err instanceof Error ? err.message : err);
    return { ok: false, why: 'The group card was declined. Pay with your own card, or ask the owner to update it.' };
  }
}

/**
 * Called when a rider books with "bill to my group". Decides, then charges, holds for approval, or refuses.
 * The job already exists with status 'awaiting_payment'.
 */
export async function billJobToGroup(db: Firestore, uid: string, jobId: string, fareCents: number, purpose?: string): Promise<{ status: 'paid' | 'awaiting_approval'; why: string } | { error: string }> {
  const mine = await myGroup(db, uid);
  if (!mine) return { error: 'You are not in a ride group.' };
  const d = rideDecision(asRules(mine.id, mine.data), uid, fareCents, purpose);
  if (d.status === 'blocked') return { error: d.why };
  const jobRef = db.collection('jobs').doc(jobId);
  if (d.status === 'needs_approval') {
    await jobRef.update({ status: 'awaiting_approval', billing: { groupId: mine.id, approval: { requestedAtMs: Date.now() } }, updatedAt: FieldValue.serverTimestamp() });
    return { status: 'awaiting_approval', why: d.why };
  }
  await jobRef.update({ billing: { groupId: mine.id } });
  const c = await chargeGroupForJob(db, jobId);
  if (!c.ok) return { error: c.why };
  return { status: 'paid', why: d.why };
}

/** Pending approvals expire so nobody is left waiting at the curb. */
async function expireIfStale(db: Firestore, jobId: string, job: Record<string, any>): Promise<boolean> {
  if (job.status !== 'awaiting_approval' || !approvalExpired(job.billing?.approval?.requestedAtMs ?? 0, Date.now())) return false;
  await db.collection('jobs').doc(jobId).update({
    status: 'cancelled',
    ...tripDeadlines(Date.now()),
    cancellation: { by: 'group', reason: 'approval_expired', feeCents: 0, why: `No admin answered within ${GROUP_RULES.approvalTimeoutMin} minutes. Book again with your own card, or ask an admin.`, atMs: Date.now() },
    updatedAt: FieldValue.serverTimestamp(),
  });
  return true;
}

function publicGroup(id: string, g: GroupDoc, uid: string) {
  const me = g.members.find((m) => m.uid === uid);
  const admin = isAdmin(me);
  const r = asRules(id, g);
  return {
    id,
    kind: g.kind,
    name: g.name,
    myRole: me?.role ?? null,
    cap: Number.isFinite(memberCap(g)) ? memberCap(g) : null,
    hasCard: !!g.paymentMethodId,
    cardLast4: admin ? g.cardLast4 ?? null : null,
    monthlyLimitCents: r.monthlyLimitCents ?? null,
    spentThisMonthCents: admin ? r.spentThisMonthCents : undefined,
    // Members see only their own limit and spending; admins see everyone's.
    members: admin ? r.members : r.members.filter((m) => m.uid === uid),
    rules: GROUP_RULES,
  };
}

export function registerGroupRoutes(app: Express) {
  // My group, plus rides waiting for my OK if I'm an admin.
  app.get('/api/v1/groups/mine', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const mine = await myGroup(db, user.uid);
    if (!mine) return send(res, 200, { group: null, pending: [] });
    let pending: unknown[] = [];
    if (isAdmin(mine.data.members.find((m) => m.uid === user.uid))) {
      const snap = await db.collection('jobs').where('billing.groupId', '==', mine.id).where('status', '==', 'awaiting_approval').get();
      for (const d of snap.docs) {
        const j = d.data();
        if (await expireIfStale(db, d.id, j)) continue;
        pending.push({ jobId: d.id, riderName: j.riderName, fareCents: j.fareCents, pickup: j.pickup?.label, dropoff: j.dropoff?.label, requestedAtMs: j.billing?.approval?.requestedAtMs });
      }
    }
    send(res, 200, { group: publicGroup(mine.id, mine.data, user.uid), pending });
  });

  // Start a family or company group. You become its owner.
  app.post('/api/v1/groups', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    if (await myGroup(db, user.uid)) return send(res, 409, { error: 'You are already in a group. Leave it first.' });
    const kind: GroupKind = req.body?.kind === 'company' ? 'company' : 'family';
    const name = clean(req.body?.name, 60) || (kind === 'family' ? 'My family' : 'My company');
    const employeeCount = kind === 'company' ? Math.max(1, Math.min(1_000_000, Math.round(num(req.body?.employeeCount) ?? 1))) : undefined;
    const profile = (await db.collection('users').doc(user.uid).get()).data();
    const ref = db.collection('groups').doc();
    const doc: GroupDoc = {
      kind,
      name,
      ownerUid: user.uid,
      ...(employeeCount ? { employeeCount } : {}),
      monthlyLimitCents: null,
      members: [{ uid: user.uid, role: 'owner', name: String(profile?.name || 'Owner').split(' ')[0] }],
    };
    await ref.set({ ...doc, createdAt: FieldValue.serverTimestamp() });
    await db.collection('users').doc(user.uid).set({ groupId: ref.id }, { merge: true });
    send(res, 201, { group: publicGroup(ref.id, doc, user.uid) });
  });

  // Owner saves the card the group pays with (Stripe Checkout in setup mode; nothing is charged now).
  app.post('/api/v1/groups/card', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    if (!process.env.STRIPE_SECRET_KEY || !appUrl()) return send(res, 503, { error: 'Payments are not set up yet.' });
    const mine = await myGroup(db, user.uid);
    if (!mine || mine.data.ownerUid !== user.uid) return send(res, 403, { error: 'Only the group owner can add the card.' });
    try {
      let customer = mine.data.stripeCustomerId;
      if (!customer) {
        const c = await stripe('customers', { description: `STEARSafe group ${mine.data.name}`.slice(0, 200), ...(user.email ? { email: user.email } : {}), 'metadata[groupId]': mine.id }, `group-customer-${mine.id}`);
        customer = String(c.id);
        await mine.ref.update({ stripeCustomerId: customer });
      }
      const session = await stripe('checkout/sessions', {
        mode: 'setup',
        customer,
        currency: 'usd',
        'payment_method_types[0]': 'card',
        'metadata[kind]': 'group_card',
        'metadata[groupId]': mine.id,
        success_url: `${appUrl()}/?groupCard=1`,
        cancel_url: `${appUrl()}/?groupCard=0`,
      });
      send(res, 200, { url: session.url });
    } catch (err) {
      console.error('[groups] card setup failed:', err instanceof Error ? err.message : err);
      send(res, 502, { error: 'Could not open the card page. Please try again.' });
    }
  });

  // Admin makes an invite link to text or email to someone.
  app.post('/api/v1/groups/invites', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const mine = await myGroup(db, user.uid);
    if (!mine) return send(res, 404, { error: 'You are not in a group.' });
    const role: Role = req.body?.role === 'admin' ? 'admin' : 'member';
    const can = canAddMember(asRules(mine.id, mine.data), user.uid, role);
    if (!can.ok) return send(res, 403, { error: can.why });
    if (role === 'admin' && mine.data.ownerUid !== user.uid) return send(res, 403, { error: 'Only the owner can invite an admin.' });
    const token = crypto.randomBytes(18).toString('base64url');
    await db.collection('groupInvites').doc(token).set({ groupId: mine.id, role, invitedBy: user.uid, note: clean(req.body?.note, 60), expiresAtMs: Date.now() + INVITE_DAYS * 86_400_000, usedBy: null });
    send(res, 201, { link: `${appUrl()}/?joinGroup=${token}`, expiresInDays: INVITE_DAYS, text: `Join my STEARSafe ${mine.data.kind === 'family' ? 'family' : 'company'} group "${mine.data.name}": ${appUrl()}/?joinGroup=${token}` });
  });

  // Someone opens an invite link and joins.
  app.post('/api/v1/groups/join', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    if (await myGroup(db, user.uid)) return send(res, 409, { error: 'You are already in a group. Leave it first.' });
    const token = clean(req.body?.token, 64);
    if (!token) return send(res, 400, { error: 'That invite link is incomplete.' });
    const inviteRef = db.collection('groupInvites').doc(token);
    const profile = (await db.collection('users').doc(user.uid).get()).data();
    const result = await db.runTransaction(async (tx) => {
      const inv = (await tx.get(inviteRef)).data();
      if (!inv || inv.usedBy || inv.expiresAtMs < Date.now()) return { error: 'This invite has expired or was already used. Ask for a new one.' };
      const gRef = db.collection('groups').doc(inv.groupId);
      const g = (await tx.get(gRef)).data() as GroupDoc | undefined;
      if (!g) return { error: 'That group no longer exists.' };
      const can = canAddMember(asRules(gRef.id, g), inv.invitedBy, inv.role);
      if (!can.ok) return { error: can.why };
      const member: Member = { uid: user.uid, role: inv.role, name: String(profile?.name || 'Member').split(' ')[0] };
      tx.update(gRef, { members: [...g.members, member], updatedAt: FieldValue.serverTimestamp() });
      tx.update(inviteRef, { usedBy: user.uid });
      tx.set(db.collection('users').doc(user.uid), { groupId: gRef.id }, { merge: true });
      return { ok: true, name: g.name };
    });
    if ('error' in result) return send(res, 409, result);
    send(res, 200, result);
  });

  // Admin sets a member's monthly limit; the owner can also make someone an admin or a member.
  app.post('/api/v1/groups/members/:uid', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const mine = await myGroup(db, user.uid);
    if (!mine) return send(res, 404, { error: 'You are not in a group.' });
    const targetUid = String(req.params.uid);
    const rules = asRules(mine.id, mine.data);
    if (!isAdmin(rules.members.find((m) => m.uid === user.uid))) return send(res, 403, { error: 'Only an admin can change limits.' });
    if (!rules.members.some((m) => m.uid === targetUid)) return send(res, 404, { error: 'That person is not in this group.' });
    let role: Role | undefined;
    if (req.body?.role === 'admin' || req.body?.role === 'member') {
      role = req.body.role;
      const can = canChangeRole(rules, user.uid, targetUid, role!);
      if (!can.ok) return send(res, 403, { error: can.why });
    }
    const hasLimit = req.body && 'monthlyLimitCents' in req.body;
    const hasRide = req.body && 'perRideLimitCents' in req.body;
    const members = mine.data.members.map((m) => (m.uid === targetUid ? { ...m, ...(role ? { role } : {}), ...(hasLimit ? { monthlyLimitCents: limit(req.body.monthlyLimitCents) } : {}), ...(hasRide ? { perRideLimitCents: limit(req.body.perRideLimitCents) } : {}) } : m));
    await mine.ref.update({ members, updatedAt: FieldValue.serverTimestamp() });
    send(res, 200, { group: publicGroup(mine.id, { ...mine.data, members }, user.uid) });
  });

  // Admin removes someone, or a member leaves. The owner can't leave while others are in the group.
  app.post('/api/v1/groups/members/:uid/remove', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const mine = await myGroup(db, user.uid);
    if (!mine) return send(res, 404, { error: 'You are not in a group.' });
    const targetUid = String(req.params.uid);
    const target = mine.data.members.find((m) => m.uid === targetUid);
    if (!target) return send(res, 404, { error: 'That person is not in this group.' });
    const self = targetUid === user.uid;
    const me = mine.data.members.find((m) => m.uid === user.uid);
    if (!self && !isAdmin(me)) return send(res, 403, { error: 'Only an admin can remove people.' });
    if (!self && target.role !== 'member' && me?.role !== 'owner') return send(res, 403, { error: 'Only the owner can remove an admin.' });
    if (target.role === 'owner' && mine.data.members.length > 1) return send(res, 409, { error: 'The owner can leave only after everyone else has.' });
    const members = mine.data.members.filter((m) => m.uid !== targetUid);
    if (members.length) await mine.ref.update({ members, updatedAt: FieldValue.serverTimestamp() });
    else await mine.ref.delete();
    await db.collection('users').doc(targetUid).set({ groupId: null }, { merge: true });
    send(res, 200, { ok: true });
  });

  // Admin sets the whole group's monthly limit (empty = no limit).
  app.post('/api/v1/groups/limit', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const mine = await myGroup(db, user.uid);
    if (!mine || !isAdmin(mine.data.members.find((m) => m.uid === user.uid))) return send(res, 403, { error: 'Only an admin can set the group limit.' });
    const monthlyLimitCents = limit(req.body?.monthlyLimitCents);
    await mine.ref.update({ monthlyLimitCents, updatedAt: FieldValue.serverTimestamp() });
    send(res, 200, { group: publicGroup(mine.id, { ...mine.data, monthlyLimitCents }, user.uid) });
  });

  // Family admin marks a member as a teen (every ride waits for a parent's OK) or not.
  app.post('/api/v1/groups/members/:uid/teen', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const mine = await myGroup(db, user.uid);
    if (!mine || mine.data.kind !== 'family' || !isAdmin(mine.data.members.find((m) => m.uid === user.uid))) return send(res, 403, { error: 'Only a family group admin can do this.' });
    const target = mine.data.members.find((m) => m.uid === String(req.params.uid));
    if (!target || isAdmin(target)) return send(res, 400, { error: 'Choose a member who isn’t an admin.' });
    const members = mine.data.members.map((m) => (m.uid === target.uid ? { ...m, teen: req.body?.teen === true } : m));
    await mine.ref.update({ members, updatedAt: FieldValue.serverTimestamp() });
    send(res, 200, { group: publicGroup(mine.id, { ...mine.data, members }, user.uid) });
  });

  // Admin approves or declines a ride over $50.
  app.post('/api/v1/groups/approvals/:jobId', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const mine = await myGroup(db, user.uid);
    if (!mine || !isAdmin(mine.data.members.find((m) => m.uid === user.uid))) return send(res, 403, { error: 'Only an admin can approve rides.' });
    const jobRef = db.collection('jobs').doc(String(req.params.jobId));
    const job = (await jobRef.get()).data();
    if (!job || job.billing?.groupId !== mine.id) return send(res, 404, { error: 'Ride not found.' });
    if (await expireIfStale(db, jobRef.id, job)) return send(res, 409, { error: 'This request expired. The rider can book again.' });
    if (job.status !== 'awaiting_approval') return send(res, 409, { error: 'This ride was already decided.' });
    const approve = req.body?.approve === true;
    const decided = { ...job.billing.approval, decidedBy: user.uid, decision: approve ? 'approved' : 'declined', decidedAtMs: Date.now() };
    if (!approve) {
      await jobRef.update({
        status: 'cancelled',
        ...tripDeadlines(Date.now()),
        billing: { ...job.billing, approval: decided },
        cancellation: { by: 'group', reason: 'declined', feeCents: 0, why: 'A group admin declined this ride. You can book again with your own card.', atMs: Date.now() },
        updatedAt: FieldValue.serverTimestamp(),
      });
      return send(res, 200, { ok: true, status: 'cancelled' });
    }
    // Limits are checked again: spending may have changed while the request waited.
    const d = rideDecision(asRules(mine.id, mine.data), job.riderId, job.fareCents);
    if (d.status === 'blocked') return send(res, 409, { error: d.why });
    await jobRef.update({ billing: { ...job.billing, approval: decided } });
    const c = await chargeGroupForJob(db, jobRef.id);
    if (!c.ok) {
      await jobRef.update({ status: 'cancelled', ...tripDeadlines(Date.now()), cancellation: { by: 'group', reason: 'card_declined', feeCents: 0, why: c.why, atMs: Date.now() }, updatedAt: FieldValue.serverTimestamp() });
      return send(res, 402, { error: c.why });
    }
    send(res, 200, { ok: true, status: 'requested' });
  });
}

/** Stripe webhook: the owner finished saving the group card. */
export async function recordGroupCard(groupId: string, setupIntentId: string) {
  const fb = firebase();
  if (!fb || !setupIntentId) return;
  const { stripeGet } = await import('./v1.ts');
  const si = await stripeGet(`setup_intents/${setupIntentId}?expand[]=payment_method`);
  const pm = si.payment_method;
  const pmId = typeof pm === 'string' ? pm : pm?.id;
  if (!pmId) return;
  await fb.db.collection('groups').doc(groupId).update({ paymentMethodId: String(pmId), cardLast4: typeof pm === 'object' ? String(pm?.card?.last4 ?? '') : '', updatedAt: FieldValue.serverTimestamp() });
}
