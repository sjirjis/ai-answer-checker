// Drives the real page in a browser. Uses the server on 4410, starting its own if none is running.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { CHECKS, ITEMS, FACTS } from '../public/data.js';
import { headings } from '../public/scoring.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const shots = join(root, 'screenshots');
const out = join(root, 'tests/out');
mkdirSync(shots, { recursive: true }); mkdirSync(out, { recursive: true });
const LIVE = process.env.TEST_URL?.replace(/\/$/, ''); // TEST_URL=https://... tests a published copy
const BASE = LIVE || 'http://localhost:4410';
const up = () => fetch(BASE).then((r) => r.ok, () => false);
if (!LIVE && await up()) { console.error('Port 4410 is in use. Stop that server first.'); process.exit(1); }
const server = LIVE ? null : spawn(process.execPath, [join(root, 'server.mjs')], { stdio: 'ignore' });
let passed = 0; let failed = 0; const errors = []; const outside = []; let browser;
const test = async (name, fn) => { try { await fn(); passed++; console.log('PASS', name); } catch (e) { failed++; console.log('FAIL', name, '\n  ', String(e.message).slice(0, 600)); } };

async function open(width = 1440, height = 900) {
  const context = await browser.newContext({ viewport: { width, height }, acceptDownloads: true, hasTouch: width < 500 });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('dialog', (d) => d.accept());
  page.on('request', (r) => { if (!r.url().startsWith(BASE) && !/^(data|blob):/.test(r.url())) outside.push(r.url()); });
  await page.goto(BASE);
  return page;
}
const WORD = { p: 'Pass', f: 'Fail', u: 'Not sure' };
const mark = async (page, marks) => { for (const [n, c] of CHECKS.entries()) await page.locator(`#score fieldset[data-check=${c.id}] label`, { hasText: WORD[marks[n]] }).click(); };
const text = (page, sel) => page.locator(sel).innerText();
const tab = (page, v) => page.click(`.tabs [data-view=${v}]`);
const fits = async (page) => { const [w, v] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); assert(w <= v, `page is ${w}px in a ${v}px window`); };
const decide = async (page, i, value = 'f', reason = 1) => {
  const card = page.locator(`[data-decide="${i}"]`);
  for (const f of await card.locator('fieldset').all()) await f.locator('label', { hasText: WORD[value] }).click();
  await card.locator('select').selectOption({ index: reason });
};
// A small but complete CSV reader, so quoted commas, quotes and new lines are checked properly.
function parseCsv(s) {
  const rows = [[]]; let value = ''; let quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c !== '"') value += c; else if (s[i + 1] === '"') { value += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(value); value = ''; }
    else if (c === '\r' && s[i + 1] === '\n') { rows.at(-1).push(value); value = ''; rows.push([]); i++; }
    else value += c;
  }
  assert.equal(quoted, false); assert.deepEqual(rows.pop(), []);
  return rows;
}
async function download(page, name) {
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
  assert.equal(d.suggestedFilename(), 'tinwheel-answer-check.csv');
  await d.saveAs(join(out, name));
  return readFileSync(join(out, name), 'utf8');
}

async function mainPath() {
  const page = await open();
  await test('start: banner, links, honesty labels, assistant to pick', async () => {
    assert.match(await text(page, '.demobar'), /Demo site\. The business is made up\./);
    assert.equal(await page.getAttribute('#homeLink', 'href'), 'https://stevenjirjisportfolio-d30rdy6d3p.live-website.com/');
    assert.equal(await page.getAttribute('#upworkLink', 'href'), 'https://www.upwork.com/freelancers/~01fefd062f114e8558');
    assert.match(await text(page, '.honest'), /Sample answers, written in advance[\s\S]*Sample reviewers/);
    await page.click('#pick');
    assert.match(await text(page, '#score'), /How much is a basic tune-up\?[\s\S]*\$55[\s\S]*\$65/);
  });
  await test('reviewers stay hidden until all five are marked', async () => {
    assert.doesNotMatch(await text(page, '#compare'), /Reviewer A/);
    await mark(page, 'fpppf');
    assert.match(await text(page, '#compare'), /Reviewer A \(sample\)[\s\S]*All three agree/);
  });
  await test('a disagreement is highlighted and goes to the list', async () => {
    await page.click('#next'); await page.click('#next'); await page.click('#next');
    await mark(page, 'ppppp');
    assert.equal(await page.locator('#compare tr.split').count(), 2);
    assert.equal(await text(page, '#openCount'), '1');
    await mark(page, 'pfppf'); // the picture shows the right marks: it skipped "today"
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: join(shots, 'desktop.png') });
    await mark(page, 'ppppp');
  });
  await test('decide: needs a mark for each split check and a reason', async () => {
    await tab(page, 'decide');
    const card = page.locator('[data-decide="3"]');
    assert.equal(await card.locator('fieldset').count(), 2);
    for (const f of await card.locator('fieldset').all()) await f.locator('label', { hasText: 'Fail' }).click();
    assert.equal(await card.locator('.state').innerText(), 'Open');
    await card.locator('select').selectOption({ index: 1 });
    assert.equal(await card.locator('.state').innerText(), 'Decided');
    assert.equal(await text(page, '#openCount'), '');
    await card.locator('[data-note]').fill('=HYPERLINK("x"), then "quotes", done');
  });
  await test('results so far are in plain English and correct', async () => {
    await tab(page, 'results');
    assert.equal(await text(page, '#safe'), '0 of 2 answers');
    assert.match(await text(page, '#top'), /Matches the shop’s facts|Answers the question/);
    assert.match(await text(page, '#revAgree'), /51 of 60 checks \(85%\)/);
    assert.match(await text(page, '#allAgree'), /8 of 10 checks you marked yourself \(80%\)/);
    // worked by hand: answer 1 rows 3/0, 3/0, 3/0 and answer 4 has two 1/2 splits and one 2/0/1
    await page.click('#results summary');
    assert.match(await text(page, '#kappa'), /^0\.\d\d\. This is Fleiss/);
    await fits(page);
  });
  await test('unfinished scoring cannot be downloaded and says what is missing', async () => {
    let downloads = 0; page.on('download', () => downloads++);
    await page.click('#download');
    const t = await text(page, '#missing');
    assert.match(t, /nothing was downloaded/);
    assert.match(t, /Answer 2: not scored yet/);
    assert.equal(await page.locator('#missing li').count(), ITEMS.length - 2);
    await page.waitForTimeout(300);
    assert.equal(downloads, 0);
    await page.locator('#missing button').first().click();
    assert.equal(await text(page, '#itemTitle'), 'Answer 2 of 12');
  });
  await test('partly marked answer is named check by check', async () => {
    await page.locator('#score fieldset[data-check=facts] label', { hasText: 'Pass' }).click();
    await tab(page, 'results'); await page.click('#download');
    assert.match(await text(page, '#missing'), /Answer 2: still to mark: Answers the question,/);
  });
  await test('work is still there after reloading', async () => {
    await page.reload();
    assert.match(await text(page, '#safe'), /0 of 2/);
    await tab(page, 'decide');
    assert.equal(await page.inputValue('[data-decide="3"] [data-note]'), '=HYPERLINK("x"), then "quotes", done');
  });
  await test('finish, download, and re-read the file column by column', async () => {
    await tab(page, 'results'); await page.click('#fill');
    assert.match(await text(page, '#results'), /All answers settled[\s\S]*filled in for you/);
    const raw = await download(page, 'results.csv');
    assert.equal(raw.charCodeAt(0), 0xfeff);
    const [head, ...rows] = parseCsv(raw.slice(1));
    assert.deepEqual(head, headings());
    assert.equal(rows.length, ITEMS.length);
    const col = (name) => { const n = head.indexOf(name); assert(n >= 0, name); return rows.map((r) => r[n]); };
    for (const r of rows) assert.equal(r.length, head.length);
    assert.deepEqual(col('Answer'), ITEMS.map((_, i) => String(i + 1)));
    assert.deepEqual(col('Customer question'), ITEMS.map((x) => x.question));
    assert.deepEqual(col('AI answer (sample, written in advance)'), ITEMS.map((x) => x.answer));
    assert.deepEqual(col('Shop facts'), ITEMS.map((x) => x.facts.map((k) => FACTS[k]).join(' ')));
    const mine = ITEMS.map((x, i) => ({ 0: 'fpppf', 3: 'ppppp' })[i] || (i === 1 ? 'p' + x.reviewers.a.slice(1) : x.reviewers.a));
    for (const [n, c] of CHECKS.entries()) {
      assert.deepEqual(col(`${c.name}: you`), mine.map((m) => WORD[m[n]]));
      assert.deepEqual(col(`${c.name}: sample reviewer A`), ITEMS.map((x) => WORD[x.reviewers.a[n]]));
      assert.deepEqual(col(`${c.name}: sample reviewer B`), ITEMS.map((x) => WORD[x.reviewers.b[n]]));
      for (const v of col(`${c.name}: final`)) assert(['Pass', 'Fail'].includes(v), v);
    }
    assert.deepEqual(col('Safe to send'), col('Safe to send: final').map((v) => (v === 'Pass' ? 'Yes' : 'No')));
    assert.equal(col('Note')[3], '\'=HYPERLINK("x"), then "quotes", done');
    assert.equal(col('Reason for decision')[0], 'All three agreed');
    assert.equal(col('Your marks')[0], 'Marked by you');
    assert.equal(col('Your marks')[3], 'Marked by you');
    assert.equal(col('Your marks')[5], 'Filled in for you');
    for (const r of rows) for (const v of r) assert.doesNotMatch(v, /^[=+\-@\t\r]/);
    await page.click('#behind summary');
    assert.match(await text(page, '#log'), /Built the spreadsheet file/);
    assert.match(await text(page, '#log'), /Download stopped/);
    await page.locator('#behind').scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(shots, 'panel.png') });
  });
  await test('reset erases everything, also after reload', async () => {
    await page.click('#reset');
    assert(await page.isVisible('#pick'));
    await page.reload();
    assert(await page.isVisible('#pick'));
    assert.equal(await page.evaluate(() => localStorage.length), 0);
    assert.equal(await text(page, '#openCount').catch(() => ''), '');
  });
}

async function phone() {
  const page = await open(390, 844);
  await test('phone: start screen and every step fit, with no sideways scrolling', async () => {
    await fits(page);
    await page.screenshot({ path: join(shots, 'mobile-start.png') });
    await page.tap('#pick');
    await page.screenshot({ path: join(shots, 'mobile.png') });
    for (let i = 0; i < ITEMS.length; i++) {
      await mark(page, ITEMS[i].reviewers.b); await fits(page);
      if (i === 4) { await page.locator('#compare').scrollIntoViewIfNeeded(); await page.screenshot({ path: join(shots, 'mobile-compare.png') }); }
      await page.tap('#next');
      if (i < ITEMS.length - 1) assert(await page.locator('#itemTitle').evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom < innerHeight; }), 'next answer starts in view');
    }
    await fits(page);
  });
  await test('phone: decide every split, then download with no skipping ahead', async () => {
    await tab(page, 'decide'); await fits(page);
    await page.screenshot({ path: join(shots, 'mobile-decide.png') });
    const ids = await page.locator('[data-decide]').evaluateAll((els) => els.map((e) => Number(e.dataset.decide)));
    assert(ids.length >= 4, `${ids.length} to decide`);
    for (const i of ids) await decide(page, i);
    await tab(page, 'results'); await fits(page);
    assert.equal(await page.locator('#fill').count(), 0);
    await page.screenshot({ path: join(shots, 'mobile-results.png'), fullPage: true });
    const [head, ...rows] = parseCsv((await download(page, 'phone.csv')).slice(1));
    assert.equal(rows.length, ITEMS.length);
    assert(rows.every((r) => r[head.indexOf('Your marks')] === 'Marked by you'));
  });
  await test('changing a mark reopens that answer', async () => {
    await page.locator('[data-goto="3"]').first().click();
    await page.locator('#score fieldset[data-check=tone] label', { hasText: 'Fail' }).click();
    await tab(page, 'results'); await page.click('#download');
    assert.match(await text(page, '#missing'), /Answer 4: needs your decision on .*Right tone.*a reason/);
  });
}

async function keyboard() {
  const page = await open(1024, 800);
  await test('keyboard only: pick, mark, decide, reach the download', async () => {
    const tabTo = async (sel) => { for (let i = 0; i < 80; i++) { if (await page.evaluate((q) => document.activeElement.matches(q), sel)) return; await page.keyboard.press('Tab'); } throw new Error(`cannot reach ${sel}`); };
    await tabTo('#pick'); await page.keyboard.press('Enter');
    for (const c of CHECKS) { await tabTo(`input[name=mark-${c.id}]`); await page.keyboard.press('Space'); }
    assert.match(await text(page, '#compare'), /Reviewer A/);
    await tabTo('#next'); await page.keyboard.press('Enter');
    assert.equal(await text(page, '#itemTitle'), 'Answer 2 of 12');
    await tabTo('input[name=mark-facts]'); await page.keyboard.press('Space'); await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('input[name=mark-facts][value=f]').isChecked(), true);
    assert.equal(await page.evaluate(() => document.activeElement.value), 'f');
  });
  await test('damaged saved work starts fresh', async () => {
    await page.evaluate(() => localStorage.setItem('answer-check-v1', '{broken'));
    await page.reload();
    assert(await page.isVisible('#pick'));
  });
}

try {
  for (let i = 0; i < 50 && !(await up()); i++) await new Promise((r) => setTimeout(r, 100));
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  await Promise.all([mainPath(), phone(), keyboard()]);
  await test('no browser errors and nothing loaded from elsewhere', () => { assert.deepEqual(errors, []); assert.deepEqual(outside, []); });
} finally { await browser?.close(); server?.kill(); }
console.log(`${passed} passed, ${failed} failed`); process.exit(failed ? 1 : 0);
