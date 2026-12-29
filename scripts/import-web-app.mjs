import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC_DIR = path.resolve(ROOT, process.argv[2] || 'pwa-source');
const PUBLIC_DIR = path.join(ROOT, 'public');

const srcIndex = path.join(SRC_DIR, 'index.html');
if (!fs.existsSync(srcIndex)) {
  console.error(`Could not find ${srcIndex}.`);
  process.exit(1);
}

fs.mkdirSync(PUBLIC_DIR, { recursive: true });
for (const entry of ['manifest.json', 'sw.js', 'icons']) {
  const from = path.join(SRC_DIR, entry);
  const to = path.join(PUBLIC_DIR, entry);
  if (fs.existsSync(from)) {
    fs.cpSync(from, to, { recursive: true, force: true });
  }
}

let html = fs.readFileSync(srcIndex, 'utf8');

function replaceRequired(source, search, replacement, label) {
  if (!source.includes(search)) {
    throw new Error(`Patch anchor not found for "${label}".`);
  }
  return source.replace(search, replacement);
}

// 1. Relax file input accept filter so Android file pickers never gray out .json backups
html = replaceRequired(
  html,
  'accept="application/json,.json"',
  'accept="*/*"',
  'JSON file picker accept'
);

// 2. Allow full-bleed layout on wider Android phones and foldables before switching to desktop frame
html = html.replaceAll('@media (min-width: 500px)', '@media (min-width: 680px)');
html = html.replaceAll('max-width: 460px;', 'max-width: 600px;');

// 3. Upgrade Privacy & Reminders card with offline Android notification controls
const notifHtmlAnchor = `          <div class="setting-row">
            <div>
              <div class="setting-label">Test Browser Notification</div>
              <div class="setting-desc">Local preview only (no push server)</div>
            </div>
            <button id="testNotifBtn" class="btn btn-sm" type="button">Test</button>
          </div>
        </div>`;

const notifHtmlPatched = `          <div class="setting-row">
            <div>
              <div class="setting-label">Android Scheduled Alerts</div>
              <div class="setting-desc">Offline lock-screen reminders (no internet needed)</div>
            </div>
            <label class="switch">
              <input type="checkbox" id="notifEnabledToggle" />
              <span class="slider"></span>
            </label>
          </div>
          <div class="setting-row">
            <div>
              <div class="setting-label">Reminder Time</div>
              <div class="setting-desc">Local time for scheduled alerts</div>
            </div>
            <input type="time" id="notifTimeInput" class="input" style="width:118px; text-align:center;" value="09:00" />
          </div>
          <div class="setting-row">
            <div>
              <div class="setting-label">Period Due-Day Alert</div>
              <div class="setting-desc">Also notify on the predicted start date</div>
            </div>
            <label class="switch">
              <input type="checkbox" id="notifPeriodStartToggle" checked />
              <span class="slider"></span>
            </label>
          </div>
          <div class="setting-row">
            <div>
              <div class="setting-label">Fertile Window Alert</div>
              <div class="setting-desc">Notify at estimated fertile window start</div>
            </div>
            <label class="switch">
              <input type="checkbox" id="notifFertileToggle" />
              <span class="slider"></span>
            </label>
          </div>
          <div class="setting-row">
            <div>
              <div class="setting-label">Discreet Lock-Screen Text</div>
              <div class="setting-desc">Hide cycle terms in alert titles &amp; messages</div>
            </div>
            <label class="switch">
              <input type="checkbox" id="notifDiscreetToggle" checked />
              <span class="slider"></span>
            </label>
          </div>
          <div class="setting-row">
            <div>
              <div class="setting-label">Test Notification</div>
              <div class="setting-desc" id="notifScheduleStatus">Offline alerts off</div>
            </div>
            <button id="testNotifBtn" class="btn btn-sm" type="button">Test</button>
          </div>
        </div>`;

html = replaceRequired(html, notifHtmlAnchor, notifHtmlPatched, 'Privacy & Reminders HTML');

// 4. Sync Capacitor SystemBars style whenever Light/Dark theme toggles
const themeAnchor = `        icon.innerHTML = state.darkMode
          ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'
          : '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
      }`;
const themePatched = `        icon.innerHTML = state.darkMode
          ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'
          : '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
        window.LunaNative?.setSystemBarTheme(!!state.darkMode);
      }`;
html = replaceRequired(html, themeAnchor, themePatched, 'applyTheme SystemBars sync');

// 5. Add reminder scheduling helpers & trigger reschedule whenever state is saved
const saveAnchor = `      function saveState() {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch {
          showToast('Storage full — please export a JSON backup.');
        }
      }`;

const savePatched = `      function getNotifPrefs() {
        if (!state.notifications || typeof state.notifications !== 'object') {
          state.notifications = {
            enabled: false,
            time: '09:00',
            periodStart: true,
            fertileWindow: false,
            discreet: true
          };
        }
        return state.notifications;
      }

      function buildNativeReminderEvents() {
        const prefs = getNotifPrefs();
        const [hh, mm] = String(prefs.time || '09:00').split(':').map((n) => Number(n));
        const hour = Number.isFinite(hh) ? Math.min(23, Math.max(0, hh)) : 9;
        const minute = Number.isFinite(mm) ? Math.min(59, Math.max(0, mm)) : 0;
        const multi = state.profiles.length > 1;
        const events = [];

        const makeTimestamp = (ymd) => {
          const d = parseYMD(ymd);
          d.setHours(hour, minute, 0, 0);
          return d.getTime();
        };

        state.profiles.forEach((profile, pIdx) => {
          const stats = computeCycleStats(profile);
          if (!stats.hasData || !stats.lastCluster) return;
          const baseId = 1000 + pIdx * 20;
          const rDays = Math.min(7, Math.max(0, Number(profile.reminderDays ?? 2)));
          const ovOffset = Math.max(8, stats.effectiveCycle - 14);
          const labelPrefix = multi ? (profile.name + ': ') : '';

          for (let c = 0; c <= 2; c++) {
            const cStart = addDays(stats.lastCluster.start, stats.effectiveCycle * (c + 1));

            if (rDays > 0) {
              const advanceDate = addDays(cStart, -rDays);
              events.push({
                id: baseId + c * 3 + 1,
                atMs: makeTimestamp(advanceDate),
                title: prefs.discreet ? 'LunaCycle Check-in' : 'Upcoming Period Reminder',
                body: prefs.discreet
                  ? (labelPrefix + 'Check-in reminder in ' + rDays + ' day' + (rDays === 1 ? '' : 's') + '.')
                  : (labelPrefix + 'Estimated period in ' + rDays + ' day' + (rDays === 1 ? '' : 's') + ' (' + prettyDate(cStart) + ').')
              });
            }

            if (prefs.periodStart) {
              events.push({
                id: baseId + c * 3 + 2,
                atMs: makeTimestamp(cStart),
                title: prefs.discreet ? 'LunaCycle Check-in' : 'Period Estimated Today',
                body: prefs.discreet
                  ? (labelPrefix + 'Reminder scheduled for today.')
                  : (labelPrefix + 'Period is estimated to start today.')
              });
            }

            if (prefs.fertileWindow) {
              const fStart = addDays(stats.lastCluster.start, stats.effectiveCycle * c + ovOffset - 5);
              events.push({
                id: baseId + c * 3 + 3,
                atMs: makeTimestamp(fStart),
                title: prefs.discreet ? 'LunaCycle Check-in' : 'Fertile Window Estimate',
                body: prefs.discreet
                  ? (labelPrefix + 'Mid-cycle check-in for today.')
                  : (labelPrefix + 'Estimated fertile window begins today.')
              });
            }
          }
        });

        return events;
      }

      let notifSyncTimer = null;
      function syncNativeReminders(promptForPermission = false) {
        const statusEl = document.getElementById('notifScheduleStatus');
        const prefs = getNotifPrefs();

        if (!window.LunaNative?.hasLocalNotifs) {
          if (statusEl) statusEl.textContent = 'Browser preview (scheduled alerts run in Android APK)';
          return;
        }

        clearTimeout(notifSyncTimer);
        const run = async () => {
          const res = await window.LunaNative.syncScheduledReminders(
            buildNativeReminderEvents(),
            { enabled: !!prefs.enabled, promptForPermission }
          );
          if (!statusEl) return;
          if (!prefs.enabled) {
            statusEl.textContent = 'Offline alerts off';
          } else if (res.permission === 'denied') {
            statusEl.textContent = 'Permission blocked — enable in Android Settings';
          } else if (res.error) {
            statusEl.textContent = 'Could not schedule alerts';
          } else if (res.scheduled > 0) {
            statusEl.textContent = res.scheduled + ' alert' + (res.scheduled === 1 ? '' : 's') + ' scheduled'
              + (res.inexact ? ' (approximate time)' : '');
          } else {
            statusEl.textContent = 'Log a period to schedule upcoming alerts';
          }
        };

        if (promptForPermission) {
          run();
        } else {
          notifSyncTimer = setTimeout(run, 250);
        }
      }

      function saveState() {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch {
          showToast('Storage full — please export a JSON backup.');
        }
        syncNativeReminders(false);
      }`;

html = replaceRequired(html, saveAnchor, savePatched, 'saveState + reminder helpers');

// 6. Populate notification toggle controls inside renderSettings
const renderSettingsAnchor = `        document.getElementById('reminderDaysInput').value = profile.reminderDays ?? 2;`;
const renderSettingsPatched = `        document.getElementById('reminderDaysInput').value = profile.reminderDays ?? 2;
        const nPrefs = getNotifPrefs();
        document.getElementById('notifEnabledToggle').checked = !!nPrefs.enabled;
        document.getElementById('notifTimeInput').value = nPrefs.time || '09:00';
        document.getElementById('notifPeriodStartToggle').checked = nPrefs.periodStart !== false;
        document.getElementById('notifFertileToggle').checked = !!nPrefs.fertileWindow;
        document.getElementById('notifDiscreetToggle').checked = nPrefs.discreet !== false;`;
html = replaceRequired(html, renderSettingsAnchor, renderSettingsPatched, 'renderSettings notification prefs');

// 7. Route exports through @capacitor/filesystem + @capacitor/share on native Android
const downloadAnchor = `      function downloadBlob(content, filename, type) {
        const blob = new Blob([content], { type });`;
const downloadPatched = `      function downloadBlob(content, filename, type) {
        if (window.LunaNative?.isNative) {
          window.LunaNative.exportFile(filename, content, type)
            .catch(() => showToast('Could not save or share backup file'));
          return;
        }
        const blob = new Blob([content], { type });`;
html = replaceRequired(html, downloadAnchor, downloadPatched, 'downloadBlob native export');

// 8. Wire notification preference listeners + native 5-second test alert
const notifAnchor = `      document.getElementById('testNotifBtn').addEventListener('click', async () => {
        if (!('Notification' in window)) {`;
const notifPatched = `      document.getElementById('notifEnabledToggle').addEventListener('change', (e) => {
        const prefs = getNotifPrefs();
        prefs.enabled = e.target.checked;
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
        syncNativeReminders(prefs.enabled);
        showToast(prefs.enabled ? 'Scheduling offline reminders…' : 'Offline reminders turned off');
      });
      document.getElementById('notifTimeInput').addEventListener('change', (e) => {
        getNotifPrefs().time = e.target.value || '09:00';
        saveState();
        showToast('Reminder time updated');
      });
      document.getElementById('notifPeriodStartToggle').addEventListener('change', (e) => {
        getNotifPrefs().periodStart = e.target.checked;
        saveState();
      });
      document.getElementById('notifFertileToggle').addEventListener('change', (e) => {
        getNotifPrefs().fertileWindow = e.target.checked;
        saveState();
      });
      document.getElementById('notifDiscreetToggle').addEventListener('change', (e) => {
        getNotifPrefs().discreet = e.target.checked;
        saveState();
      });

      document.getElementById('testNotifBtn').addEventListener('click', async () => {
        if (window.LunaNative?.hasLocalNotifs) {
          try {
            const res = await window.LunaNative.sendTestNotification({
              discreet: getNotifPrefs().discreet !== false
            });
            if (res.sent) {
              showToast('Test alert scheduled — lock your screen (fires in ~5s)');
            } else {
              showToast('Allow notifications in Android Settings first');
            }
          } catch {
            showToast('Could not schedule test alert');
          }
          return;
        }
        if (!('Notification' in window)) {`;
html = replaceRequired(html, notifAnchor, notifPatched, 'testNotifBtn + reminder controls');

// 9. Avoid registering service worker inside the native Capacitor WebView + initial sync
const swAnchor = `      const swStatus = document.getElementById('swStatusText');
      if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {`;
const swPatched = `      const swStatus = document.getElementById('swStatusText');
      if (window.LunaNative?.isNative) {
        swStatus.textContent = 'Running natively via Capacitor (offline local storage & alerts)';
      } else if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {`;
html = replaceRequired(html, swAnchor, swPatched, 'service worker native guard');

const initAnchor = `      // Init
      applyTheme();
      renderAll();`;
const initPatched = `      // Init
      applyTheme();
      renderAll();
      setTimeout(() => syncNativeReminders(false), 600);`;
html = replaceRequired(html, initAnchor, initPatched, 'initial reminder sync');

// 10. Load Capacitor bridge module
if (!html.includes('/src/native-bridge.js')) {
  html = replaceRequired(
    html,
    '</body>',
    '  <script type="module" src="/src/native-bridge.js"></script>\n</body>',
    'inject native-bridge module'
  );
}

fs.writeFileSync(path.join(ROOT, 'index.html'), html, 'utf8');
console.log('Imported and patched LunaCycle web app with offline notifications.');
