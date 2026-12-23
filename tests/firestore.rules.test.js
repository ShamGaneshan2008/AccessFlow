import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, deleteField, doc, getDoc, getDocs, query, runTransaction,
  serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch,
} from 'firebase/firestore';

const projectId = 'demo-accessflow';
const alice = 'visitor-alice';
const bob = 'visitor-bob';
const admin = 'security-admin';
const fresh = 'new-account';
const exampleEmail = uid => `${uid}@example.test`;
const epoch = Timestamp.fromMillis(1_700_000_000_000);
const future = Timestamp.fromDate(new Date('2099-01-01T04:00:00Z'));
let env;

const actor = (uid, verified = true) => env.authenticatedContext(uid, { email: exampleEmail(uid), email_verified: verified }).firestore();
const anonymous = () => env.unauthenticatedContext().firestore();
const profileRef = (db, uid) => doc(db, 'users', uid);
const visitRef = (db, id = 'alice-visit') => doc(db, 'visits', id);
const managerRequestRef = (db, uid = alice) => doc(db, 'managerRequests', uid);

function managerRequest(uid = alice, overrides = {}) {
  return { displayName: 'Demo User', email: exampleEmail(uid), note: 'Reception duties', status: 'pending',
    createdAt: serverTimestamp(), reviewedAt: null, reviewedBy: null, ...overrides };
}

function managerDecision(status = 'approved', reviewer = admin) {
  return { status, reviewedBy: reviewer, reviewedAt: serverTimestamp() };
}

function promote(db, target, reviewer, decision = 'approved') {
  const batch = writeBatch(db);
  batch.update(managerRequestRef(db, target), managerDecision(decision, reviewer));
  batch.update(profileRef(db, target), { role: 'admin', managerApprovedAt: serverTimestamp() });
  return batch.commit();
}

function profile(uid, overrides = {}) {
  return { email: exampleEmail(uid), displayName: 'Demo User', role: 'visitor',
    createdAt: serverTimestamp(), ...overrides };
}

function newVisit(visitorId, overrides = {}) {
  return {
    visitorId, visitorName: 'Demo Visitor', contactNumber: '', organisation: '',
    host: 'Admissions', purpose: 'Project demonstration', scheduledAt: future,
    status: 'pending', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    reviewedAt: null, reviewedBy: null, rejectionReason: '', checkedInAt: null,
    checkedOutAt: null, ...overrides,
  };
}

function review(status = 'approved', overrides = {}) {
  return { status, updatedAt: serverTimestamp(), reviewedAt: serverTimestamp(),
    reviewedBy: admin, rejectionReason: '', ...overrides };
}

function setAudit(writer, ref, actorId, previousStatus, status, overrides = {}) {
  writer.set(doc(ref, 'audit', status), {
    actorId, visitId: ref.id, previousStatus, status, operationId: randomUUID(),
    occurredAt: serverTimestamp(), ...overrides,
  });
}

function requestBatch(db, uid, visit, ref = doc(collection(db, 'visits'))) {
  const batch = writeBatch(db);
  const minute = typeof visit.scheduledAt?.toMillis === 'function' ? visit.scheduledAt.toMillis() : future.toMillis();
  batch.set(ref, visit);
  const slots = ref.parent.id === 'demoVisits' ? 'demoVisitSlots' : 'visitSlots';
  batch.set(doc(db, slots, uid, 'minutes', String(minute)), { visitId: ref.id });
  setAudit(batch, ref, uid, null, 'pending');
  return batch;
}

function change(ref, actorId, previous, patch, overrides) {
  const batch = writeBatch(ref.firestore);
  batch.update(ref, patch);
  setAudit(batch, ref, actorId, previous, patch.status, overrides);
  return batch.commit();
}

before(async () => {
  const target = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
  // No test may read or clear a hosted project. Firebase CLI injects the localhost emulator.
  const match = /^(127\.0\.0\.1|localhost):(\d+)$/.exec(target);
  assert.ok(match, 'Run the rules tests against a local Firestore emulator');
  env = await initializeTestEnvironment({
    projectId,
    firestore: { host: match[1], port: Number(match[2]),
      rules: await readFile(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await Promise.all([
      setDoc(profileRef(db, alice), profile(alice, { createdAt: epoch })),
      setDoc(profileRef(db, bob), profile(bob, { createdAt: epoch })),
      setDoc(profileRef(db, admin), profile(admin, { role: 'admin', createdAt: epoch })),
      setDoc(visitRef(db), newVisit(alice, { createdAt: epoch, updatedAt: epoch })),
      setDoc(visitRef(db, 'bob-visit'), newVisit(bob, { createdAt: epoch, updatedAt: epoch })),
    ]);
  });
});

after(async () => { await env?.cleanup(); });

test('only a verified visitor can file one manager access request for their own UID', async () => {
  const visitor = actor(alice);
  await assertFails(setDoc(managerRequestRef(actor(alice, false)), managerRequest()));
  await assertFails(setDoc(managerRequestRef(visitor, bob), managerRequest(bob)));
  await assertFails(setDoc(managerRequestRef(visitor), managerRequest(alice, { email: exampleEmail(admin) })));
  await assertFails(setDoc(managerRequestRef(visitor), managerRequest(alice, { status: 'approved' })));
  await assertSucceeds(updateDoc(profileRef(visitor, alice), { displayName: 'Alice Visitor' }));
  await assertFails(setDoc(managerRequestRef(visitor), managerRequest()));
  const request = managerRequest(alice, { displayName: 'Alice Visitor' });
  const rename = writeBatch(visitor);
  rename.set(managerRequestRef(visitor), request);
  rename.update(profileRef(visitor, alice), { displayName: 'Another Name' });
  await assertFails(rename.commit());
  await assertSucceeds(setDoc(managerRequestRef(visitor), request));
  await assertFails(setDoc(managerRequestRef(visitor), request));
  const saved = await assertSucceeds(getDoc(managerRequestRef(visitor)));
  assert.equal(saved.get('displayName'), 'Alice Visitor');
  await assertFails(getDoc(managerRequestRef(actor(bob))));
  await assertFails(getDocs(collection(visitor, 'managerRequests')));
  await assertSucceeds(getDocs(collection(actor(admin), 'managerRequests')));
  await assertFails(deleteDoc(managerRequestRef(actor(admin))));
});

test('approval requires another verified manager and atomically grants the matching UID role', async () => {
  const visitor = actor(alice);
  const reviewer = actor(admin);
  await assertSucceeds(setDoc(managerRequestRef(visitor), managerRequest()));
  await assertFails(promote(visitor, alice, alice));
  await assertFails(promote(actor(admin, false), alice, admin));
  await assertFails(updateDoc(managerRequestRef(reviewer), managerDecision()));
  await assertFails(updateDoc(profileRef(reviewer, alice), { role: 'admin', managerApprovedAt: serverTimestamp() }));
  await assertFails(promote(reviewer, alice, bob));
  await assertSucceeds(promote(reviewer, alice, admin));
  assert.equal((await getDoc(managerRequestRef(visitor))).get('status'), 'approved');
  assert.equal((await getDoc(profileRef(visitor, alice))).get('role'), 'admin');
  await assertFails(promote(reviewer, alice, admin));
});

test('a promoted visitor needs another manager to process their existing visits', async () => {
  const owner = actor(alice);
  const other = actor(admin);
  await assertSucceeds(setDoc(managerRequestRef(owner), managerRequest()));
  await assertSucceeds(promote(other, alice, admin));
  const own = visitRef(owner);
  const managed = visitRef(other);
  assert.equal((await assertSucceeds(getDoc(own))).get('status'), 'pending');
  for (const status of ['approved', 'rejected']) {
    await assertFails(change(own, alice, 'pending', review(status, { reviewedBy: alice })));
  }
  await assertSucceeds(change(managed, admin, 'pending', review()));
  const arrival = { status: 'checked_in', updatedAt: serverTimestamp(), checkedInAt: serverTimestamp() };
  await assertFails(change(own, alice, 'approved', arrival));
  await assertSucceeds(change(managed, admin, 'approved', arrival));
  const departure = { status: 'checked_out', updatedAt: serverTimestamp(), checkedOutAt: serverTimestamp() };
  await assertFails(change(own, alice, 'checked_in', departure));
  await assertSucceeds(change(managed, admin, 'checked_in', departure));
  await assertSucceeds(change(visitRef(owner, 'bob-visit'), alice, 'pending', review('approved', { reviewedBy: alice })));
});

test('competing manager decisions leave one reviewer and a matching role', async () => {
  const visitor = actor(alice);
  await assertSucceeds(setDoc(managerRequestRef(visitor), managerRequest()));
  await env.withSecurityRulesDisabled(context => updateDoc(profileRef(context.firestore(), bob), { role: 'admin' }));
  const attempts = await Promise.allSettled([
    promote(actor(admin), alice, admin),
    updateDoc(managerRequestRef(actor(bob)), managerDecision('rejected', bob)),
  ]);
  assert.equal(attempts.filter(attempt => attempt.status === 'fulfilled').length, 1);
  const approved = attempts[0].status === 'fulfilled';
  const decision = await getDoc(managerRequestRef(visitor));
  const account = await getDoc(profileRef(visitor, alice));
  assert.equal(decision.get('status'), approved ? 'approved' : 'rejected');
  assert.equal(decision.get('reviewedBy'), approved ? admin : bob);
  assert.equal(account.get('role'), approved ? 'admin' : 'visitor');
  if (approved) assert.ok(account.get('managerApprovedAt').isEqual(decision.get('reviewedAt')));
  else assert.equal(account.get('managerApprovedAt'), undefined);
});

test('managers cannot approve their own pending requests or grant access on rejection', async () => {
  const reviewer = actor(admin);
  await env.withSecurityRulesDisabled(context => setDoc(managerRequestRef(context.firestore(), admin), managerRequest(admin)));
  await assertFails(updateDoc(managerRequestRef(reviewer, admin), managerDecision('rejected')));
  await assertFails(promote(reviewer, admin, admin));
  await assertSucceeds(setDoc(managerRequestRef(actor(bob), bob), managerRequest(bob)));
  await assertFails(promote(reviewer, bob, admin, 'rejected'));
  await assertSucceeds(updateDoc(managerRequestRef(reviewer, bob), managerDecision('rejected')));
  await assertFails(promote(reviewer, bob, admin));
  assert.equal((await getDoc(profileRef(actor(bob), bob))).get('role'), 'visitor');
});

test('anonymous sessions cannot read profiles or visits or write', async () => {
  const db = anonymous();
  await assertFails(getDoc(profileRef(db, alice)));
  await assertFails(getDoc(visitRef(db)));
  await assertFails(getDocs(collection(db, 'visits')));
  await assertFails(setDoc(profileRef(db, fresh), profile(fresh)));
  await assertFails(setDoc(visitRef(db, 'new'), newVisit(alice)));
});

test('an unverified existing visitor or admin cannot access protected Firestore data', async () => {
  const visitor = actor(alice, false);
  const security = actor(admin, false);
  await assertFails(getDoc(profileRef(visitor, alice)));
  await assertFails(getDoc(visitRef(visitor)));
  await assertFails(getDocs(query(collection(visitor, 'visits'), where('visitorId', '==', alice))));
  await assertFails(updateDoc(profileRef(visitor, alice), { displayName: 'New Name' }));
  await assertFails(setDoc(profileRef(actor(fresh, false), fresh), profile(fresh)));
  await assertFails(getDocs(collection(security, 'visits')));
  await assertFails(change(visitRef(security), admin, 'pending', review()));
  await assertFails(requestBatch(visitor, alice, newVisit(alice, { schemaVersion: 2 })).commit());
  await assertSucceeds(getDoc(visitRef(actor(alice))));
  await assertSucceeds(getDoc(visitRef(actor(admin))));
});

test('a trusted demo grant permits the full lifecycle on its own demo records only', async () => {
  const demoGrant = db => doc(db, 'demoWorkspaces', alice);
  const db = actor(alice);
  const ref = doc(collection(db, 'demoVisits'));
  const request = newVisit(alice, { schemaVersion: 2 });
  await assertFails(setDoc(demoGrant(db), { enabled: true }));
  await assertFails(requestBatch(db, alice, request, ref).commit());
  await env.withSecurityRulesDisabled(context => setDoc(demoGrant(context.firestore()), { enabled: true }));
  await assertFails(getDoc(demoGrant(actor(alice, false))));
  await assertFails(getDoc(demoGrant(actor(bob))));
  const unverified = actor(alice, false);
  await assertFails(requestBatch(unverified, alice, request, doc(unverified, ref.path)).commit());
  await assertSucceeds(requestBatch(db, alice, request, ref).commit());
  await assertSucceeds(requestBatch(db, alice, request).commit());
  await assertSucceeds(getDocs(query(collection(db, 'demoVisits'), where('visitorId', '==', alice))));
  await assertFails(getDocs(collection(db, 'demoVisits')));
  await assertFails(getDoc(doc(actor(admin), ref.path)));
  await assertFails(getDoc(doc(actor(bob), ref.path)));
  await assertFails(change(visitRef(db), alice, 'pending', review('approved', { reviewedBy: alice })));
  await assertSucceeds(change(ref, alice, 'pending', review('approved', { reviewedBy: alice })));
  await assertSucceeds(change(ref, alice, 'approved', { status: 'checked_in', updatedAt: serverTimestamp(), checkedInAt: serverTimestamp() }));
  await assertSucceeds(change(ref, alice, 'checked_in', { status: 'checked_out', updatedAt: serverTimestamp(), checkedOutAt: serverTimestamp() }));
  assert.equal((await assertSucceeds(getDoc(ref))).get('status'), 'checked_out');
  await env.withSecurityRulesDisabled(context => setDoc(demoGrant(context.firestore()), { enabled: false }));
  await assertFails(getDoc(ref));
});

test('a newly authenticated visitor can create and read exactly their own profile', async () => {
  const db = actor(fresh);
  await assertSucceeds(setDoc(profileRef(db, fresh), profile(fresh, { displayName: 'தமிழ் User' })));
  const snapshot = await assertSucceeds(getDoc(profileRef(db, fresh)));
  assert.equal(snapshot.get('role'), 'visitor');
  assert.equal(snapshot.get('email'), exampleEmail(fresh));
  await assertFails(getDoc(profileRef(db, bob)));
  await assertFails(getDocs(collection(db, 'users')));
  await assertFails(getDoc(profileRef(actor(admin), alice)));
});

test('profile creation rejects admin role, foreign UID, wrong email, bad times and unsupported fields', async () => {
  const db = actor(fresh);
  for (const invalid of [
    { role: 'admin' }, { role: 'security' }, { email: exampleEmail(admin) },
    { displayName: ' \n\t' }, { displayName: 'A'.repeat(101) },
    { createdAt: epoch }, { extra: true },
  ]) {
    await assertFails(setDoc(profileRef(db, fresh), profile(fresh, invalid)));
  }
  await assertFails(setDoc(profileRef(db, 'other-account'), profile(fresh)));
});

test('profiles cannot be promoted, replaced or deleted through the client', async () => {
  const db = actor(alice);
  await assertFails(updateDoc(profileRef(db, alice), { role: 'admin' }));
  await assertFails(setDoc(profileRef(db, alice), profile(alice)));
  await assertFails(deleteDoc(profileRef(db, alice)));
  await assertFails(updateDoc(profileRef(actor(admin), bob), { role: 'admin' }));
});

test('users can edit only their own valid display name while preserving account and role fields', async () => {
  for (const uid of [alice, admin]) {
    const ref = profileRef(actor(uid), uid);
    await assertSucceeds(updateDoc(ref, { displayName: 'Updated Name' }));
    assert.equal((await getDoc(ref)).get('displayName'), 'Updated Name');
    for (const invalid of [
      { displayName: ' \t' }, { displayName: 'A'.repeat(101) }, { displayName: 5 },
      { displayName: deleteField() }, { email: 'changed@example.test' },
      { createdAt: serverTimestamp() }, { role: uid === admin ? 'visitor' : 'admin' },
      { extra: true },
    ]) {
      await assertFails(updateDoc(ref, invalid));
    }
  }
  await assertFails(updateDoc(profileRef(actor(alice), bob), { displayName: 'Foreign Edit' }));
  await assertFails(updateDoc(profileRef(actor(admin), alice), { displayName: 'Foreign Edit' }));
  await assertFails(updateDoc(profileRef(anonymous(), alice), { displayName: 'Anonymous Edit' }));
});

test('a trusted administrator can read all visits, but cannot create one as admin', async () => {
  const db = actor(admin);
  const result = await assertSucceeds(getDocs(collection(db, 'visits')));
  assert.equal(result.size, 2);
  await assertSucceeds(getDoc(visitRef(db)));
  await assertFails(setDoc(visitRef(db, 'admin-visit'), newVisit(admin)));
});

test('visitor can query owned visits, not the full collection or other visitor records', async () => {
  const db = actor(alice);
  const mine = await assertSucceeds(getDocs(query(collection(db, 'visits'), where('visitorId', '==', alice))));
  assert.deepEqual(mine.docs.map(item => item.id), ['alice-visit']);
  await assertSucceeds(getDoc(visitRef(db)));
  await assertFails(getDoc(visitRef(db, 'bob-visit')));
  await assertFails(getDocs(collection(db, 'visits')));
  await assertFails(getDocs(query(collection(db, 'visits'), where('visitorId', '==', bob))));
});

test('revoking a visitor role also revokes own visit, audit and slot reads', async () => {
  const db = actor(alice);
  const reference = doc(collection(db, 'visits'));
  await assertSucceeds(requestBatch(db, alice, newVisit(alice, { schemaVersion: 2 }), reference).commit());
  const audit = collection(reference, 'audit');
  const slot = doc(db, 'visitSlots', alice, 'minutes', String(future.toMillis()));
  await assertSucceeds(getDocs(audit));
  await assertSucceeds(getDoc(slot));
  await env.withSecurityRulesDisabled(context => updateDoc(profileRef(context.firestore(), alice), { role: deleteField() }));
  await assertFails(getDoc(reference));
  await assertFails(getDocs(query(collection(db, 'visits'), where('visitorId', '==', alice))));
  await assertFails(getDocs(audit));
  await assertFails(getDoc(slot));
  await assertSucceeds(getDoc(doc(actor(admin), reference.path)));
});

test('visitor can submit a valid pending request with multiline purpose and empty optional fields', async () => {
  const db = actor(alice);
  const reference = doc(collection(db, 'visits'));
  await assertSucceeds(requestBatch(db, alice, newVisit(alice, { schemaVersion: 2, purpose: 'Meeting\nwith Admissions' }), reference).commit());
  const result = await assertSucceeds(getDoc(reference));
  assert.equal(result.get('status'), 'pending');
  assert.equal(result.get('visitorId'), alice);
  assert.equal(result.get('reviewedAt'), null);
  assert.ok(result.get('createdAt').isEqual(result.get('updatedAt')));
});

test('visit submission requires a valid trusted visitor profile', async () => {
  const db = actor(fresh);
  await assertFails(requestBatch(db, fresh, newVisit(fresh, { schemaVersion: 2 })).commit());
});

test('visit submission requires own UID, pending status and pristine lifecycle metadata', async () => {
  const db = actor(alice);
  for (const invalid of [
    { visitorId: bob }, { status: 'approved' }, { reviewedBy: admin },
    { reviewedAt: epoch }, { checkedInAt: epoch }, { checkedOutAt: epoch },
    { rejectionReason: 'not pristine' }, { createdAt: epoch }, { updatedAt: epoch },
  ]) {
    await assertFails(requestBatch(db, alice, newVisit(alice, { schemaVersion: 2, ...invalid })).commit());
  }
});

test('visit submission rejects missing, extra, wrongly typed, blank and oversized fields', async () => {
  const db = actor(alice);
  const missingHost = newVisit(alice, { schemaVersion: 2 });
  delete missingHost.host;
  await assertFails(requestBatch(db, alice, missingHost).commit());
  for (const invalid of [
    { extra: true }, { visitorName: '' }, { host: ' \t' }, { purpose: 'A'.repeat(501) },
    { contactNumber: 1234 }, { organisation: 'A'.repeat(121) },
    { scheduledAt: '2099-01-01' }, { scheduledAt: epoch },
    { expectedMinutes: 14 }, { expectedMinutes: 481 }, { expectedMinutes: 30.5 },
  ]) {
    await assertFails(requestBatch(db, alice, newVisit(alice, { schemaVersion: 2, ...invalid })).commit());
  }
});

test('owner can cancel pending request, but cannot change visitor details or reactivate it', async () => {
  const db = actor(alice);
  const ref = visitRef(db);
  await assertFails(updateDoc(ref, { status: 'cancelled', updatedAt: epoch }));
  await assertFails(updateDoc(ref, { status: 'cancelled', updatedAt: serverTimestamp(), host: 'Other' }));
  await assertSucceeds(change(ref, alice, 'pending', { status: 'cancelled', updatedAt: serverTimestamp() }));
  assert.equal((await getDoc(ref)).get('status'), 'cancelled');
  await assertFails(updateDoc(ref, { status: 'pending', updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(visitRef(actor(admin)), review()));
});

test('another visitor cannot cancel a request, and owner cannot perform admin actions', async () => {
  await assertFails(updateDoc(visitRef(actor(bob)), { status: 'cancelled', updatedAt: serverTimestamp() }));
  for (const status of ['approved', 'rejected']) {
    await assertFails(change(visitRef(actor(alice)), alice, 'pending', review(status, { reviewedBy: alice })));
  }
});

test('verified manager email does not grant permissions to a different Firebase UID', async () => {
  const db = env.authenticatedContext(alice, { email: exampleEmail(admin), email_verified: true }).firestore();
  await assertFails(getDocs(collection(db, 'visits')));
  await assertFails(change(visitRef(db), alice, 'pending', review('approved', { reviewedBy: alice })));
});

test('admin transaction can approve, check in and check out; owner sees server audit timestamps', async () => {
  const db = actor(admin);
  const ref = visitRef(db);
  async function transition(expected, changes) {
    await assertSucceeds(runTransaction(db, async txn => {
      const current = await txn.get(ref);
      assert.equal(current.get('status'), expected);
      txn.update(ref, changes);
      setAudit(txn, ref, admin, expected, changes.status);
    }));
  }
  await transition('pending', review());
  await transition('approved', { status: 'checked_in', updatedAt: serverTimestamp(), checkedInAt: serverTimestamp() });
  await transition('checked_in', { status: 'checked_out', updatedAt: serverTimestamp(), checkedOutAt: serverTimestamp() });
  const outcome = (await assertSucceeds(getDoc(visitRef(actor(alice))))).data();
  assert.equal(outcome.status, 'checked_out');
  assert.equal(outcome.reviewedBy, admin);
  assert.equal(outcome.visitorId, alice);
  assert.equal(outcome.host, 'Admissions');
  assert.ok(outcome.createdAt.isEqual(epoch));
  assert.ok(outcome.reviewedAt instanceof Timestamp);
  assert.ok(outcome.checkedInAt.toMillis() >= outcome.reviewedAt.toMillis());
  assert.ok(outcome.checkedOutAt.toMillis() >= outcome.checkedInAt.toMillis());
  assert.ok(outcome.updatedAt.isEqual(outcome.checkedOutAt));
  await assertFails(updateDoc(ref, review()));
});

test('admin can reject with or without a reason; rejected request is terminal', async () => {
  const db = actor(admin);
  await assertSucceeds(change(visitRef(db), admin, 'pending', review('rejected', { rejectionReason: 'Office closed' })));
  await assertSucceeds(change(visitRef(db, 'bob-visit'), admin, 'pending', review('rejected')));
  assert.equal((await getDoc(visitRef(actor(alice)))).get('rejectionReason'), 'Office closed');
  await assertFails(updateDoc(visitRef(db), review()));
});

test('admin cannot skip lifecycle states, cancel as administrator, or spoof review audit metadata', async () => {
  const ref = visitRef(actor(admin));
  await assertFails(updateDoc(ref, { status: 'cancelled', updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(ref, { status: 'checked_in', checkedInAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(ref, review('approved', { reviewedBy: bob })));
  await assertFails(updateDoc(ref, review('approved', { reviewedAt: epoch })));
  await assertFails(updateDoc(ref, review('approved', { rejectionReason: 'Not applicable' })));
  await assertFails(updateDoc(ref, review('rejected', { rejectionReason: 'A'.repeat(301) })));
});

test('even an administrator cannot modify immutable fields or set unrelated audit fields', async () => {
  const ref = visitRef(actor(admin));
  for (const invalid of [
    { visitorId: bob }, { host: deleteField() }, { createdAt: serverTimestamp() },
    { scheduledAt: epoch }, { checkedInAt: serverTimestamp() }, { extra: true },
  ]) {
    await assertFails(updateDoc(ref, review('approved', invalid)));
  }
  await assertSucceeds(change(ref, admin, 'pending', review()));
  await assertFails(updateDoc(ref, { status: 'checked_out', checkedOutAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(ref, { status: 'checked_in', checkedInAt: epoch, updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(ref, { status: 'checked_in', checkedInAt: serverTimestamp(), updatedAt: serverTimestamp(), reviewedBy: bob }));
});

test('audit companions are mandatory, private, immutable and tied to the real actor', async () => {
  const db = actor(admin);
  const ref = visitRef(db);
  await assertFails(updateDoc(ref, review()));
  await assertFails(change(ref, admin, 'pending', review(), { actorId: alice }));
  await assertFails(change(ref, admin, 'checked_in', review()));
  await assertFails(change(ref, admin, 'pending', review(), { operationId: '-'.repeat(36) }));
  const orphan = writeBatch(db);
  setAudit(orphan, ref, admin, 'pending', 'approved');
  await assertFails(orphan.commit());
  await assertSucceeds(change(ref, admin, 'pending', review()));
  const audit = doc(ref, 'audit', 'approved');
  assert.equal((await assertSucceeds(getDoc(audit))).get('actorId'), admin);
  await assertSucceeds(getDoc(doc(visitRef(actor(alice)), 'audit', 'approved')));
  await assertFails(getDoc(doc(visitRef(actor(bob)), 'audit', 'approved')));
  await assertSucceeds(getDocs(collection(visitRef(actor(alice)), 'audit')));
  await assertFails(getDocs(collection(visitRef(actor(bob)), 'audit')));
  await assertFails(getDocs(collection(visitRef(actor(alice, false)), 'audit')));
  await assertFails(updateDoc(audit, { actorId: alice }));
  await assertFails(deleteDoc(audit));
});

test('persistent alerts require a verified account and a current authorized visit condition', async () => {
  const ref = (db, uid, id) => doc(db, 'users', uid, 'notificationAlerts', id);
  const start = Timestamp.fromMillis(Date.now() - 45 * 60_000);
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await updateDoc(visitRef(db), { status: 'checked_in', checkedInAt: start, expectedMinutes: 30 });
  });
  const alert = {
    visitId: 'alice-visit', type: 'overdue', relatedId: null, recordedAt: serverTimestamp(),
  };
  const id = 'alice-visit_overdue';
  await assertFails(setDoc(ref(actor(alice), alice, id), alert));
  await assertFails(setDoc(ref(actor(admin, false), admin, id), alert));
  await assertFails(setDoc(ref(actor(admin), admin, 'wrong-id'), alert));
  await assertFails(setDoc(ref(actor(admin), admin, 'bob-visit_overdue'), { ...alert, visitId: 'bob-visit' }));
  const recorded = ref(actor(admin), admin, id);
  await assertSucceeds(setDoc(recorded, alert));
  await assertFails(getDoc(ref(actor(alice), admin, id)));
  await assertFails(updateDoc(recorded, { recordedAt: serverTimestamp() }));
  await assertFails(deleteDoc(recorded));
});

test('a visitor can cancel an approval and security cannot check in a cancelled visit', async () => {
  const ref = visitRef(actor(admin));
  await assertSucceeds(change(ref, admin, 'pending', review()));
  await assertSucceeds(change(visitRef(actor(alice)), alice, 'approved', { status: 'cancelled', updatedAt: serverTimestamp() }));
  await assertFails(change(ref, admin, 'cancelled', { status: 'checked_in', updatedAt: serverTimestamp(), checkedInAt: serverTimestamp() }));
});

test('a pending visit can only be approved while check-in is still possible', async () => {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await updateDoc(visitRef(db), { scheduledAt: epoch });
    await updateDoc(visitRef(db, 'bob-visit'), { scheduledAt: Timestamp.fromMillis(Date.now() - 3_600_000) });
  });
  const manager = actor(admin);
  const overdue = visitRef(manager);
  await assertFails(change(overdue, admin, 'pending', review()));
  assert.equal((await getDoc(doc(overdue, 'audit', 'approved'))).exists(), false);
  await assertSucceeds(change(overdue, admin, 'pending', review('rejected')));
  await assertSucceeds(change(visitRef(manager, 'bob-visit'), admin, 'pending', review()));
});

test('server time gates expiry and competing review or arrival writes have one winner', async () => {
  const ref = visitRef(actor(admin));
  const results = await Promise.allSettled([change(ref, admin, 'pending', review()), change(ref, admin, 'pending', review('rejected'))]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  if ((await getDoc(ref)).get('status') === 'approved') {
    await assertFails(change(ref, admin, 'approved', { status: 'expired', updatedAt: serverTimestamp() }));
  }
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(visitRef(db, 'overdue'), newVisit(alice, { status: 'approved', scheduledAt: epoch, createdAt: epoch, updatedAt: epoch }));
    await setDoc(visitRef(db, 'arriving'), newVisit(alice, { status: 'approved', createdAt: epoch, updatedAt: epoch }));
  });
  const overdue = visitRef(actor(admin), 'overdue');
  await assertFails(change(overdue, admin, 'approved', { status: 'checked_in', updatedAt: serverTimestamp(), checkedInAt: serverTimestamp() }));
  await assertSucceeds(change(overdue, admin, 'approved', { status: 'expired', updatedAt: serverTimestamp() }));
  const arriving = visitRef(actor(admin), 'arriving');
  const checkIn = () => change(arriving, admin, 'approved', { status: 'checked_in', updatedAt: serverTimestamp(), checkedInAt: serverTimestamp() });
  const attempts = await Promise.allSettled([checkIn(), checkIn()]);
  assert.equal(attempts.filter(attempt => attempt.status === 'fulfilled').length, 1);
  assert.equal((await getDoc(arriving)).get('status'), 'checked_in');
});

test('competing submissions cannot claim the same minute and leave no orphan visit', async () => {
  const db = actor(alice);
  const visit = newVisit(alice, { schemaVersion: 2 });
  const refs = [doc(collection(db, 'visits')), doc(collection(db, 'visits'))];
  const results = await Promise.allSettled(refs.map(ref => requestBatch(db, alice, visit, ref).commit()));
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  const slot = doc(db, 'visitSlots', alice, 'minutes', String(future.toMillis()));
  const id = (await getDoc(slot)).get('visitId');
  assert.ok(refs.some(ref => ref.id === id));
  assert.equal((await getDocs(query(collection(db, 'visits'), where('visitorId', '==', alice)))).size, 2);
  await assertFails(getDoc(doc(actor(bob), slot.path)));
  await assertFails(deleteDoc(slot));
});

test('notification read receipts are visible only to their owner', async () => {
  const path = ['users', alice, 'notificationReads', 'visit_submitted'];
  const mine = doc(actor(alice), ...path);
  await assertSucceeds(setDoc(mine, { readAt: serverTimestamp() }));
  assert.ok((await assertSucceeds(getDoc(mine))).get('readAt') instanceof Timestamp);
  for (const db of [actor(bob), actor(admin), anonymous()]) {
    await assertFails(getDoc(doc(db, ...path)));
    await assertFails(getDocs(collection(db, ...path.slice(0, -1))));
    await assertFails(setDoc(doc(db, ...path.slice(0, -1), 'another_receipt'), { readAt: serverTimestamp() }));
  }
  await assertFails(updateDoc(mine, { readAt: serverTimestamp() }));
});

test('cursor queries preserve ownership and return distinct records across pages', async () => {
  const { limit, orderBy, startAfter } = await import('firebase/firestore');
  await env.withSecurityRulesDisabled(async context => {
    await setDoc(visitRef(context.firestore(), 'older-alice'), newVisit(alice, {
      createdAt: Timestamp.fromMillis(epoch.toMillis() - 1), updatedAt: epoch,
    }));
  });
  const db = actor(alice);
  const constraints = [where('visitorId', '==', alice), orderBy('createdAt', 'desc'), limit(1)];
  const first = await assertSucceeds(getDocs(query(collection(db, 'visits'), ...constraints)));
  const second = await assertSucceeds(getDocs(query(collection(db, 'visits'), ...constraints, startAfter(first.docs[0]))));
  assert.equal(first.docs[0].id, 'alice-visit');
  assert.equal(second.docs[0].id, 'older-alice');
});

test('client deletes and writes to unknown collections or subcollections are denied', async () => {
  for (const db of [actor(alice), actor(admin)]) {
    await assertFails(deleteDoc(visitRef(db)));
    await assertFails(setDoc(doc(db, 'private', 'record'), { arbitrary: true }));
    await assertFails(getDoc(doc(db, 'private', 'record')));
    await assertFails(setDoc(doc(db, 'visits', 'alice-visit', 'private', 'record'), { arbitrary: true }));
  }
});
