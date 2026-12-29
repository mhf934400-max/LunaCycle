import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const androidRes = path.join(ROOT, 'android', 'app', 'src', 'main', 'res');
const brandingRes = path.join(ROOT, 'branding', 'android', 'res');
const manifestPath = path.join(ROOT, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');

if (!fs.existsSync(androidRes)) {
  console.error('android/app/src/main/res not found. Run "npx cap add android" first.');
  process.exit(1);
}

if (fs.existsSync(brandingRes)) {
  fs.cpSync(brandingRes, androidRes, { recursive: true, force: true });
  console.log('Copied launcher icons, status bar drawable, and luna_colors.xml.');
} else {
  console.log('No custom icons found in branding/android/res/ — keeping Capacitor defaults.');
}

const stringsPath = path.join(androidRes, 'values', 'strings.xml');
if (fs.existsSync(stringsPath)) {
  let xml = fs.readFileSync(stringsPath, 'utf8');
  xml = xml.replace(
    /<string name="app_name">.*?<\/string>/,
    '<string name="app_name">LunaCycle</string>'
  );
  xml = xml.replace(
    /<string name="title_activity_main">.*?<\/string>/,
    '<string name="title_activity_main">LunaCycle</string>'
  );
  fs.writeFileSync(stringsPath, xml, 'utf8');
  console.log('Verified app_name = LunaCycle in strings.xml.');
}

if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  const requiredPerms = [
    'android.permission.POST_NOTIFICATIONS',
    'android.permission.RECEIVE_BOOT_COMPLETED',
    'android.permission.SCHEDULE_EXACT_ALARM'
  ];
  const additions = requiredPerms
    .filter((p) => !manifest.includes(`android:name="${p}"`))
    .map((p) => `    <uses-permission android:name="${p}" />`);

  if (additions.length > 0) {
    manifest = manifest.replace(
      '</manifest>',
      `${additions.join('\n')}\n</manifest>`
    );
    fs.writeFileSync(manifestPath, manifest, 'utf8');
    console.log(`Added permissions to AndroidManifest.xml: ${additions.length}`);
  } else {
    console.log('All notification permissions already present in AndroidManifest.xml.');
  }
}
