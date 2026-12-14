// Fixture provisioning only; cannot write to a production project.
import { pathToFileURL } from 'node:url'
import { randomBytes } from 'node:crypto'

const authHost = 'http://127.0.0.1:9099'
const project = 'demo-accessflow'

async function json(response) {
  const body = await response.json()
  if (!response.ok) throw new Error(body?.error?.message ?? `Emulator HTTP ${response.status}`)
  return body
}

export async function provisionDemoAdmin(
  email = 'admin@accessflow.example',
  password = randomBytes(18).toString('base64url'),
) {
  const { localId } = await json(await fetch(
    `${authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) },
  ))
  await json(await fetch(
    `http://127.0.0.1:8080/v1/projects/${project}/databases/(default)/documents/users/${encodeURIComponent(localId)}`,
    {
      method: 'PATCH',
      headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: {
        displayName: { stringValue: 'AccessFlow Demo Admin' },
        email: { stringValue: email },
        role: { stringValue: 'admin' },
        createdAt: { timestampValue: new Date().toISOString() },
      } }),
    },
  ))
  return { email, password }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const admin = await provisionDemoAdmin()
    console.log('Local emulator only. Use these credentials to sign in until the emulators stop:')
    console.log(`Email: ${admin.email}\nPassword: ${admin.password}`)
  } catch (error) {
    console.error(`Could not provision the local demo administrator: ${error.message}`)
    console.error('Start the Auth and Firestore emulators first. Restart them if this demo account already exists.')
    process.exitCode = 1
  }
}
