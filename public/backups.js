'use strict';
  /* ---------- backups ---------- */
  function backupList() {
    if (hasBridge('listBackups')) {
      try {
        var raw = bridge().listBackups();
        var parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch (e) { return []; }
    }
    try {
      var list = JSON.parse(localStorage.getItem(LS_BACKUPS) || '[]');
      return Array.isArray(list) ? list : [];
    } catch (e) { return []; }
  }

  function backupStamp() {
    var d = new Date();
    return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' +
      pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds());
  }

  function makeBackup(manual) {
    if (hasBridge('backupNow')) {
      try {
        var name = bridge().backupNow();
        return name ? String(name) : '';
      } catch (e) { return ''; }
    }
    try {
      var list = backupList().filter(function (b) { return b && b.data; });
      list.unshift({
        name: 'backup-' + backupStamp() + '.json',
        at: Date.now(),
        data: JSON.stringify({ items: state.cheques, settings: state.settings })
      });
      localStorage.setItem(LS_BACKUPS, JSON.stringify(list.slice(0, 50)));
      return list[0].name;
    } catch (e) {
      if (manual) toast(t('toastNoBridge'));
      return '';
    }
  }

  function browserDailyBackup() {
    if (!state.settings.autoBackup) return;
    try {
      var day = todayISO();
      if (localStorage.getItem(LS_BACKUP_DAY) === day) return;
      localStorage.setItem(LS_BACKUP_DAY, day);
      makeBackup(false);
    } catch (e) { /* ignore */ }
  }

  function backupPayload(name) {
    if (hasBridge('restoreBackup')) {
      try { return bridge().restoreBackup(name); } catch (e) { return ''; }
    }
    var list = backupList();
    for (var i = 0; i < list.length; i++) {
      if (list[i].name === name) return list[i].data || '';
    }
    return '';
  }

  function restoreBackup(name) {
    var raw = backupPayload(name);
    if (!raw) { toast(t('toastNoBridge')); return; }
    var payload;
    try { payload = JSON.parse(raw); } catch (e) { toast(t('toastInvalid')); return; }
    var lock = {
      lock: state.settings.lock,
      lockHash: state.settings.lockHash,
      lockSalt: state.settings.lockSalt
    };
    applyData(payload, false);
    state.settings.lock = lock.lock;
    state.settings.lockHash = lock.lockHash;
    state.settings.lockSalt = lock.lockSalt;
    persist();
    applyLanguage();
    renderSettings();
    toast(t('toastRestored'));
  }

  function renderBackups() {
    var box = $('backupList');
    if (!box) return;
    var list = backupList();
    if (!list.length) {
      box.innerHTML = '<p class="hint">' + esc(t('noBackups')) + '</p>';
      return;
    }
    box.innerHTML = list.map(function (b) {
      var when = b.at || b.time || 0;
      var label = when ? new Date(Number(when)).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : b.name;
      return '<div class="backup-item"><span>' + esc(label) + '</span>' +
        '<button type="button" data-backup="' + esc(b.name) + '">' + esc(t('restore')) + '</button></div>';
    }).join('');
  }

  function renderTrash() {
    var box = $('trashList');
    var btn = $('trashBtn');
    if (!box) return;
    var count = state.trash.length;
    if (btn) {
      var span = btn.querySelector('.chev');
      if (span) span.textContent = count ? String(count) : '›';
    }
    if (!count) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    box.hidden = false;
    box.innerHTML = state.trash.map(function (c) {
      return '<div class="backup-item"><span>' + esc(c.partner || '') + ' · ' + esc(fmtMoney(c.amount, c.currency)) + '</span>' +
        '<span><button type="button" data-restore-trash="' + esc(c.id) + '">' + esc(t('restore')) + '</button> ' +
        '<button type="button" data-purge-trash="' + esc(c.id) + '">✕</button></span></div>';
    }).join('');
  }

  function renderRates() {
    var box = $('ratesList');
    if (!box) return;
    var base = state.settings.currency;
    var codes = {};
    state.cheques.forEach(function (c) {
      var code = c.currency || base;
      if (code && code !== base) codes[code] = true;
    });
    var list = Object.keys(codes).sort();
    var ratesBox = $('ratesBox');
    if (!list.length) {
      box.innerHTML = '';
      if (ratesBox) ratesBox.hidden = true;
      return;
    }
    if (ratesBox) ratesBox.hidden = false;
    box.innerHTML = list.map(function (code) {
      var rate = state.settings.rates && state.settings.rates[code];
      return '<div class="field-row"><label class="field grow"><span>' + esc(code) + ' → ' + esc(base) + '</span>' +
        '<input type="text" inputmode="decimal" data-rate="' + esc(code) + '" value="' + esc(rate != null ? rate : '') + '" placeholder="1" /></label></div>';
    }).join('');
  }

