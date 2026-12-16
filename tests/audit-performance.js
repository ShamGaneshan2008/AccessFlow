import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { performance } from 'node:perf_hooks';
import { chromium } from 'playwright';
import { scheduleInsights } from '../src/lib/operationsInsights.js';

const [baselinePath, candidatePath, baselineSource] = process.argv.slice(2);
assert.ok(baselinePath && candidatePath && baselineSource, 'Pass baseline dist, candidate dist and baseline operationsInsights.js');

const gzip = buffer => gzipSync(buffer, { level: 6 });
const median = numbers => Number([...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)].toFixed(2));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

async function loadBuild(directory) {
  const assets = await readdir(join(directory, 'assets'));
  const names = ['index.html', 'accessflow.svg', ...assets.map(file => 'assets/' + file)];
  const files = new Map(await Promise.all(names.map(async name => {
    const raw = await readFile(join(directory, name));
    return ['/' + name, { raw, compressed: gzip(raw) }];
  })));
  return {
    files,
    jsGzipBytes: [...files].filter(([name]) => name.endsWith('.js')).reduce((sum, [, file]) => sum + file.compressed.length, 0),
  };
}

const builds = await Promise.all([baselinePath, candidatePath].map(loadBuild));
const servers = await Promise.all(builds.map(async build => {
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    const path = url.pathname === '/' ? '/index.html' : url.pathname;
    const file = build.files.get(path);
    if (!file) { response.writeHead(404).end(); return; }
    response.writeHead(200, {
      'Content-Type': types[extname(path)] ?? 'application/octet-stream',
      'Content-Encoding': 'gzip',
      'Cache-Control': 'no-store',
    }).end(file.compressed);
  });
  await new Promise(resolveListening => server.listen(0, '127.0.0.1', resolveListening));
  return server;
}));
let browser;
try {
  browser = await chromium.launch({
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}),
    args: ['--no-sandbox'],
  });
  const samples = { baseline: [], candidate: [] };
  for (let iteration = 0; iteration < 8; iteration++) {
    for (const name of (iteration % 2 ? ['candidate', 'baseline'] : ['baseline', 'candidate'])) {
      const origin = `http://127.0.0.1:${servers[name === 'baseline' ? 0 : 1].address().port}`;
      const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      try {
        await context.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
        const page = await context.newPage();
        await page.goto(origin);
        await page.getByRole('heading', { name: /Make every visit/ }).waitFor();
        await page.waitForFunction(() => performance.getEntriesByName('first-contentful-paint').length > 0);
        const sample = await page.evaluate(() => ({
          fcpMs: performance.getEntriesByName('first-contentful-paint')[0].startTime,
          loadMs: performance.getEntriesByType('navigation')[0].loadEventEnd,
          entryJsBytes: performance.getEntriesByType('resource').filter(resource => new URL(resource.name).pathname.endsWith('.js'))
            .reduce((sum, resource) => sum + resource.encodedBodySize, 0),
        }));
        if (iteration) samples[name].push(sample);
      } finally { await context.close(); }
    }
  }
  const now = new Date('2030-01-01T10:00:00Z');
  const visits = Array.from({ length: 1000 }, (_, index) => ({
    id: String(index), visitorId: String(index), host: 'Synthetic Desk', status: 'approved', expectedMinutes: 30,
    scheduledAt: new Date(now.getTime() + index * 60_000),
  }));
  const old = await import(pathToFileURL(resolve(baselineSource)).href);
  const before = [];
  const after = [];
  for (let iteration = 0; iteration < 25; iteration++) {
    for (const [run, values] of [[old.scheduleInsights, before], [scheduleInsights, after]]) {
      const at = performance.now();
      const result = run(visits, now);
      assert.equal(result.conflicts.length, 999);
      if (iteration >= 5) values.push(performance.now() - at);
    }
  }
  console.log(JSON.stringify({
    coldBrowserSamplesPerBuild: 7,
    builds: Object.fromEntries(Object.entries(samples).map(([name, values], index) => [name, {
      allJsGzipBytes: builds[index].jsGzipBytes,
      entryJsBytes: median(values.map(sample => sample.entryJsBytes)),
      medianFcpMs: median(values.map(sample => sample.fcpMs)),
      medianLoadMs: median(values.map(sample => sample.loadMs)),
    }])),
    scheduling1kOverlapsMedianMs: { baseline: median(before), candidate: median(after) },
  }));
} finally {
  await browser?.close();
  await Promise.all(servers.map(server => new Promise(resolveClosed => server.close(resolveClosed))));
}
