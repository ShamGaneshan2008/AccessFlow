import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { test } from 'node:test';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import {
  Timestamp, collection, doc, documentId, getDocFromServer, getDocsFromServer, limit, onSnapshot,
  orderBy, query, runTransaction, serverTimestamp, setDoc, startAfter, where,
} from 'firebase/firestore';
import { filterVisits } from '../src/lib/visitViews.js';
import { scheduleInsights, visitorAnalytics } from '../src/lib/operationsInsights.js';
import { dayKey } from '../src/lib/time.js';
import { reconcileConcurrentWrite } from '../src/lib/transactions.js';

const projectId = 'demo-accessflow';
const sizes = [10, 50, 100, 500, 1000];
const visitorId = 'audit-visitor';
const managerId = 'audit-manager';
const minimum = Math.ceil((Date.now() + 3_600_000) / 60_000) * 60_000;
const percent = (values, fraction) => [...values].sort((a, b) => a - b)[Math.ceil(values.length * fraction) - 1];
const ms = value => Number(value.toFixed(2));

async function workloads(count, parallel, execute) {
  const started = performance.now();
  const samples = [];
  const results = [];
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(count, parallel) }, async () => {
    while (cursor < count) {
      const index = cursor++;
      const at = performance.now();
      try { results[index] = await execute(index); }
      catch (error) { results[index] = { error: error.code ?? error.message }; }
      finally { samples.push(performance.now() - at); }
    }
  }));
  return {
    wallMs: ms(performance.now() - started),
    p50Ms: ms(percent(samples, .5)),
    p95Ms: ms(percent(samples, .95)),
    committed: results.filter(result => result.committed).length,
    noOp: results.filter(result => result.committed === false).length,
    retries: results.reduce((sum, result) => sum + Math.max(0, (result.attempts ?? 1) - 1), 0),
    reconciled: results.filter(result => result.reconciled).length,
    failures: results.filter(result => result.error).map(result => result.error),
  };
}

function audit(transaction, ref, uid, previousStatus, status, operationId) {
  transaction.set(doc(ref, 'audit', status), {
    actorId: uid, visitId: ref.id, previousStatus, status, operationId, occurredAt: serverTimestamp(),
  });
}

function submit(db, offset, scope = 'visits') {
  const ref = doc(collection(db, scope));
  const millis = minimum + offset * 60_000;
  const slot = doc(db, scope === 'visits' ? 'visitSlots' : 'demoVisitSlots', visitorId, 'minutes', String(millis));
  const operationId = randomUUID();
  let attempts = 0;
  return runTransaction(db, async transaction => {
    attempts++;
    if ((await transaction.get(slot)).exists()) return { committed: false, attempts };
    transaction.set(ref, {
      schemaVersion: 2, visitorId, visitorName: 'Synthetic Visitor', contactNumber: '', organisation: '',
      host: 'Audit Desk', purpose: `Fixture ${offset}`, scheduledAt: Timestamp.fromMillis(millis), expectedMinutes: 30,
      status: 'pending', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), reviewedBy: null,
      reviewedAt: null, rejectionReason: '', checkedInAt: null, checkedOutAt: null,
    });
    transaction.set(slot, { visitId: ref.id });
    audit(transaction, ref, visitorId, null, 'pending', operationId);
    return { committed: true, attempts };
  }, { maxAttempts: 4 }).catch(error => reconcileConcurrentWrite(error, async () => {
    const reservation = await getDocFromServer(slot);
    if (!reservation.exists()) return null;
    const previous = await getDocFromServer(doc(db, scope, reservation.get('visitId')));
    return previous.exists() ? previous : null;
  }, () => ({ committed: false, attempts, reconciled: true })));
}

function transition(ref, previousStatus, status, fields) {
  const operationId = randomUUID();
  let attempts = 0;
  return runTransaction(ref.firestore, async transaction => {
    attempts++;
    const snapshot = await transaction.get(ref);
    if (snapshot.get('status') !== previousStatus) return { committed: false, attempts };
    transaction.update(ref, { ...fields, status, updatedAt: serverTimestamp() });
    audit(transaction, ref, managerId, previousStatus, status, operationId);
    return { committed: true, attempts };
  }, { maxAttempts: 4 }).catch(error => reconcileConcurrentWrite(error, async () => {
    const current = await getDocFromServer(ref);
    if (!current.exists() || current.get('status') === previousStatus) return null;
    return getDocFromServer(doc(ref, 'audit', status));
  }, () => ({ committed: false, attempts, reconciled: true })));
}

function firstServerSnapshot(queryRef, counters) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { stop(); reject(Error('Listener timed out')); }, 15000);
    const stop = onSnapshot(queryRef, { includeMetadataChanges: true }, snapshot => {
      if (snapshot.metadata.fromCache) return;
      clearTimeout(timeout);
      stop();
      counters.closed++;
      counters.delivered += snapshot.size;
      resolve();
    }, error => { clearTimeout(timeout); stop(); reject(error); });
  });
}

function cpu(run) {
  for (let index = 0; index < 5; index++) run();
  const samples = Array.from({ length: 20 }, () => {
    const start = performance.now();
    run();
    return performance.now() - start;
  });
  return { p50Ms: ms(percent(samples, .5)), p95Ms: ms(percent(samples, .95)) };
}

test('isolated Firestore concurrency, complete histories and listener churn', { timeout: 360_000 }, async t => {
  const target = /^(127\.0\.0\.1|localhost):(\d+)$/.exec(process.env.FIRESTORE_EMULATOR_HOST ?? '');
  assert.ok(target, 'This suite requires the local Firebase CLI emulator');
  const env = await initializeTestEnvironment({
    projectId,
    firestore: { host: target[1], port: Number(target[2]), rules: await readFile(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
  t.after(() => env.cleanup());
  const createActor = uid => env.authenticatedContext(uid, { email: `${uid}@accessflow.invalid`, email_verified: true }).firestore();
  const visitor = createActor(visitorId);
  const manager = createActor(managerId);
  for (const size of sizes) {
    await t.test(`${size} records`, async () => {
      await env.clearFirestore();
      await env.withSecurityRulesDisabled(async context => {
        const db = context.firestore();
        await Promise.all([
          ...[[visitorId, 'visitor'], [managerId, 'admin']].map(([uid, role]) => setDoc(doc(db, 'users', uid), {
            role, displayName: 'Audit fixture', email: `${uid}@accessflow.invalid`, createdAt: serverTimestamp(),
          })),
          setDoc(doc(db, 'demoWorkspaces', visitorId), { enabled: true }),
        ]);
      });
      const heapBefore = process.memoryUsage().heapUsed;
      const created = await workloads(size, 20, index => submit(visitor, index));
      assert.equal(created.committed, size, JSON.stringify(created));
      const live = collection(manager, 'visits');
      const owned = query(collection(visitor, 'visits'), where('visitorId', '==', visitorId));
      const demo = query(collection(visitor, 'demoVisits'), where('visitorId', '==', visitorId));
      assert.equal((await submit(visitor, 0, 'demoVisits')).committed, true);
      const snapshot = await getDocsFromServer(live);
      assert.equal(snapshot.size, size);
      const visits = snapshot.docs.map(entry => ({ id: entry.id, ...entry.data() }));
      const ref = snapshot.docs[0].ref;
      const exact = await getDocsFromServer(query(live, where(documentId(), '==', ref.id)));
      assert.deepEqual(exact.docs.map(entry => entry.id), [ref.id]);
      const demoRecord = (await getDocsFromServer(demo)).docs[0];
      const exactDemo = await getDocsFromServer(query(demo, where(documentId(), '==', demoRecord.id)));
      assert.deepEqual(exactDemo.docs.map(entry => entry.id), [demoRecord.id]);
      const contested = {
        duplicateSubmission: await workloads(10, 10, () => submit(visitor, size)),
        approval: await workloads(10, 10, () => transition(ref, 'pending', 'approved', {
          reviewedBy: managerId, reviewedAt: serverTimestamp(),
        })),
        checkIn: await workloads(10, 10, () => transition(ref, 'approved', 'checked_in', { checkedInAt: serverTimestamp() })),
        checkOut: await workloads(10, 10, () => transition(ref, 'checked_in', 'checked_out', { checkedOutAt: serverTimestamp() })),
      };
      for (const [phase, results] of Object.entries(contested)) {
        assert.equal(results.committed, 1, phase + ' ' + JSON.stringify(results));
        assert.equal(results.noOp, 9, phase + ' ' + JSON.stringify(results));
        assert.deepEqual(results.failures, []);
      }
      assert.equal((await getDocFromServer(ref)).get('status'), 'checked_out');
      assert.equal((await getDocsFromServer(collection(ref, 'audit'))).size, 4);

      const listeners = { opened: 0, closed: 0, delivered: 0 };
      const switchStart = performance.now();
      for (const scope of [owned, demo, live, demo, owned, live]) {
        listeners.opened++;
        await firstServerSnapshot(scope, listeners);
      }
      listeners.wallMs = ms(performance.now() - switchStart);
      assert.equal(listeners.closed, listeners.opened);
      assert.equal(listeners.delivered, 4 * (size + 1) + 2);

      const archiveStart = performance.now();
      const history = [];
      let cursor;
      let queries = 0;
      for (;;) {
        const page = await getDocsFromServer(query(owned, orderBy('createdAt', 'desc'), ...(cursor ? [startAfter(cursor)] : []), limit(25)));
        queries++;
        history.push(...page.docs.map(entry => entry.id));
        if (page.size < 25) break;
        cursor = page.docs.at(-1);
      }
      const archive = { queries, documents: history.length, wallMs: ms(performance.now() - archiveStart) };
      assert.equal(new Set(history).size, size + 1);
      const now = new Date();
      const syntheticDay = dayKey(new Date(minimum));
      const metrics = {
        size, maxConcurrentSubmissions: 20, created, contested, listeners, archive,
        filter: cpu(() => filterVisits(visits, 'pending', syntheticDay, 'Audit')),
        analytics: cpu(() => { visitorAnalytics(visits, now); scheduleInsights(visits, now); }),
        exactLookupDocuments: { collection: size, reference: exact.size },
        logicalDocumentReads: size + archive.documents + listeners.delivered + 9
          + size + created.retries + Object.values(contested).reduce((sum, group) => sum + 10 + group.retries + 2 * group.reconciled, 0),
        logicalCommittedWrites: 3 * (size + 2) + 6,
        heapDeltaMiB: Number(((process.memoryUsage().heapUsed - heapBefore) / 1024 ** 2).toFixed(2)),
      };
      t.diagnostic(JSON.stringify(metrics));
    });
  }
});
