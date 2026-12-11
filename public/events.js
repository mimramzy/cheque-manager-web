'use strict';
  /* ---------- events ---------- */
  function bind() {
    $('addBtn').addEventListener('click', function () { openForm(null); });
    $('dash').addEventListener('click', function (e) {
      var box = e.target.closest ? e.target.closest('[data-dash]') : null;
      if (!box) return;
      setDashFilter(box.getAttribute('data-dash'));
    });
    $('dirFilter').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.seg-btn') : null;
      if (!btn) return;
      state.direction = btn.getAttribute('data-dir') || 'all';
      var buttons = $('dirFilter').querySelectorAll('.seg-btn');
      for (var i = 0; i < buttons.length; i++) {
        buttons[i].classList.toggle('active', buttons[i].getAttribute('data-dir') === state.direction);
      }
      render();
    });
    $('dirSeg').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.seg-btn') : null;
      if (!btn) return;
      setFormDirection(btn.getAttribute('data-dir'));
    });
    $('formCancel').addEventListener('click', closeForm);
    $('formSave').addEventListener('click', saveForm);
    $('deleteBtn').addEventListener('click', deleteCurrent);
    $('fStatus').addEventListener('change', toggleBounceField);

    $('photoCamera').addEventListener('click', function () {
      if (hasBridge('takePhoto')) {
        bridge().takePhoto();
      } else {
        var input = $('photoInput');
        input.setAttribute('capture', 'environment');
        input.click();
      }
    });
    $('photoRemove').addEventListener('click', function () {
      state.pendingPhoto = '';
      state.photoRemoved = true;
      setPhotoPreview();
    });
    $('photoInput').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      if (file.size > 2000000) { toast(t('toastPhotoFail')); e.target.value = ''; return; }
      var reader = new FileReader();
      reader.onload = function () {
        state.pendingPhoto = String(reader.result || '');
        state.photoRemoved = false;
        setPhotoPreview();
      };
      reader.onerror = function () { toast(t('toastPhotoFail')); };
      reader.readAsDataURL(file);
      e.target.value = '';
    });

    $('formOverlay').addEventListener('click', function (e) {
      if (e.target === $('formOverlay')) closeForm();
    });

    document.addEventListener('click', function (e) {
      if (!e.target || !e.target.closest) return;
      if (e.target.closest('[data-status-toggle]') || e.target.closest('.status-menu')) return;
      if (state.statusMenuId !== null) {
        state.statusMenuId = null;
        render();
      }
    });

    $('list').addEventListener('click', function (e) {
      var toggle = e.target.closest ? e.target.closest('[data-status-toggle]') : null;
      if (toggle) {
        e.stopPropagation();
        toggleStatusMenu(toggle.getAttribute('data-status-toggle'));
        return;
      }
      var option = e.target.closest ? e.target.closest('[data-set-status]') : null;
      if (option) {
        e.stopPropagation();
        setChequeStatus(option.getAttribute('data-id'), option.getAttribute('data-set-status'));
        return;
      }
      var card = e.target.closest ? e.target.closest('.card') : null;
      if (!card) return;
      state.statusMenuId = null;
      var id = card.getAttribute('data-id');
      var found = state.cheques.filter(function (c) { return c.id === id; })[0];
      if (found) openForm(found);
    });

    $('chips').addEventListener('click', function (e) {
      var chip = e.target.closest ? e.target.closest('.chip') : null;
      if (!chip) return;
      state.filter = chip.getAttribute('data-filter');
      render();
    });

    $('search').addEventListener('input', function (e) {
      state.query = e.target.value;
      $('clearSearch').hidden = !state.query;
      scheduleListRender();
    });

    $('sortSelect').addEventListener('change', function (e) {
      state.settings.sort = e.target.value;
            saveAndRender();
    });

    $('clearSearch').addEventListener('click', function () {
      $('search').value = '';
      state.query = '';
      $('clearSearch').hidden = true;
      scheduleListRender();
    });

    $('currencyBreakdown').addEventListener('click', function (e) {
      var chip = e.target.closest ? e.target.closest('.breakdown-chip') : null;
      if (!chip) return;
      state.settings.currency = chip.getAttribute('data-currency');
      persist();
      $('sCurrency').value = state.settings.currency;
      render();
      toast(t('totalsNow', { code: state.settings.currency }));
    });

    $('filtersBtn').addEventListener('click', function () {
      var f = currentFilters();
      fillBankFilter();
      $('fltBank').value = f.bank || '';
      $('fltFrom').value = f.from || '';
      $('fltTo').value = f.to || '';
      $('fltMin').value = f.min || '';
      $('fltMax').value = f.max || '';
      $('filterOverlay').hidden = false;
    });
    $('filterOverlay').addEventListener('click', function (e) {
      if (e.target === $('filterOverlay')) $('filterOverlay').hidden = true;
    });
    $('filterApply').addEventListener('click', function () {
      state.settings.filters = {
        bank: $('fltBank').value || '',
        from: $('fltFrom').value || '',
        to: $('fltTo').value || '',
        min: $('fltMin').value.trim(),
        max: $('fltMax').value.trim()
      };
      persist();
      $('filterOverlay').hidden = true;
      render();
    });
    $('filterReset').addEventListener('click', function () {
      state.settings.filters = clone(EMPTY_FILTERS);
      persist();
      $('fltBank').value = '';
      $('fltFrom').value = '';
      $('fltTo').value = '';
      $('fltMin').value = '';
      $('fltMax').value = '';
      render();
    });
    $('activeFilters').addEventListener('click', function (e) {
      var chip = e.target.closest ? e.target.closest('.filter-chip') : null;
      if (!chip) return;
      var key = chip.getAttribute('data-clear-filter');
      if (key === 'dash') { setDashFilter(state.dash); return; }
      state.settings.filters[key] = '';
            saveAndRender();
    });

    $('calendarBtn').addEventListener('click', function () {
      state.calDate = (state.calDate || todayISO().slice(0, 7));
      renderCalendar();
      if ($('calDetail')) $('calDetail').innerHTML = '';
      $('calendarOverlay').hidden = false;
    });
    $('calendarOverlay').addEventListener('click', function (e) {
      if (e.target === $('calendarOverlay')) $('calendarOverlay').hidden = true;
    });
    $('calPrev').addEventListener('click', function () {
      var p = state.calDate.split('-');
      var d = new Date(Number(p[0]), Number(p[1]) - 2, 1);
      state.calDate = d.getFullYear() + '-' + pad2(d.getMonth() + 1);
      renderCalendar();
      if ($('calDetail')) $('calDetail').innerHTML = '';
    });
    $('calNext').addEventListener('click', function () {
      var p = state.calDate.split('-');
      var d = new Date(Number(p[0]), Number(p[1]), 1);
      state.calDate = d.getFullYear() + '-' + pad2(d.getMonth() + 1);
      renderCalendar();
      if ($('calDetail')) $('calDetail').innerHTML = '';
    });
    $('calGrid').addEventListener('click', function (e) {
      var cell = e.target.closest ? e.target.closest('[data-cal-day]') : null;
      if (!cell) return;
      showCalendarDay(Number(cell.getAttribute('data-cal-day')));
    });
    $('calDetail').addEventListener('click', function (e) {
      var card = e.target.closest ? e.target.closest('.card') : null;
      if (!card) return;
      var id = card.getAttribute('data-id');
      var found = state.cheques.filter(function (c) { return c.id === id; })[0];
      if (found) { $('calendarOverlay').hidden = true; openForm(found); }
    });

    $('settingsBtn').addEventListener('click', openSettings);
    $('infoClose').addEventListener('click', function () { $('infoOverlay').hidden = true; });
    $('infoOverlay').addEventListener('click', function (e) { if (e.target === $('infoOverlay')) $('infoOverlay').hidden = true; });
    var linkPrivacy = $('linkPrivacy'); if (linkPrivacy) linkPrivacy.addEventListener('click', function (e) { e.preventDefault(); openInfo('privacy'); });
    var linkTerms = $('linkTerms'); if (linkTerms) linkTerms.addEventListener('click', function (e) { e.preventDefault(); openInfo('terms'); });
    var linkAbout = $('linkAbout'); if (linkAbout) linkAbout.addEventListener('click', function (e) { e.preventDefault(); openInfo('about'); });
    var linkHelp = $('linkHelp'); if (linkHelp) linkHelp.addEventListener('click', function (e) { e.preventDefault(); var gb = $('guideBlock'); if (gb) { gb.open = true; gb.scrollIntoView({ behavior: 'smooth' }); } });
    $('settingsClose').addEventListener('click', function () {
      $('settingsOverlay').hidden = true;
      render();
    });
    $('settingsOverlay').addEventListener('click', function (e) {
      if (e.target === $('settingsOverlay')) {
        $('settingsOverlay').hidden = true;
        render();
      }
    });

    $('sCurrency').addEventListener('change', function (e) {
      state.settings.currency = e.target.value;
            saveAndRender();
      toast(t('totalsNow', { code: state.settings.currency }));
    });

    $('sBusinessName').addEventListener('input', function (e) {
      state.settings.businessName = String(e.target.value || '').trim();
      updateEyebrow();
    });
    $('sBusinessName').addEventListener('change', function (e) {
      state.settings.businessName = String(e.target.value || '').trim();
      e.target.value = state.settings.businessName;
      persist();
      updateEyebrow();
      toast(t('toastUpdated'));
    });

    $('sReminderDays').addEventListener('change', function (e) {
      var value = parseInt(e.target.value, 10);
      state.settings.reminderDays = isNaN(value) ? 3 : Math.max(0, Math.min(30, value));
      e.target.value = String(state.settings.reminderDays);
      persist();
    });

    $('pinSave').addEventListener('click', savePin);

    $('backupNow').addEventListener('click', function () {
      renderBackups();
      $('backupOverlay').hidden = false;
      $('backupOverlay').scrollTop = 0;
    });
    $('doBackup').addEventListener('click', function () {
      var name = makeBackup(true);
      renderBackups();
      toast(name ? t('toastBackupDone') : (hasBridge('backupNow') ? t('nothingToBackup') : t('toastNoBridge')));
    });
    $('backupClose').addEventListener('click', function () { $('backupOverlay').hidden = true; });
    $('backupOverlay').addEventListener('click', function (e) { if (e.target === $('backupOverlay')) $('backupOverlay').hidden = true; });
    $('backupList').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-backup]') : null;
      if (!btn) return;
      var name = btn.getAttribute('data-backup');
      if (!confirm(t('restore') + ': ' + name + '?')) return;
      restoreBackup(name);
    });

    $('trashBtn').addEventListener('click', function () {
      var box = $('trashList');
      if (box) box.hidden = !box.hidden;
    });
    $('trashList').addEventListener('click', function (e) {
      var restore = e.target.closest ? e.target.closest('[data-restore-trash]') : null;
      var purge = e.target.closest ? e.target.closest('[data-purge-trash]') : null;
      if (restore) restoreDeleted(restore.getAttribute('data-restore-trash'));
      if (purge) purgeDeleted(purge.getAttribute('data-purge-trash'));
    });

    $('ratesList').addEventListener('change', function (e) {
      var input = e.target.closest ? e.target.closest('[data-rate]') : null;
      if (!input) return;
      var code = input.getAttribute('data-rate');
      var value = parseFloat(input.value);
      if (!state.settings.rates) state.settings.rates = {};
      if (isNaN(value) || value <= 0) delete state.settings.rates[code];
      else state.settings.rates[code] = value;
            saveAndRender();
    });

    $('exportJson').addEventListener('click', exportJSON);
    $('exportEncrypted').addEventListener('click', exportEncryptedJSON);
    $('exportCsv').addEventListener('click', exportCSV);
    $('shareStatement').addEventListener('click', shareStatement);
    $('sharePdf').addEventListener('click', sharePDF);
  $('savePdf').addEventListener('click', savePDF);

    $('importBtn').addEventListener('click', function () {
      if (hasBridge('importFile')) {
        bridge().importFile();
      } else {
        $('fileInput').click();
      }
    });

    $('fileInput').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () { importText(String(reader.result || '')); };
      reader.readAsText(file);
      e.target.value = '';
    });

    $('clearAll').addEventListener('click', function () {
      if (state.cheques.length === 0) { toast(t('toastImportNothing')); return; }
      if (!confirm(t('confirmDeleteAll'))) return;
      state.cheques.forEach(function (c) {
        if (c.photo && hasBridge('deletePhoto')) {
          try { bridge().deletePhoto(c.photo); } catch (e) { /* ignore */ }
        }
      });
      state.cheques = [];
            saveAndRender();
      $('settingsOverlay').hidden = true;
      toast(t('toastDeleted'));
    });

    $('fAmount').addEventListener('blur', function (e) {
      var value = parseAmount(e.target.value);
      if (!isNaN(value) && value > 0) e.target.value = String(Math.round(value * 100) / 100);
      updateAmountWords();
    });
    $('fAmount').addEventListener('input', updateAmountWords);

    $('unlockBtn').addEventListener('click', tryUnlock);
    $('lockPin').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') tryUnlock();
    });
    $('bioBtn').addEventListener('click', function () {
      if (!hasBridge('authenticate')) return;
      try { bridge().authenticate(); } catch (e) { /* ignore */ }
    });

    var lockTimer = null;
    document.addEventListener('visibilitychange', function () {
      clearTimeout(lockTimer);
      if (document.hidden && lockEnabled()) {
        lockTimer = setTimeout(showLock, 10000);
      }
    });
  }

  function init() {
    load();
    fillCurrencySelects();
    bind();
    // applyLanguage renders the dashboard; the settings sheet fills itself on open.
    applyLanguage();
    if (lockEnabled()) showLock();
    else hideLock();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

