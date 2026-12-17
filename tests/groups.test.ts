import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canAddMember, canChangeRole, rideDecision, memberCap, approvalExpired, type Group, type Member } from '../shared/groups/groups.ts';

const mk = (kind: 'family' | 'company', n: number, employeeCount?: number): Group => ({
  id: 'g', kind, name: 'G', ownerUid: 'o', employeeCount,
  members: [{ uid: 'o', role: 'owner', name: 'Owner' }, ...Array.from({ length: n }, (_, i): Member => ({ uid: `m${i}`, role: 'member', name: `M${i}` }))],
});

test('family: 5 people besides the owner', () => {
  assert.equal(canAddMember(mk('family', 4), 'o').ok, true);
  assert.equal(canAddMember(mk('family', 5), 'o').ok, false);
  assert.equal(canAddMember(mk('family', 1), 'm0').ok, false); // members can't add
});

test('company: unlimited at 50+ employees, capped below', () => {
  assert.equal(memberCap({ kind: 'company', employeeCount: 50 }), Infinity);
  assert.equal(canAddMember(mk('company', 200, 60), 'o').ok, true);
  assert.equal(canAddMember(mk('company', 49, 20), 'o').ok, false);
});

test('up to 5 admins counting the owner; only the owner promotes', () => {
  const g = mk('company', 6, 60);
  for (const i of [0, 1, 2, 3]) { assert.equal(canChangeRole(g, 'o', `m${i}`, 'admin').ok, true); g.members[i + 1].role = 'admin'; }
  assert.equal(canChangeRole(g, 'o', 'm4', 'admin').ok, false);
  assert.equal(canChangeRole(g, 'm0', 'm5', 'member').ok, false);
  assert.equal(canAddMember(g, 'm0', 'admin').ok, false);
});

test('rides: over $50 needs an admin; admins approve their own; limits block', () => {
  const g = mk('family', 2);
  assert.equal(rideDecision(g, 'm0', 2500).status, 'approved');
  assert.equal(rideDecision(g, 'm0', 5000).status, 'approved');
  assert.equal(rideDecision(g, 'm0', 5001).status, 'needs_approval');
  assert.equal(rideDecision(g, 'o', 9000).status, 'approved');
  g.members[1].monthlyLimitCents = 10000; g.members[1].spentThisMonthCents = 9000;
  assert.equal(rideDecision(g, 'm0', 2000).status, 'blocked');
  g.monthlyLimitCents = 1000;
  assert.equal(rideDecision(g, 'o', 2000).status, 'blocked');
  assert.equal(rideDecision(g, 'stranger', 100).status, 'blocked');
});

test('per-ride limit sends the ride to an admin instead of refusing it', () => {
  const g = mk('family', 1);
  g.members[1].perRideLimitCents = 2000;
  assert.equal(rideDecision(g, 'm0', 1900).status, 'approved');
  assert.equal(rideDecision(g, 'm0', 2500).status, 'needs_approval');
});

test('approval requests expire after 15 minutes', () => {
  assert.equal(approvalExpired(0, 15 * 60_000), false);
  assert.equal(approvalExpired(0, 15 * 60_000 + 1), true);
});

test('company account: personal trip needs a manager OK, business trip does not', () => {
  const g: Group = { kind: 'company', ownerUid: 'o', employeeCount: 10, members: [{ uid: 'e1', role: 'member' } as Member] } as unknown as Group;
  assert.equal(rideDecision(g, 'e1', 1500, 'personal').status, 'needs_approval');
  assert.equal(rideDecision(g, 'e1', 1500, 'business').status, 'approved');
  assert.equal(rideDecision(g, 'e1', 1500).status, 'approved');
});
