'use strict';
/* Web account glue: shows the signed-in user, saves cheques to the server,
   and makes the PDF buttons work in a browser. */
(function () {
  var user = window.__CM_USER__ || null;
  if (!user) return;

  /* ---------- account line in the footer ---------- */
  var emailEl = document.getElementById('accountEmail');
  var syncEl = document.getElementById('syncState');
  var signOutBtn = document.getElementById('signOut');

  if (emailEl) emailEl.textContent = user.email;
  if (signOutBtn) {
    signOutBtn.addEventListener('click', function () {
      signOutBtn.disabled = true;
      fetch('/api/auth/logout', { method: 'POST' }).then(function () {
        window.location.replace('/login.html');
      }).catch(function () {
        window.location.replace('/login.html');
      });
    });
  }

  function setSync(text) {
    if (syncEl) syncEl.textContent = text ? '· ' + text : '';
  }

  /* ---------- save to the server ---------- */
  var timer = null;
  var sending = false;
  var dirty = false;
  var lastSaved = 0;

  function snapshot() {
    return {
      items: state.cheques,
      trash: state.trash,
      settings: state.settings
    };
  }

  function push() {
    if (sending) {
      dirty = true;
      return;
    }
    sending = true;
    dirty = false;
    setSync('Saving…');
    fetch('/api/data', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ data: snapshot() })
    }).then(function (res) {
      if (!res.ok) throw new Error('save failed');
      lastSaved = Date.now();
      setSync('Saved');
    }).catch(function () {
      setSync('Not saved — will retry');
      setTimeout(function () { window.cmCloudPush(); }, 5000);
    }).then(function () {
      sending = false;
      if (dirty) push();
    });
  }

  window.cmCloudPush = function () {
    clearTimeout(timer);
    timer = setTimeout(push, 350);
  };

  /* ---------- PDF report in the browser ---------- */
  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function reportHtml() {
    var rows = reportRows();
    var summary = reportSummary();
    var business = state.settings.businessName || '';
    var body = rows.map(function (row, index) {
      return '<tr><td>' + (index + 1) + '</td><td>' + escapeHtml(row[0]) + '</td><td>' +
        escapeHtml(row[1]) + '</td><td class="num">' + escapeHtml(row[2]) + '</td><td>' +
        escapeHtml(row[3]) + '</td><td>' + escapeHtml(row[4]) + '</td></tr>';
    }).join('');
    if (!body) body = '<tr><td colspan="6" class="empty">' + escapeHtml(t('reportEmpty')) + '</td></tr>';

    return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">' +
      '<title>' + escapeHtml(pdfFileName()) + '</title><style>' +
      'body{font-family:-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#101826;margin:32px;}' +
      'h1{font-size:20px;margin:0 0 4px;}h2{font-size:13px;font-weight:600;color:#5C6B7D;margin:18px 0 0;}' +
      '.meta{font-size:12px;color:#5C6B7D;margin:0 0 14px;}' +
      '.totals{display:flex;gap:22px;flex-wrap:wrap;border-top:1px solid #DCE3EC;border-bottom:1px solid #DCE3EC;padding:10px 0;margin-bottom:16px;}' +
      '.totals div{font-size:12px;color:#5C6B7D;}.totals strong{display:block;font-size:15px;color:#101826;}' +
      'table{width:100%;border-collapse:collapse;font-size:12px;}' +
      'th{text-align:left;color:#5C6B7D;font-size:11px;text-transform:uppercase;letter-spacing:.05em;border-bottom:1px solid #DCE3EC;padding:6px 6px;}' +
      'td{padding:7px 6px;border-bottom:1px solid #EEF2F7;}' +
      '.num{text-align:right;font-variant-numeric:tabular-nums;}' +
      '.empty{text-align:center;color:#5C6B7D;padding:24px;}' +
      '@media print{body{margin:12mm;} .totals{page-break-inside:avoid;} tr{page-break-inside:avoid;}}' +
      '</style></head><body>' +
      (business ? '<h1>' + escapeHtml(business) + '</h1>' : '') +
      '<h2>' + escapeHtml(t('reportTitle')) + '</h2>' +
      '<p class="meta">' + escapeHtml(reportContext()) + '</p>' +
      '<div class="totals">' +
      '<div>Cheques<strong>' + escapeHtml(summary.total) + '</strong></div>' +
      '<div>Total<strong>' + escapeHtml(summary.amounts.total) + '</strong></div>' +
      '<div>Outstanding<strong>' + escapeHtml(summary.amounts.outstanding) + '</strong></div>' +
      '<div>Overdue<strong>' + escapeHtml(summary.amounts.overdue) + '</strong></div>' +
      '</div>' +
      '<table><thead><tr><th>#</th><th>Date</th><th>Partner</th><th class="num">Amount</th><th>Status</th><th>Bank</th></tr></thead>' +
      '<tbody>' + body + '</tbody></table>' +
      '<script>window.onload=function(){setTimeout(function(){window.print();},250);};<\/script>' +
      '</body></html>';
  }

  function openReport() {
    var win = window.open('', '_blank');
    if (!win) {
      toast(t('toastPdfFail'));
      return;
    }
    win.document.open();
    win.document.write(reportHtml());
    win.document.close();
  }

  function reportText() {
    var lines = [t('reportTitle')];
    if (state.settings.businessName) lines.push(state.settings.businessName);
    lines.push(reportContext(), '');
    reportRows().forEach(function (row) {
      lines.push(row[1] + ' · ' + row[2] + ' · ' + row[0] + ' · ' + row[3]);
    });
    return lines.join('\n');
  }

  window.savePDF = openReport;
  window.sharePDF = function () {
    var text = reportText();
    if (navigator.share) {
      navigator.share({ title: t('reportTitle'), text: text }).catch(function () {});
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast(t('toastCopied'));
      }).catch(openReport);
      return;
    }
    openReport();
  };

  /* ---------- first load ---------- */
  setInterval(function () {
    if (!sending && !dirty && lastSaved) {
      var mins = Math.round((Date.now() - lastSaved) / 60000);
      if (mins >= 1) setSync('Saved');
    }
  }, 60000);
})();
