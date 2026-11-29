// Smoke test: logs in, walks the admin routes and key flows, saves screenshots.
// Requires the stack running (docker compose up -d) and the frontend (npm run dev).
// Read-only except the share link it creates, which it revokes.
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'output');
fs.mkdirSync(OUT, { recursive: true });

const BASE = process.env.BASE_URL || 'http://127.0.0.1:5173';
const EMAIL = process.env.E2E_EMAIL || 'admin@drlogistics.local';
const PASS = process.env.E2E_PASSWORD || 'Admin123*';

let step = 'init';
const consoleErrs = {};
const netErrs = {};
const pageErrs = {};
const rows = [];
const shotList = [];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function rec(s, status, note) { rows.push({ s, status, note }); }
function track(page) {
  page.on('console', (m) => { if (m.type() === 'error') (consoleErrs[step] ??= []).push(m.text().slice(0, 160)); });
  page.on('pageerror', (e) => (pageErrs[step] ??= []).push(e.message.slice(0, 160)));
  page.on('response', (r) => { if (r.status() >= 500) (netErrs[step] ??= []).push(r.status() + ' ' + r.url().slice(0, 140)); });
  page.on('requestfailed', (r) => (netErrs[step] ??= []).push('FAILED ' + r.url().slice(0, 140) + ' ' + (r.failure()?.errorText ?? '')));
}
async function shot(page, name) {
  const p = path.join(OUT, name + '.png');
  await page.screenshot({ path: p });
  shotList.push({ step, file: p });
  return p;
}
async function idle(page) {
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await sleep(500);
}
async function bodyLen(page) {
  return page.evaluate(() => document.body.innerText.trim().length);
}
const popVisible = (page) => page.locator('.driver-popover').first().isVisible().catch(() => false);

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });
const page = await ctx.newPage();
track(page);

try {
  // 0. Login
  step = '0-login';
  await page.goto(BASE + '/');
  await idle(page);
  await page.locator('input[type="email"]').fill(EMAIL);
  await page.locator('input[type="password"]').fill(PASS);
  await page.locator('button[type="submit"]').first().click();
  const loggedIn = await page.waitForURL(/\/admin/, { timeout: 20000 }).then(() => true).catch(() => false);
  await idle(page);
  await shot(page, '00-after-login');
  rec('0-login', loggedIn ? 'OK' : 'FAIL', 'url=' + page.url());

  // 1. Tour
  step = '1-tour';
  const appeared = await page.locator('.driver-popover').first()
    .waitFor({ state: 'visible', timeout: 5000 }).then(() => true).catch(() => false);
  let tourSteps = 0;
  if (appeared) {
    for (let i = 0; i < 25; i++) {
      if (!(await popVisible(page))) break;
      tourSteps++;
      await sleep(400);
      await shot(page, `01-tour-step-${tourSteps}`);
      const btn = page.locator('.driver-popover').first().getByRole('button', { name: /Siguiente|Listo/ }).first();
      if (!(await btn.count())) break;
      const label = (await btn.innerText()).trim();
      await btn.click();
      await sleep(700);
      if (label === 'Listo') break;
    }
  }
  const closedAfterTour = !(await popVisible(page));
  rec('1-tour', appeared && closedAfterTour ? 'OK' : 'FAIL', `appeared=${appeared} steps=${tourSteps} closedAfter=${closedAfterTour}`);

  // 2. Reload + help button
  step = '2-reload';
  await page.reload();
  await idle(page);
  await sleep(4000);
  const autoStart = await popVisible(page);
  await shot(page, '02-after-reload');
  rec('2-reload', autoStart ? 'FAIL' : 'OK', 'tour auto-started again=' + autoStart);

  step = '2-help-button';
  const help = page.locator('[aria-label="Centro de ayuda"]').first();
  const helpCount = await help.count();
  let helpStarted = false;
  if (helpCount) {
    await help.click();
    await page.getByRole('menuitem', { name: /Repetir bienvenida/ }).click();
    helpStarted = await page.locator('.driver-popover').first()
      .waitFor({ state: 'visible', timeout: 5000 }).then(() => true).catch(() => false);
  }
  if (helpStarted) {
    await sleep(400);
    await shot(page, '02-help-tour');
    await page.keyboard.press('Escape');
    await sleep(600);
    if (await popVisible(page)) {
      await page.locator('.driver-popover-close-btn').first().click().catch(() => {});
      await sleep(600);
    }
  }
  const helpClosed = !(await popVisible(page));
  rec('2-help-button', helpCount && helpStarted && helpClosed ? 'OK' : 'FAIL', `button=${helpCount > 0} started=${helpStarted} closed=${helpClosed}`);

  // 3. Admin routes
  const routes = [
    ['03-dashboard', '/admin'],
    ['03-orders', '/admin/orders'],
    ['03-packages', '/admin/packages'],
    ['03-pipeline', '/admin/pipeline'],
    ['03-payments', '/admin/payments'],
    ['03-contacts', '/admin/contacts'],
    ['03-automations', '/admin/automations'],
    ['03-conversations', '/admin/conversations'],
    ['03-audit', '/admin/audit'],
    ['03-diagram', '/admin/diagram'],
    ['03-configuration', '/admin/configuration'],
    ['03-settings', '/admin/settings'],
    ['03-agencies', '/admin/agencies'],
    ['03-users', '/admin/users'],
  ];
  for (const [name, url] of routes) {
    step = name;
    await page.goto(BASE + url);
    await idle(page);
    const len = await bodyLen(page);
    const finalPath = new URL(page.url()).pathname;
    await shot(page, name);
    rec(name, len < 50 || finalPath !== url ? 'FAIL' : 'OK', `len=${len} path=${finalPath}`);
  }

  // 3b. Order detail
  step = '03-order-detail';
  await page.goto(BASE + '/admin/orders');
  await idle(page);
  const orderHref = await page.$$eval('a[href*="/admin/orders/"]', (els) => els.map((e) => e.getAttribute('href')).find(Boolean)).catch(() => null);
  if (orderHref) {
    await page.goto(new URL(orderHref, BASE).href);
  } else {
    await page.locator('tbody tr').first().click().catch(() => {});
  }
  await idle(page);
  const orderLen = await bodyLen(page);
  await shot(page, '03-order-detail');
  rec('03-order-detail', orderLen < 50 ? 'FAIL' : 'OK', `href=${orderHref ?? 'row-click'} len=${orderLen}`);

  // 3c. Package lightbox
  step = '03-package-lightbox';
  await page.goto(BASE + '/admin/packages');
  await idle(page);
  const pkgHrefs = await page.$$eval('a[href*="/admin/packages/"]', (els) => els.map((e) => e.getAttribute('href'))).catch(() => []);
  const trackingCode = pkgHrefs.map((h) => h.match(/\/admin\/packages\/([^/?#]+)/)?.[1]).find(Boolean) ?? null;
  let thumbs = page.locator('table img');
  if ((await thumbs.count()) === 0) thumbs = page.locator('main img:not([src$=".svg"])');
  const thumbCount = await thumbs.count();
  if (thumbCount) {
    await thumbs.first().click().catch(() => {});
    const dlg = await page.locator('[role="dialog"]').first()
      .waitFor({ state: 'visible', timeout: 4000 }).then(() => true).catch(() => false);
    await sleep(500);
    await shot(page, '03-package-lightbox');
    await page.keyboard.press('Escape');
    await sleep(500);
    const dlgGone = !(await page.locator('[role="dialog"]').first().isVisible().catch(() => false));
    rec('03-package-lightbox', dlg && dlgGone ? 'OK' : 'FAIL', `thumbs=${thumbCount} dialog=${dlg} closedByEsc=${dlgGone}`);
  } else {
    rec('03-package-lightbox', 'N/A', 'no photo thumbnails on packages list');
  }

  // 3d. Package tracking detail
  step = '03-package-detail';
  if (trackingCode) {
    await page.goto(BASE + '/admin/packages/' + trackingCode);
    await idle(page);
    const len = await bodyLen(page);
    await shot(page, '03-package-detail');
    rec('03-package-detail', len < 50 ? 'FAIL' : 'OK', `code=${trackingCode} len=${len}`);
  } else {
    rec('03-package-detail', 'N/A', 'no package link found');
  }

  // 3e. Pipeline collapse
  step = '03-pipeline-collapse';
  await page.goto(BASE + '/admin/pipeline');
  await idle(page);
  const chev = page.locator('button[aria-label*="olaps" i], button[aria-label*="ontraer" i], button[aria-label*="xpandir" i], button[title*="olaps" i]').first();
  if (await chev.count()) {
    await chev.click();
    await sleep(700);
    await shot(page, '03-pipeline-collapsed');
    await chev.click().catch(() => {});
    await sleep(700);
    await shot(page, '03-pipeline-restored');
    rec('03-pipeline-collapse', 'OK', 'chevron toggled and restored');
  } else {
    await shot(page, '03-pipeline-nochevron');
    rec('03-pipeline-collapse', 'FAIL', 'no collapse control matched aria-label');
  }

  // 4. Share dialog on orders list (revokes the link it opens)
  step = '04-share';
  await page.goto(BASE + '/admin/orders');
  await idle(page);
  let share = page.locator('tbody tr').first().getByRole('button', { name: /Compartir/ }).first();
  if (!(await share.count())) share = page.getByRole('button', { name: /Compartir/ }).first();
  if (await share.count()) {
    await share.click();
    await sleep(1500);
    await shot(page, '04-share-dialog');
    const revoke = page.getByRole('button', { name: /Revocar enlace/ }).first();
    let revoked = 'not needed';
    if (await revoke.count()) {
      await revoke.click();
      await sleep(800);
      const confirm = page.getByRole('alertdialog').getByRole('button', { name: /Revocar|Confirmar|Sí|Aceptar/ }).last();
      if (await confirm.count()) { await confirm.click(); revoked = 'confirmed'; await sleep(1000); } else { revoked = 'clicked, no confirm'; }
      await shot(page, '04-share-revoked');
    }
    await page.keyboard.press('Escape');
    await sleep(500);
    rec('04-share', 'OK', `dialog opened; link ${revoked}`);
  } else {
    rec('04-share', 'FAIL', 'no Compartir button');
  }

  // 5. Public pages, new context without login
  step = '05-public';
  const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });
  const p2 = await ctx2.newPage();
  track(p2);
  await p2.goto(BASE + '/tracking');
  await idle(p2);
  const emptyLen = await bodyLen(p2);
  await shot(p2, '05-tracking-empty');
  rec('05-tracking-empty', emptyLen < 50 ? 'FAIL' : 'OK', `len=${emptyLen}`);
  if (trackingCode) {
    await p2.goto(BASE + '/tracking?envio_id=' + encodeURIComponent(trackingCode));
    await idle(p2);
    const len = await bodyLen(p2);
    await shot(p2, '05-tracking-code');
    rec('05-tracking-code', len < 50 ? 'FAIL' : 'OK', `code=${trackingCode} len=${len}`);
  } else {
    rec('05-tracking-code', 'N/A', 'no tracking code');
  }
  await ctx2.close();

  // 6. Dark mode
  step = '06-dark';
  await page.goto(BASE + '/admin');
  await idle(page);
  const themeBtn = page.locator('button[aria-label*="tema" i], button[aria-label*="theme" i], button[aria-label*="modo" i], button[aria-label*="dark" i], button[aria-label*="claro" i], button[aria-label*="oscuro" i]').first();
  if (await themeBtn.count()) {
    await themeBtn.click();
    await sleep(800);
    await shot(page, '06-dashboard-dark');
    await page.goto(BASE + '/admin/diagram');
    await idle(page);
    await shot(page, '06-diagram-dark');
    rec('06-dark', 'OK', 'theme toggled; dashboard and diagram captured');
  } else {
    rec('06-dark', 'FAIL', 'no theme button matched aria-label');
  }
} catch (err) {
  rec(step, 'FAIL', 'crash: ' + String(err?.message ?? err).slice(0, 160));
} finally {
  await browser.close();
}

// Failures: failed assertion, 5xx response, or uncaught page error.
const failedSteps = new Set(rows.filter((r) => r.status === 'FAIL').map((r) => r.s));
for (const [s, list] of Object.entries(netErrs)) if (list.some((x) => /^5\d\d /.test(x))) failedSteps.add(s);
for (const s of Object.keys(pageErrs)) failedSteps.add(s);

const pad = (t, n) => String(t).padEnd(n);
console.log('\n' + pad('STEP', 24) + pad('STATUS', 8) + pad('5XX', 5) + pad('PAGEERR', 9) + 'NOTE');
console.log('-'.repeat(110));
for (const r of rows) {
  const fives = (netErrs[r.s] ?? []).filter((x) => /^5\d\d /.test(x)).length;
  const perr = (pageErrs[r.s] ?? []).length;
  console.log(pad(r.s, 24) + pad(r.status, 8) + pad(fives, 5) + pad(perr, 9) + r.note);
}
for (const s of failedSteps) {
  const det = [...(pageErrs[s] ?? []).map((x) => 'pageerror: ' + x), ...(netErrs[s] ?? []).filter((x) => /^5\d\d /.test(x)).map((x) => 'http: ' + x)];
  if (det.length) console.log(`\n${s}:\n  ` + det.slice(0, 3).join('\n  '));
}
const passed = rows.filter((r) => r.status === 'OK').length;
const na = rows.filter((r) => r.status === 'N/A').length;
console.log(`\nResult: ${passed} OK, ${failedSteps.size} failed step(s), ${na} N/A. Screenshots: ${OUT}`);
if (Object.keys(consoleErrs).length) {
  const n = Object.values(consoleErrs).reduce((a, b) => a + b.length, 0);
  console.log(`Console errors (info only): ${n}`);
}
process.exitCode = failedSteps.size > 0 ? 1 : 0;
