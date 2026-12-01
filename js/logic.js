// Mushroom BD — pure logic (no DOM). Node-testable; also loaded in the browser.
// An offline mushroom cultivation tracker for Bangladesh. All species figures
// are typical ranges — the app labels them as such and tells the user to
// confirm with their spawn supplier.
'use strict';

const SPECIES = {
  white_oyster: {
    key: 'white_oyster', en: 'White Oyster', bn: 'সাদা ওয়েস্টার',
    sci: 'Pleurotus ostreatus', tempMin: 22, tempMax: 28,
    humMin: 80, humMax: 90, substrate: 'sawdust', substrateNote: 'sawdust 80% + wheat bran 20%',
    flushMin: 18, flushMax: 22, yieldMin: 250, yieldMax: 320,
    yieldEstimate: false, season: 'winter',
  },
  grey_oyster: {
    key: 'grey_oyster', en: 'Grey Oyster', bn: 'ধূসর ওয়েস্টার',
    sci: 'Pleurotus florida', tempMin: 20, tempMax: 26,
    humMin: 80, humMax: 90, substrate: 'sawdust_rice_straw', substrateNote: 'sawdust + rice straw',
    flushMin: 20, flushMax: 25, yieldMin: 280, yieldMax: 350,
    yieldEstimate: false, season: 'winter',
  },
  milky: {
    key: 'milky', en: 'Milky Mushroom', bn: 'মিল্কি মাশরুম',
    sci: 'Calocybe indica', tempMin: 28, tempMax: 35,
    humMin: 80, humMax: 90, substrate: 'paddy_straw', substrateNote: 'chopped paddy straw + casing',
    flushMin: 30, flushMax: 35, yieldMin: 350, yieldMax: 450,
    yieldEstimate: false, season: 'summer',
  },
  shiitake: {
    key: 'shiitake', en: 'Shiitake', bn: 'শিটাকে',
    sci: 'Lentinula edodes', tempMin: 16, tempMax: 22,
    humMin: 80, humMax: 90, substrate: 'hardwood_sawdust', substrateNote: 'hardwood sawdust + bran',
    flushMin: 45, flushMax: 60, yieldMin: 120, yieldMax: 180,
    yieldEstimate: false, season: 'cool',
  },
  paddy_straw: {
    key: 'paddy_straw', en: 'Paddy Straw', bn: 'ধানখড় মাশরুম',
    sci: 'Volvariella volvacea', tempMin: 30, tempMax: 35,
    humMin: 80, humMax: 90, substrate: 'paddy_straw', substrateNote: 'paddy straw',
    flushMin: 10, flushMax: 14, yieldMin: 200, yieldMax: 300,
    yieldEstimate: true, season: 'summer_monsoon',
  },
};
const SPECIES_KEYS = Object.keys(SPECIES);
const SUBSTRATES = ['sawdust', 'rice_straw', 'sawdust_rice_straw', 'paddy_straw', 'hardwood_sawdust', 'wheat_straw', 'other'];
const STATUSES = ['colonizing', 'pinning', 'fruiting', 'resting', 'finished', 'contaminated'];
const ACTIVE_STATUSES = ['colonizing', 'pinning', 'fruiting', 'resting'];
const LEDGER_TYPES = ['cost', 'income'];
const LEDGER_CATEGORIES = ['spawn', 'substrate', 'bags', 'labour', 'transport', 'sales', 'other'];
const MAX_NAME = 80;
const MAX_NOTES = 200;
const MAX_BAGS = 10000;
const MAX_KG = 1000;
const MAX_PRICE = 10000;
const MAX_AMOUNT = 10000000;
const STORAGE_VERSION = 1;

function isNonEmptyString(s) {
  return typeof s === 'string' && s.trim().length > 0;
}
function trimStr(s) {
  return typeof s === 'string' ? s.trim() : '';
}

// Accepts "YYYY-MM-DD". Returns a Date at local midnight, or null.
function parseDate(s) {
  if (typeof s !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return dt;
}

function fmtDateStr(dt) {
  return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') +
    '-' + String(dt.getDate()).padStart(2, '0');
}

// Adds n days to a "YYYY-MM-DD" string; returns a "YYYY-MM-DD" string or null.
function addDays(dateStr, n) {
  const d = parseDate(dateStr);
  if (!d) return null;
  const out = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  return fmtDateStr(out);
}

function isFutureDate(dateStr, now) {
  const d = parseDate(dateStr);
  if (!d) return false;
  const ref = now instanceof Date ? now : new Date();
  const today = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  return d.getTime() > today.getTime();
}

function daysAgo(dateStr, now) {
  const d = parseDate(dateStr);
  if (!d) return null;
  const ref = now instanceof Date ? now : new Date();
  const today = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  return Math.round((today.getTime() - d.getTime()) / 86400000);
}

function newId() {
  return 'id-' + Date.now().toString(36) + '-' +
    Math.random().toString(36).slice(2, 8);
}

// ---------- harvest window ----------
// Expected first-harvest window for a species: spawn date + flushMin..flushMax days.
function harvestWindow(speciesKey, spawnDateStr) {
  const sp = SPECIES[speciesKey];
  if (!sp || !parseDate(spawnDateStr)) return null;
  return { start: addDays(spawnDateStr, sp.flushMin), end: addDays(spawnDateStr, sp.flushMax) };
}

function daysSinceSpawn(spawnDateStr, now) {
  return daysAgo(spawnDateStr, now);
}

// Stage progress toward the first flush: 0–100% of flushMin days elapsed.
function stageProgress(spawnDateStr, speciesKey, now) {
  const sp = SPECIES[speciesKey];
  const days = daysSinceSpawn(spawnDateStr, now);
  if (!sp || days === null) return null;
  if (days <= 0) return 0;
  return Math.min(100, Math.round((days / sp.flushMin) * 100));
}

// First-harvest status for a batch:
// 'harvested' — at least one harvest logged; 'closed' — finished/contaminated;
// 'upcoming' — window not started; 'due' — inside the window; 'overdue' — past it.
function firstHarvestStatus(batch, harvests, now) {
  if (!batch || !SPECIES[batch.species] || !parseDate(batch.spawnDate)) return null;
  if (batch.status === 'finished' || batch.status === 'contaminated') return 'closed';
  if (Array.isArray(harvests) && harvests.some((h) => h.batchId === batch.id)) return 'harvested';
  const w = harvestWindow(batch.species, batch.spawnDate);
  if (!w) return null;
  const ref = now instanceof Date ? now : new Date();
  const today = fmtDateStr(new Date(ref.getFullYear(), ref.getMonth(), ref.getDate()));
  if (today < w.start) return 'upcoming';
  if (today <= w.end) return 'due';
  return 'overdue';
}

// ---------- batch validation ----------
// batch: { name, species, substrate, bags, spawnDate, status, notes }
function validateBatch(b, now) {
  const errs = [];
  if (!isNonEmptyString(b.name)) errs.push('name_required');
  else if (trimStr(b.name).length > MAX_NAME) errs.push('name_too_long');
  if (!SPECIES_KEYS.includes(b.species)) errs.push('bad_species');
  if (!SUBSTRATES.includes(b.substrate)) errs.push('bad_substrate');
  const bags = Number(b.bags);
  if (b.bags === '' || b.bags === null || b.bags === undefined ||
      !Number.isFinite(bags) || !Number.isInteger(bags) ||
      bags < 1 || bags > MAX_BAGS) errs.push('bad_bags');
  if (!parseDate(b.spawnDate)) errs.push('bad_date');
  else if (isFutureDate(b.spawnDate, now)) errs.push('future_date');
  if (!STATUSES.includes(b.status)) errs.push('bad_status');
  if (b.notes && trimStr(b.notes).length > MAX_NOTES) errs.push('notes_too_long');
  return errs;
}

function cleanBatch(b) {
  return {
    id: b.id || newId(),
    name: trimStr(b.name),
    species: b.species,
    substrate: b.substrate,
    bags: Number(b.bags),
    spawnDate: trimStr(b.spawnDate),
    status: b.status,
    notes: trimStr(b.notes || ''),
  };
}

// ---------- harvest validation ----------
// harvest: { batchId, date, flush, kg, sold, pricePerKg }
// now: reference date; batches: array of batches (for spawn-date check).
function validateHarvest(h, batches, now) {
  const errs = [];
  const batch = Array.isArray(batches) ? batches.find((b) => b.id === h.batchId) : null;
  if (!batch) errs.push('bad_batch');
  if (!parseDate(h.date)) errs.push('bad_date');
  else {
    if (isFutureDate(h.date, now)) errs.push('future_date');
    if (batch && parseDate(batch.spawnDate) && h.date < batch.spawnDate) {
      errs.push('date_before_spawn');
    }
  }
  const flush = Number(h.flush);
  if (h.flush === '' || h.flush === null || h.flush === undefined ||
      !Number.isFinite(flush) || !Number.isInteger(flush) ||
      flush < 1 || flush > 12) errs.push('bad_flush');
  const kg = Number(h.kg);
  if (h.kg === '' || h.kg === null || h.kg === undefined ||
      !Number.isFinite(kg) || kg < 0.01 || kg > MAX_KG) errs.push('bad_kg');
  const sold = Number(h.sold);
  if (h.sold === '' || h.sold === null || h.sold === undefined ||
      !Number.isFinite(sold) || sold < 0 || sold > MAX_KG) errs.push('bad_sold');
  else if (Number.isFinite(kg) && sold > kg) errs.push('bad_sold');
  const price = Number(h.pricePerKg);
  if (h.pricePerKg === '' || h.pricePerKg === null || h.pricePerKg === undefined ||
      !Number.isFinite(price) || price < 0 || price > MAX_PRICE) errs.push('bad_price');
  return errs;
}

function cleanHarvest(h) {
  return {
    id: h.id || newId(),
    batchId: h.batchId,
    date: trimStr(h.date),
    flush: Number(h.flush),
    kg: Number(h.kg),
    sold: Number(h.sold),
    pricePerKg: Number(h.pricePerKg),
  };
}

// Next flush number for a batch: max existing flush + 1, or 1 if none.
function nextFlushNumber(batchId, harvests) {
  let max = 0;
  for (const h of harvests || []) {
    if (h.batchId === batchId && Number.isFinite(Number(h.flush))) {
      max = Math.max(max, Number(h.flush));
    }
  }
  return max + 1;
}

function harvestIncome(h) {
  return Number(h.sold || 0) * Number(h.pricePerKg || 0);
}

// Per-batch harvest totals.
function batchHarvestTotals(batchId, harvests) {
  let kg = 0, income = 0, flushes = 0;
  for (const h of harvests || []) {
    if (h.batchId !== batchId) continue;
    kg += Number(h.kg || 0);
    income += harvestIncome(h);
    flushes++;
  }
  return { kg, income, flushes };
}

// ---------- ledger validation ----------
// entry: { type: 'cost'|'income', category, amount, date, note }
function validateLedgerEntry(e, now) {
  const errs = [];
  if (!LEDGER_TYPES.includes(e.type)) errs.push('bad_type');
  if (!LEDGER_CATEGORIES.includes(e.category)) errs.push('bad_category');
  const amt = Number(e.amount);
  if (e.amount === '' || e.amount === null || e.amount === undefined ||
      !Number.isFinite(amt) || amt < 0.01 || amt > MAX_AMOUNT) errs.push('bad_amount');
  if (!parseDate(e.date)) errs.push('bad_date');
  else if (isFutureDate(e.date, now)) errs.push('future_date');
  if (e.note && trimStr(e.note).length > MAX_NOTES) errs.push('notes_too_long');
  return errs;
}

function cleanLedgerEntry(e) {
  return {
    id: e.id || newId(),
    type: e.type,
    category: e.category,
    amount: Number(e.amount),
    date: trimStr(e.date),
    note: trimStr(e.note || ''),
  };
}

// ---------- totals ----------
// Income rule (documented in README and in-app): harvest sales feed the
// income total automatically; manual Income entries are for OTHER income only.
// Costs come only from manual Cost entries. Harvest income is never
// double-counted: it enters totalIncome once, via harvests.
function computeTotals(state) {
  const batches = state.batches || [];
  const harvests = state.harvests || [];
  const ledger = state.ledger || [];
  let totalKg = 0, harvestIncomeTotal = 0;
  for (const h of harvests) {
    totalKg += Number(h.kg || 0);
    harvestIncomeTotal += harvestIncome(h);
  }
  let totalCosts = 0, otherIncome = 0;
  for (const e of ledger) {
    if (e.type === 'cost') totalCosts += Number(e.amount || 0);
    else if (e.type === 'income') otherIncome += Number(e.amount || 0);
  }
  const totalIncome = harvestIncomeTotal + otherIncome;
  const activeBatches = batches.filter((b) => ACTIVE_STATUSES.includes(b.status)).length;
  const contaminated = batches.filter((b) => b.status === 'contaminated').length;
  const contaminationRate = batches.length
    ? Math.round((contaminated / batches.length) * 1000) / 10 : 0;
  let dueCount = 0, overdueCount = 0;
  for (const b of batches) {
    const s = firstHarvestStatus(b, harvests, new Date());
    if (s === 'due') dueCount++;
    if (s === 'overdue') overdueCount++;
  }
  return {
    totalBatches: batches.length,
    activeBatches,
    dueCount,
    overdueCount,
    totalKg,
    harvestIncomeTotal,
    otherIncome,
    totalIncome,
    totalCosts,
    profit: totalIncome - totalCosts,
    contaminated,
    contaminationRate,
  };
}

// ---------- room fit checker ----------
// A species fits when BOTH room temperature and humidity are inside its range.
function fitCheck(tempC, humidity) {
  const t = Number(tempC), h = Number(humidity);
  if (tempC === '' || tempC === null || tempC === undefined ||
      !Number.isFinite(t) || t < -10 || t > 60) return { ok: false, error: 'bad_temp' };
  if (humidity === '' || humidity === null || humidity === undefined ||
      !Number.isFinite(h) || h < 0 || h > 100) return { ok: false, error: 'bad_humidity' };
  const results = SPECIES_KEYS.map((key) => {
    const sp = SPECIES[key];
    const tempOk = t >= sp.tempMin && t <= sp.tempMax;
    const humOk = h >= sp.humMin && h <= sp.humMax;
    return { key, fits: tempOk && humOk, tempOk, humOk };
  });
  return { ok: true, results, fits: results.filter((r) => r.fits).map((r) => r.key) };
}

// ---------- export / import ----------

function buildExportData(state) {
  return {
    app: 'mushroom-bd',
    version: STORAGE_VERSION,
    exportedAt: new Date().toISOString(),
    batches: state.batches || [],
    harvests: state.harvests || [],
    ledger: state.ledger || [],
  };
}

// Strict import: returns { ok, data } or { ok:false, error }.
// Rejects wrong app/version, bad shapes, and any invalid entry.
function parseImportData(raw) {
  let obj;
  try { obj = JSON.parse(raw); } catch { return { ok: false, error: 'bad_json' }; }
  if (!obj || typeof obj !== 'object' || obj.app !== 'mushroom-bd') {
    return { ok: false, error: 'bad_app' };
  }
  if (obj.version !== STORAGE_VERSION) return { ok: false, error: 'bad_version' };
  if (!Array.isArray(obj.batches) || !Array.isArray(obj.harvests) ||
      !Array.isArray(obj.ledger)) {
    return { ok: false, error: 'bad_shape' };
  }
  const batches = [];
  for (const b of obj.batches) {
    if (!b || typeof b !== 'object') return { ok: false, error: 'bad_batch' };
    if (validateBatch(b).length) return { ok: false, error: 'bad_batch' };
    batches.push(cleanBatch(b));
  }
  const ids = new Set(batches.map((b) => b.id));
  const harvests = [];
  for (const h of obj.harvests) {
    if (!h || typeof h !== 'object') return { ok: false, error: 'bad_harvest' };
    if (!ids.has(h.batchId)) return { ok: false, error: 'bad_harvest' };
    if (validateHarvest(h, batches).length) return { ok: false, error: 'bad_harvest' };
    harvests.push(cleanHarvest(h));
  }
  const ledger = [];
  for (const e of obj.ledger) {
    if (!e || typeof e !== 'object') return { ok: false, error: 'bad_ledger' };
    if (validateLedgerEntry(e).length) return { ok: false, error: 'bad_ledger' };
    ledger.push(cleanLedgerEntry(e));
  }
  return { ok: true, data: { batches, harvests, ledger } };
}

// ---------- formatting ----------

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
function toBnDigits(s) {
  return String(s).replace(/[0-9]/g, (d) => BN_DIGITS[+d]);
}
function fmtNum(n, lang) {
  if (lang === 'bn') return toBnDigits(n);
  return String(n);
}
// Grouped integer with commas, e.g. 3500 -> "3,500" / "৩,৫০০".
function fmtInt(n, lang) {
  const s = String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return lang === 'bn' ? toBnDigits(s) : s;
}
// Kilograms: up to 2 decimals, trailing zeros trimmed.
function fmtKg(n, lang) {
  const v = Number(n) || 0;
  const s = (Math.round(v * 100) / 100).toString();
  return lang === 'bn' ? toBnDigits(s) : s;
}
// Taka: ৳ + grouped amount, e.g. "৳3,500".
function fmtTaka(n, lang) {
  return '৳' + fmtInt(n, lang);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    SPECIES, SPECIES_KEYS, SUBSTRATES, STATUSES, ACTIVE_STATUSES,
    LEDGER_TYPES, LEDGER_CATEGORIES, MAX_NAME, MAX_NOTES, MAX_BAGS,
    MAX_KG, MAX_PRICE, MAX_AMOUNT, STORAGE_VERSION,
    parseDate, fmtDateStr, addDays, isFutureDate, daysAgo, newId,
    harvestWindow, daysSinceSpawn, stageProgress, firstHarvestStatus,
    validateBatch, cleanBatch, validateHarvest, cleanHarvest,
    nextFlushNumber, harvestIncome, batchHarvestTotals,
    validateLedgerEntry, cleanLedgerEntry, computeTotals, fitCheck,
    buildExportData, parseImportData,
    toBnDigits, fmtNum, fmtInt, fmtKg, fmtTaka,
  };
}
