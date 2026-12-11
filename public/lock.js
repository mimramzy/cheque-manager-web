'use strict';
  /* ---------- lock ---------- */
  function hashedPin(pin) {
    var text = state.settings.lockSalt + ':' + pin;
    if (hasBridge('hash')) {
      try { return String(bridge().hash(text)); } catch (e) { /* fall through */ }
    }
    var h = 5381;
    for (var i = 0; i < text.length; i++) h = (((h << 5) + h) ^ text.charCodeAt(i)) >>> 0;
    return 'browser-' + h.toString(16) + '-' + text.length;
  }

  function lockEnabled() { return !!(state.settings.lock && state.settings.lockHash); }

  function showLock() {
    if (!lockEnabled()) return;
    $('lockScreen').hidden = false;
    $('lockPin').value = '';
    $('lockError').hidden = true;
    var bio = hasBridge('authenticate') && (!hasBridge('biometricAvailable') || String(bridge().biometricAvailable()) === 'true');
    $('bioBtn').hidden = !bio;
    setTimeout(function () { $('lockPin').focus(); }, 120);
  }

  function hideLock() { $('lockScreen').hidden = true; }

  function tryUnlock() {
    var pin = $('lockPin').value;
    if (!pin) return;
    if (hashedPin(pin) === state.settings.lockHash) {
      hideLock();
      $('lockPin').value = '';
    } else {
      $('lockError').textContent = t('wrongPin');
      $('lockError').hidden = false;
      $('lockPin').select();
    }
  }

  window.onAuthResult = function (ok) {
    if (ok) hideLock();
  };

  /* ---------- language ---------- */
  function applyLanguage() {
    document.documentElement.lang = 'en';
    document.title = t('appName');

    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute('data-i18n');
      if (key) nodes[i].textContent = t(key);
    }
    var phs = document.querySelectorAll('[data-i18n-ph]');
    for (i = 0; i < phs.length; i++) {
      var ph = phs[i].getAttribute('data-i18n-ph');
      if (ph) phs[i].setAttribute('placeholder', t(ph));
    }
    var arias = document.querySelectorAll('[data-i18n-aria]');
    for (i = 0; i < arias.length; i++) {
      var aria = arias[i].getAttribute('data-i18n-aria');
      if (aria) arias[i].setAttribute('aria-label', t(aria));
    }
    render();
    if ($('dirSeg')) syncDirectionUI();
    if ($('formTitle')) {
      $('formTitle').textContent = state.editingId ? t('editCheque') : t('newCheque');
    }
  }

