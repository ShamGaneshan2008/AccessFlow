import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, deleteField, doc, getDoc, getDocs, query, runTransaction,
  serverTimestamp, setDoc, Timestamp, updateDoc, where,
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

const actor = uid => env.authenticatedContext(uid, { email: exampleEmail(uid) }).firestore();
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
  const reference = visitRef(db, 'request');
  await assertSucceeds(setDoc(reference, newVisit(alice, { purpose: 'Meeting\nwith Admissions' })));
  const result = await assertSucceeds(getDoc(reference));
  assert.equal(result.get('status'), 'pending');
  assert.equal(result.get('visitorId'), alice);
  assert.equal(result.get('reviewedAt'), null);
  assert.ok(result.get('createdAt').isEqual(result.get('updatedAt')));
});

test('visit submission requires a valid trusted visitor profile', async () => {
  const db = actor(fresh);
  await assertFails(setDoc(visitRef(db, 'orphan'), newVisit(fresh)));
});

test('visit submission requires own UID, pending status and pristine lifecycle metadata', async () => {
  const db = actor(alice);
  for (const invalid of [
    { visitorId: bob }, { status: 'approved' }, { reviewedBy: admin },
    { reviewedAt: epoch }, { checkedInAt: epoch }, { checkedOutAt: epoch },
    { rejectionReason: 'not pristine' }, { createdAt: epoch }, { updatedAt: epoch },
  ]) {
    await assertFails(setDoc(visitRef(db, 'invalid'), newVisit(alice, invalid)));
  }
});

test('visit submission rejects missing, extra, wrongly typed, blank and oversized fields', async () => {
  const db = actor(alice);
  const missingHost = newVisit(alice);
  delete missingHost.host;
  await assertFails(setDoc(visitRef(db, 'invalid'), missingHost));
  for (const invalid of [
    { extra: true }, { visitorName: '' }, { host: ' \t' }, { purpose: 'A'.repeat(501) },
    { contactNumber: 1234 }, { organisation: 'A'.repeat(121) },
    { scheduledAt: '2099-01-01' }, { scheduledAt: epoch },
  ]) {
    await assertFails(setDoc(visitRef(db, 'invalid'), newVisit(alice, invalid)));
  }
});

test('owner can cancel pending request, but cannot change visitor details or reactivate it', async () => {
  const db = actor(alice);
  const ref = visitRef(db);
  await assertFails(updateDoc(ref, { status: 'cancelled', updatedAt: epoch }));
  await assertFails(updateDoc(ref, { status: 'cancelled', updatedAt: serverTimestamp(), host: 'Other' }));
  await assertSucceeds(updateDoc(ref, { status: 'cancelled', updatedAt: serverTimestamp() }));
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
  await assertSucceeds(updateDoc(visitRef(db), review('rejected', { rejectionReason: 'Office closed' })));
  await assertSucceeds(updateDoc(visitRef(db, 'bob-visit'), review('rejected')));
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
  await assertSucceeds(updateDoc(ref, review()));
  await assertFails(updateDoc(visitRef(actor(alice)), { status: 'cancelled', updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(ref, { status: 'checked_out', checkedOutAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(ref, { status: 'checked_in', checkedInAt: epoch, updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(ref, { status: 'checked_in', checkedInAt: serverTimestamp(), updatedAt: serverTimestamp(), reviewedBy: bob }));
});

test('client deletes and writes to unknown collections or subcollections are denied', async () => {
  for (const db of [actor(alice), actor(admin)]) {
    await assertFails(deleteDoc(visitRef(db)));
    await assertFails(setDoc(doc(db, 'private', 'record'), { arbitrary: true }));
    await assertFails(getDoc(doc(db, 'private', 'record')));
    await assertFails(setDoc(doc(db, 'visits', 'alice-visit', 'private', 'record'), { arbitrary: true }));
  }
});
