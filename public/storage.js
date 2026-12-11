'use strict';
  /* ---------- settings / data ---------- */
  function mergeSettings(raw) {
    var out = clone(DEFAULT_SETTINGS);
    if (!raw || typeof raw !== 'object') return out;
    ['currency', 'sort', 'lockHash', 'lockSalt', 'businessName'].forEach(function (k) {
      if (typeof raw[k] === 'string') out[k] = raw[k];
    });
    if (typeof raw.lock === 'boolean') out.lock = raw.lock;
    out.reminders = true;
    out.autoBackup = true;
    if (isFinite(Number(raw.reminderDays))) {
      out.reminderDays = Math.max(0, Math.min(30, Math.round(Number(raw.reminderDays))));
    }
    if (raw.filters && typeof raw.filters === 'object') {
      ['bank', 'from', 'to', 'min', 'max'].forEach(function (k) {
        if (typeof raw.filters[k] === 'string') out.filters[k] = raw.filters[k];
      });
    }
    if (['due-asc', 'due-desc', 'number-asc', 'number-desc', 'amount-asc', 'amount-desc'].indexOf(out.sort) === -1) {
      out.sort = 'due-asc';
    }
    // Rates were saved but never read back, which left the combined total
    // ignoring them after every restart.
    if (raw.rates && typeof raw.rates === 'object') {
      Object.keys(raw.rates).forEach(function (code) {
        var rate = Number(raw.rates[code]);
        if (isFinite(rate) && rate > 0) out.rates[code] = rate;
      });
    }
    return out;
  }

  function normaliseCheque(raw, fallbackCurrency) {
    if (!raw || typeof raw !== 'object') return null;
    var partner = String(raw.partner || raw.payee || '').trim();
    var amount = Number(raw.amount);
    if (!partner || !isFinite(amount) || amount <= 0) return null;
    var status = STATUSES.indexOf(raw.status) !== -1 ? raw.status : 'pending';
    var createdAt = Number(raw.createdAt) || Date.now();
    var history = [];
    if (Array.isArray(raw.history)) {
      raw.history.forEach(function (h) {
        if (h && STATUSES.indexOf(h.status) !== -1 && isFinite(Number(h.at))) {
          history.push({ status: h.status, at: Number(h.at), note: h.note ? String(h.note) : '' });
        }
      });
    }
    if (!history.length) history.push({ status: status, at: createdAt });
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id : uid(),
      partner: partner,
      amount: Math.round(amount * 100) / 100,
      currency: typeof raw.currency === 'string' && raw.currency ? raw.currency : fallbackCurrency,
      number: raw.number ? String(raw.number) : '',
      bank: raw.bank ? String(raw.bank) : '',
      issueDate: typeof raw.issueDate === 'string' ? raw.issueDate : '',
      dueDate: typeof raw.dueDate === 'string' ? raw.dueDate : '',
      status: status,
      direction: raw.direction === 'in' ? 'in' : 'out',
      notes: raw.notes ? String(raw.notes) : '',
      bounceReason: raw.bounceReason ? String(raw.bounceReason) : '',
      clearedDate: typeof raw.clearedDate === 'string' ? raw.clearedDate : '',
      photo: materialisePhoto(typeof raw.photo === 'string' ? raw.photo : ''),
      history: history,
      createdAt: createdAt,
      updatedAt: Number(raw.updatedAt) || createdAt
    };
  }

  function applyData(payload, keepSettings) {
    if (!keepSettings && payload && payload.settings) state.settings = mergeSettings(payload.settings);
    var items = payload && Array.isArray(payload.items) ? payload.items : [];
    state.cheques = items.map(function (raw) {
      return normaliseCheque(raw, state.settings.currency);
    }).filter(function (c) { return !!c; });
    var trashItems = payload && Array.isArray(payload.trash) ? payload.trash : [];
    state.trash = trashItems.map(function (raw) {
      return normaliseCheque(raw, state.settings.currency);
    }).filter(function (c) { return !!c; });
  }

  function load() {
    var payload = null;
    if (window.__CM_DATA__) {
      applyData(window.__CM_DATA__);
      if (window.cmAfterLoad) window.cmAfterLoad();
      return;
    }
    if (hasBridge('getData')) {
      try {
        var raw = bridge().getData();
        if (raw) payload = JSON.parse(raw);
      } catch (e) { payload = null; }
    }
    if (!payload) {
      try {
        var items = localStorage.getItem(LS_ITEMS);
        var settings = localStorage.getItem(LS_SETTINGS);
        payload = {
          items: items ? JSON.parse(items) : [],
          settings: settings ? JSON.parse(settings) : null
        };
      } catch (e) { payload = { items: [] }; }
    }
    var oldSort = payload && payload.settings ? payload.settings.sort : null;
    applyData(payload);
    if (oldSort && oldSort !== state.settings.sort) persist();
  }

  function persist() {
    var payload = JSON.stringify({ items: state.cheques, trash: state.trash, settings: state.settings });
    if (hasBridge('setData')) {
      try {
        if (bridge().setData(payload)) return;
      } catch (e) { /* fall through */ }
    }
    try {
      localStorage.setItem(LS_ITEMS, JSON.stringify(state.cheques));
      localStorage.setItem(LS_SETTINGS, JSON.stringify(state.settings));
      browserDailyBackup();
      if (window.cmCloudPush) window.cmCloudPush();
    } catch (e) {
      toast('Storage is full — export a backup and remove old cheques');
    }
  }

