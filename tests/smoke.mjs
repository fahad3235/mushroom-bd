// Headless-Chrome smoke test for Mushroom BD.
// Drives the Playwright-cached headless_shell over CDP with Node's built-in
// WebSocket (no npm deps). Run from the project root:
//   node tests/smoke.mjs [1280|390]
// Exits 0 only if all pass.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = path.join(process.env.HOME, '.cache/ms-playwright/chromium_headless_shell-1187/chrome-linux/headless_shell');
const PORT = 9246;
const WIDTH = parseInt(process.argv[2] || '1280', 10);
const HEIGHT = WIDTH <= 480 ? 844 : 800;
const URL = 'file://' + path.join(ROOT, 'index.html');

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra ? ' :: ' + extra : '')); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, timeout = 15000, label = 'condition') {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { if (await fn()) return true; } catch { /* retry */ }
    await sleep(150);
  }
  throw new Error('timeout waiting for ' + label);
}

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu',
  '--remote-debugging-port=' + PORT,
  '--window-size=' + WIDTH + ',' + HEIGHT,
  'about:blank',
], { stdio: 'ignore' });

let ws;
try {
  let targets = null;
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      targets = await res.json();
      break;
    } catch { await sleep(250); }
  }
  if (!targets) throw new Error('DevTools endpoint never came up');

  const pageTarget = targets.find((t) => t.type === 'page');
  ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  let id = 0;
  const pending = new Map();
  const consoleErrors = [];
  const failedReqs = [];
  const send = (method, params = {}) => new Promise((resolve) => {
    const mid = ++id;
    pending.set(mid, resolve);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(msg.params.exceptionDetails.text + ' ' + (msg.params.exceptionDetails.exception?.description || ''));
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrors.push(msg.params.args.map((a) => a.value || a.description || '').join(' '));
    }
    if (msg.method === 'Network.loadingFailed') {
      failedReqs.push(msg.params.errorText);
    }
  };
  const evalJs = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error('page JS error: ' + JSON.stringify(r.result.exceptionDetails));
    return r.result?.result?.value;
  };
  const click = async (sel) => {
    await evalJs(`document.querySelector(${JSON.stringify(sel)}).click()`);
    await sleep(300);
  };
  const clickTab = async (tab) => {
    await evalJs(`document.querySelector('[data-tab="${tab}"]').click()`);
    await sleep(300);
  };
  const setVal = async (elId, value) => {
    await evalJs(`document.getElementById("${elId}").value = ${JSON.stringify(value)}`);
    await evalJs(`document.getElementById("${elId}").dispatchEvent(new Event("input", { bubbles: true }))`);
    await sleep(100);
  };
  const setSel = async (elId, value) => {
    await evalJs(`document.getElementById("${elId}").value = ${JSON.stringify(value)}`);
    await evalJs(`document.getElementById("${elId}").dispatchEvent(new Event("change", { bubbles: true }))`);
    await sleep(100);
  };
  const getStore = () => evalJs('JSON.parse(localStorage.getItem("mushroom-bd-v1") || "{}")');

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: WIDTH <= 480 });
  await send('Page.navigate', { url: URL });
  await waitFor(async () => (await evalJs('document.readyState')) === 'complete', 15000, 'page load');
  await sleep(500);
  await evalJs('localStorage.clear()');
  await send('Page.navigate', { url: URL });
  await waitFor(async () => (await evalJs('document.readyState')) === 'complete', 15000, 'reload');
  await sleep(500);

  console.log(`smoke @ ${WIDTH}x${HEIGHT}: ${URL}`);
  check('page title', (await evalJs('document.title')).includes('Mushroom BD'));
  check('app heading EN', (await evalJs('document.querySelector("h1").textContent')) === 'Mushroom BD');
  check('subtitle EN', (await evalJs('document.querySelector(".subtitle").textContent')).includes('offline'));
  check('6 tabs', (await evalJs('document.querySelectorAll(".tab-btn").length')) === 6);
  check('dashboard empty: active 0', (await evalJs('document.getElementById("dash-active").textContent')) === '0');
  check('dashboard empty: profit ৳0', (await evalJs('document.getElementById("dash-profit").textContent')) === '৳0');
  check('no console errors on load', consoleErrors.length === 0, consoleErrors.join(' | '));
  check('no failed requests on load', failedReqs.length === 0, failedReqs.join(' | '));

  // ---- Add batch: White Oyster, spawn 2026-11-10, 100 bags ----
  await clickTab('batches');
  check('batches empty state', (await evalJs('document.getElementById("batch-list").textContent')).includes('No batches yet'));
  await setVal('b-name', 'Shed A 1');
  await setSel('b-species', 'white_oyster');
  await setSel('b-substrate', 'sawdust');
  await setVal('b-bags', '100');
  await setVal('b-spawn', '2026-11-10');
  await setSel('b-status', 'colonizing');
  await click('#batch-form button[type="submit"]');
  check('batch saved msg', (await evalJs('document.getElementById("b-msg").textContent')).includes('Saved'));
  check('1 batch in store', (await getStore()).batches.length === 1);
  check('batch card shows Shed A 1', (await evalJs('document.getElementById("batch-list").textContent')).includes('Shed A 1'));
  check('batch card shows window 2026-11-28 → 2026-12-02', (await evalJs('document.getElementById("batch-list").textContent')).includes('2026-11-28'));
  check('batch card shows DUE badge', (await evalJs('document.getElementById("batch-list").textContent')).includes('DUE'));
  check('batch card shows 21 days since spawn', (await evalJs('document.getElementById("batch-list").textContent')).includes('21'));

  // ---- Validation: future spawn date blocked ----
  await setVal('b-name', 'Future batch');
  await setVal('b-spawn', '2999-01-01');
  await click('#batch-form button[type="submit"]');
  check('future spawn shows error', (await evalJs('document.getElementById("b-error").textContent')).includes('future'));
  check('still 1 batch', (await getStore()).batches.length === 1);

  // ---- Validation: bags 0 blocked ----
  await setVal('b-spawn', '2026-11-10');
  await setVal('b-bags', '0');
  await click('#batch-form button[type="submit"]');
  check('bags 0 shows error', (await evalJs('document.getElementById("b-error").textContent')).length > 0);
  check('still 1 batch after bags error', (await getStore()).batches.length === 1);

  // ---- Dashboard: 1 active, 1 due ----
  await clickTab('dashboard');
  check('dashboard active 1', (await evalJs('document.getElementById("dash-active").textContent')) === '1');
  check('dashboard due 1', (await evalJs('document.getElementById("dash-due").textContent')) === '1');
  check('dashboard due list names batch', (await evalJs('document.getElementById("dash-due-list").textContent')).includes('Shed A 1'));

  // ---- Harvest: flush auto-suggests 1, 12.5 kg, sold 10 @ 350 ----
  await clickTab('harvests');
  check('flush auto-suggested 1', (await evalJs('document.getElementById("h-flush").value')) === '1');
  await setVal('h-date', '2026-11-30');
  await setVal('h-kg', '12.5');
  await setVal('h-sold', '10');
  await setVal('h-price', '350');
  check('income preview ৳3,500', (await evalJs('document.getElementById("h-income-preview").textContent')) === '৳3,500');
  await click('#harvest-form button[type="submit"]');
  check('harvest saved msg', (await evalJs('document.getElementById("h-msg").textContent')).includes('Saved'));
  check('1 harvest in store', (await getStore()).harvests.length === 1);
  check('harvest card shows ৳3,500', (await evalJs('document.getElementById("harvest-list").textContent')).includes('৳3,500'));
  check('flush now auto-suggests 2', (await evalJs('document.getElementById("h-flush").value')) === '2');

  // ---- Validation: sold > harvested blocked ----
  await setVal('h-date', '2026-12-01');
  await setVal('h-kg', '5');
  await setVal('h-sold', '6');
  await setVal('h-price', '350');
  await click('#harvest-form button[type="submit"]');
  check('sold > harvested blocked', (await evalJs('document.getElementById("h-error").textContent')).length > 0);
  check('still 1 harvest', (await getStore()).harvests.length === 1);

  // ---- Validation: harvest before spawn blocked ----
  await setVal('h-kg', '5');
  await setVal('h-sold', '5');
  await setVal('h-date', '2026-11-09');
  await click('#harvest-form button[type="submit"]');
  check('harvest before spawn blocked', (await evalJs('document.getElementById("h-error").textContent')).includes('spawn'));
  check('still 1 harvest after date error', (await getStore()).harvests.length === 1);

  // ---- Ledger: cost 2000 substrate ----
  await clickTab('ledger');
  await setSel('l-type', 'cost');
  await setSel('l-category', 'substrate');
  await setVal('l-amount', '2000');
  await setVal('l-date', '2026-11-10');
  await setVal('l-note', 'Sawdust + bran');
  await click('#ledger-form button[type="submit"]');
  check('ledger saved msg', (await evalJs('document.getElementById("l-msg").textContent')).includes('Saved'));
  check('1 ledger entry in store', (await getStore()).ledger.length === 1);
  check('ledger harvest income ৳3,500', (await evalJs('document.getElementById("led-harvest-income").textContent')) === '৳3,500');
  check('ledger total income ৳3,500', (await evalJs('document.getElementById("led-income").textContent')) === '৳3,500');
  check('ledger costs ৳2,000', (await evalJs('document.getElementById("led-costs").textContent')) === '৳2,000');
  check('ledger profit ৳1,500', (await evalJs('document.getElementById("led-profit").textContent')) === '৳1,500');

  // ---- Dashboard totals after full flow ----
  await clickTab('dashboard');
  check('dashboard harvested 12.5 kg', (await evalJs('document.getElementById("dash-kg").textContent')) === '12.5');
  check('dashboard income ৳3,500', (await evalJs('document.getElementById("dash-income").textContent')) === '৳3,500');
  check('dashboard profit ৳1,500', (await evalJs('document.getElementById("dash-profit").textContent')) === '৳1,500');
  check('dashboard due now 0 (harvested)', (await evalJs('document.getElementById("dash-due").textContent')) === '0');
  check('dashboard recent harvest shows batch', (await evalJs('document.getElementById("dash-recent").textContent')).includes('Shed A 1'));

  // ---- Guide: 5 species cards + fit checker ----
  await clickTab('guide');
  check('5 species cards', (await evalJs('document.querySelectorAll("#species-cards .card").length')) === 5);
  check('guide shows White Oyster', (await evalJs('document.getElementById("species-cards").textContent')).includes('White Oyster'));
  check('guide shows Pleurotus ostreatus', (await evalJs('document.getElementById("species-cards").textContent')).includes('Pleurotus ostreatus'));
  check('guide shows typical-range note', (await evalJs('document.getElementById("species-cards").textContent')).includes('Typical range'));
  await setVal('fit-temp', '25');
  await setVal('fit-hum', '85');
  await click('#fit-btn');
  await sleep(300);
  check('fit checker: 2 species fit', (await evalJs('document.getElementById("fit-results").textContent')).includes('2'));
  check('fit checker shows Fits', (await evalJs('document.getElementById("fit-results").textContent')).includes('Fits'));
  check('fit checker shows Does not fit', (await evalJs('document.getElementById("fit-results").textContent')).includes('Does not fit'));
  await setVal('fit-temp', '25');
  await setVal('fit-hum', '60');
  await click('#fit-btn');
  await sleep(300);
  check('fit checker dry room: none fit', (await evalJs('document.getElementById("fit-results").textContent')).includes('No species fits'));

  // ---- Language toggle: BN + persistence ----
  await evalJs('document.getElementById("lang-toggle").click()');
  await sleep(400);
  check('BN subtitle', (await evalJs('document.querySelector(".subtitle").textContent')).includes('অফলাইন'));
  check('BN dashboard profit ৳১,৫০০', (await evalJs('document.getElementById("dash-profit").textContent')) === '৳১,৫০০');
  check('lang persisted bn', (await evalJs('localStorage.getItem("mushroom-bd-lang")')) === 'bn');
  await evalJs('document.getElementById("lang-toggle").click()');
  await sleep(400);
  check('back to EN subtitle', (await evalJs('document.querySelector(".subtitle").textContent')).includes('offline'));

  // ---- Export / import round-trip ----
  await clickTab('data');
  check('data counts line', (await evalJs('document.getElementById("data-counts").textContent')).includes('1'));
  check('export button present', (await evalJs('document.getElementById("export-btn") !== null')) === true);
  await evalJs(`(() => {
    const f = new File([JSON.stringify({ app: 'wrong', version: 1, batches: [], harvests: [], ledger: [] })], 'bad.json', { type: 'application/json' });
    const dt = new DataTransfer(); dt.items.add(f);
    const input = document.getElementById('import-file');
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await sleep(500);
  check('bad import rejected, data kept', (await getStore()).batches.length === 1);
  check('bad import message', (await evalJs('document.getElementById("data-msg").textContent')).includes('not a valid'));
  await evalJs(`(() => {
    const payload = JSON.parse(localStorage.getItem("mushroom-bd-v1"));
    const f = new File([JSON.stringify({ app: 'mushroom-bd', version: 1, batches: [], harvests: [], ledger: [] })], 'good.json', { type: 'application/json' });
    const dt = new DataTransfer(); dt.items.add(f);
    const input = document.getElementById('import-file');
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await sleep(500);
  check('good import clears batches', (await getStore()).batches.length === 0);
  check('import ok message', (await evalJs('document.getElementById("data-msg").textContent')).includes('imported'));

  // ---- Reload persistence + erase ----
  await evalJs(`(() => {
    const s = { batches: [{ id: 'seed1', name: 'Milky Shed', species: 'milky', substrate: 'paddy_straw', bags: 50, spawnDate: '2026-11-01', status: 'fruiting', notes: '' }], harvests: [], ledger: [] };
    localStorage.setItem("mushroom-bd-v1", JSON.stringify(s));
  })()`);
  await send('Page.navigate', { url: URL });
  await waitFor(async () => (await evalJs('document.readyState')) === 'complete', 15000, 'reload 2');
  await sleep(500);
  check('seeded batch survives reload', (await getStore()).batches.length === 1);
  await clickTab('batches');
  check('seeded card shows Milky Shed', (await evalJs('document.getElementById("batch-list").textContent')).includes('Milky Shed'));
  await clickTab('data');
  await evalJs(`window.prompt = () => 'nope'`);
  await click('#erase-btn');
  await sleep(300);
  check('wrong erase word keeps data', (await getStore()).batches.length === 1);
  await evalJs(`window.prompt = () => 'DELETE'`);
  await click('#erase-btn');
  await sleep(300);
  check('DELETE erases all', (await getStore()).batches.length === 0);
  check('erase done message', (await evalJs('document.getElementById("data-msg").textContent')).includes('erased'));

  // ---- Layout / errors ----
  const overflow = await evalJs('document.documentElement.scrollWidth - document.documentElement.clientWidth');
  check('no horizontal overflow', overflow === 0, 'overflow=' + overflow);
  check('no console errors during whole run', consoleErrors.length === 0, consoleErrors.join(' | '));
  check('no failed requests during whole run', failedReqs.length === 0, failedReqs.join(' | '));

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(ROOT, 'tests', `smoke-${WIDTH}.png`), Buffer.from(shot.result.data, 'base64'));
  console.log(`screenshot saved: tests/smoke-${WIDTH}.png`);
} catch (e) {
  console.log('  FAIL smoke harness error :: ' + (e && e.message ? e.message : e));
  fail++;
} finally {
  try { if (ws) ws.close(); } catch { /* ignore */ }
  chrome.kill();
}

console.log(`\nsmoke @ ${WIDTH}: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
