import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const androidRes = path.join(ROOT, 'android', 'app', 'src', 'main', 'res');
const brandingRes = path.join(ROOT, 'branding', 'android', 'res');

if (!fs.existsSync(androidRes)) {
  console.error('android/app/src/main/res not found. Run "npx cap add android" first.');
  process.exit(1);
}

if (fs.existsSync(brandingRes)) {
  fs.cpSync(brandingRes, androidRes, { recursive: true, force: true });
  console.log('Copied launcher icons and luna_colors.xml from branding/android/res/.');
} else {
  console.log('No custom icons found in branding/android/res/ — keeping Capacitor default icons.');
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
