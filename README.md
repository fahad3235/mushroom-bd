# Mushroom BD — Mushroom Cultivation Tracker

An offline, bilingual (English/বাংলা) mushroom cultivation tracker for
Bangladesh. Track growing batches, log harvests by flush, keep a cost &
income ledger, and check which species fit your growing room — all stored
in the browser, with no account and no network.

## Problem

Small mushroom growers in Bangladesh usually track batches, harvests and
money on paper or in their head. Spawn dates, first-flush windows, flush
numbers, per-bag yields and profit get lost — and a contaminated batch is
only noticed when it is too late. Mushroom BD puts the whole farm on one
offline page, in Bangla or English, with the numbers computed for you.

## Features

1. **Dashboard** — active batches, batches due/overdue for first harvest,
   total harvested kg, total income, total costs, profit (৳) and
   contamination rate. All cards update live.
2. **Batch manager (CRUD)** — name, species (5), substrate (7 options),
   bag count 1–10,000, spawn/inoculation date (no future dates), status
   (Colonizing / Pinning / Fruiting / Resting / Finished / Contaminated),
   notes ≤200 chars. Auto-computes the expected first-harvest window from
   the species' first-flush range and days since spawn; shows stage
   progress and DUE / OVERDUE / Upcoming / Harvested badges.
3. **Harvest log** — per batch: date (no future, not before spawn date),
   flush number (auto-suggested 1, 2, 3… per batch, editable 1–12),
   kg harvested 0.01–1000, kg sold 0–harvested, price per kg ৳0–10,000.
   Income is auto-computed. Per-batch totals: kg, flushes, income,
   kg per bag. Entries can be deleted.
4. **Cost & income ledger** — entries with type (Cost/Income), category
   (Spawn, Substrate, Bags, Labour, Transport, Sales, Other), amount
   ৳0.01–10,000,000, date, note ≤200 chars. Totals + profit.
   **Income rule:** harvest sales feed the income total automatically;
   manual Income entries are for *other* income only (e.g. selling spawn
   or compost), so harvest income is never counted twice.
5. **Species guide** — 5 cards with typical ranges (temperature, humidity,
   substrate, first flush, yield / 1000 bags / month, best season), plus a
   **"Check my room"** fit checker: enter temperature + humidity and see
   which species' ranges fit, with a fit / no-fit verdict per species.
   All figures are labelled "typical ranges — confirm with your spawn
   supplier".
6. **Data tools** — JSON export (download), strict JSON import (validates
   shape, rejects bad files with an error), typed-DELETE erase-all.
   Ships with **no demo data** — the empty state asks you to add your
   first batch.

All forms validate strictly with inline error messages. EN/বাংলা toggle
is persisted, numbers show Bengali digits in Bangla mode, and the layout
works at 390px mobile width.

## Species data (typical ranges)

| Species | Temp (°C) | Humidity | First flush | Yield / 1000 bags / month | Best season |
|---|---|---|---|---|---|
| White Oyster (*Pleurotus ostreatus*) | 22–28 | 80–90% | 18–22 days | ~250–320 kg | Winter (Dec–Feb) |
| Grey Oyster (*Pleurotus florida*) | 20–26 | 80–90% | 20–25 days | ~280–350 kg | Winter |
| Milky Mushroom (*Calocybe indica*) | 28–35 | 80–90% | 30–35 days | ~350–450 kg | Summer |
| Shiitake (*Lentinula edodes*) | 16–22 | 80–90% | 45–60 days | ~120–180 kg | Cool season |
| Paddy Straw (*Volvariella volvacea*) | 30–35 | 80–90% | 10–14 days | ~200–300 kg (estimate) | Summer / monsoon |

## Data sources

- BD Market Insights — commercial mushroom cultivation benchmarks
  (temperature, humidity, substrate and yield ranges for oyster, milky,
  shiitake and paddy straw mushroom in Bangladesh).
- J. Sci. Res. 3(1), 161–167 (2011), National Mushroom Development
  Centre, Savar — oyster mushroom best in winter, 14–27 °C, 70–80% RH.

## Stack

- Static HTML + CSS + vanilla JavaScript. No frameworks, no build step,
  no network requests, no webfonts.
- Data in `localStorage` only (`mushroom-bd-v1`); language in
  `mushroom-bd-lang`.
- Pure logic in `js/logic.js` (Node-testable), reference data in
  `js/data.js`, strings in `js/i18n.js`, browser app in `js/app.js`.

## Prerequisites

- Any modern browser (Chrome, Firefox, Edge, Safari).
- Node.js (v18+) only for running the tests.

## Install

```sh
git clone https://github.com/fahad3235/mushroom-bd.git
cd mushroom-bd
# No dependencies to install. Open index.html in a browser.
```

## Dev commands

```sh
node tests/test.js        # unit tests (148 assertions)
node tests/smoke.mjs 1280 # headless-Chrome smoke test, desktop
node tests/smoke.mjs 390  # headless-Chrome smoke test, mobile width
```

## Environment

None. No API keys, no secrets, no backend.

## Testing

See [TEST_RESULTS.md](TEST_RESULTS.md). Unit tests cover harvest-window
date math (including leap-year edges), flush auto-numbering, profit/income
totals, validation rejects (future date, sold > harvested, negative kg,
bad import JSON), Bengali-digit formatting and species fit-checker logic.
Smoke tests drive the real app in headless Chrome at 1280px and 390px:
0 console errors, 0 failed requests, full add-batch → harvest → ledger →
guide → fit checker → language toggle → export flow.

Hand-verified flow: White Oyster batch, spawn 2026-11-10, 100 bags →
expected harvest window **28 Nov–02 Dec 2026**; harvest 12.5 kg flush 1,
sold 10 kg @ ৳350/kg = **৳3,500** income; cost ৳2,000 substrate →
profit **৳1,500**. All figures shown in-app match.

## Deployment

Static site — serve the repo root, or enable GitHub Pages (main branch,
root) for a live site. No build step.

## Limitations

- Single-device storage: data lives in one browser's `localStorage`.
  Export a JSON backup before clearing browser data or switching devices.
- Species figures are typical ranges for Bangladesh, not guarantees;
  yields depend on substrate quality, hygiene and room control. Confirm
  with your spawn supplier.
- No multi-user or cloud sync. No reminders or notifications.
- The app is a tracking tool, not a substitute for cultivation training.

## Status

Complete MVP, factory run #504 (18:00 slot, 2026-12-01). Unit tests
148/148, smoke tests 69/69 at 1280px and 69/69 at 390px.
