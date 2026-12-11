'use strict';
  /* ---------- import / export ---------- */
  function stamp() {
    var d = new Date();
    return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes());
  }

  function pdfFileName() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' +
      pad2(d.getHours()) + '-' + pad2(d.getMinutes()) + ' Cheques.pdf';
  }

  function saveTextFile(fileName, content, mime) {
    if (hasBridge('saveFile')) {
      var result = bridge().saveFile(fileName, content, mime);
      if (result && result.indexOf('ERROR') === 0) {
        toast('Could not save: ' + result.replace('ERROR: ', ''));
        return;
      }
      toast('Saved to Downloads');
      return;
    }
    try {
      var blob = new Blob([content], { type: mime + ';charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast('Download started');
    } catch (e) {
      toast(t('toastNoBridge'));
    }
  }

  function exportJSON() {
    var payload = {
      app: 'Cheque Manager', version: 2, exportedAt: new Date().toISOString(),
      settings: state.settings, cheques: state.cheques, trash: state.trash
    };
    saveTextFile('cheques-backup-' + stamp() + '.json', JSON.stringify(payload, null, 2), 'application/json');
  }

  function exportEncryptedJSON() {
    var password = prompt(t('backupPassword'));
    if (!password) return;
    if (!window.crypto || !crypto.subtle) { toast(t('toastNoBridge')); return; }
    var payload = {
      app: 'Cheque Manager', version: 2, exportedAt: new Date().toISOString(),
      settings: state.settings, cheques: state.cheques, trash: state.trash
    };
    var plaintext = JSON.stringify(payload);
    var enc = new TextEncoder();
    var salt = crypto.getRandomValues(new Uint8Array(16));
    var iv = crypto.getRandomValues(new Uint8Array(12));
    function b64(buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))); }
    crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']).then(function (baseKey) {
      return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: 100000, hash: 'SHA-256' }, baseKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    }).then(function (key) {
      return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, enc.encode(plaintext));
    }).then(function (ct) {
      var out = 'ENC1:' + b64(salt) + ':' + b64(iv) + ':' + b64(ct);
      saveTextFile('cheques-encrypted-' + stamp() + '.txt', out, 'text/plain');
    }).catch(function () { toast(t('toastInvalid')); });
  }

  function decryptEncrypted(text, password) {
    var parts = String(text || '').trim().split(':');
    if (parts.length !== 4 || parts[0] !== 'ENC1') return Promise.reject(new Error('bad'));
    function unb64(s) {
      var bin = atob(s);
      var out = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    var salt = unb64(parts[1]);
    var iv = unb64(parts[2]);
    var ct = unb64(parts[3]);
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']).then(function (baseKey) {
      return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: 100000, hash: 'SHA-256' }, baseKey, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    }).then(function (key) {
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, ct);
    }).then(function (buf) {
      return new TextDecoder().decode(buf);
    });
  }

  function csvCell(value) {
    var s = String(value == null ? '' : value);
    if (/["\n,]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function exportCSV() {
    var header = ['Partner', 'Amount', 'Currency', 'Cheque number', 'Bank', 'Issue date', 'Due date', 'Status', 'Notes', 'Direction'];
    var lines = [header.join(',')];
    state.cheques.slice().sort(function (a, b) {
      return (a.dueDate || '') < (b.dueDate || '') ? -1 : 1;
    }).forEach(function (c) {
      lines.push([
        c.partner, c.amount, c.currency || state.settings.currency, c.number, c.bank,
        c.issueDate, c.dueDate, effectiveStatus(c), c.notes, c.direction === 'in' ? 'in' : 'out'
      ].map(csvCell).join(','));
    });
    saveTextFile('cheques-' + stamp() + '.csv', lines.join('\r\n'), 'text/csv');
  }

  function shareStatement() {
    var rows = sortedRows();
    var lines = [t('statementTitle') + ' — ' + fmtDate(todayISO()), ''];
    rows.forEach(function (c) {
      lines.push((c.dueDate ? fmtDate(c.dueDate) : '—') + ' · ' + c.partner + ' · ' +
        fmtMoney(c.amount, c.currency) + ' · ' + statusLabel(effectiveStatus(c)));
    });
    lines.push('');
    lines.push(t('next30') + ': ' + $('fc30').textContent);
    var text = lines.join('\n');
    if (hasBridge('shareText')) {
      bridge().shareText(text);
      return;
    }
    if (navigator.share) {
      navigator.share({ title: t('shareSubject'), text: text }).catch(function () { /* cancelled */ });
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(t('toastCopied')); })
        .catch(function () { toast(t('toastNoShare')); });
      return;
    }
    toast(t('toastNoShare'));
  }

  function reportSortKey() {
    var map = {
      'due-asc': 'sortDueAsc', 'due-desc': 'sortDueDesc',
      'number-asc': 'sortNumberAsc', 'number-desc': 'sortNumberDesc',
      'amount-asc': 'sortAmountAsc', 'amount-desc': 'sortAmountDesc'
    };
    return map[state.settings.sort] || 'sortDueAsc';
  }

  function reportContext() {
    var parts = [state.direction === 'in' ? t('dirInLong') : state.direction === 'out' ? t('dirOutLong') : t('dirAll')];
    if (state.filter && state.filter !== 'all') parts.push(statusLabel(state.filter));
    if (state.query) parts.push('“' + state.query + '”');
    if (state.dash) parts.push(dashLabel());
    var f = currentFilters();
    if (f.bank) parts.push(f.bank);
    if (f.from || f.to) parts.push((f.from ? fmtDate(f.from) : '…') + ' – ' + (f.to ? fmtDate(f.to) : '…'));
    parts.push(t('sort') + ': ' + t(reportSortKey()));
    return parts.join(' · ');
  }

  function reportSummary() {
    var rows = sortedRows();
    var cur = state.settings.currency;
    var counts = { pending: 0, overdue: 0, cleared: 0, bounced: 0, cancelled: 0 };
    var totals = {};
    var pendingTotals = {};
    var overdueTotals = {};
    var overdueCount = 0;
    var dueSoonCount = 0;
    rows.forEach(function (c) {
      var code = c.currency || cur;
      var amt = Number(c.amount) || 0;
      totals[code] = (totals[code] || 0) + amt;
      var st = effectiveStatus(c);
      if (counts.hasOwnProperty(st)) counts[st] += 1;
      if (c.status === 'pending') {
        pendingTotals[code] = (pendingTotals[code] || 0) + amt;
        if (isOverdue(c)) { overdueCount += 1; overdueTotals[code] = (overdueTotals[code] || 0) + amt; }
        else {
          var d = daysUntil(c.dueDate);
          if (d !== null && d >= 0 && d <= 7) dueSoonCount += 1;
        }
      }
    });
    function formatTotals(map) {
      var keys = Object.keys(map).sort();
      if (!keys.length) return '—';
      return keys.map(function (code) { return fmtMoney(map[code], code); }).join('  ·  ');
    }
    return JSON.stringify({
      total: rows.length,
      counts: {
        total: rows.length,
        pending: counts.pending,
        overdue: overdueCount,
        cleared: counts.cleared,
        bounced: counts.bounced,
        cancelled: counts.cancelled
      },
      amounts: {
        total: formatTotals(totals),
        overdue: formatTotals(overdueTotals),
        outstanding: formatTotals(pendingTotals)
      },
      dueSoon: dueSoonCount
    });
  }

  function reportRows() {
    return sortedRows().map(function (c) {
      var bank = [c.bank, c.number ? '#' + c.number : '']
        .filter(function (part) { return part && String(part).trim() !== ''; })
        .join(' · ');
      return [
        fmtDate(c.dueDate || c.issueDate),
        c.partner || 'Untitled',
        fmtMoney(c.amount, c.currency),
        statusLabel(effectiveStatus(c)),
        bank
      ];
    });
  }

  function sharePDF() {
    if (!hasBridge('sharePdfReport')) { toast(t('toastNoBridge')); return; }
    try {
             bridge().sharePdfReport(pdfFileName(), state.settings.businessName || '', t('reportTitle'), reportContext(), reportSummary(), JSON.stringify(reportRows()));
    } catch (e) {
      toast(t('toastPdfFail'));
    }
  }

  function savePDF() {
    if (!hasBridge('savePdfReport')) { toast(t('toastNoBridge')); return; }
    try {
             var res = bridge().savePdfReport(pdfFileName(), state.settings.businessName || '', t('reportTitle'), reportContext(), reportSummary(), JSON.stringify(reportRows()));
      if (res && String(res).indexOf('OK') !== 0) toast(t('toastPdfFail'));
    } catch (e) {
      toast(t('toastPdfFail'));
    }
  }

  function parseCSV(text) {
    var rows = [];
    var row = [];
    var cell = '';
    var quoted = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (quoted) {
        if (ch === '"') {
          if (text.charAt(i + 1) === '"') { cell += '"'; i++; }
          else quoted = false;
        } else {
          cell += ch;
        }
      } else if (ch === '"') {
        quoted = true;
      } else if (ch === ',') {
        row.push(cell); cell = '';
      } else if (ch === '\n') {
        row.push(cell); cell = '';
        rows.push(row); row = [];
      } else if (ch !== '\r') {
        cell += ch;
      }
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  function normaliseCSVDate(value) {
    var raw = String(value || '').trim();
    if (!raw) return '';
    var iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return iso[1] + '-' + iso[2] + '-' + iso[3];
    var dmy = raw.match(/^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})$/);
    if (dmy) return dmy[3] + '-' + pad2(Number(dmy[2])) + '-' + pad2(Number(dmy[1]));
    return '';
  }

  function importCSV(text) {
    var rows = parseCSV(text).filter(function (r) {
      return r.some(function (c) { return String(c).trim() !== ''; });
    });
    if (!rows.length) { toast(t('toastInvalid')); return; }

    var header = rows[0].map(function (h) { return String(h).toLowerCase().trim(); });
    var found = {};
    function find(names) {
      for (var i = 0; i < header.length; i++) {
        if (names.indexOf(header[i]) !== -1) return i;
      }
      return -1;
    }
    found.partner = find(['partner', 'payee', 'beneficiary', 'name']);
    found.amount = find(['amount', 'value']);
    found.currency = find(['currency', 'ccy']);
    found.number = find(['cheque number', 'cheque #', 'cheque no', 'number']);
    found.bank = find(['bank', 'bank name']);
    found.issueDate = find(['issue date', 'date issued', 'issued']);
    found.dueDate = find(['due date', 'cash date', 'due']);
    found.status = find(['status']);
    found.notes = find(['notes', 'note', 'memo']);
    found.direction = find(['direction', 'type']);

    var hasHeader = found.partner !== -1 && found.amount !== -1;
    var order = hasHeader ? null : [0, 1, 2, 3, 4, 5, 6, 7, 8];
    var start = hasHeader ? 1 : 0;
    var added = 0;
    var existing = {};
    state.cheques.forEach(function (c) { existing[c.id] = true; });

    for (var r = start; r < rows.length; r++) {
      var cells = rows[r];
      function cell(key, fallbackIndex) {
        if (hasHeader) return found[key] === -1 ? '' : (cells[found[key]] || '');
        return cells[fallbackIndex] || '';
      }
      var status = String(cell('status', 7)).toLowerCase().trim();
      if (status === 'overdue') status = 'pending';
      if (STATUSES.indexOf(status) === -1) status = 'pending';
      var amount = parseAmount(cell('amount', 1));
      var dirRaw = String(cell('direction', 9)).toLowerCase().trim();
      var raw = {
        partner: String(cell('partner', 0)).trim(),
        amount: amount,
        currency: String(cell('currency', 2)).trim().toUpperCase() || state.settings.currency,
        number: String(cell('number', 3)).trim(),
        bank: String(cell('bank', 4)).trim(),
        issueDate: normaliseCSVDate(cell('issueDate', 5)),
        dueDate: normaliseCSVDate(cell('dueDate', 6)),
        status: status,
        direction: (dirRaw === 'in' || dirRaw === 'received' || dirRaw === 'credit') ? 'in' : 'out',
        notes: String(cell('notes', 8)).trim()
      };
      var cheque = normaliseCheque(raw, state.settings.currency);
      if (!cheque) continue;
      while (existing[cheque.id]) cheque.id = uid();
      existing[cheque.id] = true;
      state.cheques.push(cheque);
      added += 1;
    }

    if (!added) { toast(t('toastImportNothing')); return; }
        saveAndRender();
    toast(t('toastImported', { n: added }));
  }

  function importJSON(text) {
    var data;
    try { data = JSON.parse(text); } catch (e) { toast(t('toastInvalid')); return; }
    var items = Array.isArray(data) ? data : (data && Array.isArray(data.cheques) ? data.cheques : null);
    if (!items) { toast(t('toastInvalid')); return; }
    var currency = (data && data.settings && data.settings.currency) || state.settings.currency;
    var existing = {};
    state.cheques.forEach(function (c) { existing[c.id] = true; });
    var added = 0;
    items.forEach(function (raw) {
      var cheque = normaliseCheque(raw, currency);
      if (!cheque) return;
      if (existing[cheque.id]) cheque.id = uid();
      existing[cheque.id] = true;
      state.cheques.push(cheque);
      added += 1;
    });
    if (added === 0) { toast(t('toastImportNothing')); return; }
        saveAndRender();
    toast(t('toastImported', { n: added }));
  }

  function importText(text) {
    var trimmed = String(text || '').replace(/^\uFEFF/, '').trim();
    if (!trimmed) { toast(t('toastInvalid')); return; }
    if (trimmed.indexOf('ENC1:') === 0) {
      var password = prompt(t('backupPassword'));
      if (!password) return;
      decryptEncrypted(trimmed, password).then(function (decrypted) {
        importText(decrypted);
      }).catch(function () { toast(t('toastInvalid')); });
      return;
    }
    if (trimmed.charAt(0) === '{' || trimmed.charAt(0) === '[') importJSON(trimmed);
    else importCSV(trimmed);
  }

  window.onImportFile = importText;
  window.onPhotoPicked = function (name) {
    if (!name) return;
    state.pendingPhoto = String(name);
    state.photoRemoved = false;
    setPhotoPreview();
  };

  window.onAndroidBack = function () {
    if (!$('lockScreen').hidden) return true;
    if (!$('formOverlay').hidden) { closeForm(); return true; }
    if (!$('settingsOverlay').hidden) { $('settingsOverlay').hidden = true; return true; }
    if (!$('filterOverlay').hidden) { $('filterOverlay').hidden = true; return true; }
    if (!$('calendarOverlay').hidden) { $('calendarOverlay').hidden = true; return true; }
    if (!$('backupOverlay').hidden) { $('backupOverlay').hidden = true; return true; }
    return false;
  };

