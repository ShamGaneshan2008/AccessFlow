import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { performance } from 'node:perf_hooks'
import { test } from 'node:test'
import { chromium } from 'playwright'
import AxeBuilder from '@axe-core/playwright'
import { approveManager } from '../scripts/approve-manager.js'
import { emulatorEmailCode, provisionDemoAdmin, verifyDemoAccount } from '../scripts/seed-demo.js'
import { nextVisitTime, parseVisitTime } from '../src/lib/time.js'

const base = 'http://127.0.0.1:5178'
const pw = 'LocalTestOnly!2026'
const labels = (page, text) => page.getByLabel(new RegExp(text, 'i')).first()
const externalPopupAssets = url => ['unpkg.com', 'fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname)

async function waitForServer() {
  for (let i = 0; i < 80; i++) {
    if (await fetch(base).then(r => r.ok).catch(() => false)) return
    await delay(250)
  }
  throw new Error('Vite did not start')
}

function futureIst() {
  const nextDay = new Date(Date.now() + (24 * 60 + 330) * 60_000)
  return nextDay.toISOString().slice(0, 10) + 'T14:00'
}

test('real Firebase browser flow: requests, live lifecycle, roles and responsive UI', { timeout: 240_000 }, async (t) => {
  const vite = 'node_modules/vite/bin/vite.js'
  const build = spawnSync(process.execPath, [vite, 'build', '--mode', 'demo', '--outDir', 'dist-demo'], { stdio: 'inherit' })
  assert.ifError(build.error)
  assert.equal(build.status, 0, 'Build the emulator bundle before starting browser checks')
  const server = spawn(process.execPath, [vite, 'preview', '--outDir', 'dist-demo', '--host', '127.0.0.1', '--port', '5178', '--strictPort'], { stdio: 'inherit' })
  t.after(() => server.kill('SIGTERM'))
  await waitForServer()
  const browser = await chromium.launch({
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}),
    args: ['--no-sandbox'],
  })
  const video = process.env.ACCESSFLOW_RECORDINGS_DIR
  const visitorContext = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Los_Angeles', ...(video ? { recordVideo: { dir: join(video, 'visitor') } } : {}) })
  const adminContext = await browser.newContext(video ? { recordVideo: { dir: join(video, 'manager') } } : {})
  await adminContext.route(externalPopupAssets, route => route.abort())
  const outsiderContext = await browser.newContext()
  const visitor = await visitorContext.newPage()
  const admin = await adminContext.newPage()
  const adminDashboard = await adminContext.newPage()
  const outsider = await outsiderContext.newPage()
  t.after(async () => {
    await Promise.all([visitorContext.close(), adminContext.close(), outsiderContext.close()])
    if (video) await Promise.all([
      visitor.video().saveAs(join(video, 'visitor-lifecycle.webm')),
      admin.video().saveAs(join(video, 'manager-lifecycle.webm')),
    ])
    await browser.close()
  })
  const pageErrors = []
  let firstFailure = false
  for (const page of [visitor, admin, adminDashboard, outsider]) {
    page.setDefaultTimeout(12_000)
    page.on('pageerror', error => pageErrors.push(error.message))
  }

  const id = Date.now()
  const visitorEmail = `visitor-${id}@accessflow.example`
  const adminCredentials = await provisionDemoAdmin(`admin-${id}@accessflow.example`)
  const allowed = `Campus tour ${id}`
  const cancelled = `Workshop visit ${id}`
  const rejected = `Fixture visit ${id}`
  let requestMinute = 0
  const button = (page, name) => page.getByRole('button', { name, exact: true })
  const screenshots = process.env.ACCESSFLOW_SCREENSHOTS_DIR
  if (screenshots) await mkdir(screenshots, { recursive: true })
  async function capture(page, filename) {
    const previous = page.viewportSize()
    try {
      if (!filename.includes('mobile')) await page.setViewportSize({ width: 1440, height: 960 })
      await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0) })
      await page.waitForTimeout(400)
      const audit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
      assert.deepEqual(audit.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })), [], `${filename}: automated accessibility`)
      if (screenshots) await page.screenshot({ path: join(screenshots, filename + '.png'), fullPage: true, animations: 'disabled' })
    } finally {
      await page.setViewportSize(previous)
    }
  }

  async function register(page, name, email) {
    await page.goto(base + '/register')
    await labels(page, 'Full name').waitFor()
    if (email === visitorEmail) await capture(page, 'auth-registration')
    await labels(page, 'Full name').fill(name)
    await labels(page, 'Email address').fill(email)
    await page.locator('input[name=password]').fill(pw)
    if (email === visitorEmail) {
      await button(page, 'Show password').click()
      assert.equal(await page.locator('input[name=password]').getAttribute('type'), 'text')
      await button(page, 'Hide password').click()
      await page.locator('input[name=confirmPassword]').fill('MismatchedExample!')
      await button(page, 'Create account').click()
      await page.getByText('The passwords do not match.', { exact: true }).waitFor()
    }
    await page.locator('input[name=confirmPassword]').fill(pw)
    await button(page, 'Create account').click()
    await page.waitForURL('**/verify-email')
    let code = await getCode(email, 'VERIFY_EMAIL')
    assert.equal(await page.getByRole('button', { name: /^Resend in / }).isDisabled(), true)
    if (email === visitorEmail) await capture(page, 'auth-verification-mobile')
    await page.goto(base + '/visitor/history')
    await page.waitForURL('**/verify-email')
    await page.getByRole('button', { name: /^Resend in / }).waitFor()
    if (email === visitorEmail) {
      await page.clock.setSystemTime(new Date(Date.now() + 61_000))
      await button(page, 'Resend verification email').click()
      await page.getByText(/Verification email sent/).waitFor()
      const replacement = await getCode(email, 'VERIFY_EMAIL')
      assert.notEqual(replacement, code)
      code = replacement
      await page.clock.setSystemTime(new Date())
      await page.goto(actionLink('verifyEmail', 'invalid-test-action'))
      await button(page, 'Confirm email').click()
      await page.getByRole('alert').getByText(/invalid|expired/i).waitFor()
    }
    await page.goto(actionLink('verifyEmail', code))
    await button(page, 'Confirm email').click()
    await page.waitForURL('**/visitor')
  }

  async function getCode(email, event) {
    for (let attempt = 0; attempt < 30; attempt++) {
      const code = await emulatorEmailCode(email, event)
      if (code) return code
      await delay(100)
    }
    throw new Error(`The Auth Emulator did not create an ${event} action`)
  }

  function actionLink(mode, code, continuation) {
    const params = new URLSearchParams({ mode, oobCode: code })
    if (continuation) params.set('continueUrl', new URL(continuation, base).href)
    return `${base}/auth/action?${params}`
  }

  async function googlePopup(page, label) {
    const opened = page.waitForEvent('popup', { timeout: 10_000 })
    await button(page, label).click()
    const popup = await opened.catch(async failure => {
      const error = await page.getByRole('alert').first().textContent({ timeout: 1000 }).catch(() => '')
      throw new Error(`${failure.message} ${error}`, { cause: failure })
    })
    await popup.locator('#add-account-button').waitFor()
    return popup
  }

  async function addGoogleAccount(popup, email, name, photo = '') {
    await popup.locator('#add-account-button').click()
    await popup.locator('#email-input').fill(email)
    await popup.locator('#display-name-input').fill(name)
    if (photo) await popup.locator('#profile-photo-input').fill(photo)
    await popup.locator('#sign-in').click()
  }

  async function createVisit(purpose, page = visitor, name = 'Taylor Demo') {
    await page.goto(base + '/visitor/new')
    await labels(page, 'Visitor name').fill(name)
    await labels(page, 'Host or department').fill('Facilities team')
    await labels(page, 'Purpose').fill(purpose)
    const scheduled = page.locator('input[type="datetime-local"]')
    const minute = String(requestMinute++).padStart(2, '0')
    if (await scheduled.count()) {
      await scheduled.fill(`${futureIst().slice(0, -2)}${minute}`)
    } else {
      await page.locator('input[type="date"]').fill(futureIst().slice(0, 10))
      await page.locator('input[type="time"]').fill(`14:${minute}`)
    }
    if (page === visitor) await capture(page, 'new-visit')
    const start = performance.now()
    await button(page, 'Submit request').click()
    await page.waitForURL('**/visitor/history')
    t.diagnostic(`Visit submission to history: ${Math.round(performance.now() - start)} ms`)
  }

  function row(page, purpose) {
    return page.getByRole('row').filter({ hasText: purpose })
  }

  async function confirm(page, entry, action, reason) {
    await button(entry, action).click()
    const dialog = page.getByRole('dialog')
    await dialog.waitFor({ state: 'visible' })
    if (reason) await labels(dialog, 'reason').fill(reason)
    await button(dialog, action).click()
    if (action === 'Accept visit') await button(dialog, 'Approved').waitFor()
    await dialog.waitFor({ state: 'hidden' })
  }

  async function status(entry, statusText) {
    await entry.getByText(statusText, { exact: true }).first().waitFor()
  }

  async function stage(name, run) {
    await t.test(name, { skip: firstFailure ? 'Earlier workflow step failed' : false }, async () => {
      try {
        await run()
      } catch (error) {
        firstFailure = true
        for (const page of [visitor, admin, adminDashboard, outsider]) {
          const state = await page.locator('body').innerText({ timeout: 1000 }).catch(() => '')
          const location = new URL(page.url())
          console.error('Browser diagnostics:', `${location.origin}${location.pathname}`, state.slice(0, 400))
        }
        console.error('Uncaught page errors:', pageErrors)
        throw error
      }
    })
  }

  await stage('signed-out deep link, registration and role redirect', async () => {
    await visitor.goto(base)
    await visitor.getByRole('heading', { name: /Every arrival/ }).waitFor()
    await visitor.emulateMedia({ colorScheme: 'dark' })
    await visitor.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
    await visitor.emulateMedia({ colorScheme: 'light' })
    await visitor.waitForFunction(() => document.documentElement.dataset.theme === 'light')
    await button(visitor, 'Dark mode').click()
    await visitor.waitForFunction(() => getComputedStyle(document.documentElement).colorScheme === 'dark')
    await visitor.reload()
    assert.equal(await button(visitor, 'Dark mode').getAttribute('aria-pressed'), 'true')
    assert.equal(await visitor.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
    await visitor.emulateMedia({ reducedMotion: 'reduce' })
    await button(visitor, 'Dark mode').click()
    await visitor.waitForFunction(() => document.documentElement.dataset.theme === 'light')
    await visitor.emulateMedia({ reducedMotion: 'no-preference' })
    await button(visitor, 'Visitor workspace').click()
    await visitor.getByRole('heading', { name: 'You’re expected.' }).waitFor()
    await button(visitor, 'Preview an approval').click()
    await visitor.getByText('Your visit has been approved.', { exact: true }).waitFor()
    await button(visitor, 'Reset walkthrough').click()
    await button(visitor, 'Manager workspace').click()
    await visitor.getByRole('heading', { name: 'A clear view of every arrival.' }).waitFor()
    await visitor.locator('.steps-section').scrollIntoViewIfNeeded()
    await visitor.waitForTimeout(400)
    await capture(visitor, 'landing')
    await capture(visitor, 'landing-mobile')
    await button(visitor, 'Dark mode').click()
    await capture(visitor, 'landing-dark')
    await button(visitor, 'Dark mode').click()
    await visitor.goto(base + '/login')
    await visitor.getByRole('heading', { name: 'Sign in to AccessFlow' }).waitFor()
    await capture(visitor, 'portal-selection')
    await visitor.getByRole('link', { name: 'Visitor Login', exact: true }).click()
    await visitor.waitForURL('**/visitor/login')
    await visitor.getByRole('heading', { name: 'Visitor Login' }).waitFor()
    await capture(visitor, 'visitor-login')
    await visitor.goto(base + '/visitor')
    await visitor.waitForURL('**/visitor/login')
    await register(visitor, 'Taylor Demo', visitorEmail)
    await visitor.goto(base + '/admin')
    await visitor.waitForURL('**/visitor')
    await button(visitor, 'Dark mode').click()
    await visitor.waitForFunction(() => getComputedStyle(document.documentElement).colorScheme === 'dark')
    await button(visitor, 'Dark mode').click()
    await visitor.waitForFunction(() => document.documentElement.dataset.theme === 'light')
    assert.equal(await visitor.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
    await capture(visitor, 'visitor-dashboard')
    await button(visitor, 'Dark mode').click()
    await capture(visitor, 'visitor-dashboard-dark')
    await button(visitor, 'Dark mode').click()
  })

  await stage('manager portal rejects a verified visitor and exposes no registration form', async () => {
    await outsider.goto(base + '/login')
    await outsider.getByRole('link', { name: 'Visitor Manager Login', exact: true }).click()
    await outsider.getByRole('heading', { name: 'Visitor Manager Login' }).waitFor()
    await outsider.goto(base + '/manager/login?mode=register')
    await labels(outsider, 'Email address').waitFor()
    assert.equal(await outsider.getByRole('button', { name: 'Create account' }).count(), 0)
    assert.equal(await outsider.locator('input[name=displayName]').count(), 0)
    await labels(outsider, 'Email address').fill(visitorEmail)
    await outsider.locator('input[name=password]').fill(pw)
    await button(outsider, 'Sign in').click()
    await outsider.getByRole('heading', { name: 'Visitor Manager access denied' }).waitFor()
    await capture(outsider, 'manager-denied')
    await outsider.getByRole('link', { name: 'Visitor Login' }).click()
    await outsider.waitForURL('**/visitor')
    await button(outsider, 'Sign out').click()
    await outsider.waitForURL('**/visitor/login')
  })

  await stage('IST picker defaults to the next future minute and blocks past dates and times', async () => {
    await visitor.goto(base + '/visitor/new')
    const picker = visitor.locator('input[name=scheduledAt]')
    const minimum = await picker.getAttribute('min')
    assert.equal(await picker.inputValue(), minimum)
    assert.ok(parseVisitTime(minimum).getTime() > Date.now() - 1000)
    assert.ok(parseVisitTime(minimum).getTime() <= Date.now() + 60_000)
    assert.equal(await picker.getAttribute('step'), '60')
    await labels(visitor, 'Host or department').fill('Picker verification')
    await labels(visitor, 'Purpose').fill('Validate past date restrictions')
    for (const past of [nextVisitTime(new Date(Date.now() - 86400000)), nextVisitTime(new Date(Date.now() - 60000))]) {
      await picker.fill(past)
      assert.equal(await picker.evaluate(input => input.validity.rangeUnderflow), true)
      await button(visitor, 'Submit request').click()
      assert.ok(visitor.url().endsWith('/visitor/new'))
    }
    // Bypassing browser constraints must still hit the existing submit validation.
    await picker.evaluate(input => input.removeAttribute('min'))
    await button(visitor, 'Submit request').click()
    await visitor.getByText('Choose a valid future date and time in Indian Standard Time (IST).', { exact: true }).waitFor()
    await picker.evaluate((input, value) => input.setAttribute('min', value), minimum)
    await picker.fill(futureIst())
    assert.equal(await picker.evaluate(input => input.validity.valid), true)
  })

  await stage('profile editing persists and prefills new visit requests', async () => {
    await visitor.goto(base + '/visitor/settings')
    await labels(visitor, 'Full name').fill('   ')
    await button(visitor, 'Save profile').click()
    await visitor.getByText('Enter your full name.', { exact: true }).waitFor()
    await labels(visitor, 'Full name').fill('Taylor Updated')
    await button(visitor, 'Save profile').click()
    await visitor.getByText('Profile updated.', { exact: true }).waitFor()
    const appearance = visitor.getByLabel('Appearance', { exact: true })
    await appearance.selectOption('dark')
    await visitor.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
    await appearance.selectOption('system')
    await visitor.waitForFunction(() => document.documentElement.dataset.theme === 'light')
    await capture(visitor, 'settings')
    await visitor.reload()
    assert.equal(await labels(visitor, 'Full name').inputValue(), 'Taylor Updated')
    await visitor.goto(base + '/visitor/new')
    assert.equal(await labels(visitor, 'Visitor name').inputValue(), 'Taylor Updated')
  })

  await stage('an account without a profile can finish registration after reload', async () => {
    const recoveryContext = await browser.newContext()
    try {
      const email = `unfinished-${id}@accessflow.example`
      const response = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: pw, returnSecureToken: true }),
      })
      assert.equal(response.ok, true, 'Create only the Auth account, as left by a failed profile write')
      await verifyDemoAccount(email, (await response.json()).idToken)
      const page = await recoveryContext.newPage()
      page.on('pageerror', error => pageErrors.push(error.message))
      await page.goto(base + '/visitor/login')
      await labels(page, 'Email address').fill(email)
      await page.locator('input[name=password]').fill(pw)
      await button(page, 'Sign in').click()
      await button(page, 'Finish registration').waitFor()
      await page.reload()
      await labels(page, 'Full name').fill('Recovered Visitor')
      await button(page, 'Finish registration').click()
      await page.getByRole('heading', { name: 'Welcome, Recovered', exact: true }).waitFor()
      await page.reload()
      await page.getByRole('heading', { name: 'Welcome, Recovered', exact: true }).waitFor()
      await page.goto(base + '/admin')
      await page.waitForURL('**/visitor')
    } finally {
      await recoveryContext.close()
    }
  })

  await stage('admin signs in and sees a visitor request live', async () => {
    await admin.goto(base + '/admin/pending')
    await admin.waitForURL('**/manager/login')
    await labels(admin, 'Email address').waitFor()
    await capture(admin, 'manager-login')
    await labels(admin, 'Email address').fill(adminCredentials.email)
    await admin.locator('input[name=password]').fill(adminCredentials.password)
    await admin.getByRole('checkbox', { name: 'Remember me' }).check()
    await button(admin, 'Sign in').click()
    await admin.waitForURL('**/admin')
    await admin.getByLabel('Visitor Manager account menu').waitFor()
    const dashboardStart = performance.now()
    await adminDashboard.goto(base + '/admin')
    await adminDashboard.locator('article').filter({ hasText: 'Pending requests' }).getByText('0', { exact: true }).waitFor()
    t.diagnostic(`Admin dashboard to first confirmed count: ${Math.round(performance.now() - dashboardStart)} ms`)
    await admin.goto(base + '/admin/visits')
    await createVisit(allowed)
    await visitor.getByText('Visit request submitted. Its progress will appear here.', { exact: true }).waitFor()
    await status(row(admin, allowed), 'Pending')
    await status(row(visitor, allowed), 'Pending')
    assert.equal(await button(row(visitor, allowed), 'Accept visit').count(), 0)
    assert.equal(await button(row(visitor, allowed), 'Decline visit').count(), 0)
    assert.equal(await button(row(visitor, allowed), 'View pass').count(), 0)
    await adminDashboard.getByText('No arrivals or departures recorded in the last seven days.').waitFor()
    await adminDashboard.locator('article').filter({ hasText: 'Pending requests' }).getByText('1', { exact: true }).waitFor()
    await labels(admin, 'Search visits').fill(allowed.toUpperCase())
    await status(row(admin, allowed), 'Pending')
    await admin.getByRole('combobox', { name: 'Status' }).selectOption('approved')
    await admin.getByText('No matching visits', { exact: true }).waitFor()
    await admin.getByRole('combobox', { name: 'Status' }).selectOption('pending')
    await labels(admin, 'Scheduled date').fill(futureIst().slice(0, 10))
    await status(row(admin, allowed), 'Pending')
    const downloadEvent = admin.waitForEvent('download')
    await button(admin, 'Export CSV').click()
    const download = await downloadEvent
    assert.match(download.suggestedFilename(), /^accessflow-visits-\d{4}-\d{2}-\d{2}\.csv$/)
    const exported = await readFile(await download.path(), 'utf8')
    assert.ok(exported.includes(allowed))
    assert.equal(exported.trim().split('\r\n').length, 2, 'Export contains the header and only the filtered request')
    await button(admin, 'Clear filters').first().click()
    await adminDashboard.getByRole('link', { name: 'View pending requests' }).click()
    await adminDashboard.getByRole('heading', { name: 'Pending visit requests' }).waitFor()
    await adminDashboard.getByLabel('Pending request count').getByText('1').waitFor()
    await button(row(adminDashboard, allowed), 'Accept visit').waitFor()
    await button(row(adminDashboard, allowed), 'Decline visit').waitFor()
    await capture(adminDashboard, 'manager-pending')
    await adminDashboard.goto(base + '/admin')
    await admin.getByRole('link', { name: 'Pending requests', exact: true }).click()
    await admin.setViewportSize({ width: 390, height: 844 })
    assert.equal(await admin.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
    await capture(admin, 'management-mobile')
    await admin.setViewportSize({ width: 1280, height: 720 })
  })

  await stage('visitor receives approval, arrival and checkout live', async () => {
    const record = row(admin, allowed)
    const mine = row(visitor, allowed)
    const pass = visitor.getByRole('dialog', { name: 'Visitor pass' })
    const traffic = adminDashboard.getByRole('list', { name: 'Daily visitor traffic' })
    await button(mine, 'Cancel request').click()
    const cancellation = visitor.getByRole('dialog', { name: 'Cancel this request?' })
    for (const [action, statusText, nextPage] of [
      ['Accept visit', 'Approved', 'Approved visits'],
      ['Check In', 'Checked in', 'Visitors currently inside'],
      ['Check Out', 'Checked out', 'Visit history'],
    ]) {
      await confirm(admin, record, action)
      await admin.getByRole('link', { name: nextPage, exact: true }).click()
      await status(record, statusText)
      if (statusText === 'Approved') {
        await admin.getByLabel('Pending request count').getByText('0').waitFor()
        await button(cancellation, 'Cancel request').click()
        await cancellation.getByRole('alert').getByText(/This visit has already changed/).waitFor()
        await button(cancellation, 'Keep unchanged').click()
        await visitor.getByRole('region', { name: 'Visit approval' }).waitFor()
        await capture(visitor, 'approval-mobile')
        await status(mine, statusText)
        await button(mine, 'View timeline').click()
        await visitor.getByRole('list', { name: 'Visitor journey' }).waitFor()
        await capture(visitor, 'journey-mobile')
        await visitor.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click()
        await button(visitor, 'Open your pass').click()
        await pass.getByText('Taylor Demo', { exact: true }).waitFor()
        await button(pass, 'Close').click()
        await visitor.reload()
        await status(mine, statusText)
        assert.equal(await visitor.getByRole('region', { name: 'Visit approval' }).count(), 0, 'Refreshing must not replay an approval celebration')
        await button(mine, 'View pass').click()
        await pass.getByText('Taylor Demo', { exact: true }).waitFor()
        const reference = await pass.locator('code').innerText()
        await labels(admin, 'Search visits').fill(`${reference}x`)
        await admin.getByText('No matching visits', { exact: true }).waitFor()
        await labels(admin, 'Search visits').fill(reference)
        await record.waitFor()
        await visitor.evaluate(() => { window.print = () => { document.body.dataset.printInvoked = 'true' } })
        await button(pass, 'Print pass').click()
        assert.equal(await visitor.locator('body').getAttribute('data-print-invoked'), 'true')
        await visitor.emulateMedia({ media: 'print' })
        assert.equal(await visitor.locator('#root').isVisible(), false)
        assert.equal(await pass.isVisible(), true)
        await visitor.emulateMedia({ media: 'screen' })
        await capture(visitor, 'visitor-pass-mobile')
        await labels(admin, 'Search visits').fill('')
        await capture(admin, 'manager-approved')
      }
      if (statusText === 'Checked in') {
        await pass.getByText('Checked in', { exact: true }).waitFor()
        await traffic.getByText(/1 arrivals, 0 departures/).waitFor()
        await adminDashboard.locator('article').filter({ hasText: 'Currently inside' }).getByText('1', { exact: true }).waitFor()
        await capture(admin, 'manager-inside')
      }
    }
    await capture(admin, 'manager-history')
    await pass.getByText(/This pass is unavailable/).waitFor()
    assert.equal(await button(pass, 'Print pass').count(), 0)
    await visitor.keyboard.press('Escape')
    assert.equal(await pass.count(), 0)
    await status(mine, 'Checked out')
    assert.equal(await button(mine, 'View pass').count(), 0)
    await traffic.getByText(/1 arrivals, 1 departures/).waitFor()
    await capture(adminDashboard, 'live-visitor-traffic')
    assert.equal(await button(mine, 'Cancel request').count(), 0)
    await mine.getByText(/^In:/).waitFor()
    await mine.getByText(/^Out:/).waitFor()
    assert.equal(await visitor.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
    await adminDashboard.locator('article').filter({ hasText: 'Completed today' }).getByText('1', { exact: true }).waitFor()
    await adminDashboard.locator('article').filter({ hasText: 'Currently inside' }).getByText('0', { exact: true }).waitFor()
    await visitor.reload()
    await visitor.waitForURL('**/visitor/history')
    await status(mine, 'Checked out')
    assert.equal(await visitor.getByText('Visit request submitted. Its progress will appear here.', { exact: true }).count(), 0, 'A page refresh must not show an old submission confirmation')
    await button(visitor, 'Upcoming & active').click()
    assert.equal(await row(visitor, allowed).count(), 0)
    await button(visitor, 'Previous visits').click()
    await status(mine, 'Checked out')
    await button(visitor, 'All visits').click()
    await capture(visitor, 'mobile')
    await visitor.setViewportSize({ width: 1440, height: 960 })
    await capture(visitor, 'history')
    await visitor.goto(base + '/visitor')
    await visitor.getByRole('heading', { name: 'Welcome, Taylor', exact: true }).waitFor()
    await capture(visitor, 'visitor-dashboard')
    await visitor.goto(base + '/visitor/history')
    await visitor.setViewportSize({ width: 390, height: 844 })
    await adminDashboard.getByRole('heading', { name: 'Recent activity', exact: true }).waitFor()
    await button(adminDashboard, 'Collapse sidebar').click()
    await adminDashboard.reload()
    await button(adminDashboard, 'Expand sidebar').waitFor()
    await button(adminDashboard, 'Expand sidebar').click()
    await capture(adminDashboard, 'admin-dashboard')
    await button(adminDashboard, 'Dark mode').click()
    await capture(adminDashboard, 'admin-dashboard-dark')
    await button(adminDashboard, 'Dark mode').click()
    await adminDashboard.keyboard.press('Control+k')
    const commands = adminDashboard.getByRole('dialog', { name: 'Your workspace, a little faster.' })
    await commands.waitFor()
    await commands.getByLabel('Search pages and loaded visits').fill('Taylor')
    await commands.getByRole('button', { name: /Taylor Demo/ }).first().waitFor()
    await capture(adminDashboard, 'command-menu')
    await adminDashboard.keyboard.press('Escape')
    await adminDashboard.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Search workspace')
  })

  await stage('notifications persist across reload and insights and archive show recorded data', async () => {
    await visitor.goto(base + '/visitor/notifications')
    const submitted = visitor.getByRole('listitem').filter({ hasText: 'Visit request submitted' })
    await button(submitted, 'Mark as read').click()
    await submitted.getByText(/· Read$/).waitFor()
    await visitor.reload()
    await submitted.getByText(/· Read$/).waitFor()
    await visitor.goto(base + '/visitor/archive')
    await visitor.getByRole('heading', { name: 'Visit archive' }).waitFor()
    await visitor.getByText('Taylor Demo', { exact: true }).waitFor()
    assert.equal(await button(visitor, 'Next').isDisabled(), true)
    await admin.getByRole('link', { name: 'Analytics', exact: true }).click()
    await admin.getByText(/Last server-confirmed visit snapshot/).waitFor()
    await admin.getByText(/Insufficient history/).waitFor()
    const today = admin.getByRole('term').filter({ hasText: 'Arrivals today' })
    assert.equal(await today.locator('xpath=following-sibling::dd').innerText(), '1')
    const completed = admin.getByRole('term').filter({ hasText: 'Completed today' })
    assert.equal(await completed.locator('xpath=following-sibling::dd').innerText(), '1')
  })

  await stage('replayed form returns the existing visit and offline submission stays unsent', async () => {
    requestMinute = 0
    await createVisit(allowed)
    await visitor.getByText('This request already exists in your visit history.', { exact: true }).waitFor()
    await status(row(visitor, allowed), 'Checked out')
    assert.equal(await row(visitor, allowed).count(), 1)
    requestMinute = 1
    await visitor.goto(base + '/visitor/new')
    await labels(visitor, 'Host or department').fill('Facilities team')
    await labels(visitor, 'Purpose').fill('Offline attempt fixture')
    await labels(visitor, 'Requested date and time').fill(futureIst())
    await visitorContext.setOffline(true)
    try {
      await button(visitor, 'Submit request').click()
      await visitor.getByRole('alert').getByText(/Reconnect before submitting/).waitFor()
    } finally { await visitorContext.setOffline(false) }
    await admin.goto(base + '/admin/visits')
    await status(row(admin, allowed), 'Checked out')
    assert.equal(await row(admin, 'Offline attempt fixture').count(), 0)
  })

  await stage('visitor cancels pending request and admin can reject another', async () => {
    await createVisit(cancelled)
    await confirm(visitor, row(visitor, cancelled), 'Cancel request')
    await status(row(admin, cancelled), 'Cancelled')
    await createVisit(rejected)
    await admin.getByRole('link', { name: 'Pending requests', exact: true }).click()
    await confirm(admin, row(admin, rejected), 'Decline visit', 'Fixture only')
    await status(row(visitor, rejected), 'Rejected')
    await row(visitor, rejected).getByText('Reason: Fixture only').waitFor()
  })

  await stage('separate visitor cannot see other records; logout clears access', async () => {
    await register(outsider, 'Jordan Demo', `other-${id}@accessflow.example`)
    await outsider.goto(base + '/visitor/history')
    await outsider.getByText(/no visit requests yet/i).first().waitFor()
    assert.equal(await outsider.getByText(allowed, { exact: true }).count(), 0)
    await visitor.getByRole('button', { name: /sign out|log out/i }).first().click()
    await visitor.waitForURL('**/login')
    await visitor.goto(base + '/visitor/history')
    await visitor.waitForURL('**/login')
  })
  await stage('invalid login and duplicate registration show useful errors', async () => {
    await labels(visitor, 'Email address').fill(visitorEmail)
    await visitor.locator('input[name=password]').fill('IncorrectPassword')
    await button(visitor, 'Sign in').click()
    await visitor.getByText('The email address or password is incorrect.', { exact: true }).waitFor()
    await visitor.goto(base + '/register')
    await labels(visitor, 'Full name').fill('Duplicate Demo')
    await labels(visitor, 'Email address').fill(visitorEmail)
    await visitor.locator('input[name=password]').fill(pw)
    await visitor.locator('input[name=confirmPassword]').fill(pw)
    await button(visitor, 'Create account').click()
    await visitor.getByText('An account already uses this email address. Try signing in instead.', { exact: true }).waitFor()
  })
  await stage('password recovery stays generic, rejects invalid links, resets the password and remembers a session', async () => {
    const changed = 'EmulatorReplacement!24'
    await visitor.goto(base + '/forgot-password')
    await capture(visitor, 'auth-reset')
    await labels(visitor, 'Email address').fill(`absent-${id}@accessflow.example`)
    await button(visitor, 'Send reset link').click()
    const generic = /If an account can receive a reset email/
    await visitor.getByText(generic).waitFor()
    await visitor.reload()
    await labels(visitor, 'Email address').fill(visitorEmail)
    await button(visitor, 'Send reset link').click()
    await visitor.getByText(generic).waitFor()
    const reset = await getCode(visitorEmail, 'PASSWORD_RESET')
    await visitor.goto(actionLink('resetPassword', 'expired-test-action'))
    await visitor.getByRole('alert').getByText(/invalid|expired/i).waitFor()
    await visitor.goto(actionLink('resetPassword', reset))
    await labels(visitor, '^New password$').fill(changed)
    await labels(visitor, '^Confirm password$').fill(changed)
    await button(visitor, 'Save new password').click()
    await visitor.getByText('Password updated. Sign in with your new AccessFlow password.').waitFor()
    await labels(visitor, 'Email address').fill(visitorEmail)
    await visitor.locator('input[name=password]').fill(changed)
    await visitor.getByRole('checkbox', { name: 'Remember me' }).check()
    await button(visitor, 'Sign in').click()
    await visitor.waitForURL('**/visitor')
    const retained = await visitorContext.newPage()
    try {
      await retained.goto(base + '/visitor/history')
      await status(row(retained, allowed), 'Checked out')
    } finally { await retained.close() }
    await visitor.goto(base + '/visitor/settings')
    await button(visitor, 'Change password').click()
    await labels(visitor, '^Current password$').fill('WrongCurrentPassword!1')
    await labels(visitor, '^New password$').fill(pw)
    await labels(visitor, '^Confirm new password$').fill(pw)
    await button(visitor, 'Save new password').click()
    await visitor.getByText('The email address or password is incorrect.', { exact: true }).waitFor()
    await labels(visitor, '^Current password$').fill(changed)
    await labels(visitor, '^New password$').fill(pw)
    await labels(visitor, '^Confirm new password$').fill(pw)
    await button(visitor, 'Save new password').click()
    await visitor.getByText('Your AccessFlow password was updated.').waitFor()
  })

  await stage('Google emulator sign-in creates a visitor, supports linking, and preserves existing records', async () => {
    const googleContext = await browser.newContext()
    await googleContext.route(externalPopupAssets, route => route.abort())
    await visitorContext.route(externalPopupAssets, route => route.abort())
    const avatar = 'https://avatar.accessflow.invalid/demo.png'
    await googleContext.route(avatar, route => route.fulfill({
      contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jD1sAAAAASUVORK5CYII=', 'base64'),
    }))
    try {
      const google = await googleContext.newPage()
      const demoEmail = `google-${id}@accessflow.example`
      await google.goto(base + '/visitor/login')
      const cancelled = await googlePopup(google, 'Continue with Google')
      await cancelled.close()
      await google.getByText(/Google sign-in was cancelled/).waitFor()
      await addGoogleAccount(await googlePopup(google, 'Continue with Google'), demoEmail, 'Google Demo', avatar)
      await google.getByRole('heading', { name: 'Welcome, Google' }).waitFor()
      await google.goto(base + '/visitor/settings')
      const photo = google.getByRole('img', { name: 'Account profile' })
      await photo.waitFor()
      assert.equal(await photo.getAttribute('src'), avatar)
      await google.goto(base + '/admin')
      await google.waitForURL('**/visitor')
      await visitor.goto(base + '/visitor/settings')
      await button(visitor, 'Connect Google').click()
      await labels(visitor, '^Current password$').fill(pw)
      const popup = await googlePopup(visitor, 'Verify and connect Google')
      await addGoogleAccount(popup, visitorEmail, 'Linked Demo')
      await visitor.getByText('Google is connected to this AccessFlow account.').waitFor()
      await button(visitor, 'Sign out').click()
      await visitor.waitForURL('**/login')
      const returning = await googlePopup(visitor, 'Continue with Google')
      await returning.getByText(visitorEmail, { exact: true }).click()
      await visitor.waitForURL('**/visitor')
      await visitor.goto(base + '/visitor/history')
      await status(row(visitor, allowed), 'Checked out')
    } finally {
      await googleContext.close()
      await visitorContext.unroute(externalPopupAssets)
    }
  })

  await stage('manager Google sign-in preserves the verified UID and manager dashboard', async () => {
    await admin.goto(base + '/admin/settings')
    await button(admin, 'Connect Google').click()
    await labels(admin, '^Current password$').fill(adminCredentials.password)
    await addGoogleAccount(await googlePopup(admin, 'Verify and connect Google'), adminCredentials.email, 'Manager Demo')
    await admin.getByText('Google is connected to this AccessFlow account.').waitFor()
    await button(admin, 'Sign out').click()
    await admin.waitForURL('**/manager/login')
    await admin.getByRole('checkbox', { name: 'Remember me' }).check()
    const returning = await googlePopup(admin, 'Continue with Google')
    await returning.getByText(adminCredentials.email, { exact: true }).click()
    await admin.waitForURL('**/admin')
    await admin.getByLabel('Visitor Manager account menu').waitFor()
  })
  await stage('registration explains failed email delivery and resend recovers the same account', async () => {
    const context = await browser.newContext()
    const verificationRequest = url => url.pathname.endsWith('/accounts:sendOobCode')
    try {
      await context.route(verificationRequest, route => route.abort())
      const page = await context.newPage()
      const email = `delivery-retry-${id}@accessflow.example`
      await page.goto(base + '/register')
      await labels(page, 'Full name').fill('Delivery Demo')
      await labels(page, 'Email address').fill(email)
      await page.locator('input[name=password]').fill(pw)
      await page.locator('input[name=confirmPassword]').fill(pw)
      await button(page, 'Create account').click()
      await page.waitForURL('**/verify-email')
      await page.getByRole('alert').getByText(/could not send the verification email/i).waitFor()
      await context.unroute(verificationRequest)
      await button(page, 'Resend verification email').click()
      await page.getByText(/Verification email sent/).waitFor()
      await page.goto(actionLink('verifyEmail', await getCode(email, 'VERIFY_EMAIL')))
      await button(page, 'Confirm email').click()
      await page.getByRole('heading', { name: 'Welcome, Delivery' }).waitFor()
    } finally { await context.close() }
  })

  await stage('registration without mailbox verification cannot open any workspace', async () => {
    const context = await browser.newContext()
    try {
      const page = await context.newPage()
      await page.goto(base + '/register')
      await labels(page, 'Full name').fill('Unverified Visitor')
      await labels(page, 'Email address').fill(`unverified-${id}@accessflow.invalid`)
      await page.locator('input[name=password]').fill(pw)
      await page.locator('input[name=confirmPassword]').fill(pw)
      await button(page, 'Create account').click()
      await page.waitForURL('**/verify-email')
      await button(page, 'Check verification').click()
      await page.getByText(/Verification is still pending/).waitFor()
      for (const path of ['/visitor', '/visitor/new', '/admin/visits', '/demo/admin/visits', '/manager/login']) {
        await page.goto(base + path)
        await page.waitForURL(url => url.pathname === '/verify-email')
        await page.getByRole('heading', { name: 'Verify your email' }).waitFor()
      }
      const code = await getCode(`unverified-${id}@accessflow.invalid`, 'VERIFY_EMAIL')
      await page.goto(actionLink('verifyEmail', code, '/verify-email?portal=manager'))
      await button(page, 'Confirm email').click()
      await page.waitForURL('**/manager/login')
      await page.getByRole('heading', { name: 'Visitor Manager access denied' }).waitFor()
    } finally { await context.close() }
  })

  await stage('one authorized visitor switches demo roles without changing production permissions', async () => {
    await visitor.goto(base + '/demo/admin/visits')
    await visitor.waitForURL('**/visitor')
    const switcher = visitor.getByRole('dialog', { name: 'Switch workspace' })
    assert.equal(await button(visitor, 'Switch workspace').count(), 0)
    assert.equal(await visitor.getByRole('link', { name: 'Open Demo Workspace' }).count(), 0)
    const authResult = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: visitorEmail, password: pw, returnSecureToken: true }),
    })
    assert.equal(authResult.ok, true)
    const { localId } = await authResult.json()
    const grant = await fetch(`http://127.0.0.1:8080/v1/projects/demo-accessflow/databases/(default)/documents/demoWorkspaces/${encodeURIComponent(localId)}`, {
      method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { enabled: { booleanValue: true } } }),
    })
    assert.equal(grant.ok, true)
    const originalViewport = visitor.viewportSize()
    for (const [layout, viewport] of [
      ['mobile', { width: 390, height: 844 }],
      ['desktop', { width: 1440, height: 960 }],
    ]) {
      const started = performance.now()
      await visitor.setViewportSize(viewport)
      await visitor.getByRole('link', { name: 'Open Demo Workspace', exact: true }).click()
      await visitor.getByRole('navigation', { name: 'Workspace', exact: true }).getByRole('link', { name: 'New visit request', exact: true }).click()
      await labels(visitor, 'Host or department').fill('Demo Reception')
      const purpose = 'Demo campus visit ' + layout
      await labels(visitor, 'Purpose').fill(purpose)
      await labels(visitor, 'Requested date and time').fill(nextVisitTime(new Date(Date.now() + (layout === 'mobile' ? 45 : 60) * 60_000)))
      await button(visitor, 'Submit request').click()
      await status(row(visitor, purpose), 'Pending')
      await button(visitor, 'Switch workspace').click()
      await switcher.getByRole('link', { name: 'Demo Visitor Manager', exact: true }).click()
      await visitor.getByRole('link', { name: 'Visitor management', exact: true }).click()
      await confirm(visitor, row(visitor, purpose), 'Accept visit')
      await visitor.getByRole('link', { name: 'Demo Visitor', exact: true }).click()
      await visitor.getByRole('link', { name: 'Notifications', exact: true }).click()
      await visitor.getByText('Visit scheduled within 24 hours', { exact: true }).first().waitFor()
      const alertsUrl = `http://127.0.0.1:8080/v1/projects/demo-accessflow/databases/(default)/documents/demoWorkspaces/${encodeURIComponent(localId)}/notificationAlerts`
      for (let remaining = 20; ; remaining--) {
        const snapshot = await fetch(alertsUrl, { headers: { Authorization: 'Bearer owner' } }).then(response => response.json())
        if (snapshot.documents?.some(document => document.fields.type.stringValue === 'upcoming')) break
        assert.ok(remaining > 0, 'The upcoming reminder must be persisted to Firestore')
        await delay(150)
      }
      await visitor.getByRole('link', { name: 'My visits', exact: true }).click()
      await button(row(visitor, purpose), 'View pass').click()
      const pass = visitor.getByRole('dialog', { name: 'Visitor pass' })
      await pass.getByRole('img', { name: 'Visitor pass QR code' }).waitFor()
      const reference = await pass.locator('code').innerText()
      const downloadEvent = visitor.waitForEvent('download')
      await button(pass, 'Download pass').click()
      const download = await downloadEvent
      assert.equal(download.suggestedFilename(), `AccessFlow-pass-${reference}.png`)
      await button(pass, 'Close').click()
      await visitor.getByRole('link', { name: 'Demo Visitor Manager', exact: true }).click()
      await visitor.getByRole('link', { name: 'Validate pass', exact: true }).click()
      await labels(visitor, 'Upload QR image').setInputFiles({
        name: download.suggestedFilename(), mimeType: 'image/png', buffer: await readFile(await download.path()),
      })
      await visitor.getByText('QR code captured.', { exact: false }).waitFor()
      await button(visitor, 'Validate pass').click()
      await button(visitor, 'Confirm check-in').click()
      await visitor.getByText('Visitor checked in.', { exact: true }).waitFor()
      await labels(visitor, 'Visit reference or QR code').fill(reference)
      await button(visitor, 'Validate pass').click()
      await visitor.getByText('This pass has already been used for check-in.', { exact: true }).waitFor()
      await visitor.getByRole('link', { name: 'Visitor management', exact: true }).click()
      await status(row(visitor, purpose), 'Checked in')
      await confirm(visitor, row(visitor, purpose), 'Check Out')
      await visitor.getByRole('navigation', { name: 'Workspace', exact: true }).getByRole('link', { name: 'Overview' }).click()
      await visitor.getByRole('link', { name: 'Operations insights' }).click()
      const reportEvent = visitor.waitForEvent('download')
      await button(visitor, 'Export operations CSV').click()
      const report = await reportEvent
      assert.match(await readFile(await report.path(), 'utf8'), /"Daily arrivals"/)
      await visitor.getByRole('link', { name: 'Demo Visitor', exact: true }).click()
      await visitor.getByRole('link', { name: 'Notifications', exact: true }).click()
      await visitor.getByText('Visit scheduled within 24 hours', { exact: true }).first().waitFor()
      await visitor.getByRole('link', { name: 'My visits', exact: true }).click()
      await status(row(visitor, purpose), 'Checked out')
      await button(row(visitor, purpose), 'View timeline').click()
      const timeline = visitor.getByRole('dialog', { name: 'Visit timeline' })
      await timeline.getByText('Digital pass issued', { exact: true }).waitFor()
      await timeline.getByText('Visitor checked out', { exact: true }).waitFor()
      await button(timeline, 'Close').click()
      assert.equal(await row(visitor, allowed).count(), 0)
      await visitor.getByRole('link', { name: 'Exit Demo Workspace' }).click()
      await visitor.getByRole('link', { name: 'My visits', exact: true }).click()
      await status(row(visitor, allowed), 'Checked out')
      assert.equal(await row(visitor, purpose).count(), 0)
      t.diagnostic('Demo ' + layout + ' workflow: ' + Math.round(performance.now() - started) + ' ms')
      assert.equal(await visitor.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
    }
    await visitor.setViewportSize(originalViewport)
    await visitor.goto(base + '/admin/visits')
    await visitor.waitForURL('**/visitor')
    await visitor.goto(base + '/admin/passes')
    await visitor.waitForURL('**/visitor')
  })

  await stage('in-app approval enables a second manager and rejection preserves Visitor access', async () => {
    const secondContext = await browser.newContext()
    try {
      const manager = await secondContext.newPage()
      manager.setDefaultTimeout(12_000)
      manager.on('pageerror', error => pageErrors.push(error.message))
      const email = `second-manager-${id}@organization.example`
      const signup = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: pw, displayName: 'Second Manager', returnSecureToken: true }),
      })
      assert.equal(signup.ok, true)
      const { localId, idToken } = await signup.json()
      await assert.rejects(approveManager('demo-accessflow', localId), /requires an enabled account with a verified email/)
      await verifyDemoAccount(email, idToken)
      await manager.goto(base + '/visitor/login')
      await labels(manager, 'Email address').fill(email)
      await manager.locator('input[name=password]').fill(pw)
      await manager.getByRole('checkbox', { name: 'Remember me' }).check()
      await button(manager, 'Sign in').click()
      const setup = manager.getByRole('button', { name: 'Finish registration' })
      const home = manager.getByRole('heading', { name: 'Welcome, Second' })
      await setup.or(home).waitFor()
      if (await setup.isVisible()) {
        await labels(manager, 'Full name').fill('Second Manager')
        await setup.click()
      }
      await home.waitFor()
      const priorVisit = 'Before promotion ' + id
      await createVisit(priorVisit, manager, 'Second Manager')
      await admin.goto(base + '/admin/visits')
      await confirm(admin, row(admin, priorVisit), 'Accept visit')
      await button(row(manager, priorVisit), 'View pass').click()
      const ownReference = await manager.getByRole('dialog', { name: 'Visitor pass' }).locator('code').innerText()
      await manager.goto(base + '/manager/login')
      await manager.getByRole('heading', { name: 'Visitor Manager access denied' }).waitFor()
      await manager.getByRole('link', { name: 'Request Manager Access' }).click()
      await labels(manager, 'Why do you need access').fill('Cover reception')
      const duplicateTab = await secondContext.newPage()
      try {
        duplicateTab.setDefaultTimeout(12_000)
        await duplicateTab.goto(base + '/manager/access')
        await labels(duplicateTab, 'Why do you need access').fill('Cover reception')
        const forms = await Promise.all([manager, duplicateTab].map(page => page.locator('form:has(textarea)').elementHandle()))
        await Promise.all(forms.map(form => form.evaluate(element => element.requestSubmit())))
        await Promise.all([manager, duplicateTab].map(page => page.getByText('Pending Approval', { exact: true }).waitFor()))
      } finally {
        await duplicateTab.close()
      }
      await outsider.goto(base + '/manager/access')
      await button(outsider, 'Submit access request').click()
      await outsider.getByText('Pending Approval', { exact: true }).waitFor()
      await outsider.goto(base + '/admin/manager-access')
      await outsider.waitForURL('**/visitor')
      await outsider.goto(base + '/manager/access')
      await admin.goto(base + '/admin/manager-access')
      const approval = admin.getByRole('listitem').filter({ hasText: email })
      const rejection = admin.getByRole('listitem').filter({ hasText: `other-${id}@accessflow.example` })
      await approval.getByText('Second Manager', { exact: true }).waitFor()
      await button(approval, 'Approve access').click()
      await manager.getByText('Approved', { exact: true }).waitFor()
      await button(rejection, 'Reject access').click()
      await outsider.getByText('Rejected', { exact: true }).waitFor()
      assert.equal(await approveManager('demo-accessflow', localId), false, 'Trusted provisioning must preserve a manager already approved in AccessFlow')
      await manager.getByRole('link', { name: 'Open Visitor Manager dashboard' }).click()
      await manager.waitForURL('**/admin')
      await manager.goto(base + '/admin/settings')
      assert.equal(await labels(manager, 'Full name').inputValue(), 'Second Manager')
      await manager.goto(base + '/admin/passes')
      await labels(manager, 'Visit reference or QR code').fill(ownReference)
      await button(manager, 'Validate pass').click()
      await manager.getByText('Another manager must check you in.').waitFor()
      assert.equal(await button(manager, 'Confirm check-in').count(), 0)

      const firstPurpose = 'Concurrent workflow tour ' + id
      const secondPurpose = 'Independent visitor review ' + id
      await admin.goto(base + '/admin/visits')
      await manager.goto(base + '/admin/visits')
      await row(manager, priorVisit).getByText('Another manager must handle your visit.').waitFor()
      assert.equal(await button(row(manager, priorVisit), 'Check In').count(), 0)
      await button(row(admin, priorVisit), 'Check In').waitFor()
      await createVisit(firstPurpose)
      await createVisit(secondPurpose, outsider, 'Jordan Demo')
      for (const current of [admin, manager]) {
        await status(row(current, firstPurpose), 'Pending')
        await status(row(current, secondPurpose), 'Pending')
      }
      assert.equal(await row(visitor, secondPurpose).count(), 0)
      assert.equal(await row(outsider, firstPurpose).count(), 0)

      await confirm(admin, row(admin, firstPurpose), 'Accept visit')
      await status(row(manager, firstPurpose), 'Approved')
      await status(row(visitor, firstPurpose), 'Approved')
      await confirm(manager, row(manager, secondPurpose), 'Decline visit', 'Host unavailable')
      await row(outsider, secondPurpose).getByText('Reason: Host unavailable').waitFor()
      await confirm(manager, row(manager, firstPurpose), 'Check In')
      await status(row(admin, firstPurpose), 'Checked in')
      await confirm(admin, row(admin, firstPurpose), 'Check Out')
      await status(row(manager, firstPurpose), 'Checked out')
      await status(row(visitor, firstPurpose), 'Checked out')

      const revoked = await fetch(`http://127.0.0.1:8080/v1/projects/demo-accessflow/databases/(default)/documents/users/${encodeURIComponent(localId)}?updateMask.fieldPaths=role`, {
        method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: { role: { stringValue: 'visitor' } } }),
      })
      assert.equal(revoked.ok, true)
      await manager.waitForURL('**/visitor')
      await manager.goto(base + '/manager/access')
      await manager.getByText('Manager access is inactive', { exact: true }).waitFor()
      assert.equal(await manager.getByRole('link', { name: 'Open Visitor Manager dashboard' }).count(), 0)
    } finally { await secondContext.close() }
  })

  await stage('IST picker refreshes its default and preserves deliberately selected times', async () => {
    await outsider.goto(base + '/visitor/new')
    const picker = outsider.locator('input[name=scheduledAt]')
    await picker.waitFor()
    const started = new Date()
    await outsider.clock.install({ time: started })
    await outsider.clock.pauseAt(new Date(started.getTime() + 1000))
    await outsider.evaluate(() => window.dispatchEvent(new Event('focus')))
    await outsider.clock.runFor(60_000)
    const refreshed = nextVisitTime(new Date(started.getTime() + 61_000))
    assert.equal(await picker.getAttribute('min'), refreshed)
    assert.equal(await picker.inputValue(), refreshed)
    const chosen = futureIst()
    await picker.fill(chosen)
    await outsider.clock.runFor(60_000)
    assert.equal(await picker.inputValue(), chosen, 'Clock refresh must preserve an explicit visitor choice')
    const soon = await picker.getAttribute('min')
    await picker.fill(soon)
    await outsider.clock.runFor(60_000)
    assert.equal(await picker.inputValue(), soon, 'An expired explicit choice must not be silently rescheduled')
    assert.equal(await picker.evaluate(input => input.validity.rangeUnderflow), true)
  })

  await stage('slow Firestore and absent pass records have explicit recovery states', async () => {
    const slow = await adminContext.newPage()
    try {
      const listen = url => url.pathname.includes('Firestore/Listen/channel')
      let delayedRequests = 0
      await slow.route(listen, async route => {
        delayedRequests++
        await delay(600)
        await route.continue()
      })
      await slow.goto(base + '/admin/passes')
      await slow.getByRole('heading', { name: 'Validate visitor pass' }).waitFor()
      assert.ok(delayedRequests > 0, 'Exercise a slow initial Firestore subscription')
      await labels(slow, 'Visit reference or QR code').fill('NonexistentPass00001')
      await button(slow, 'Validate pass').click()
      await slow.getByRole('alert').getByText(/No (accessible )?visit matches this pass/).waitFor()
      assert.equal(await button(slow, 'Confirm check-in').count(), 0)
      await slow.goto(base + '/unrecognized-audit-route')
      await slow.getByRole('heading', { name: /page isn.t here/i }).waitFor()
    } finally { await slow.close() }
  })

  await stage('an expired remembered session cannot reopen the visitor workspace', async () => {
    const context = await browser.newContext()
    try {
      const page = await context.newPage()
      await page.goto(base + '/visitor/login')
      await labels(page, 'Email address').fill(visitorEmail)
      await page.locator('input[name=password]').fill(pw)
      await page.getByRole('checkbox', { name: 'Remember me' }).check()
      await button(page, 'Sign in').click()
      await page.waitForURL('**/visitor')
      const tokenRefresh = context.waitForEvent('request', {
        predicate: request => request.method() === 'POST' && request.url().includes('/securetoken.googleapis.com/v1/token'),
      })
      await context.route(url => url.pathname.includes('/securetoken.googleapis.com/v1/token'), route => {
        if (route.request().method() !== 'POST') return route.continue()
        return route.fulfill({
          status: 400, headers: { 'Access-Control-Allow-Origin': base },
          json: { error: { code: 400, message: 'TOKEN_EXPIRED' } },
        })
      })
      await page.clock.setSystemTime(new Date(Date.now() + 65 * 60_000))
      await page.goto(base + '/visitor/history')
      await tokenRefresh
      await page.getByRole('heading', { name: /Visitor Login|Could not load access/ }).waitFor()
      assert.equal(await page.getByRole('table', { name: 'Your visits' }).count(), 0)
    } finally { await context.close() }
  })
  assert.deepEqual(pageErrors, [], 'Browser should not have uncaught JS errors')
})
