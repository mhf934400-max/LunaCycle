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

// 3. Sync Capacitor SystemBars style whenever Light/Dark theme toggles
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

// 4. Route exports through @capacitor/filesystem + @capacitor/share on native Android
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

// 5. Handle reminder test button gracefully inside native Capacitor build
const notifAnchor = `      document.getElementById('testNotifBtn').addEventListener('click', async () => {
        if (!('Notification' in window)) {`;
const notifPatched = `      document.getElementById('testNotifBtn').addEventListener('click', async () => {
        if (window.LunaNative?.isNative) {
          showToast('Offline app mode: reminders appear on the Today screen');
          return;
        }
        if (!('Notification' in window)) {`;
html = replaceRequired(html, notifAnchor, notifPatched, 'testNotifBtn native guard');

// 6. Avoid registering service worker inside the native Capacitor WebView
const swAnchor = `      const swStatus = document.getElementById('swStatusText');
      if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {`;
const swPatched = `      const swStatus = document.getElementById('swStatusText');
      if (window.LunaNative?.isNative) {
        swStatus.textContent = 'Running natively via Capacitor (offline local storage)';
      } else if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {`;
html = replaceRequired(html, swAnchor, swPatched, 'service worker native guard');

// 7. Load Capacitor bridge module
if (!html.includes('/src/native-bridge.js')) {
  html = replaceRequired(
    html,
    '</body>',
    '  <script type="module" src="/src/native-bridge.js"></script>\n</body>',
    'inject native-bridge module'
  );
}

fs.writeFileSync(path.join(ROOT, 'index.html'), html, 'utf8');
console.log('Imported and patched LunaCycle web app into ./index.html and ./public/.');
