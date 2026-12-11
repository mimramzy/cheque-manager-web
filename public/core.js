  'use strict';

  var CURRENCIES = (typeof window !== 'undefined' && window.CURRENCIES) || [];
  var LS_ITEMS = 'cheque.items.v1';
  var LS_SETTINGS = 'cheque.settings.v1';
  var LS_BACKUPS = 'cheque.backups.v1';
  var LS_BACKUP_DAY = 'cheque.backupDay.v1';
  var STATUSES = ['pending', 'cleared', 'bounced', 'cancelled'];
  var EMPTY_FILTERS = { bank: '', from: '', to: '', min: '', max: '' };

  var I18N = {
    en: {
      appName: 'Cheque Manager', settings: 'Settings', done: 'Done', cancel: 'Cancel', save: 'Save',
      businessName: 'Business name', businessDetails: 'Business details',
      deleteCheque: 'Delete', duplicate: 'Copy', newCheque: 'New cheque', editCheque: 'Edit cheque',
      partner: 'Supplier *', partnerPh: 'Who is this cheque for?', amount: 'Amount *', currency: 'Currency',
      chequeNumber: 'Cheque number', chequeNumberPh: 'e.g. 100234', bank: 'Bank', bankPh: 'Bank name',
      issueDate: 'Issue date', dueDate: 'Cash / due date', status: 'Status', notes: 'Notes',
      notesPh: 'Optional details',
      takePhoto: 'Cheque Image', retakePhoto: 'Cheque Image',
      bounceReason: 'Bounce reason', bounceReasonPh: 'e.g. insufficient funds',
      history: 'History', searchPh: 'Search partner, bank or number', filters: 'Filters', sort: 'Sort',
      all: 'All', pending: 'Pending', overdue: 'Overdue', cleared: 'Cleared', bounced: 'Bounced',
      dirAll: 'All cheques', dirOut: 'Issued', dirIn: 'Received',
      dirOutLong: 'Issued', dirInLong: 'Received',
      customer: 'Customer *', customerPh: 'Which customer gave this cheque?',
      tagIn: 'Received',
      receivableLine: 'Receivable {amount} · {n} customer cheques pending',
      receivableOne: 'Receivable {amount} · 1 customer cheque pending',
      cancelled: 'Cancelled', statDueLabel: 'Due 7 days', statOverdueLabel: 'Overdue',
      statClearedLabel: 'Cleared', cashNeeded: 'Cheques coming due', next30: 'Next 30 days',
      next60: 'Next 60 days', next90: 'Next 90 days',
      outstandingNone: 'Nothing outstanding', pendingOne: '1 pending cheque',
      pendingMany: '{n} pending cheques', overdueCount: '{n} overdue', otherCurrencies: '{n} in other currencies',
      chequesOne: '1 cheque', chequesMany: '{n} cheques', due: 'Due', today: 'today',
      tomorrow: 'tomorrow', inDays: 'in {n}d', daysLate: '{n}d late', noBank: 'No bank details',
      noChequesTitle: 'No cheques yet',
      noChequesBody: 'Tap the + button at the top right to record the first one. Everything stays in your account.',
      noMatchesTitle: 'No matches', noMatchesBody: 'Try another search or filter.',
      listMeta: '{shown} of {total} cheques', filterBank: 'Bank',
      anyBank: 'All banks', fromDate: 'From date', toDate: 'To date', minAmount: 'Min amount',
      maxAmount: 'Max amount', apply: 'Apply', reset: 'Reset',
      defaultCurrency: 'Default currency',
      totalsHint: 'Totals at the top only add up cheques in your default currency.',
      reminders: 'Reminders',
      remindersOn: 'Notify me before cheques are due', daysBefore: 'Days before',
      remindersHint: 'Each cheque shows the days left until its due date.',
      appLock: 'App lock', appLockOn: 'Require a PIN to open', pin: 'PIN', confirmPin: 'Confirm PIN',
      savePin: 'Save PIN', biometricHint: 'Fingerprint unlock works when your phone supports it.',
      useBiometric: 'Use fingerprint', unlock: 'Unlock', lockTitle: 'Cheque Manager is locked',
      lockHint: 'Enter your PIN to continue.', pinPh: 'PIN', wrongPin: 'Wrong PIN, try again.',
      backup: 'Backup & restore', autoBackupOn: 'Automatic daily backup', backupNow: 'Back up now',
      restore: 'Restore', noBackups: 'No backups yet.',       exportJson: 'Export backup (JSON)', exportEncrypted: 'Export encrypted backup',
      backupPassword: 'Backup password',
      exportCsv: 'Export spreadsheet (CSV)', shareStatement: 'Share statement',
      sharePdf: 'Share PDF',
      savePdf: 'Save PDF',
      reportTitle: 'Cheque report', reportEmpty: 'No cheques match this view.',
      toastPdfFail: 'Could not create the PDF',
      importFile: 'Import from file', data: 'Data', deleteAll: 'Delete all cheques',
      storageHint: 'Your cheques are saved to your account. Keep a backup too.',
      version: 'Cheque Manager Web · version 1.0',
      errPartner: 'Please enter who the cheque is for.', errAmount: 'Enter an amount greater than zero.',
      errDates: 'The cash date is before the issue date.', totalsNow: 'Totals now in {code}',
      toastAdded: 'Cheque added', toastUpdated: 'Cheque updated', toastDeleted: 'Cheque deleted',
      toastImported: '{n} imported', toastImportNothing: 'Nothing new to import',
      toastInvalid: 'That file is not a valid backup', duplicateNumberWarn: 'Another cheque has the same number and bank. Save anyway?',
      nonNumericWarn: 'Cheque number is not numeric. Save anyway?',       toastBackupDone: 'Backup created', nothingToBackup: 'Add a cheque first',
      toastNoBridge: 'This works on the phone app only', toastRestored: 'Backup restored',
      toastPinSaved: 'PIN saved', toastPinOff: 'App lock turned off', pinMismatch: 'The PINs do not match.',
      pinShort: 'Use at least 4 digits.', confirmDeleteAll: 'Delete all cheques? Export a backup first.',
      confirmDelete: 'Delete this cheque permanently?', toastPhotoFail: 'Could not add that photo',
      shareSubject: 'Cheque statement', statementTitle: 'Cheque statement',
      toastNoShare: 'Sharing is not available here', toastCopied: 'Statement copied',
      sortDueAsc: 'Due date (earlier)', sortDueDesc: 'Due date (later)', sortNumberAsc: 'Cheque # (low to high)', sortNumberDesc: 'Cheque # (high to low)',
      sortAmountAsc: 'Amount (low to high)', sortAmountDesc: 'Amount (high to low)', clearSearch: 'Clear search',
      calendar: 'Calendar', prev: '‹', next: '›', noRatesNeeded: 'No other currencies in use.',
      consolidatedTotal: 'All currencies combined ≈ {amount}', recentlyDeleted: 'Recently deleted',
      exchangeRates: 'Exchange rates (to your default currency)', ratesHint: 'Enter how many units of your default currency equal 1 unit of each currency. Used for the combined total.',
      noChequesDay: 'No cheques due this day.'
    }
  };

  var DEFAULT_SETTINGS = {
    currency: 'USD', sort: 'due-asc', reminders: true, reminderDays: 3,
    autoBackup: true, lock: false, lockHash: '', lockSalt: '', filters: { bank: '', from: '', to: '', min: '', max: '' },
    rates: {}, businessName: ''
  };

  // Declared before state, whose calDate is initialised from todayISO().
  var todayCache = { at: 0, iso: '', start: 0 };

  var state = {
    cheques: [],
    trash: [],
    settings: clone(DEFAULT_SETTINGS),
    filter: 'pending',
    direction: 'all',
    query: '',
    calDate: todayISO().slice(0, 7),
    editingId: null,
    pendingPhoto: '',
    originalPhoto: '',
    photoRemoved: false,
    statusMenuId: null,
    dash: null
  };

  var $ = function (id) { return document.getElementById(id); };
  var bridge = function () { return (typeof window !== 'undefined' && window.AndroidBridge) ? window.AndroidBridge : null; };
  function hasBridge(method) {
    var b = bridge();
    return !!b && typeof b[method] === 'function';
  }

  /* ---------- helpers ---------- */
  function clone(value) { return JSON.parse(JSON.stringify(value)); }

  function materialisePhoto(photo) {
    if (!photo || String(photo).indexOf('data:') !== 0) return photo || '';
    if (hasBridge('savePhotoData')) {
      try {
        var name = bridge().savePhotoData(String(photo));
        if (name) return String(name);
      } catch (e) { /* keep data URI */ }
    }
    return photo;
  }

  function t(key, params) {
    var pack = I18N.en;
    var text = pack[key] != null ? pack[key] : key;
    if (params) {
      text = String(text).replace(/\{(\w+)\}/g, function (m, name) {
        return params[name] != null ? params[name] : m;
      });
    }
    return text;
  }


  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function isoOf(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }

  // The list asks for "today" once per row on every render, so the value is
  // cached for a minute instead of allocating a Date each time.
  function todayISO() {
    var now = Date.now();
    if (!todayCache.iso || now - todayCache.at > 60000) {
      var d = new Date(now);
      d.setHours(0, 0, 0, 0);
      todayCache = { at: now, iso: isoOf(d), start: d.getTime() };
    }
    return todayCache.iso;
  }
  function isoFromTs(ts) { return isoOf(new Date(Number(ts) || Date.now())); }

  function addDaysISO(days) {
    var d = new Date();
    d.setDate(d.getDate() + days);
    return isoOf(d);
  }

  // Building an Intl formatter is expensive on Android WebView, so one is kept
  // per currency and fraction length instead of one per rendered value.
  var moneyFormats = {};
  var dateFormat = null;

  function moneyFormat(code, whole) {
    var key = code + (whole ? '|0' : '|2');
    if (Object.prototype.hasOwnProperty.call(moneyFormats, key)) return moneyFormats[key];
    var fmt = null;
    try {
      fmt = new Intl.NumberFormat(undefined, {
        style: 'currency', currency: code,
        minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2
      });
    } catch (e) {
      fmt = null;
    }
    moneyFormats[key] = fmt;
    return fmt;
  }

  function fmtMoney(value, currency) {
    var amount = Number(value) || 0;
    var code = currency || state.settings.currency;
    var fmt = moneyFormat(code, amount % 1 === 0);
    if (fmt) return fmt.format(amount);
    return code + ' ' + amount.toFixed(2);
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    var parts = String(iso).split('-');
    if (parts.length !== 3) return iso;
    var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (isNaN(d.getTime())) return iso;
    if (!dateFormat) {
      dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    }
    return dateFormat.format(d);
  }

  function numberToWords(n) {
    n = Math.round((Number(n) || 0) * 100) / 100;
    if (n === 0) return 'zero';
    var ones = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
    var tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
    function chunk(num) {
      var out = '';
      if (num >= 100) { out += ones[Math.floor(num / 100)] + ' hundred'; num = num % 100; if (num) out += ' '; }
      if (num >= 20) { out += tens[Math.floor(num / 10)]; num = num % 10; if (num) out += '-' + ones[num]; }
      else if (num > 0) out += ones[num];
      return out;
    }
    var intPart = Math.floor(Math.abs(n));
    var frac = Math.round((Math.abs(n) - intPart) * 100);
    var scales = ['', 'thousand', 'million', 'billion'];
    var groups = [];
    var temp = intPart;
    for (var i = 0; i < 4; i++) { groups.push(temp % 1000); temp = Math.floor(temp / 1000); }
    var words = [];
    for (var i = 3; i >= 0; i--) {
      if (groups[i]) {
        var c = chunk(groups[i]);
        if (scales[i]) c += ' ' + scales[i];
        words.push(c);
      }
    }
    var result = words.join(' ');
    if (frac) result += ' point ' + chunk(frac);
    if (n < 0) result = 'minus ' + result;
    return result;
  }

  function updateAmountWords() {
    var el = $('amountWords');
    if (!el) return;
    var value = parseAmount($('fAmount').value);
    if (isNaN(value) || value <= 0) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.textContent = numberToWords(value);
  }

  function daysUntil(iso) {
    if (!iso) return null;
    var target = Date.parse(iso + 'T00:00:00');
    if (isNaN(target)) return null;
    var today = todayCache.start;
    if (!today) { todayISO(); today = todayCache.start; }
    return Math.round((target - today) / 86400000);
  }

  function isOverdue(c) { return c.status === 'pending' && !!c.dueDate && c.dueDate < todayISO(); }
  function effectiveStatus(c) { return isOverdue(c) ? 'overdue' : c.status; }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function renderDashBoxes() {
    var box = $('dash');
    if (!box) return;
    var buttons = box.querySelectorAll('[data-dash]');
    for (var i = 0; i < buttons.length; i++) {
      var on = buttons[i].getAttribute('data-dash') === state.dash;
      buttons[i].classList.toggle('active', on);
      buttons[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  function statusLabel(status) {
    return status === 'overdue' ? t('overdue') : t(status);
  }

  function toggleStatusMenu(id) {
    state.statusMenuId = state.statusMenuId === id ? null : id;
    render();
  }

  function setChequeStatus(id, newStatus) {
    if (STATUSES.indexOf(newStatus) === -1) return;
    var c = null;
    for (var i = 0; i < state.cheques.length; i++) {
      if (state.cheques[i].id === id) { c = state.cheques[i]; break; }
    }
    if (!c) return;
    if (c.status === newStatus) {
      state.statusMenuId = null;
      render();
      return;
    }
    if (newStatus === 'bounced') {
      var reason = prompt(t('bounceReason') + ':', c.bounceReason || '');
      if (reason === null) return;
      c.bounceReason = reason.trim();
    } else {
      c.bounceReason = '';
    }
    var oldStatus = c.status;
    c.status = newStatus;
    c.updatedAt = Date.now();
    c.history = c.history || [];
    if (oldStatus !== newStatus) {
      c.history.push({ status: newStatus, at: c.updatedAt, note: c.bounceReason });
    }
    c.clearedDate = newStatus === 'cleared' ? todayISO() : '';
    state.statusMenuId = null;
        saveAndRender();
    toast(t('toastUpdated'));
  }

  function uid() { return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  function parseAmount(raw) {
    var cleaned = String(raw || '').replace(/[^\d.,-]/g, '').replace(/,(?=\d{3}\b)/g, '').replace(',', '.');
    var value = parseFloat(cleaned);
    return isNaN(value) ? NaN : value;
  }

  var toastTimer = null;
  function toast(message) {
    var el = $('toast');
    el.textContent = message;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2600);
  }


  function saveAndRender() { persist(); render(); }
  function currentFilters() { return (state.settings.filters) ? state.settings.filters : EMPTY_FILTERS; }

  /* ---------- dashboard boxes ---------- */
  var DASH_LABELS = {
    due7: 'statDueLabel', overdue: 'statOverdueLabel', cleared: 'statClearedLabel',
    next30: 'next30', next60: 'next60', next90: 'next90'
  };

  function dashLabel() { return state.dash ? t(DASH_LABELS[state.dash]) : ''; }

  // Each dashboard box shows the list of the cheques that it counts.
  function dashMatches(c) {
    if (!state.dash) return true;
    var cur = state.settings.currency;
    if ((c.currency || cur) !== cur) return false;
    if ((c.direction || 'out') !== 'out') return false;
    if (state.dash === 'cleared') return c.status === 'cleared';
    if (c.status !== 'pending') return false;
    if (state.dash === 'overdue') return isOverdue(c);
    var days = daysUntil(c.dueDate);
    if (days === null) return false;
    if (state.dash === 'due7') return days >= 0 && days <= 7;
    return days <= (state.dash === 'next30' ? 30 : state.dash === 'next60' ? 60 : 90);
  }

  function setDashFilter(key) {
    if (!DASH_LABELS.hasOwnProperty(key)) return;
    state.dash = state.dash === key ? null : key;
    if (state.dash) {
      state.filter = 'all';
      state.direction = 'all';
      state.query = '';
      state.settings.filters = clone(EMPTY_FILTERS);
      state.statusMenuId = null;
      if ($('search')) $('search').value = '';
      if ($('clearSearch')) $('clearSearch').hidden = true;
    }
    render();
    if (state.dash) {
      // Scroll the filtered list under the sticky header, keeping the filter row in view.
      var bar = document.querySelector('.list-bar');
      var head = document.querySelector('.topbar');
      if (bar) {
        var top = bar.getBoundingClientRect().top + window.pageYOffset - ((head ? head.offsetHeight : 0) + 8);
        window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      }
    }
  }
