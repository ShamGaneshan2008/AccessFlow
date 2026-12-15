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
  batch.set(doc(db, 'visitSlots', uid, 'minutes', String(minute)), { visitId: ref.id });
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
  await assertSucceeds(getDoc(visitRef(actor(alice))));
  await assertSucceeds(getDoc(visitRef(actor(admin))));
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
  await assertFails(updateDoc(visitRef(actor(alice)), review()));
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
  const orphan = writeBatch(db);
  setAudit(orphan, ref, admin, 'pending', 'approved');
  await assertFails(orphan.commit());
  await assertSucceeds(change(ref, admin, 'pending', review()));
  const audit = doc(ref, 'audit', 'approved');
  assert.equal((await assertSucceeds(getDoc(audit))).get('actorId'), admin);
  await assertSucceeds(getDoc(doc(visitRef(actor(alice)), 'audit', 'approved')));
  await assertFails(getDoc(doc(visitRef(actor(bob)), 'audit', 'approved')));
  await assertFails(getDocs(collection(visitRef(actor(alice)), 'audit')));
  await assertFails(updateDoc(audit, { actorId: alice }));
  await assertFails(deleteDoc(audit));
});

test('a visitor can cancel an approval and security cannot check in a cancelled visit', async () => {
  const ref = visitRef(actor(admin));
  await assertSucceeds(change(ref, admin, 'pending', review()));
  await assertSucceeds(change(visitRef(actor(alice)), alice, 'approved', { status: 'cancelled', updatedAt: serverTimestamp() }));
  await assertFails(change(ref, admin, 'cancelled', { status: 'checked_in', updatedAt: serverTimestamp(), checkedInAt: serverTimestamp() }));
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

const owner = 'owner-admin';
const otherOwner = 'other-owner-admin';
const markedVisitor = 'marked-visitor';
const markerOnly = 'owner-without-profile';
const ownerRef = (db, uid) => doc(db, 'staffOwners', uid);

async function seedStaffOwners() {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await Promise.all([
      setDoc(profileRef(db, owner), profile(owner, { role: 'admin', createdAt: epoch })),
      setDoc(profileRef(db, otherOwner), profile(otherOwner, { role: 'admin', createdAt: epoch })),
      setDoc(profileRef(db, markedVisitor), profile(markedVisitor, { createdAt: epoch })),
      ...[owner, otherOwner, markedVisitor, markerOnly].map(uid => setDoc(ownerRef(db, uid), {})),
    ]);
  });
}

test('only verified selves can get their own owner marker, including absent markers', async () => {
  await seedStaffOwners();
  const owned = await assertSucceeds(getDoc(ownerRef(actor(owner), owner)));
  assert.equal(owned.exists(), true);
  const missing = await assertSucceeds(getDoc(ownerRef(actor(admin), admin)));
  assert.equal(missing.exists(), false);
  for (const db of [actor(owner), actor(admin), actor(alice)]) {
    await assertFails(getDoc(ownerRef(db, otherOwner)));
    await assertFails(getDocs(collection(db, 'staffOwners')));
  }
  await assertFails(getDoc(ownerRef(actor(owner, false), owner)));
  await assertFails(getDoc(ownerRef(anonymous(), owner)));
});

test('owner markers cannot be created, changed, or removed by any client role', async () => {
  await seedStaffOwners();
  for (const uid of [alice, admin, owner]) {
    const db = actor(uid);
    await assertFails(setDoc(ownerRef(db, fresh), {}));
    await assertFails(updateDoc(ownerRef(db, owner), { extra: true }));
    await assertFails(deleteDoc(ownerRef(db, owner)));
  }
  await assertFails(setDoc(ownerRef(actor(alice), alice), {}));
  await assertSucceeds(getDoc(ownerRef(actor(owner), owner)));
});

test('an owner can look up a specific user but nobody can list profiles', async () => {
  await seedStaffOwners();
  const db = actor(owner);
  assert.equal((await assertSucceeds(getDoc(profileRef(db, alice)))).get('role'), 'visitor');
  assert.equal((await assertSucceeds(getDoc(profileRef(db, fresh)))).exists(), false);
  for (const uid of [owner, admin, alice, markedVisitor, markerOnly]) {
    await assertFails(getDocs(collection(actor(uid), 'users')));
  }
});

test('only a verified admin with an owner marker can grant or remove manager access', async () => {
  await seedStaffOwners();
  for (const db of [
    anonymous(), actor(alice), actor(admin), actor(owner, false), actor(markedVisitor), actor(markerOnly),
  ]) {
    await assertFails(updateDoc(profileRef(db, bob), { role: 'admin' }));
    await assertFails(getDoc(profileRef(db, bob)));
  }

  const target = profileRef(actor(owner), bob);
  const initial = (await getDoc(target)).data();
  await assertFails(getDocs(collection(actor(bob), 'visits')));
  await assertSucceeds(updateDoc(target, { role: 'admin' }));
  assert.deepEqual((await getDoc(target)).data(), { ...initial, role: 'admin' });
  await assertSucceeds(getDocs(collection(actor(bob), 'visits')));
  await assertFails(updateDoc(profileRef(actor(bob), alice), { role: 'admin' }));
  await assertSucceeds(updateDoc(target, { role: 'visitor' }));
  assert.deepEqual((await getDoc(target)).data(), initial);
  await assertFails(getDocs(collection(actor(bob), 'visits')));
});

test('role updates cannot target owners, the requester, or absent accounts, or touch other fields', async () => {
  await seedStaffOwners();
  const db = actor(owner);
  for (const uid of [owner, otherOwner, markedVisitor, markerOnly]) {
    await assertFails(updateDoc(profileRef(db, uid), { role: 'visitor' }));
  }
  await assertFails(updateDoc(profileRef(db, markedVisitor), { role: 'admin' }));
  await assertFails(updateDoc(profileRef(db, fresh), { role: 'admin' }));
  await assertFails(setDoc(profileRef(db, fresh), profile(fresh, { role: 'admin' })));
  for (const patch of [
    { role: 'owner' }, { role: 'visitor' }, { role: deleteField() },
    { role: 'admin', email: 'changed@example.test' },
    { role: 'admin', displayName: 'Changed Name' },
    { role: 'admin', createdAt: serverTimestamp() }, { role: 'admin', extra: true },
  ]) {
    await assertFails(updateDoc(profileRef(db, bob), patch));
  }
  await assertFails(updateDoc(profileRef(db, bob), { displayName: 'Changed Name' }));
  await assertFails(deleteDoc(profileRef(db, bob)));
  await assertSucceeds(updateDoc(profileRef(db, owner), { displayName: 'Own Name' }));
  assert.equal((await getDoc(profileRef(db, owner))).get('role'), 'admin');
});
