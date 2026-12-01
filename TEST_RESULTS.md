# Mushroom BD — test results

Run: 2026-12-01, factory run #504 (18:00 slot).

## Unit tests — 148/148 passed

Command: `node tests/test.js`

Coverage: date parsing and day arithmetic (including leap-year edges:
2024-02-28 + 1 = 2024-02-29, + 2 = 2024-03-01; non-leap 2025-02-28 + 1 =
2025-03-01), harvest-window math (White Oyster spawn 2026-11-10 →
2026-11-28…2026-12-02; shiitake 45–60 days; paddy straw 10–14 days),
stage progress, first-harvest status (upcoming / due / overdue /
harvested / closed), batch validation (name, species, substrate, bags
1–10,000, future spawn date, status, notes ≤200), harvest validation
(future date, date before spawn, flush 1–12, kg 0.01–1000, sold ≤
harvested, price 0–10,000), flush auto-numbering, harvest income,
per-batch totals, ledger validation (type, category, amount
0.01–10,000,000), profit/income totals incl. the no-double-count rule
(harvest income ৳3,500 + other income ৳500 = ৳4,000), fit checker
(temperature/humidity ranges, inclusive edges, bad inputs), strict
export/import round-trip (rejects bad JSON, wrong app, wrong version,
bad batch/harvest/ledger, dangling batch id, bad shape), Bengali digits
and Taka formatting, species data integrity (5 species, all humidity
80–90%, paddy straw yield flagged as estimate), i18n completeness
(every key has EN + BN; every logic error code has a message; species /
substrate / status / category / season keys all exist).

## Smoke tests — 69/69 passed at 1280px, 69/69 passed at 390px

Command: `node tests/smoke.mjs 1280` and `node tests/smoke.mjs 390`
(Raw CDP against the cached headless_shell; no npm deps.)

Flows verified in real headless Chrome:
- Load: title, heading, 6 tabs, empty dashboard (active 0, profit ৳0),
  0 console errors, 0 failed requests.
- Add batch (White Oyster, sawdust, 100 bags, spawn 2026-11-10) → card
  renders with window 2026-11-28 → 2026-12-02, DUE badge, 21 days
  since spawn.
- Validation: future spawn date blocked; bags 0 blocked; store stays
  at 1 batch.
- Dashboard: active 1, due 1, due list names the batch.
- Harvest: flush auto-suggests 1; 12.5 kg, sold 10 @ ৳350 → income
  preview ৳3,500; save → card shows ৳3,500; flush now suggests 2.
- Validation: sold > harvested blocked; harvest before spawn date
  blocked; store stays at 1 harvest.
- Ledger: cost ৳2,000 substrate → harvest income ৳3,500, total income
  ৳3,500, costs ৳2,000, profit ৳1,500.
- Dashboard after full flow: harvested 12.5 kg, income ৳3,500, profit
  ৳1,500, due 0 (harvested), recent harvest lists the batch.
- Guide: 5 species cards, White Oyster + *Pleurotus ostreatus* +
  typical-range note shown. Fit checker 25 °C / 85% → 2 species fit;
  25 °C / 60% → no species fits.
- BN toggle: subtitle switches to বাংলা, profit shows ৳১,৫০০,
  `mushroom-bd-lang` persists `bn`; back to EN.
- Data: counts line, export button present, bad import (wrong app)
  rejected with data intact, good import clears batches; seeded batch
  survives reload; wrong erase word keeps data; `DELETE` erases all.
- Layout: no horizontal overflow at either width; 0 console errors and
  0 failed requests across the whole run; screenshots saved.

Screenshots: `tests/smoke-1280.png`, `tests/smoke-390.png` (both visually
checked — clean layout, tabs wrap correctly at 390px; the Data tab
counts line renders "0 costs & income" correctly).

## Hand-verified flow (in-app, 2026-12-01)

White Oyster batch, spawn 2026-11-10, 100 bags → expected harvest window
**28 Nov–02 Dec 2026** (shown on the batch card with a DUE badge, 21 days
since spawn). Harvest 12.5 kg flush 1, sold 10 kg @ ৳350/kg → income
**৳3,500** (income preview and harvest card agree). Cost ৳2,000 substrate
→ dashboard and ledger both show profit **৳1,500**. All figures match
the unit-test totals exactly.

## Repairs

1. Smoke check used lowercase 'typical range' while the app renders
   'Typical range' — fixed the check (test bug, not app bug).
2. Visual check of the screenshots caught "0 costs &amp; income" in the
   Data tab counts line: `esc()` was applied before assigning to
   `textContent`, which does not parse entities. Removed the `esc()` call
   in `renderDataCounts()` (js/app.js); re-ran both smoke suites —
   69/69 at both widths — and re-checked the 390px screenshot: the line
   now reads "0 costs & income".
