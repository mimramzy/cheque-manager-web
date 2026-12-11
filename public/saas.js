'use strict';
/* Web account glue: shows the signed-in user, saves cheques to the server with
   a version check, warns before overwriting newer data, and makes the PDF
   buttons work in a browser. */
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
      if (conflict && !window.confirm('Your latest changes are not saved. Sign out anyway?')) return;
      conflict = false;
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

  /* ---------- save with a version check ---------- */
  var version = Number(window.__CM_VERSION__);
  if (!isFinite(version) || version < 0) version = 0;

  var timer = null;
  var sending = false;
  var dirty = false;
  var lastSaved = 0;
  var conflict = false;

  function snapshot() {
    return {
      items: state.cheques,
      trash: state.trash,
      settings: state.settings
    };
  }

  async function push() {
    if (sending || conflict) {
      dirty = true;
      return;
    }
    sending = true;
    dirty = false;
    setSync('Saving…');
    try {
      var res = await fetch('/api/data', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ data: snapshot(), baseVersion: version })
      });
      if (res.status === 409) {
        var clash = await res.json();
        conflict = true;
        if (typeof clash.version === 'number') version = clash.version;
        showConflict();
        setSync('Not saved — newer data on the server');
        return;
      }
      if (!res.ok) throw new Error('save failed');
      var body = await res.json();
      if (typeof body.version === 'number') version = body.version;
      lastSaved = Date.now();
      setSync('Saved');
    } catch (e) {
      setSync('Not saved — will retry');
      setTimeout(function () { window.cmCloudPush(); }, 5000);
    } finally {
      sending = false;
      if (dirty && !conflict) push();
    }
  }

  window.cmCloudPush = function () {
    clearTimeout(timer);
    timer = setTimeout(push, 350);
  };

  /* ---------- conflict banner ---------- */
  var box = null;
  var styleAdded = false;

  function addStyles() {
    if (styleAdded) return;
    styleAdded = true;
    var css =
      '.sync-warn{position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));' +
      'z-index:60;max-width:520px;margin:0 auto;background:#FFFFFF;border:1px solid #E7C48A;' +
      'border-left:4px solid #B45309;border-radius:14px;padding:12px 14px;' +
      'box-shadow:0 10px 28px rgba(16,24,38,.18);font-size:13px;line-height:1.45;color:#101826;}' +
      '.sync-warn strong{display:block;margin-bottom:2px;font-size:13.5px;}' +
      '.sync-warn p{margin:0 0 10px;color:#5C6B7D;}' +
      '.sync-warn .row{display:flex;gap:8px;flex-wrap:wrap;}' +
      '.sync-warn button{flex:1 1 auto;min-height:38px;padding:8px 12px;border-radius:10px;' +
      'font:inherit;font-weight:650;font-size:13px;border:1px solid #DCE3EC;background:#F5F7FA;color:#101826;}' +
      '.sync-warn button.keep{background:#0A7C58;border-color:#0A7C58;color:#FFFFFF;}' +
      '.sync-warn[hidden]{display:none;}';
    var style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
  }

  function showConflict() {
    addStyles();
    if (!box) {
      box = document.createElement('div');
      box.className = 'sync-warn';
      box.setAttribute('role', 'alert');
      box.innerHTML =
        '<strong>Newer changes are on the server</strong>' +
        '<p>Another device saved after this page opened. Your last edit is not saved yet.</p>' +
        '<div class="row">' +
        '<button type="button" id="syncReload">Use server data</button>' +
        '<button type="button" class="keep" id="syncKeep">Keep my changes</button>' +
        '</div>';
      document.body.appendChild(box);
      box.querySelector('#syncReload').addEventListener('click', function () {
        conflict = false;
        window.location.reload();
      });
      box.querySelector('#syncKeep').addEventListener('click', function () {
        if (!window.confirm('This replaces the newer changes saved on another device. Continue?')) return;
        box.hidden = true;
        conflict = false;
        push();
      });
    }
    box.hidden = false;
  }

  window.addEventListener('beforeunload', function (event) {
    if (!conflict) return;
    event.preventDefault();
    event.returnValue = '';
  });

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
})();
