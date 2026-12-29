import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

const isNative = Capacitor.isNativePlatform();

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
  setSystemBarTheme,
  exportFile
};

if (isNative) {
  const applyNativeChrome = () => {
    const installBtn = document.getElementById('installBtn');
    if (installBtn) installBtn.style.display = 'none';

    const swStatus = document.getElementById('swStatusText');
    if (swStatus) {
      swStatus.textContent = 'Running natively via Capacitor (offline local storage)';
    }

    setSystemBarTheme(document.body.classList.contains('dark'));
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyNativeChrome, { once: true });
  } else {
    applyNativeChrome();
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
