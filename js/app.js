// Mushroom BD — browser app. Loads js/logic.js, js/data.js, js/i18n.js first.
(function () {
  'use strict';

  var KEY = 'mushroom-bd-v1';
  var LANG_KEY = 'mushroom-bd-lang';

  function defaultState() {
    return { batches: [], harvests: [], ledger: [] };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return defaultState();
      var obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object') return defaultState();
      var st = defaultState();
      if (Array.isArray(obj.batches)) {
        st.batches = obj.batches.filter(function (b) {
          return b && typeof b === 'object' && validateBatch(b).length === 0;
        }).map(cleanBatch);
      }
      if (Array.isArray(obj.harvests)) {
        st.harvests = obj.harvests.filter(function (h) {
          if (!h || typeof h !== 'object') return false;
          if (!st.batches.some(function (b) { return b.id === h.batchId; })) return false;
          return validateHarvest(h, st.batches).length === 0;
        }).map(cleanHarvest);
      }
      if (Array.isArray(obj.ledger)) {
        st.ledger = obj.ledger.filter(function (e) {
          return e && typeof e === 'object' && validateLedgerEntry(e).length === 0;
        }).map(cleanLedgerEntry);
      }
      return st;
    } catch (e) { return defaultState(); }
  }

  function saveState() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage full/blocked */ }
  }

  var state = loadState();
  var lang = localStorage.getItem(LANG_KEY) || 'en';
  if (lang !== 'en' && lang !== 'bn') lang = 'en';
  var editingBatchId = null;
  var editingHarvestId = null;
  var editingLedgerId = null;
  var currentTab = 'dashboard';

  function $(id) { return document.getElementById(id); }
  function tt(key) { return t(key, lang); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(n) { return fmtNum(n, lang); }
  function money(n) { return fmtTaka(n, lang); }
  function kg(n) { return fmtKg(n, lang); }
  function showMsg(el, text) {
    if (!el) return;
    el.textContent = text;
    el.classList.remove('hidden');
    setTimeout(function () { el.classList.add('hidden'); }, 5000);
  }
  function showErr(el, codes) {
    if (!el) return;
    el.textContent = codes.map(function (c) { return tt('err_' + c); }).join(' ');
    el.classList.remove('hidden');
  }
  function todayStr() {
    return new Date().toISOString().slice(0, 10);
  }
  function speciesLabel(k) { return tt('sp_' + k); }
  function subLabel(k) { return tt('sub_' + k); }
  function statusLabel(k) { return tt('st_' + k); }
  function catLabel(k) { return tt('cat_' + k); }
  function seasonLabel(k) { return tt('season_' + k); }

  // ---------- tabs ----------
  function setTab(tab) {
    currentTab = tab;
    var tabs = document.querySelectorAll('.tab-btn');
    tabs.forEach(function (b) { b.classList.toggle('active', b.dataset.tab === tab); });
    var panes = document.querySelectorAll('.tab-pane');
    panes.forEach(function (p) { p.classList.toggle('hidden', p.id !== 'pane-' + tab); });
    if (tab === 'dashboard') renderDashboard();
    if (tab === 'batches') renderBatches();
    if (tab === 'harvests') renderHarvests();
    if (tab === 'ledger') renderLedger();
    if (tab === 'guide') renderGuide();
    if (tab === 'data') renderDataCounts();
  }

  // ---------- dashboard ----------
  function renderDashboard() {
    var tot = computeTotals(state);
    $('dash-active').textContent = num(tot.activeBatches);
    $('dash-due').textContent = num(tot.dueCount + tot.overdueCount);
    $('dash-kg').textContent = kg(tot.totalKg);
    $('dash-income').textContent = money(tot.totalIncome);
    $('dash-costs').textContent = money(tot.totalCosts);
    $('dash-profit').textContent = money(tot.profit);
    $('dash-contam').textContent = num(tot.contaminationRate) + '%';

    var dueList = $('dash-due-list');
    var due = state.batches.filter(function (b) {
      var s = firstHarvestStatus(b, state.harvests, new Date());
      return s === 'due' || s === 'overdue';
    });
    if (!due.length) {
      dueList.innerHTML = '<p class="empty">' + esc(tt('due_empty')) + '</p>';
    } else {
      dueList.innerHTML = due.map(function (b) {
        var s = firstHarvestStatus(b, state.harvests, new Date());
        var w = harvestWindow(b.species, b.spawnDate);
        return '<div class="stat-row"><span>' + esc(b.name) + ' — ' + esc(speciesLabel(b.species)) +
          ' <span class="meta">(' + esc(w.start) + ' → ' + esc(w.end) + ')</span></span>' +
          '<span class="pill ' + (s === 'overdue' ? 'urgent' : '') + '">' + esc(tt(s === 'overdue' ? 'badge_overdue' : 'badge_due')) + '</span></div>';
      }).join('');
    }

    var recent = $('dash-recent');
    if (!state.harvests.length) {
      recent.innerHTML = '<p class="empty">' + esc(tt('no_harvests_yet')) + '</p>';
    } else {
      var sorted = state.harvests.slice().sort(function (a, b) { return b.date.localeCompare(a.date); }).slice(0, 5);
      recent.innerHTML = sorted.map(function (h) {
        var b = state.batches.find(function (x) { return x.id === h.batchId; });
        return '<div class="stat-row"><span>' + esc(h.date) + ' — ' + esc(b ? b.name : '?') +
          ' · ' + kg(h.kg) + ' kg</span><strong>' + esc(money(harvestIncome(h))) + '</strong></div>';
      }).join('');
    }
  }

  // ---------- batches ----------
  function renderBatches() {
    var list = $('batch-list');
    if (!state.batches.length) {
      list.innerHTML = '<p class="empty">' + esc(tt('no_batches')) + '</p>';
      return;
    }
    var sorted = state.batches.slice().sort(function (a, b) {
      return b.spawnDate.localeCompare(a.spawnDate) || a.name.localeCompare(b.name);
    });
    list.innerHTML = sorted.map(function (b) {
      var w = harvestWindow(b.species, b.spawnDate);
      var days = daysSinceSpawn(b.spawnDate, new Date());
      var prog = stageProgress(b.spawnDate, b.species, new Date());
      var fhs = firstHarvestStatus(b, state.harvests, new Date());
      var badgeKey = { due: 'badge_due', overdue: 'badge_overdue', upcoming: 'badge_upcoming', harvested: 'badge_harvested', closed: 'badge_closed' }[fhs];
      var tot = batchHarvestTotals(b.id, state.harvests);
      var kgPerBag = b.bags ? tot.kg / b.bags : 0;
      var notes = b.notes ? '<p class="notes">' + esc(b.notes) + '</p>' : '';
      return '<article class="card st-' + b.status + '">' +
        '<div class="card-head"><h3>' + esc(b.name) + '</h3>' +
        '<span class="pill">' + esc(statusLabel(b.status)) + '</span>' +
        (badgeKey ? '<span class="pill' + (fhs === 'overdue' ? ' urgent' : '') + '">' + esc(tt(badgeKey)) + '</span>' : '') + '</div>' +
        '<p class="meta">' + esc(speciesLabel(b.species)) + ' · ' + esc(subLabel(b.substrate)) +
        ' · ' + num(b.bags) + ' bags</p>' +
        '<p class="meta">' + esc(tt('spawn_date')) + ': ' + esc(b.spawnDate) +
        ' · ' + num(days) + ' ' + esc(tt('days_since_spawn')) + '</p>' +
        '<p class="meta">' + esc(tt('expected_window')) + ': ' + esc(w.start) + ' → ' + esc(w.end) + '</p>' +
        '<div class="bar-row"><span class="bar-label">' + esc(tt('stage_progress')) + '</span>' +
        '<div class="bar-track"><div class="bar-fill" style="width:' + prog + '%"></div></div>' +
        '<strong>' + num(prog) + '%</strong></div>' +
        '<p class="meta">' + kg(tot.kg) + ' kg · ' + num(tot.flushes) + ' ' + esc(tt('flushes')) +
        ' · ' + esc(money(tot.income)) + ' ' + esc(tt('income')) +
        ' · ' + kg(kgPerBag) + ' ' + esc(tt('kg_per_bag')) + '</p>' + notes +
        '<div class="card-actions"><button class="btn small" data-edit-batch="' + b.id + '">' + esc(tt('edit')) + '</button>' +
        '<button class="btn small danger" data-del-batch="' + b.id + '">' + esc(tt('delete')) + '</button></div>' +
        '</article>';
    }).join('');
  }

  function batchFormValues() {
    return {
      id: editingBatchId,
      name: $('b-name').value,
      species: $('b-species').value,
      substrate: $('b-substrate').value,
      bags: $('b-bags').value === '' ? '' : Number($('b-bags').value),
      spawnDate: $('b-spawn').value,
      status: $('b-status').value,
      notes: $('b-notes').value,
    };
  }

  function resetBatchForm() {
    editingBatchId = null;
    $('b-name').value = '';
    $('b-species').value = 'white_oyster';
    $('b-substrate').value = 'sawdust';
    $('b-bags').value = '';
    $('b-spawn').value = todayStr();
    $('b-status').value = 'colonizing';
    $('b-notes').value = '';
    $('batch-form-title').textContent = tt('add_batch');
    $('b-cancel').classList.add('hidden');
    $('b-error').classList.add('hidden');
  }

  function fillBatchForm(b) {
    editingBatchId = b.id;
    $('b-name').value = b.name;
    $('b-species').value = b.species;
    $('b-substrate').value = b.substrate;
    $('b-bags').value = b.bags;
    $('b-spawn').value = b.spawnDate;
    $('b-status').value = b.status;
    $('b-notes').value = b.notes || '';
    $('batch-form-title').textContent = tt('edit_batch');
    $('b-cancel').classList.remove('hidden');
    $('b-error').classList.add('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---------- harvests ----------
  function renderHarvestBatchOptions() {
    var sel = $('h-batch');
    var cur = sel.value;
    var opts = state.batches.slice().sort(function (a, b) { return a.name.localeCompare(b.name); })
      .map(function (b) {
        return '<option value="' + b.id + '">' + esc(b.name) + ' — ' + esc(speciesLabel(b.species)) + '</option>';
      }).join('');
    sel.innerHTML = opts;
    if (cur && state.batches.some(function (b) { return b.id === cur; })) sel.value = cur;
    $('h-no-batch').classList.toggle('hidden', state.batches.length > 0);
    suggestFlush();
  }

  function suggestFlush() {
    if (editingHarvestId) return;
    var bid = $('h-batch').value;
    if (!bid) return;
    $('h-flush').value = nextFlushNumber(bid, state.harvests);
  }

  function updateIncomePreview() {
    var sold = Number($('h-sold').value || 0);
    var price = Number($('h-price').value || 0);
    $('h-income-preview').textContent = money(sold * price);
  }

  function renderHarvests() {
    renderHarvestBatchOptions();
    var list = $('harvest-list');
    if (!state.harvests.length) {
      list.innerHTML = '<p class="empty">' + esc(tt('no_harvests')) + '</p>';
      return;
    }
    var sorted = state.harvests.slice().sort(function (a, b) {
      return b.date.localeCompare(a.date) || b.flush - a.flush;
    });
    list.innerHTML = sorted.map(function (h) {
      var b = state.batches.find(function (x) { return x.id === h.batchId; });
      return '<article class="card">' +
        '<div class="card-head"><h3>' + esc(b ? b.name : '?') + '</h3>' +
        '<span class="pill">' + esc(tt('flush')) + ' ' + num(h.flush) + '</span></div>' +
        '<p class="meta">' + esc(h.date) + ' · ' + kg(h.kg) + ' kg ' + esc(tt('sold_of')) +
        ' ' + kg(h.sold) + ' kg @ ' + esc(money(h.pricePerKg)) + ' ' + esc(tt('per_kg')) + '</p>' +
        '<p class="meta">' + esc(tt('income')) + ': <strong>' + esc(money(harvestIncome(h))) + '</strong></p>' +
        '<div class="card-actions"><button class="btn small" data-edit-harvest="' + h.id + '">' + esc(tt('edit')) + '</button>' +
        '<button class="btn small danger" data-del-harvest="' + h.id + '">' + esc(tt('delete')) + '</button></div>' +
        '</article>';
    }).join('');
  }

  function harvestFormValues() {
    return {
      id: editingHarvestId,
      batchId: $('h-batch').value,
      date: $('h-date').value,
      flush: $('h-flush').value === '' ? '' : Number($('h-flush').value),
      kg: $('h-kg').value === '' ? '' : Number($('h-kg').value),
      sold: $('h-sold').value === '' ? '' : Number($('h-sold').value),
      pricePerKg: $('h-price').value === '' ? '' : Number($('h-price').value),
    };
  }

  function resetHarvestForm() {
    editingHarvestId = null;
    $('h-date').value = todayStr();
    $('h-flush').value = '';
    $('h-kg').value = '';
    $('h-sold').value = '';
    $('h-price').value = '';
    $('harvest-form-title').textContent = tt('add_harvest');
    $('h-cancel').classList.add('hidden');
    $('h-error').classList.add('hidden');
    suggestFlush();
    updateIncomePreview();
  }

  function fillHarvestForm(h) {
    editingHarvestId = h.id;
    $('h-batch').value = h.batchId;
    $('h-date').value = h.date;
    $('h-flush').value = h.flush;
    $('h-kg').value = h.kg;
    $('h-sold').value = h.sold;
    $('h-price').value = h.pricePerKg;
    $('harvest-form-title').textContent = tt('edit_harvest');
    $('h-cancel').classList.remove('hidden');
    $('h-error').classList.add('hidden');
    updateIncomePreview();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---------- ledger ----------
  function renderLedger() {
    var tot = computeTotals(state);
    $('led-harvest-income').textContent = money(tot.harvestIncomeTotal);
    $('led-other-income').textContent = money(tot.otherIncome);
    $('led-income').textContent = money(tot.totalIncome);
    $('led-costs').textContent = money(tot.totalCosts);
    $('led-profit').textContent = money(tot.profit);
    var list = $('ledger-list');
    if (!state.ledger.length) {
      list.innerHTML = '<p class="empty">' + esc(tt('no_entries')) + '</p>';
      return;
    }
    var sorted = state.ledger.slice().sort(function (a, b) {
      return b.date.localeCompare(a.date);
    });
    list.innerHTML = sorted.map(function (e) {
      return '<article class="card ' + (e.type === 'cost' ? 'ledger-cost' : 'ledger-income') + '">' +
        '<div class="card-head"><h3>' + esc(catLabel(e.category)) + '</h3>' +
        '<span class="pill">' + esc(tt(e.type === 'cost' ? 'type_cost' : 'type_income')) + '</span>' +
        '<strong>' + esc(money(e.amount)) + '</strong></div>' +
        '<p class="meta">' + esc(e.date) + '</p>' +
        (e.note ? '<p class="notes">' + esc(e.note) + '</p>' : '') +
        '<div class="card-actions"><button class="btn small" data-edit-ledger="' + e.id + '">' + esc(tt('edit')) + '</button>' +
        '<button class="btn small danger" data-del-ledger="' + e.id + '">' + esc(tt('delete')) + '</button></div>' +
        '</article>';
    }).join('');
  }

  function ledgerFormValues() {
    return {
      id: editingLedgerId,
      type: $('l-type').value,
      category: $('l-category').value,
      amount: $('l-amount').value === '' ? '' : Number($('l-amount').value),
      date: $('l-date').value,
      note: $('l-note').value,
    };
  }

  function resetLedgerForm() {
    editingLedgerId = null;
    $('l-type').value = 'cost';
    $('l-category').value = 'substrate';
    $('l-amount').value = '';
    $('l-date').value = todayStr();
    $('l-note').value = '';
    $('ledger-form-title').textContent = tt('add_entry');
    $('l-cancel').classList.add('hidden');
    $('l-error').classList.add('hidden');
  }

  function fillLedgerForm(e) {
    editingLedgerId = e.id;
    $('l-type').value = e.type;
    $('l-category').value = e.category;
    $('l-amount').value = e.amount;
    $('l-date').value = e.date;
    $('l-note').value = e.note || '';
    $('ledger-form-title').textContent = tt('edit_entry');
    $('l-cancel').classList.remove('hidden');
    $('l-error').classList.add('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---------- guide ----------
  function renderGuide() {
    var box = $('species-cards');
    box.innerHTML = GUIDE_ORDER.map(function (key) {
      var sp = SPECIES[key];
      return '<article class="card">' +
        '<div class="card-head"><h3>' + esc(lang === 'bn' ? sp.bn : sp.en) + '</h3>' +
        '<span class="pill">' + esc(seasonLabel(sp.season)) + '</span></div>' +
        '<p class="meta"><em>' + esc(sp.sci) + '</em></p>' +
        '<p class="meta">' + esc(tt('temp_range')) + ': ' + num(sp.tempMin) + '–' + num(sp.tempMax) + ' °C</p>' +
        '<p class="meta">' + esc(tt('humidity_range')) + ': ' + num(sp.humMin) + '–' + num(sp.humMax) + '%</p>' +
        '<p class="meta">' + esc(tt('substrate_mix')) + ': ' + esc(sp.substrateNote) + '</p>' +
        '<p class="meta">' + esc(tt('first_flush')) + ': ' + num(sp.flushMin) + '–' + num(sp.flushMax) + ' ' + esc(tt('days')) + '</p>' +
        '<p class="meta">' + esc(tt('yield_per_1000')) + ': ' + num(sp.yieldMin) + '–' + num(sp.yieldMax) + ' kg</p>' +
        '<p class="meta">' + esc(tt('best_season')) + ': ' + esc(seasonLabel(sp.season)) + '</p>' +
        '<p class="notes">' + esc(tt(sp.yieldEstimate ? 'estimate_note' : 'typical_note')) + '</p>' +
        '</article>';
    }).join('');
  }

  function renderFitResults(res) {
    var box = $('fit-results');
    if (!res) { box.innerHTML = ''; return; }
    var fits = res.results.filter(function (r) { return r.fits; });
    var html = '<p><strong>' + num(fits.length) + ' ' + esc(tt('fit_some')) + '</strong></p>';
    html += res.results.map(function (r) {
      var sp = SPECIES[r.key];
      return '<div class="stat-row"><span>' + esc(lang === 'bn' ? sp.bn : sp.en) +
        ' — ' + esc(tt(r.tempOk ? 'fit_temp_ok' : 'fit_temp_no')) +
        ' · ' + esc(tt(r.humOk ? 'fit_hum_ok' : 'fit_hum_no')) + '</span>' +
        '<span class="pill' + (r.fits ? '' : ' urgent') + '">' + esc(tt(r.fits ? 'fit_yes' : 'fit_no')) + '</span></div>';
    }).join('');
    if (!fits.length) html += '<p class="empty">' + esc(tt('fit_none')) + '</p>';
    box.innerHTML = html;
  }

  // ---------- data ----------
  function renderDataCounts() {
    $('data-counts').textContent = num(state.batches.length) + ' ' +
      tt('tab_batches').toLowerCase() + ' · ' + num(state.harvests.length) + ' ' +
      tt('tab_harvests').toLowerCase() + ' · ' + num(state.ledger.length) + ' ' +
      tt('tab_ledger').toLowerCase();
  }

  // ---------- i18n apply ----------
  function applyLang() {
    document.documentElement.lang = lang === 'bn' ? 'bn' : 'en';
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = tt(el.dataset.i18n);
    });
    document.querySelectorAll('[data-i18n-ph]').forEach(function (el) {
      el.placeholder = tt(el.dataset.i18nPh);
    });
    $('lang-toggle').textContent = lang === 'bn' ? 'English' : 'বাংলা';
    resetBatchForm();
    resetHarvestForm();
    resetLedgerForm();
    renderDashboard();
    renderBatches();
    renderHarvests();
    renderLedger();
    renderGuide();
    renderFitResults(null);
    renderDataCounts();
  }

  // ---------- init ----------
  function init() {
    document.querySelectorAll('.tab-btn').forEach(function (b) {
      b.addEventListener('click', function () { setTab(b.dataset.tab); });
    });
    $('lang-toggle').addEventListener('click', function () {
      lang = lang === 'bn' ? 'en' : 'bn';
      try { localStorage.setItem(LANG_KEY, lang); } catch (e) { /* ignore */ }
      applyLang();
      setTab(currentTab);
    });

    // batch form
    $('batch-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var vals = batchFormValues();
      var errs = validateBatch(vals);
      if (errs.length) { showErr($('b-error'), errs); return; }
      var cleaned = cleanBatch(vals);
      if (editingBatchId) {
        var idx = state.batches.findIndex(function (b) { return b.id === editingBatchId; });
        if (idx !== -1) state.batches[idx] = cleaned;
      } else {
        state.batches.push(cleaned);
      }
      saveState();
      resetBatchForm();
      renderBatches();
      renderDashboard();
      renderHarvests();
      showMsg($('b-msg'), tt('saved'));
    });
    $('b-cancel').addEventListener('click', resetBatchForm);
    $('batch-list').addEventListener('click', function (e) {
      var eb = e.target.closest('[data-edit-batch]');
      var db = e.target.closest('[data-del-batch]');
      if (eb) {
        var b = state.batches.find(function (x) { return x.id === eb.dataset.editBatch; });
        if (b) fillBatchForm(b);
      } else if (db) {
        if (!window.confirm(tt('confirm_delete_batch'))) return;
        state.batches = state.batches.filter(function (x) { return x.id !== db.dataset.delBatch; });
        state.harvests = state.harvests.filter(function (h) { return h.batchId !== db.dataset.delBatch; });
        saveState();
        renderBatches();
        renderDashboard();
        renderHarvests();
        showMsg($('b-msg'), tt('deleted'));
      }
    });

    // harvest form
    $('h-batch').addEventListener('change', suggestFlush);
    $('h-sold').addEventListener('input', updateIncomePreview);
    $('h-price').addEventListener('input', updateIncomePreview);
    $('harvest-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var vals = harvestFormValues();
      var errs = validateHarvest(vals, state.batches);
      if (errs.length) { showErr($('h-error'), errs); return; }
      var cleaned = cleanHarvest(vals);
      if (editingHarvestId) {
        var idx = state.harvests.findIndex(function (h) { return h.id === editingHarvestId; });
        if (idx !== -1) state.harvests[idx] = cleaned;
      } else {
        state.harvests.push(cleaned);
      }
      saveState();
      resetHarvestForm();
      renderHarvests();
      renderDashboard();
      renderBatches();
      showMsg($('h-msg'), tt('saved'));
    });
    $('h-cancel').addEventListener('click', resetHarvestForm);
    $('harvest-list').addEventListener('click', function (e) {
      var eb = e.target.closest('[data-edit-harvest]');
      var db = e.target.closest('[data-del-harvest]');
      if (eb) {
        var h = state.harvests.find(function (x) { return x.id === eb.dataset.editHarvest; });
        if (h) fillHarvestForm(h);
      } else if (db) {
        if (!window.confirm(tt('confirm_delete_harvest'))) return;
        state.harvests = state.harvests.filter(function (x) { return x.id !== db.dataset.delHarvest; });
        saveState();
        renderHarvests();
        renderDashboard();
        renderBatches();
        showMsg($('h-msg'), tt('deleted'));
      }
    });

    // ledger form
    $('ledger-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var vals = ledgerFormValues();
      var errs = validateLedgerEntry(vals);
      if (errs.length) { showErr($('l-error'), errs); return; }
      var cleaned = cleanLedgerEntry(vals);
      if (editingLedgerId) {
        var idx = state.ledger.findIndex(function (x) { return x.id === editingLedgerId; });
        if (idx !== -1) state.ledger[idx] = cleaned;
      } else {
        state.ledger.push(cleaned);
      }
      saveState();
      resetLedgerForm();
      renderLedger();
      renderDashboard();
      showMsg($('l-msg'), tt('saved'));
    });
    $('l-cancel').addEventListener('click', resetLedgerForm);
    $('ledger-list').addEventListener('click', function (e) {
      var eb = e.target.closest('[data-edit-ledger]');
      var db = e.target.closest('[data-del-ledger]');
      if (eb) {
        var x = state.ledger.find(function (y) { return y.id === eb.dataset.editLedger; });
        if (x) fillLedgerForm(x);
      } else if (db) {
        if (!window.confirm(tt('confirm_delete_ledger'))) return;
        state.ledger = state.ledger.filter(function (y) { return y.id !== db.dataset.delLedger; });
        saveState();
        renderLedger();
        renderDashboard();
        showMsg($('l-msg'), tt('deleted'));
      }
    });

    // fit checker
    $('fit-btn').addEventListener('click', function () {
      var res = fitCheck($('fit-temp').value, $('fit-hum').value);
      if (!res.ok) {
        showErr($('fit-error'), [res.error]);
        renderFitResults(null);
        return;
      }
      $('fit-error').classList.add('hidden');
      renderFitResults(res);
    });

    // data tools
    $('export-btn').addEventListener('click', function () {
      var blob = new Blob([JSON.stringify(buildExportData(state), null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'mushroom-bd-backup.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    });
    $('import-file').addEventListener('change', function () {
      var f = $('import-file').files && $('import-file').files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        var res = parseImportData(String(reader.result || ''));
        if (!res.ok) { showMsg($('data-msg'), tt('import_failed')); }
        else {
          state.batches = res.data.batches;
          state.harvests = res.data.harvests;
          state.ledger = res.data.ledger;
          saveState();
          applyLang();
          setTab(currentTab);
          showMsg($('data-msg'), tt('import_done'));
        }
        $('import-file').value = '';
      };
      reader.readAsText(f);
    });
    $('erase-btn').addEventListener('click', function () {
      var ans = window.prompt(tt('erase_confirm'));
      if (ans === null) return;
      if (ans.trim() !== 'DELETE') { showMsg($('data-msg'), tt('erase_cancelled')); return; }
      state = defaultState();
      saveState();
      applyLang();
      setTab(currentTab);
      showMsg($('data-msg'), tt('erase_done'));
    });

    resetBatchForm();
    resetHarvestForm();
    resetLedgerForm();
    applyLang();
    setTab('dashboard');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else { init(); }
})();
