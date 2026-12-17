// Family and company ride groups: one account pays, admins approve and set limits.
// Pure rules, shared by the server (which enforces them) and the app (which explains them).

export type GroupKind = 'family' | 'company';
export type Role = 'owner' | 'admin' | 'member';

export const GROUP_RULES = {
  familyMaxMembers: 5, // sub-users on a family account, not counting the owner
  companyMinEmployeesForUnlimited: 50,
  companyMaxMembersUnder50: 49,
  maxAdmins: 5, // the owner counts as an admin
  approvalOverCents: 5000, // rides over $50 wait for an admin
  approvalTimeoutMin: 15, // unanswered requests expire, so nobody is left waiting at the curb
} as const;

export type Member = {
  uid: string;
  role: Role;
  name: string;
  monthlyLimitCents?: number | null; // null or missing = no personal limit
  perRideLimitCents?: number | null; // rides above this go to an admin for approval (Jeanell's original rule)
  teen?: boolean; // family groups: every ride a teen books waits for a parent's OK
  spentThisMonthCents?: number;
};

export type Group = {
  id: string;
  kind: GroupKind;
  name: string;
  ownerUid: string;
  employeeCount?: number; // companies: the number they verified at sign-up
  monthlyLimitCents?: number | null; // whole group
  spentThisMonthCents?: number;
  members: Member[];
};

export const isAdmin = (m: Member | undefined) => !!m && (m.role === 'owner' || m.role === 'admin');

/** How many members (besides the owner) the group may have; Infinity for companies with 50+ employees. */
export function memberCap(g: Pick<Group, 'kind' | 'employeeCount'>): number {
  if (g.kind === 'family') return GROUP_RULES.familyMaxMembers;
  return (g.employeeCount ?? 0) >= GROUP_RULES.companyMinEmployeesForUnlimited ? Infinity : GROUP_RULES.companyMaxMembersUnder50;
}

export type Check = { ok: true } | { ok: false; why: string };

export function canAddMember(g: Group, byUid: string, role: Role = 'member'): Check {
  if (!isAdmin(g.members.find((m) => m.uid === byUid))) return { ok: false, why: 'Only an admin can add people.' };
  if (role === 'owner') return { ok: false, why: 'A group has one owner.' };
  const others = g.members.filter((m) => m.role !== 'owner').length;
  if (others >= memberCap(g)) {
    return { ok: false, why: g.kind === 'family' ? `A family group can have ${GROUP_RULES.familyMaxMembers} people besides the owner.` : `Companies under ${GROUP_RULES.companyMinEmployeesForUnlimited} employees can add up to ${GROUP_RULES.companyMaxMembersUnder50} people.` };
  }
  if (role === 'admin' && g.members.filter(isAdmin).length >= GROUP_RULES.maxAdmins) return { ok: false, why: `A group can have up to ${GROUP_RULES.maxAdmins} admins, counting the owner.` };
  return { ok: true };
}

export function canChangeRole(g: Group, byUid: string, targetUid: string, role: Role): Check {
  const by = g.members.find((m) => m.uid === byUid);
  const target = g.members.find((m) => m.uid === targetUid);
  if (!target) return { ok: false, why: 'That person is not in this group.' };
  if (by?.role !== 'owner') return { ok: false, why: 'Only the owner can change who is an admin.' };
  if (target.role === 'owner' || role === 'owner') return { ok: false, why: 'The owner stays the owner.' };
  if (role === 'admin' && target.role !== 'admin' && g.members.filter(isAdmin).length >= GROUP_RULES.maxAdmins) return { ok: false, why: `A group can have up to ${GROUP_RULES.maxAdmins} admins, counting the owner.` };
  return { ok: true };
}

export type RideDecision =
  | { status: 'approved'; why: string }
  | { status: 'needs_approval'; why: string }
  | { status: 'blocked'; why: string };

/** Whether a member's ride, paid by the group, can go ahead now, must wait for an admin, or is over a limit. */
/** purpose: the trip purpose the rider picked. On a company account, a non-business trip always needs a manager's OK (old build rule). */
export function rideDecision(g: Group, uid: string, fareCents: number, purpose?: string): RideDecision {
  const m = g.members.find((x) => x.uid === uid);
  if (!m) return { status: 'blocked', why: 'You are not in this group.' };
  const dollars = (c: number) => `$${(c / 100).toFixed(2)}`;
  if (m.monthlyLimitCents != null && (m.spentThisMonthCents ?? 0) + fareCents > m.monthlyLimitCents) {
    return { status: 'blocked', why: `This ride would go over your monthly limit of ${dollars(m.monthlyLimitCents)}. Ask an admin to raise it, or pay with your own card.` };
  }
  if (g.monthlyLimitCents != null && (g.spentThisMonthCents ?? 0) + fareCents > g.monthlyLimitCents) {
    return { status: 'blocked', why: `This ride would go over the group's monthly limit of ${dollars(g.monthlyLimitCents)}. Pay with your own card, or ask an admin.` };
  }
  if (isAdmin(m)) return { status: 'approved', why: 'Admins approve their own rides.' };
  if (g.kind === 'company' && purpose && purpose !== 'business') return { status: 'needs_approval', why: `Personal trips on a company account need a manager's OK. We've asked them; it expires in ${GROUP_RULES.approvalTimeoutMin} minutes. Or pay with your own card.` };
  if (m.teen) return { status: 'needs_approval', why: `Teen rides need a parent's OK. We've asked them; it expires in ${GROUP_RULES.approvalTimeoutMin} minutes.` };
  if (fareCents > GROUP_RULES.approvalOverCents) return { status: 'needs_approval', why: `Rides over ${dollars(GROUP_RULES.approvalOverCents)} need an admin's OK. We've asked them; it expires in ${GROUP_RULES.approvalTimeoutMin} minutes.` };
  if (m.perRideLimitCents != null && fareCents > m.perRideLimitCents) return { status: 'needs_approval', why: `This ride is over your per-ride limit of ${dollars(m.perRideLimitCents)}, so an admin needs to OK it. It expires in ${GROUP_RULES.approvalTimeoutMin} minutes.` };
  return { status: 'approved', why: 'Within your group’s limits.' };
}

/** A pending approval expires after the timeout. */
export const approvalExpired = (requestedAtMs: number, nowMs: number) => nowMs - requestedAtMs > GROUP_RULES.approvalTimeoutMin * 60_000;
