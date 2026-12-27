import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

test('public interface: responsive themes, keyboard, accessibility and local rendering measurements', { timeout: 180_000 }, async t => {
  const base = process.env.ACCESSFLOW_UI_URL || 'http://127.0.0.1:5182';
  const evidence = process.env.ACCESSFLOW_UI_EVIDENCE || '.verification/luxury-ui/public';
  await mkdir(evidence, { recursive: true });
  if (!process.env.ACCESSFLOW_UI_URL) {
    const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '5182', '--strictPort'], { stdio: 'ignore' });
    t.after(() => server.kill());
    let ready = false;
    for (let i = 0; i < 80; i++) {
      if (await fetch(base).then(r => r.ok).catch(() => false)) { ready = true; break; }
      await delay(250);
    }
    assert.ok(ready, 'Production preview must start');
  }
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    window.renderMeasurements = { lcp: 0, cls: 0, longTasks: [] };
    new PerformanceObserver(list => { window.renderMeasurements.lcp = list.getEntries().at(-1).startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver(list => { for (const e of list.getEntries()) if (!e.hadRecentInput) window.renderMeasurements.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver(list => { window.renderMeasurements.longTasks.push(...list.getEntries().map(e => e.duration)); }).observe({ type: 'longtask', buffered: true });
  });
  const results = [];
  for (const theme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: theme });
    for (const width of [360, 390, 768, 1280, 1920]) {
      await page.setViewportSize({ width, height: 960 });
      for (const route of ['/', '/login', '/visitor/login', '/manager/login', '/register', '/forgot-password', '/verify-email']) {
        await page.goto(base + route);
        await page.locator('main h1').first().waitFor();
        // Exercise scroll reveals before taking complete, unaltered screenshots.
        for (const element of await page.locator('.steps-section, .feature-card').all()) await element.scrollIntoViewIfNeeded();
        await page.evaluate(() => scrollTo(0, 0));
        await page.waitForTimeout(420);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${route}, ${theme}, ${width}: no horizontal overflow`);
        const audit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
        const item = { route, theme, width, violations: audit.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.map(n => n.target) })) };
        results.push(item);
        if ([390, 1280].includes(width)) {
          const name = route === '/' ? 'landing' : route.slice(1).replaceAll('/', '-');
          await page.screenshot({ path: `${evidence}/${name}-${theme}-${width}.png`, fullPage: true, animations: 'disabled' });
        }
      }
    }
  }
  await page.setViewportSize({ width: 1280, height: 960 });
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.goto(base);
  await page.getByRole('heading', { name: /Every arrival/ }).waitFor();
  await page.keyboard.press('Tab');
  assert.equal(await page.getByText('Skip to content').evaluate(el => el === document.activeElement), true);
  await page.getByRole('button', { name: 'Preview an approval', exact: true }).click();
  await page.getByText('Ready to welcome.', { exact: true }).waitFor();
  assert.equal(await page.locator('.preview-decision').evaluate(el => getComputedStyle(el).opacity), '1');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(base);
  await page.getByRole('heading', { name: /Every arrival/ }).waitFor();
  await page.waitForTimeout(700);
  const metrics = await page.evaluate(() => window.renderMeasurements);
  const frames = await page.evaluate(async () => {
    const gaps = []; let previous = performance.now();
    document.querySelector('.preview-workspace button').click();
    await new Promise(resolve => {
      function frame(now) { gaps.push(now - previous); previous = now; if (gaps.length < 60) requestAnimationFrame(frame); else resolve(); }
      requestAnimationFrame(frame);
    });
    return { count: gaps.length, meanMs: gaps.reduce((a, b) => a + b, 0) / gaps.length, maxMs: Math.max(...gaps), over32ms: gaps.filter(n => n > 32).length };
  });
  await writeFile(`${evidence}/audit.json`, JSON.stringify({ results, metrics, frames, errors, environment: 'Local Chromium, no CPU/network throttling; not field Core Web Vitals' }, null, 2));
  assert.deepEqual(results.filter(r => r.violations.length), [], 'All public screen/theme/viewport combinations must pass automated WCAG checks');
  assert.deepEqual(errors, [], 'No uncaught browser errors');
});
