import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { LocalNotifications } from '@capacitor/local-notifications';

const isNative = Capacitor.isNativePlatform();
const hasLocalNotifs = isNative && Capacitor.isPluginAvailable('LocalNotifications');
const CHANNEL_ID = 'lunacycle-reminders';
const TEST_NOTIF_ID = 9999;

let channelReady = false;

async function setSystemBarTheme(dark) {
  if (!isNative) return;
  try {
    await SystemBars.setStyle({
      style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light
    });
  } catch (err) {
    console.warn('SystemBars.setStyle failed:', err);
  }
}

async function ensureNotificationChannel() {
  if (!hasLocalNotifs || channelReady) return;
  try {
    await LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: 'Cycle Reminders',
      description: 'Offline reminders for predicted periods and fertile windows',
      importance: 4,
      vibration: true
    });
    channelReady = true;
  } catch (err) {
    console.warn('createChannel failed:', err);
  }
}

async function getNotificationPermissionState() {
  if (!hasLocalNotifs) return 'unavailable';
  try {
    const res = await LocalNotifications.checkPermissions();
    return res?.display || 'prompt';
  } catch {
    return 'prompt';
  }
}

async function cancelManagedReminders() {
  if (!hasLocalNotifs) return;
  try {
    const pending = await LocalNotifications.getPending();
    const list = Array.isArray(pending?.notifications) ? pending.notifications : [];
    const managed = list
      .filter((n) => typeof n.id === 'number' && n.id !== TEST_NOTIF_ID)
      .map((n) => ({ id: n.id }));
    if (managed.length > 0) {
      await LocalNotifications.cancel({ notifications: managed });
    }
  } catch (err) {
    console.warn('cancelManagedReminders failed:', err);
  }
}

async function syncScheduledReminders(events, options = {}) {
  const { enabled = false, promptForPermission = false } = options;

  if (!hasLocalNotifs) {
    return { available: false, enabled, permission: 'unavailable', scheduled: 0, inexact: false };
  }

  await ensureNotificationChannel();

  let permission = await getNotificationPermissionState();
  if (enabled && permission !== 'granted' && promptForPermission) {
    try {
      const req = await LocalNotifications.requestPermissions();
      permission = req?.display || permission;
    } catch (err) {
      console.warn('requestPermissions failed:', err);
    }
  }

  await cancelManagedReminders();

  if (!enabled || permission !== 'granted') {
    return { available: true, enabled, permission, scheduled: 0, inexact: false };
  }

  const nowMs = Date.now();
  const validEvents = (Array.isArray(events) ? events : [])
    .filter((ev) => ev && Number.isFinite(ev.atMs) && ev.atMs > nowMs + 30000)
    .sort((a, b) => a.atMs - b.atMs)
    .slice(0, 60);

  if (validEvents.length === 0) {
    return { available: true, enabled: true, permission, scheduled: 0, inexact: false };
  }

  const notifications = validEvents.map((ev) => ({
    id: ev.id, // positive 32-bit int
    title: ev.title,
    body: ev.body,
    channelId: CHANNEL_ID,
    smallIcon: 'ic_stat_lunacycle',
    iconColor: '#C95F78',
    autoCancel: true,
    schedule: {
      at: new Date(ev.atMs),
      allowWhileIdle: true
    },
    extra: {
      targetTab: 'today'
    }
  }));

  try {
    const result = await LocalNotifications.schedule({ notifications });
    return {
      available: true,
      enabled: true,
      permission,
      scheduled: notifications.length,
      inexact: Boolean(result?.warning)
    };
  } catch (err) {
    console.error('LocalNotifications.schedule failed:', err);
    return {
      available: true,
      enabled: true,
      permission,
      scheduled: 0,
      inexact: false,
      error: String(err?.message || err)
    };
  }
}

async function sendTestNotification({ discreet = true } = {}) {
  if (!hasLocalNotifs) {
    throw new Error('LocalNotifications plugin unavailable');
  }
  await ensureNotificationChannel();

  let permission = await getNotificationPermissionState();
  if (permission !== 'granted') {
    const req = await LocalNotifications.requestPermissions();
    permission = req?.display || 'denied';
  }
  if (permission !== 'granted') {
    return { sent: false, permission };
  }

  await LocalNotifications.cancel({ notifications: [{ id: TEST_NOTIF_ID }] }).catch(() => {});

  const result = await LocalNotifications.schedule({
    notifications: [
      {
        id: TEST_NOTIF_ID,
        title: discreet ? 'LunaCycle Check-in' : 'LunaCycle Reminder Test',
        body: discreet
          ? 'Offline reminders are working on this phone.'
          : 'Cycle alerts are ready. This fires offline even when the app is closed.',
        channelId: CHANNEL_ID,
        smallIcon: 'ic_stat_lunacycle',
        iconColor: '#C95F78',
        autoCancel: true,
        schedule: {
          at: new Date(Date.now() + 5000),
          allowWhileIdle: true
        },
        extra: {
          targetTab: 'today'
        }
      }
    ]
  });

  return { sent: true, permission, inexact: Boolean(result?.warning) };
}

async function exportFile(filename, content, mimeType = 'application/octet-stream') {
  if (!isNative) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 500);
    return true;
  }

  try {
    await Filesystem.writeFile({
      path: filename,
      data: content,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
      recursive: true
    });
    const { uri } = await Filesystem.getUri({
      directory: Directory.Cache,
      path: filename
    });
    await Share.share({
      title: filename,
      dialogTitle: 'Save or share LunaCycle backup',
      url: uri
    });
    return true;
  } catch (err) {
    const msg = String(err?.message || '');
    if (msg.toLowerCase().includes('cancel')) {
      return false;
    }
    console.error('Native backup export failed:', err);
    throw err;
  }
}

window.LunaNative = {
  isNative,
  hasLocalNotifs,
  setSystemBarTheme,
  exportFile,
  syncScheduledReminders,
  sendTestNotification,
  getNotificationPermissionState
};

if (isNative) {
  const applyNativeChrome = () => {
    const installBtn = document.getElementById('installBtn');
    if (installBtn) installBtn.style.display = 'none';

    const swStatus = document.getElementById('swStatusText');
    if (swStatus) {
      swStatus.textContent = 'Running natively via Capacitor (offline local storage & alerts)';
    }

    setSystemBarTheme(document.body.classList.contains('dark'));
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyNativeChrome, { once: true });
  } else {
    applyNativeChrome();
  }

  if (hasLocalNotifs) {
    ensureNotificationChannel();
    LocalNotifications.addListener('localNotificationActionPerformed', () => {
      // Never bypass PIN lock when a notification is tapped
      const pinOverlay = document.getElementById('pinOverlay');
      if (pinOverlay && pinOverlay.classList.contains('open')) return;
      document.querySelector('.nav-btn[data-tab="today"]')?.click();
    });
  }

  App.addListener('backButton', () => {
    const pinOverlay = document.getElementById('pinOverlay');
    if (pinOverlay && pinOverlay.classList.contains('open')) {
      const cancelBtn = document.getElementById('pinCancelBtn');
      if (cancelBtn && cancelBtn.style.visibility !== 'hidden') {
        cancelBtn.click();
        return;
      }
      App.exitApp();
      return;
    }

    const logModal = document.getElementById('logModal');
    if (logModal && logModal.classList.contains('open')) {
      document.getElementById('closeLogModalBtn')?.click();
      return;
    }

    const installModal = document.getElementById('installModal');
    if (installModal && installModal.classList.contains('open')) {
      document.getElementById('closeInstallModalBtn')?.click();
      return;
    }

    const todayView = document.getElementById('view-today');
    if (todayView && !todayView.classList.contains('active')) {
      document.querySelector('.nav-btn[data-tab="today"]')?.click();
      return;
    }

    App.exitApp();
  });
}
