// Mushroom BD — Node unit tests for js/logic.js + js/data.js + js/i18n.js.
// Run from the project root:  node tests/test.js
// Exits non-zero if any check fails.
'use strict';
const L = require('../js/logic.js');
const D = require('../js/data.js');
const I = require('../js/i18n.js');

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra ? ' :: ' + extra : '')); }
}

// ---- parseDate / addDays ----
check('parseDate valid', L.parseDate('2026-12-01') instanceof Date);
check('parseDate rejects 2026-02-30', L.parseDate('2026-02-30') === null);
check('parseDate rejects 2026-13-01', L.parseDate('2026-13-01') === null);
check('parseDate rejects junk', L.parseDate('tomorrow') === null);
check('parseDate rejects non-string', L.parseDate(20261201) === null);
check('parseDate leap 2024-02-29 ok', L.parseDate('2024-02-29') instanceof Date);
check('parseDate non-leap 2025-02-29 null', L.parseDate('2025-02-29') === null);
check('addDays simple', L.addDays('2026-11-10', 18) === '2026-11-28');
check('addDays crosses month', L.addDays('2026-11-10', 22) === '2026-12-02');
check('addDays crosses year', L.addDays('2026-12-20', 15) === '2027-01-04');
check('addDays leap-year edge', L.addDays('2024-02-28', 1) === '2024-02-29');
check('addDays leap-year edge 2', L.addDays('2024-02-28', 2) === '2024-03-01');
check('addDays non-leap Feb', L.addDays('2025-02-28', 1) === '2025-03-01');
check('addDays bad date null', L.addDays('junk', 5) === null);
check('addDays zero', L.addDays('2026-11-10', 0) === '2026-11-10');

// ---- future checks / daysAgo ----
var ref = new Date(2026, 11, 1, 12, 0); // 2026-12-01 12:00 local
check('isFutureDate tomorrow', L.isFutureDate('2026-12-02', ref) === true);
check('isFutureDate today false', L.isFutureDate('2026-12-01', ref) === false);
check('isFutureDate past false', L.isFutureDate('2026-11-30', ref) === false);
check('daysAgo today 0', L.daysAgo('2026-12-01', ref) === 0);
check('daysAgo 21 days', L.daysAgo('2026-11-10', ref) === 21);
check('daysAgo bad date null', L.daysAgo('junk', ref) === null);

// ---- harvest window ----
check('white oyster window start', L.harvestWindow('white_oyster', '2026-11-10').start === '2026-11-28');
check('white oyster window end', L.harvestWindow('white_oyster', '2026-11-10').end === '2026-12-02');
check('paddy straw window', (function () {
  var w = L.harvestWindow('paddy_straw', '2026-11-20');
  return w.start === '2026-11-30' && w.end === '2026-12-04';
})());
check('shiitake window 45-60', (function () {
  var w = L.harvestWindow('shiitake', '2026-10-01');
  return w.start === '2026-11-15' && w.end === '2026-11-30';
})());
check('harvestWindow bad species null', L.harvestWindow('portobello', '2026-11-10') === null);
check('harvestWindow bad date null', L.harvestWindow('white_oyster', 'junk') === null);
check('harvestWindow leap spawn', (function () {
  var w = L.harvestWindow('white_oyster', '2024-02-20');
  return w.start === '2024-03-09' && w.end === '2024-03-13';
})());

// ---- stage progress / first-harvest status ----
check('daysSinceSpawn 21', L.daysSinceSpawn('2026-11-10', ref) === 21);
check('stageProgress 21/18 capped 100', L.stageProgress('2026-11-10', 'white_oyster', ref) === 100);
check('stageProgress 9/18 = 50', L.stageProgress('2026-11-22', 'white_oyster', ref) === 50);
check('stageProgress future spawn 0', L.stageProgress('2026-12-05', 'white_oyster', ref) === 0);
check('stageProgress bad species null', L.stageProgress('2026-11-10', 'nope', ref) === null);

var bWhite = { id: 'b1', name: 'Shed A 1', species: 'white_oyster', substrate: 'sawdust', bags: 100, spawnDate: '2026-11-10', status: 'colonizing', notes: '' };
check('firstHarvestStatus due in window', L.firstHarvestStatus(bWhite, [], ref) === 'due');
check('firstHarvestStatus upcoming', L.firstHarvestStatus({ ...bWhite, spawnDate: '2026-11-25' }, [], ref) === 'upcoming');
check('firstHarvestStatus overdue', L.firstHarvestStatus({ ...bWhite, spawnDate: '2026-10-01' }, [], ref) === 'overdue');
check('firstHarvestStatus harvested', L.firstHarvestStatus(bWhite, [{ batchId: 'b1' }], ref) === 'harvested');
check('firstHarvestStatus closed finished', L.firstHarvestStatus({ ...bWhite, status: 'finished' }, [], ref) === 'closed');
check('firstHarvestStatus closed contaminated', L.firstHarvestStatus({ ...bWhite, status: 'contaminated' }, [], ref) === 'closed');
check('firstHarvestStatus bad batch null', L.firstHarvestStatus({ ...bWhite, species: 'nope' }, [], ref) === null);

// ---- validateBatch ----
var goodB = { name: 'Shed A 1', species: 'white_oyster', substrate: 'sawdust', bags: 100, spawnDate: '2026-11-10', status: 'colonizing', notes: '' };
check('validateBatch good', L.validateBatch(goodB, ref).length === 0);
check('validateBatch empty name', L.validateBatch({ ...goodB, name: '  ' }).includes('name_required'));
check('validateBatch long name', L.validateBatch({ ...goodB, name: 'x'.repeat(81) }).includes('name_too_long'));
check('validateBatch bad species', L.validateBatch({ ...goodB, species: 'portobello' }).includes('bad_species'));
check('validateBatch bad substrate', L.validateBatch({ ...goodB, substrate: 'cardboard' }).includes('bad_substrate'));
check('validateBatch bags 0', L.validateBatch({ ...goodB, bags: 0 }).includes('bad_bags'));
check('validateBatch bags 10001', L.validateBatch({ ...goodB, bags: 10001 }).includes('bad_bags'));
check('validateBatch bags fractional', L.validateBatch({ ...goodB, bags: 10.5 }).includes('bad_bags'));
check('validateBatch bags 10000 ok', L.validateBatch({ ...goodB, bags: 10000 }, ref).length === 0);
check('validateBatch future spawn', L.validateBatch({ ...goodB, spawnDate: '2999-01-01' }, ref).includes('future_date'));
check('validateBatch bad date', L.validateBatch({ ...goodB, spawnDate: '2026-02-30' }).includes('bad_date'));
check('validateBatch bad status', L.validateBatch({ ...goodB, status: 'growing' }).includes('bad_status'));
check('validateBatch long notes', L.validateBatch({ ...goodB, notes: 'x'.repeat(201) }).includes('notes_too_long'));
check('validateBatch notes 200 ok', L.validateBatch({ ...goodB, notes: 'x'.repeat(200) }, ref).length === 0);
check('cleanBatch trims + keeps id', (function () {
  var c = L.cleanBatch({ ...goodB, name: '  Shed A 1 ', id: 'abc' });
  return c.name === 'Shed A 1' && c.id === 'abc' && c.bags === 100;
})());
check('cleanBatch coerces bags string', L.cleanBatch({ ...goodB, bags: '50' }).bags === 50);

// ---- validateHarvest / flush / income ----
var goodH = { batchId: 'b1', date: '2026-11-30', flush: 1, kg: 12.5, sold: 10, pricePerKg: 350 };
check('validateHarvest good', L.validateHarvest(goodH, [bWhite], ref).length === 0);
check('validateHarvest unknown batch', L.validateHarvest({ ...goodH, batchId: 'ghost' }, [bWhite], ref).includes('bad_batch'));
check('validateHarvest future date', L.validateHarvest({ ...goodH, date: '2027-01-01' }, [bWhite], ref).includes('future_date'));
check('validateHarvest before spawn', L.validateHarvest({ ...goodH, date: '2026-11-09' }, [bWhite], ref).includes('date_before_spawn'));
check('validateHarvest spawn day ok', L.validateHarvest({ ...goodH, date: '2026-11-10' }, [bWhite], ref).length === 0);
check('validateHarvest flush 0', L.validateHarvest({ ...goodH, flush: 0 }, [bWhite], ref).includes('bad_flush'));
check('validateHarvest flush 13', L.validateHarvest({ ...goodH, flush: 13 }, [bWhite], ref).includes('bad_flush'));
check('validateHarvest flush 12 ok', L.validateHarvest({ ...goodH, flush: 12 }, [bWhite], ref).length === 0);
check('validateHarvest negative kg', L.validateHarvest({ ...goodH, kg: -1 }, [bWhite], ref).includes('bad_kg'));
check('validateHarvest kg 0', L.validateHarvest({ ...goodH, kg: 0 }, [bWhite], ref).includes('bad_kg'));
check('validateHarvest kg 1001', L.validateHarvest({ ...goodH, kg: 1001 }, [bWhite], ref).includes('bad_kg'));
check('validateHarvest sold > harvested', L.validateHarvest({ ...goodH, sold: 13 }, [bWhite], ref).includes('bad_sold'));
check('validateHarvest sold negative', L.validateHarvest({ ...goodH, sold: -0.5 }, [bWhite], ref).includes('bad_sold'));
check('validateHarvest sold 0 ok', L.validateHarvest({ ...goodH, sold: 0 }, [bWhite], ref).length === 0);
check('validateHarvest price 10001', L.validateHarvest({ ...goodH, pricePerKg: 10001 }, [bWhite], ref).includes('bad_price'));
check('validateHarvest price negative', L.validateHarvest({ ...goodH, pricePerKg: -5 }, [bWhite], ref).includes('bad_price'));
check('validateHarvest price 0 ok', L.validateHarvest({ ...goodH, pricePerKg: 0 }, [bWhite], ref).length === 0);
check('harvestIncome 10kg x 350 = 3500', L.harvestIncome(goodH) === 3500);
check('harvestIncome unsold 0', L.harvestIncome({ sold: 0, pricePerKg: 350 }) === 0);
check('nextFlushNumber empty 1', L.nextFlushNumber('b1', []) === 1);
check('nextFlushNumber after flush 1,2 -> 3', L.nextFlushNumber('b1', [
  { batchId: 'b1', flush: 1 }, { batchId: 'b1', flush: 2 }, { batchId: 'b2', flush: 9 },
]) === 3);
check('nextFlushNumber ignores other batch', L.nextFlushNumber('b2', [{ batchId: 'b1', flush: 5 }]) === 1);
check('batchHarvestTotals', (function () {
  var t = L.batchHarvestTotals('b1', [
    { batchId: 'b1', kg: 12.5, sold: 10, pricePerKg: 350 },
    { batchId: 'b1', kg: 8, sold: 8, pricePerKg: 300 },
    { batchId: 'b2', kg: 99, sold: 99, pricePerKg: 99 },
  ]);
  return t.kg === 20.5 && t.income === 5900 && t.flushes === 2;
})());

// ---- validateLedgerEntry ----
var goodL = { type: 'cost', category: 'substrate', amount: 2000, date: '2026-11-10', note: '' };
check('validateLedger good', L.validateLedgerEntry(goodL, ref).length === 0);
check('validateLedger bad type', L.validateLedgerEntry({ ...goodL, type: 'spend' }).includes('bad_type'));
check('validateLedger bad category', L.validateLedgerEntry({ ...goodL, category: 'rent' }).includes('bad_category'));
check('validateLedger amount 0', L.validateLedgerEntry({ ...goodL, amount: 0 }).includes('bad_amount'));
check('validateLedger amount negative', L.validateLedgerEntry({ ...goodL, amount: -100 }).includes('bad_amount'));
check('validateLedger amount too big', L.validateLedgerEntry({ ...goodL, amount: 10000001 }).includes('bad_amount'));
check('validateLedger amount max ok', L.validateLedgerEntry({ ...goodL, amount: 10000000 }, ref).length === 0);
check('validateLedger future date', L.validateLedgerEntry({ ...goodL, date: '2999-01-01' }, ref).includes('future_date'));
check('validateLedger long note', L.validateLedgerEntry({ ...goodL, note: 'x'.repeat(201) }).includes('notes_too_long'));
check('cleanLedgerEntry keeps id', L.cleanLedgerEntry({ ...goodL, id: 'z9' }).id === 'z9');

// ---- computeTotals (hand-verified flow) ----
// White Oyster batch, spawn 2026-11-10, 100 bags; harvest 12.5 kg flush 1,
// sold 10 kg @ 350 = 3500 income; cost 2000 substrate -> profit 1500.
var st = {
  batches: [L.cleanBatch({ ...goodB, id: 'b1' }), L.cleanBatch({ ...goodB, id: 'b2', name: 'Bad batch', species: 'milky', status: 'contaminated' })],
  harvests: [L.cleanHarvest({ ...goodH, id: 'h1' })],
  ledger: [L.cleanLedgerEntry({ ...goodL, id: 'l1' })],
};
var tot = L.computeTotals(st);
check('totals totalKg 12.5', tot.totalKg === 12.5);
check('totals harvest income 3500', tot.harvestIncomeTotal === 3500);
check('totals income 3500', tot.totalIncome === 3500);
check('totals costs 2000', tot.totalCosts === 2000);
check('totals profit 1500', tot.profit === 1500);
check('totals active batches 1', tot.activeBatches === 1);
check('totals contamination 1 of 2 = 50%', tot.contaminationRate === 50);
check('totals other income adds once', (function () {
  var t2 = L.computeTotals({
    batches: [], harvests: [L.cleanHarvest(goodH)],
    ledger: [L.cleanLedgerEntry({ type: 'income', category: 'sales', amount: 500, date: '2026-11-30', note: '' })],
  });
  return t2.totalIncome === 4000 && t2.harvestIncomeTotal === 3500 && t2.otherIncome === 500;
})());
check('totals empty state', (function () {
  var t3 = L.computeTotals({ batches: [], harvests: [], ledger: [] });
  return t3.totalKg === 0 && t3.profit === 0 && t3.contaminationRate === 0 && t3.activeBatches === 0;
})());

// ---- fit checker ----
var fit = L.fitCheck(25, 85);
check('fitCheck 25C 85% ok', fit.ok === true);
check('fitCheck 25C fits white+grey', fit.fits.includes('white_oyster') && fit.fits.includes('grey_oyster'));
check('fitCheck 25C not milky/shiitake/paddy', !fit.fits.includes('milky') && !fit.fits.includes('shiitake') && !fit.fits.includes('paddy_straw'));
check('fitCheck 32C 85% fits milky+paddy', (function () {
  var f = L.fitCheck(32, 85);
  return f.fits.includes('milky') && f.fits.includes('paddy_straw') && !f.fits.includes('white_oyster');
})());
check('fitCheck low humidity none', L.fitCheck(25, 60).fits.length === 0);
check('fitCheck temp edge inclusive', L.fitCheck(22, 80).fits.includes('white_oyster'));
check('fitCheck temp just below range', !L.fitCheck(21.9, 85).fits.includes('white_oyster'));
check('fitCheck bad temp', L.fitCheck(99, 85).ok === false && L.fitCheck(99, 85).error === 'bad_temp');
check('fitCheck bad humidity', L.fitCheck(25, 101).ok === false && L.fitCheck(25, 101).error === 'bad_humidity');
check('fitCheck all species reported', fit.results.length === 5);
check('fitCheck tempOk/humOk flags', (function () {
  var f = L.fitCheck(25, 60);
  var w = f.results.find(function (r) { return r.key === 'white_oyster'; });
  return w.tempOk === true && w.humOk === false && w.fits === false;
})());

// ---- export / import ----
var exp = L.buildExportData(st);
check('export app tag', exp.app === 'mushroom-bd' && exp.version === 1);
check('export round-trip', (function () {
  var res = L.parseImportData(JSON.stringify(exp));
  return res.ok && res.data.batches.length === 2 && res.data.harvests.length === 1 &&
    res.data.ledger.length === 1;
})());
check('import rejects bad json', L.parseImportData('{oops').ok === false);
check('import rejects wrong app', L.parseImportData(JSON.stringify({ ...exp, app: 'other' })).ok === false);
check('import rejects wrong version', L.parseImportData(JSON.stringify({ ...exp, version: 99 })).ok === false);
check('import rejects bad batch', L.parseImportData(JSON.stringify({ ...exp, batches: [{ name: '' }] })).ok === false);
check('import rejects bad harvest', L.parseImportData(JSON.stringify({ ...exp, harvests: [{ ...goodH, kg: -1 }] })).ok === false);
check('import rejects dangling batch id', L.parseImportData(JSON.stringify({
  ...exp, harvests: [{ ...goodH, batchId: 'ghost' }],
})).ok === false);
check('import rejects bad ledger', L.parseImportData(JSON.stringify({ ...exp, ledger: [{ ...goodL, amount: 0 }] })).ok === false);
check('import rejects bad shape', L.parseImportData(JSON.stringify({ app: 'mushroom-bd', version: 1 })).ok === false);

// ---- formatting ----
check('toBnDigits', L.toBnDigits('2026') === '২০২৬');
check('fmtNum bn', L.fmtNum(5, 'bn') === '৫');
check('fmtNum en', L.fmtNum(5, 'en') === '5');
check('fmtInt grouped en', L.fmtInt(3500, 'en') === '3,500');
check('fmtInt grouped bn', L.fmtInt(3500, 'bn') === '৩,৫০০');
check('fmtKg trims zeros', L.fmtKg(12.5, 'en') === '12.5');
check('fmtKg integer', L.fmtKg(10, 'en') === '10');
check('fmtKg bn digits', L.fmtKg(12.5, 'bn') === '১২.৫');
check('fmtTaka en', L.fmtTaka(3500, 'en') === '৳3,500');
check('fmtTaka bn', L.fmtTaka(3500, 'bn') === '৳৩,৫০০');
check('fmtTaka zero', L.fmtTaka(0, 'en') === '৳0');

// ---- species data ----
check('species count 5', L.SPECIES_KEYS.length === 5);
check('species all have flush ranges', L.SPECIES_KEYS.every(function (k) {
  var s = L.SPECIES[k];
  return s.flushMin < s.flushMax && s.tempMin < s.tempMax && s.humMin === 80 && s.humMax === 90;
}));
check('paddy straw yield flagged estimate', L.SPECIES.paddy_straw.yieldEstimate === true);
check('other yields not estimate', L.SPECIES_KEYS.filter(function (k) { return k !== 'paddy_straw'; })
  .every(function (k) { return L.SPECIES[k].yieldEstimate === false; }));
check('guide order covers all species', D.GUIDE_ORDER.length === 5 &&
  D.GUIDE_ORDER.every(function (k) { return L.SPECIES_KEYS.includes(k); }));
check('substrates list 7', L.SUBSTRATES.length === 7);
check('statuses list 6', L.STATUSES.length === 6);
check('ledger categories 7', L.LEDGER_CATEGORIES.length === 7);

// ---- i18n ----
check('i18n all keys have en+bn', Object.values(I.STRINGS).every(function (v) {
  return v && typeof v.en === 'string' && typeof v.bn === 'string' && v.en.length > 0 && v.bn.length > 0;
}));
check('i18n t() en', I.t('save', 'en') === 'Save');
check('i18n t() bn', I.t('save', 'bn') === 'সংরক্ষণ করুন');
check('i18n t() unknown key returns key', I.t('nope_nothing', 'en') === 'nope_nothing');
check('i18n species keys exist', L.SPECIES_KEYS.every(function (k) { return !!I.STRINGS['sp_' + k]; }));
check('i18n substrate keys exist', L.SUBSTRATES.every(function (k) { return !!I.STRINGS['sub_' + k]; }));
check('i18n status keys exist', L.STATUSES.every(function (k) { return !!I.STRINGS['st_' + k]; }));
check('i18n category keys exist', L.LEDGER_CATEGORIES.every(function (k) { return !!I.STRINGS['cat_' + k]; }));
check('i18n season keys exist', D.SEASON_KEYS.every(function (k) { return !!I.STRINGS['season_' + k]; }));
check('i18n err keys exist for all logic errors', ['name_required', 'name_too_long', 'bad_species', 'bad_substrate', 'bad_bags', 'bad_date', 'future_date', 'bad_status', 'notes_too_long', 'bad_batch', 'bad_flush', 'bad_kg', 'bad_sold', 'bad_price', 'date_before_spawn', 'bad_type', 'bad_category', 'bad_amount', 'bad_temp', 'bad_humidity'].every(function (c) { return !!I.STRINGS['err_' + c]; }));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
