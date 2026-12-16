import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'

const loopback = /^(localhost|127\.0\.0\.1):\d+$/

export async function approveManager(projectId, uid) {
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId ?? '')) {
    throw new Error('Specify your Firebase project ID with --project.')
  }
  if (!uid || uid.length > 128 || uid.includes('/') || uid === '.' || uid === '..' || /^__.*__$/.test(uid)) {
    throw new Error('Specify the account UID from Firebase Authentication with --uid.')
  }

  const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST
  const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST
  if (projectId.startsWith('demo-')) {
    if (!loopback.test(authHost ?? '') || !loopback.test(firestoreHost ?? '')) {
      throw new Error('Demo approval requires both Firebase emulators on loopback.')
    }
  } else if (authHost || firestoreHost) {
    throw new Error('Clear both emulator host settings before approving a manager in a hosted project.')
  }

  const app = initializeApp({ projectId }, randomUUID())
  let db
  try {
    const account = await getAuth(app).getUser(uid)
    if (account.disabled || !account.email || !account.emailVerified) {
      throw new Error('Manager approval requires an enabled account with a verified email in this Firebase project.')
    }
    db = getFirestore(app)
    const profile = db.collection('users').doc(account.uid)
    return await db.runTransaction(async transaction => {
      const snapshot = await transaction.get(profile)
      const role = snapshot.get('role')
      if (role === 'admin') return false
      const approval = { role: 'admin', managerApprovedAt: FieldValue.serverTimestamp() }
      if (snapshot.exists) {
        if (role !== 'visitor') throw new Error('The existing AccessFlow profile has an unknown role. Review it before approval.')
        transaction.update(profile, approval)
      } else {
        transaction.create(profile, {
          ...approval,
          email: account.email,
          displayName: account.displayName?.trim().slice(0, 100) || 'Visitor Manager',
          createdAt: FieldValue.serverTimestamp(),
        })
      }
      return true
    })
  } finally {
    try { await db?.terminate() }
    finally { await deleteApp(app) }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { values } = parseArgs({ options: { project: { type: 'string' }, uid: { type: 'string' } } })
    const changed = await approveManager(values.project, values.uid)
    console.log(`${changed ? 'Approved Visitor Manager' : 'Already a Visitor Manager'}: ${values.uid} (${values.project})`)
  } catch (error) {
    console.error(`Manager approval failed: ${error.message}`)
    process.exitCode = 1
  }
}
