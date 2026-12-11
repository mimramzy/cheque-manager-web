'use strict';
  /* ---------- form ---------- */
  function fillCurrencySelects() {
    var options = CURRENCIES.map(function (c) {
      return '<option value="' + c.code + '">' + c.code + ' — ' + c.name + '</option>';
    }).join('');
    $('fCurrency').innerHTML = options;
    $('sCurrency').innerHTML = options;
    $('fCurrency').value = state.settings.currency;
    $('sCurrency').value = state.settings.currency;
  }

  function setPhotoPreview() {
    var photo = state.photoRemoved ? '' : state.pendingPhoto;
    var preview = $('photoPreview');
    if (photo) {
      $('photoImg').src = photoSrc(photo);
      preview.hidden = false;
      $('photoCamera').querySelector('span').textContent = t('retakePhoto');
    } else {
      $('photoImg').removeAttribute('src');
      preview.hidden = true;
      $('photoCamera').querySelector('span').textContent = t('takePhoto');
    }
  }

  function renderHistory(cheque) {
    var block = $('historyBlock');
    if (!cheque || !cheque.history || !cheque.history.length) {
      block.hidden = true;
      $('historyList').innerHTML = '';
      return;
    }
    block.hidden = false;
    $('historyList').innerHTML = cheque.history.slice().reverse().map(function (h) {
      var text = t(h.status) + ' · ' + new Date(h.at).toLocaleString(undefined, {
        day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
      });
      if (h.note) text += ' · ' + h.note;
      return '<li>' + esc(text) + '</li>';
    }).join('');
  }

  function toggleBounceField() {
    $('bounceField').hidden = $('fStatus').value !== 'bounced';
  }

  function formDirection() {
    var active = $('dirSeg').querySelector('.seg-btn.active');
    return active && active.getAttribute('data-dir') === 'in' ? 'in' : 'out';
  }

  function syncDirectionUI() {
    var dir = formDirection();
    $('partnerLabel').textContent = dir === 'in' ? t('customer') : t('partner');
    $('fPartner').setAttribute('placeholder', dir === 'in' ? t('customerPh') : t('partnerPh'));
  }

  function setFormDirection(dir) {
    var wanted = dir === 'in' ? 'in' : 'out';
    var buttons = $('dirSeg').querySelectorAll('.seg-btn');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle('active', buttons[i].getAttribute('data-dir') === wanted);
    }
    syncDirectionUI();
  }

  function openForm(cheque) {
    state.editingId = cheque ? cheque.id : null;
    state.pendingPhoto = cheque ? (cheque.photo || '') : '';
    state.originalPhoto = state.pendingPhoto;
    state.photoRemoved = false;

    $('formTitle').textContent = cheque ? t('editCheque') : t('newCheque');
    $('formError').hidden = true;
    $('deleteBtn').hidden = !cheque;
    $('fBounceReason').value = cheque ? (cheque.bounceReason || '') : '';
    setFormDirection(cheque ? (cheque.direction || 'out') : 'out');

    if (cheque) {
      $('fPartner').value = cheque.partner || '';
      $('fAmount').value = cheque.amount != null ? String(cheque.amount) : '';
      $('fCurrency').value = cheque.currency || state.settings.currency;
      $('fNumber').value = cheque.number || '';
      $('fBank').value = cheque.bank || '';
      $('fIssueDate').value = cheque.issueDate || '';
      $('fDueDate').value = cheque.dueDate || '';
      $('fStatus').value = cheque.status || 'pending';
      $('fNotes').value = cheque.notes || '';
    } else {
      $('fPartner').value = '';
      $('fAmount').value = '';
      $('fCurrency').value = state.settings.currency;
      $('fNumber').value = '';
      $('fBank').value = '';
      $('fIssueDate').value = todayISO();
      $('fDueDate').value = addDaysISO(30);
      $('fStatus').value = 'pending';
      $('fNotes').value = '';
    }

    renderHistory(cheque);
    toggleBounceField();
    setPhotoPreview();
    updateAmountWords();
    $('formOverlay').hidden = false;
    $('formOverlay').scrollTop = 0;
  }

  function closeForm() {
    if (state.pendingPhoto && state.pendingPhoto !== state.originalPhoto && hasBridge('deletePhoto')) {
      try { bridge().deletePhoto(state.pendingPhoto); } catch (e) { /* ignore */ }
    }
    state.pendingPhoto = '';
    state.originalPhoto = '';
    state.photoRemoved = false;
    $('formOverlay').hidden = true;
    state.editingId = null;
  }

  function saveForm() {
    var partner = $('fPartner').value.trim();
    var amount = parseAmount($('fAmount').value);
    var err = $('formError');

    if (!partner) {
      err.textContent = t('errPartner');
      err.hidden = false;
      return;
    }
    if (isNaN(amount) || amount <= 0) {
      err.textContent = t('errAmount');
      err.hidden = false;
      return;
    }
    var issueDate = $('fIssueDate').value || '';
    var dueDate = $('fDueDate').value || issueDate;
    if (issueDate && dueDate && dueDate < issueDate) {
      err.textContent = t('errDates');
      err.hidden = false;
      return;
    }
    err.hidden = true;

    var status = $('fStatus').value;
    var currency = $('fCurrency').value || state.settings.currency;
    var number = $('fNumber').value.trim();
    var bank = $('fBank').value.trim();

    if (number) {
      var duplicate = state.cheques.some(function (c) {
        return c.id !== state.editingId && c.number === number && (c.bank || '') === bank &&
          (c.currency || currency) === currency && (c.direction || 'out') === formDirection();
      });
      if (duplicate && !confirm(t('duplicateNumberWarn'))) return;
      if (!/^\d+$/.test(number) && !confirm(t('nonNumericWarn'))) return;
    }

    var base = {
      partner: partner,
      amount: Math.round(amount * 100) / 100,
      currency: currency,
      number: number,
      bank: bank,
      issueDate: issueDate,
      dueDate: dueDate,
      status: status,
      direction: formDirection(),
      notes: $('fNotes').value.trim(),
      bounceReason: status === 'bounced' ? $('fBounceReason').value.trim() : '',
      photo: state.photoRemoved ? '' : (state.pendingPhoto || '')
    };

    if (state.originalPhoto && state.originalPhoto !== base.photo && hasBridge('deletePhoto')) {
      try { bridge().deletePhoto(state.originalPhoto); } catch (e) { /* ignore */ }
    }
    state.originalPhoto = base.photo;

    var now = Date.now();
    var wasEditing = !!state.editingId;

    if (wasEditing) {
      for (var i = 0; i < state.cheques.length; i++) {
        if (state.cheques[i].id === state.editingId) {
          var old = state.cheques[i];
          var oldStatus = old.status;
          for (var key in base) old[key] = base[key];
          old.updatedAt = now;
          if (oldStatus !== status) {
            old.history = old.history || [];
            old.history.push({ status: status, at: now, note: base.bounceReason });
          }
          old.clearedDate = status === 'cleared' ? todayISO() : '';
          break;
        }
      }
    } else {
      var item = {};
      for (var k in base) item[k] = base[k];
      item.id = uid();
      item.createdAt = now;
      item.updatedAt = now;
      item.history = [{ status: status, at: now }];
      item.clearedDate = status === 'cleared' ? todayISO() : '';
      state.cheques.push(item);
    }

    persist();
    closeForm();
    render();
    toast(wasEditing ? t('toastUpdated') : t('toastAdded'));
  }

  function deleteCurrent() {
    if (!state.editingId) return;
    if (!confirm(t('confirmDelete'))) return;
    var removed = null;
    state.cheques = state.cheques.filter(function (c) {
      if (c.id === state.editingId) { removed = c; return false; }
      return true;
    });
    if (removed) {
      removed.deletedAt = Date.now();
      state.trash.unshift(removed);
      if (state.trash.length > 30) state.trash = state.trash.slice(0, 30);
    }
    persist();
    closeForm();
    render();
    toast(t('toastDeleted'));
  }

  function restoreDeleted(id) {
    var found = null;
    state.trash = state.trash.filter(function (c) {
      if (c.id === id) { found = c; return false; }
      return true;
    });
    if (found) {
      delete found.deletedAt;
      state.cheques.push(found);
            saveAndRender();
      toast(t('toastRestored'));
    }
    renderTrash();
  }

  function purgeDeleted(id) {
    var removed = null;
    state.trash = state.trash.filter(function (c) {
      if (c.id === id) { removed = c; return false; }
      return true;
    });
    if (removed && removed.photo && hasBridge('deletePhoto')) {
      try { bridge().deletePhoto(removed.photo); } catch (e) { /* ignore */ }
    }
    persist();
    renderTrash();
  }

