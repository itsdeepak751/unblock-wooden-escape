/**
 * Copy the Gradle debug APK into release/ with a friendly, versioned name and
 * publish a copy in dist/ so it can be downloaded from the LAN preview.
 *
 *   node scripts/copy-apk.mjs
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(root, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
if (!existsSync(source)) {
  console.error(`APK not found: ${source}\nRun "cd android && gradlew.bat assembleDebug" first.`);
  process.exit(1);
}

const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const name = `UNBLOCK-Wooden-Escape-${pkg.version}-debug.apk`;

mkdirSync(resolve(root, 'release'), { recursive: true });
const target = resolve(root, 'release', name);
copyFileSync(source, target);

// Optional convenience copy for `npm run preview:lan`. dist/ is disposable.
const dist = resolve(root, 'dist');
if (existsSync(dist)) copyFileSync(source, resolve(dist, 'unblock-wooden-escape.apk'));

const bytes = statSync(target).size;
const sha256 = createHash('sha256').update(readFileSync(target)).digest('hex').toUpperCase();
console.log(`APK: ${target}`);
console.log(`Size: ${(bytes / 1024 / 1024).toFixed(2)} MB`);
console.log(`SHA-256: ${sha256}`);
if (existsSync(dist)) console.log('LAN: http://<pc-lan-ip>:4173/unblock-wooden-escape.apk');
