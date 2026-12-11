'use strict';
  /* ---------- summary / forecast ---------- */
  function renderForecast() {
    var cur = state.settings.currency;
    var b = { 30: 0, 60: 0, 90: 0 };
    var groups = {};
    var otherCount = 0;

    state.cheques.forEach(function (c) {
      if (c.status !== 'pending' || c.direction === 'in') return;
      var code = c.currency || cur;
      var amount = Number(c.amount) || 0;
      if (!groups[code]) groups[code] = 0;
      groups[code] += amount;
      if (code !== cur) { otherCount += 1; return; }
      var days = daysUntil(c.dueDate);
      if (days === null) return;
      if (days <= 30) b[30] += amount;
      if (days <= 60) b[60] += amount;
      if (days <= 90) b[90] += amount;
    });

    $('fc30').textContent = fmtMoney(b[30], cur);
    $('fc60').textContent = fmtMoney(b[60], cur);
    $('fc90').textContent = fmtMoney(b[90], cur);

    var codes = Object.keys(groups).sort();
    var box = $('currencyBreakdown');
    if (codes.length <= 1) {
      box.innerHTML = '';
      box.hidden = true;
      return;
    }
    box.hidden = false;
    box.innerHTML = codes.map(function (code) {
      return '<button type="button" class="breakdown-chip' + (code === cur ? ' active' : '') +
        '" data-currency="' + esc(code) + '">' + esc(code) + ' · ' +
        esc(fmtMoney(groups[code], code)) + '</button>';
    }).join('');
  }

  function updateEyebrow() {
    var eb = $('eyebrow');
    if (!eb) return;
    var bn = String((state.settings && state.settings.businessName) || '').trim();
    eb.textContent = bn ? (bn + ' | ' + t('appName')) : t('appName');
  }

  function renderSummary() {
    var cur = state.settings.currency;
    var rates = state.settings.rates || {};
    var outstanding = 0;
    var pendingCount = 0;
    var dueSoon = 0;
    var overdue = 0;
    var cleared = 0;
    var receivable = 0;
    var receivableCount = 0;
    var others = 0;
    var consolidated = 0;
    var hasOther = false;

    // One pass over the cheques fills the headline, the sub-line and the
    // combined total instead of three separate loops per render.
    state.cheques.forEach(function (c) {
      var code = c.currency || cur;
      var amount = Number(c.amount) || 0;
      if (code !== cur) others += 1;
      if (c.direction === 'in') {
        if (code === cur && c.status === 'pending') {
          receivable += amount;
          receivableCount += 1;
        }
        return;
      }
      if (c.status === 'pending') {
        var rate = code === cur ? 1 : rates[code];
        if (code !== cur) hasOther = true;
        if (rate) consolidated += amount * Number(rate);
        if (code !== cur) return;
        outstanding += amount;
        pendingCount += 1;
        if (isOverdue(c)) overdue += 1;
        else {
          var d = daysUntil(c.dueDate);
          if (d !== null && d >= 0 && d <= 7) dueSoon += 1;
        }
      } else if (code === cur && c.status === 'cleared') {
        cleared += 1;
      }
    });

    $('outstanding').textContent = fmtMoney(outstanding, cur);

    var receivableEl = $('receivableLine');
    if (receivableCount > 0) {
      receivableEl.hidden = false;
      receivableEl.textContent = receivableCount === 1
        ? t('receivableOne', { amount: fmtMoney(receivable, cur) })
        : t('receivableLine', { amount: fmtMoney(receivable, cur), n: receivableCount });
    } else {
      receivableEl.hidden = true;
    }

    var sub = [];
    sub.push(pendingCount === 0 ? t('outstandingNone') : (pendingCount === 1 ? t('pendingOne') : t('pendingMany', { n: pendingCount })));
    if (overdue > 0) sub.push(t('overdueCount', { n: overdue }));
    if (others > 0) sub.push(t('otherCurrencies', { n: others }));
    $('outstandingSub').textContent = sub.join(' · ');

    $('statDueSoon').textContent = String(dueSoon);
    $('statOverdue').textContent = String(overdue);
    $('statCleared').textContent = String(cleared);

    var consLine = $('consolidatedLine');
    if (consLine) {
      if (hasOther) {
        consLine.hidden = false;
        consLine.textContent = t('consolidatedTotal', { amount: fmtMoney(consolidated, cur) });
      } else {
        consLine.hidden = true;
      }
    }
  }

  /* ---------- filters / list ---------- */
  // Filter state is resolved once per pass instead of once per cheque, so
  // typing in search stays cheap even with a long list.
  function buildMatcher() {
    var direction = state.direction;
    var filter = state.filter;
    var f = currentFilters();
    var bank = f.bank ? String(f.bank).toLowerCase() : '';
    var from = f.from || '';
    var to = f.to || '';
    var min = f.min ? parseFloat(f.min) : NaN;
    var max = f.max ? parseFloat(f.max) : NaN;
    var query = state.query.trim().toLowerCase();
    return function (c) {
      if (!dashMatches(c)) return false;
      if (direction !== 'all' && (c.direction || 'out') !== direction) return false;
      if (filter !== 'all') {
        if (filter === 'overdue') {
          if (!isOverdue(c)) return false;
        } else if (c.status !== filter) {
          return false;
        }
      }
      var date = c.dueDate || c.issueDate || '';
      if (bank && String(c.bank || '').toLowerCase() !== bank) return false;
      if (from && (!date || date < from)) return false;
      if (to && (!date || date > to)) return false;
      var amount = Number(c.amount) || 0;
      if (!isNaN(min) && amount < min) return false;
      if (!isNaN(max) && amount > max) return false;
      if (!query) return true;
      return [c.partner, c.bank, c.number, c.notes, String(c.amount), c.currency]
        .join(' ').toLowerCase().indexOf(query) !== -1;
    };
  }

  function statusNote(c) {
    if (!c.history || !c.history.length) return '';
    for (var i = c.history.length - 1; i >= 0; i--) {
      var h = c.history[i];
      if (h.status === 'cleared' || h.status === 'bounced' || h.status === 'cancelled') {
        var note = t(h.status) + ' ' + fmtDate(isoFromTs(h.at));
        if (h.note) note += ' · ' + h.note;
        return note;
      }
    }
    return '';
  }

  function sortedRows() {
    var sortKey = state.settings.sort || 'due-asc';
    if (['due-asc', 'due-desc', 'number-asc', 'number-desc', 'amount-asc', 'amount-desc'].indexOf(sortKey) === -1) {
      sortKey = 'due-asc';
    }
    var dir = sortKey.indexOf('-desc') !== -1 ? -1 : 1;
    var field = sortKey.replace(/-(asc|desc)$/, '');
    var match = buildMatcher();
    return state.cheques.filter(match).slice().sort(function (a, b) {
      var va, vb;
      if (field === 'due') {
        va = a.dueDate || a.issueDate || '';
        vb = b.dueDate || b.issueDate || '';
      } else if (field === 'number') {
        va = a.number || '';
        vb = b.number || '';
      } else if (field === 'amount') {
        va = Number(a.amount) || 0;
        vb = Number(b.amount) || 0;
      } else {
        va = a.createdAt || 0;
        vb = b.createdAt || 0;
      }
      if (va < vb) return -1 * dir;
      if (va > vb) return 1 * dir;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  function photoSrc(photo) {
    if (!photo) return '';
    return photo.indexOf('data:') === 0 ? photo : 'https://cheque.local/photo/' + encodeURIComponent(photo);
  }

  // Search fires on every keystroke; one frame-coalesced list render keeps
  // typing smooth instead of rebuilding the list several times per frame.
  var listFrame = 0;
  function scheduleListRender() {
    if (listFrame) return;
    listFrame = requestAnimationFrame(function () {
      listFrame = 0;
      renderList();
    });
  }

  function renderList() {
    var list = $('list');
    var rows = sortedRows();

    $('listMeta').textContent = state.cheques.length === 0
      ? ''
      : t('listMeta', { shown: rows.length, total: state.cheques.length });

    if (rows.length === 0) {
      list.innerHTML =
        '<div class="empty">' +
        '<div class="empty-icon">' +
        '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">' +
        '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M7 14h5"/></svg>' +
        '</div>' +
        (state.cheques.length === 0
          ? '<h3>' + esc(t('noChequesTitle')) + '</h3><p>' + esc(t('noChequesBody')) + '</p>'
          : '<h3>' + esc(t('noMatchesTitle')) + '</h3><p>' + esc(t('noMatchesBody')) + '</p>') +
        '</div>';
      return;
    }

    list.innerHTML = rows.map(function (c) {
      var status = effectiveStatus(c);
      var remaining = daysUntil(c.dueDate);
      var dueLabel = fmtDate(c.dueDate || c.issueDate);
      var dueNote = '';
      if (c.status === 'pending' && remaining !== null) {
        if (remaining < 0) dueNote = ' · ' + t('daysLate', { n: Math.abs(remaining) });
        else if (remaining === 0) dueNote = ' · ' + t('today');
        else if (remaining === 1) dueNote = ' · ' + t('tomorrow');
        else dueNote = ' · ' + t('inDays', { n: remaining });
      }
      var bankLine = [c.bank, c.number ? '#' + c.number : '']
        .filter(function (part) { return part && String(part).trim() !== ''; })
        .join(' · ') || t('noBank');
      var note = statusNote(c);

      return '<article class="card s-' + status + '" data-id="' + esc(c.id) + '">' +
        '<div class="card-top">' +
          '<span class="partner">' + esc(c.partner || 'Untitled') + '</span>' +
          '<span class="amount">' + esc(fmtMoney(c.amount, c.currency)) + '</span>' +
        '</div>' +
        '<div class="card-mid">' +
          '<span class="bankline">' +
            (c.direction === 'in' ? '<span class="dir-tag">' + esc(t('tagIn')) + '</span>' : '') +
            esc(bankLine) + '</span>' +
          (c.photo ? '<img class="card-photo" src="' + esc(photoSrc(c.photo)) + '" alt="">' : '') +
        '</div>' +
        '<div class="card-foot">' +
          '<span class="due' + (status === 'overdue' ? ' overdue-text' : '') + '">' +
            esc(t('due')) + ' <strong>' + esc(dueLabel) + '</strong>' + esc(dueNote) + '</span>' +
          '<button type="button" class="pill status-toggle ' + status + '" data-status-toggle="' + esc(c.id) + '" aria-expanded="' + (state.statusMenuId === c.id ? 'true' : 'false') + '">' + esc(statusLabel(status)) + '</button>' +
        '</div>' +
        (state.statusMenuId === c.id
          ? '<div class="status-menu">' + STATUSES.map(function (s) {
              return '<button type="button" class="status-option' + (c.status === s ? ' active' : '') + '" data-set-status="' + esc(s) + '" data-id="' + esc(c.id) + '">' + esc(statusLabel(s)) + '</button>';
            }).join('') + '</div>'
          : '') +
        (note ? '<p class="card-note">' + esc(note) + '</p>' : '') +
      '</article>';
    }).join('');
  }

  function renderCalendar() {
    var grid = $('calGrid');
    if (!grid) return;
    var month = state.calDate || todayISO().slice(0, 7);
    var parts = month.split('-');
    var year = Number(parts[0]);
    var mon = Number(parts[1]) - 1;
    var first = new Date(year, mon, 1);
    var lastDay = new Date(year, mon + 1, 0).getDate();
    var startWeekday = first.getDay();
    var title = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    if ($('calTitle')) $('calTitle').textContent = title;

    var byDay = {};
    state.cheques.forEach(function (c) {
      if (!c.dueDate || c.dueDate.slice(0, 7) !== month) return;
      var day = Number(c.dueDate.slice(8, 10));
      if (!byDay[day]) byDay[day] = [];
      byDay[day].push(c);
    });

    var html = '<div class="cal-weekdays">' +
      ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(function (d) { return '<span>' + d + '</span>'; }).join('') +
      '</div><div class="cal-days">';
    for (var i = 0; i < startWeekday; i++) html += '<div class="cal-cell empty"></div>';
    for (var d = 1; d <= lastDay; d++) {
      var items = byDay[d] || [];
      var total = 0;
      items.forEach(function (c) { if (c.status === 'pending') total += Number(c.amount) || 0; });
      html += '<button type="button" class="cal-cell' + (items.length ? ' has' : '') + '" data-cal-day="' + d + '">' +
        '<span class="cal-num">' + d + '</span>' +
        (items.length ? '<span class="cal-dot"></span><span class="cal-amt">' + esc(fmtMoney(total, state.settings.currency)) + '</span>' : '') +
        '</button>';
    }
    html += '</div>';
    grid.innerHTML = html;
  }

  function showCalendarDay(day) {
    var detail = $('calDetail');
    if (!detail) return;
    var month = state.calDate;
    var iso = month + '-' + pad2(day);
    var items = state.cheques.filter(function (c) { return c.dueDate === iso; });
    if (!items.length) { detail.innerHTML = '<p class="hint">' + esc(t('noChequesDay')) + '</p>'; return; }
    detail.innerHTML = items.map(function (c) {
      return '<div class="card s-' + effectiveStatus(c) + '" data-id="' + esc(c.id) + '">' +
        '<div class="card-top"><span class="partner">' + esc(c.partner) + '</span><span class="amount">' + esc(fmtMoney(c.amount, c.currency)) + '</span></div>' +
        '<div class="card-foot"><span class="due">' + esc(statusLabel(effectiveStatus(c))) + '</span></div></div>';
    }).join('');
  }

  function renderActiveFilters() {
    var box = $('activeFilters');
    var f = currentFilters();
    var chips = [];
    if (state.dash) chips.push({ key: 'dash', text: dashLabel() });
    if (f.bank) chips.push({ key: 'bank', text: t('bank') + ': ' + f.bank });
    if (f.from) chips.push({ key: 'from', text: t('fromDate') + ': ' + fmtDate(f.from) });
    if (f.to) chips.push({ key: 'to', text: t('toDate') + ': ' + fmtDate(f.to) });
    if (f.min) chips.push({ key: 'min', text: '≥ ' + f.min });
    if (f.max) chips.push({ key: 'max', text: '≤ ' + f.max });
    var badge = $('filterBadge');
    badge.hidden = chips.length === 0;
    badge.textContent = chips.length ? String(chips.length) : '';
    if (!chips.length) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    box.hidden = false;
    box.innerHTML = chips.map(function (chip) {
      return '<button type="button" class="filter-chip" data-clear-filter="' + chip.key + '">' +
        esc(chip.text) + ' ✕</button>';
    }).join('');
  }

  // Partner and bank suggestions only change when a cheque does, so the lists are
  // left alone while the user types in search.
  var datalistKey = '';
  function refreshDatalists() {
    var partners = {};
    var banks = {};
    state.cheques.forEach(function (c) {
      if (c.partner) partners[c.partner.trim()] = true;
      if (c.bank) banks[c.bank.trim()] = true;
    });
    var partnerList = Object.keys(partners).sort();
    var bankList = Object.keys(banks).sort();
    var key = partnerList.join('\n') + '\u0001' + bankList.join('\n');
    if (key === datalistKey) return;
    datalistKey = key;
    $('partnerList').innerHTML = partnerList.map(function (v) {
      return '<option value="' + esc(v) + '"></option>';
    }).join('');
    $('bankList').innerHTML = bankList.map(function (v) {
      return '<option value="' + esc(v) + '"></option>';
    }).join('');
    fillBankFilter();
  }

  function fillBankFilter() {
    var banks = {};
    state.cheques.forEach(function (c) { if (c.bank) banks[c.bank.trim()] = true; });
    var current = ($('fltBank') && $('fltBank').value) || (currentFilters()).bank || '';
    var options = ['<option value="">' + esc(t('anyBank')) + '</option>'];
    Object.keys(banks).sort().forEach(function (b) {
      options.push('<option value="' + esc(b) + '">' + esc(b) + '</option>');
    });
    $('fltBank').innerHTML = options.join('');
    $('fltBank').value = banks[current] ? current : '';
  }

  function render() {
    if (listFrame) { cancelAnimationFrame(listFrame); listFrame = 0; }
    var ss = $('sortSelect');
    if (ss) ss.value = state.settings.sort || 'due-asc';
    var chips = $('chips').querySelectorAll('.chip');
    for (var i = 0; i < chips.length; i++) {
      chips[i].classList.toggle('active', chips[i].getAttribute('data-filter') === state.filter);
    }
    renderForecast();
    renderSummary();
    renderDashBoxes();
    renderList();
    refreshDatalists();
    renderActiveFilters();
    updateEyebrow();
  }

