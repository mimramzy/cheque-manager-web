'use strict';
  /* ---------- settings sheet ---------- */
  function setSwitch(el, on) { el.setAttribute('aria-checked', on ? 'true' : 'false'); }

  function renderSettings() {
    $('sCurrency').value = state.settings.currency;
    if (document.activeElement !== $('sBusinessName')) $('sBusinessName').value = state.settings.businessName || '';
    if (document.activeElement !== $('sReminderDays')) $('sReminderDays').value = String(state.settings.reminderDays);
    state.settings.reminders = true;
    state.settings.autoBackup = true;
    $('sReminderDays').disabled = false;
    $('pinPanel').hidden = false;
    $('sPin').value = '';
    $('sPin2').value = '';
    renderBackups();
    renderTrash();
    renderRates();
  }

  function openSettings() {
    renderSettings();
    $('settingsOverlay').hidden = false;
    $('settingsOverlay').scrollTop = 0;
  }

  var INFO_PAGES = {
    privacy: {
      title: 'Privacy Policy',
      html: '<h2>Privacy Policy</h2>' +
        '<p>Cheque Manager (“the App”) is an offline application. All data you enter, including cheque details, photos, and backups, is stored only on your device. We do not collect, transmit, or store your personal data on any server.</p>' +
        '<h3>Information we collect</h3>' +
        '<p>None. The App does not require an account, an internet connection, or any personal information to function. No analytics, tracking, or telemetry is performed.</p>' +
        '<h3>Third-party advertising</h3>' +
        '<p>If advertising is enabled in a future version, third-party vendors, including Google, may use cookies or similar technologies to serve ads based on your visits to this and other apps. You may opt out of personalised advertising through your device settings or the vendor’s opt-out tools. This Privacy Policy will be updated before any such change.</p>' +
        '<h3>Data storage and security</h3>' +
        '<p>Data is stored in the device’s local storage. You are responsible for keeping backups, which the App can create on demand or automatically on a daily basis. We cannot recover data lost from a device.</p>' +
        '<h3>Children’s privacy</h3>' +
        '<p>The App is not directed to children under 13 and does not knowingly collect information from children.</p>' +
        '<h3>Changes to this policy</h3>' +
        '<p>This policy may be updated from time to time. The latest version is always available in the App. Continued use of the App after changes constitutes acceptance of the updated policy.</p>' +
        '<h3>Contact</h3>' +
        '<p>For questions about this policy, contact the developer through the app store listing or the support channel provided with the App.</p>'
    },
    terms: {
      title: 'Terms of Service',
      html: '<h2>Terms of Service</h2>' +
        '<p>By using Cheque Manager you agree to these terms. If you do not agree, do not use the App.</p>' +
        '<h3>Use of the App</h3>' +
        '<p>The App is provided for personal and business record-keeping of cheques. You are responsible for the accuracy of the data you enter and for any decisions made based on it.</p>' +
        '<h3>No warranty</h3>' +
        '<p>The App is provided “as is” without warranties of any kind, express or implied, including fitness for a particular purpose or non-infringement. The developer is not liable for any loss, damage, or expense arising from the use of the App, including data loss.</p>' +
        '<h3>Data and backups</h3>' +
        '<p>You are solely responsible for backing up your data. The App offers manual and automatic backup features; using them is recommended.</p>' +
        '<h3>Prohibited use</h3>' +
        '<p>You may not reverse engineer, redistribute, or use the App for unlawful purposes.</p>' +
        '<h3>Changes</h3>' +
        '<p>These terms may be updated. Continued use after changes constitutes acceptance.</p>'
    },
    about: {
      title: 'About Cheque Manager',
      html: '<h2>About Cheque Manager</h2>' +
        '<p>Cheque Manager is a fully offline Android application for tracking issued and received cheques. It helps individuals and small businesses keep a clear record of pending, cleared, bounced and cancelled cheques, with reminders, reports and backups.</p>' +
        '<h3>Features</h3>' +
        '<ul>' +
        '<li>Record issued and received cheques with amounts, currencies, banks and dates.</li>' +
        '<li>Track status: Pending, Overdue, Cleared, Bounced, Cancelled.</li>' +
        '<li>Filter, sort and search your cheques.</li>' +
        '<li>Automatic reminders before due dates.</li>' +
        '<li>Save or share PDF reports with totals and a cheque table.</li>' +
        '<li>Automatic daily backups and manual export/import.</li>' +
        '<li>Optional PIN and fingerprint app lock.</li>' +
        '</ul>' +
        '<h3>Privacy</h3>' +
        '<p>All data stays on your device. No account, no internet connection, and no data collection.</p>' +
        '<h3>Version</h3>' +
        '<p>Cheque Manager 1.9 · offline</p>' +
        '<h3>Contact</h3>' +
        '<p>Support and feedback are available through the app store listing for this application.</p>'
    }
  };

  function openInfo(key) {
    var page = INFO_PAGES[key];
    if (!page) return;
    $('infoTitle').textContent = page.title;
    $('infoBody').innerHTML = page.html;
    $('infoOverlay').hidden = false;
    $('infoOverlay').scrollTop = 0;
  }

  function savePin() {
    var pin = $('sPin').value.trim();
    var pin2 = $('sPin2').value.trim();
    var wantOn = !lockEnabled();

    if (wantOn) {
      if (pin.length < 4) { toast(t('pinShort')); return; }
      if (pin !== pin2) { toast(t('pinMismatch')); return; }
      var salt = String(Date.now()) + Math.random().toString(36).slice(2, 8);
      state.settings.lockSalt = salt;
      state.settings.lockHash = hashedPin(pin);
      state.settings.lock = true;
      persist();
      toast(t('toastPinSaved'));
    } else {
      if (!state.settings.lockHash || hashedPin(pin) !== state.settings.lockHash) {
        toast(t('wrongPin'));
        return;
      }
      state.settings.lock = false;
      state.settings.lockHash = '';
      state.settings.lockSalt = '';
      persist();
      toast(t('toastPinOff'));
    }
    renderSettings();
  }

