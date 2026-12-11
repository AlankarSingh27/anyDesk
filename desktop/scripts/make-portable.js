// Assembles a portable Windows build at desktop/out/RemoteDesk without electron-builder,
// which cannot complete on this machine (locked default_app.asar during extraction).
const path = require('node:path');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');

const desktopRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(desktopRoot, '..');
const electronDist = path.join(repoRoot, 'node_modules', 'electron', 'dist');
const outDir = path.join(desktopRoot, 'out', 'RemoteDesk');
const icon = path.join(desktopRoot, 'resources', 'icon.ico');
const helper = path.join(desktopRoot, 'resources', 'input-helper.exe');
const rcedit = path.join(repoRoot, 'node_modules', 'electron-winstaller', 'vendor', 'rcedit.exe');

// resources/app wins over it, and on this machine the copy gets held by an AV filter driver.
const EXCLUDED = new Set(['default_app.asar', 'LICENSES.chromium.html']);

// Chromium ships 56 language packs; the app has one English UI. ~47 MB saved.
const KEEP_LOCALES = new Set(['en-US.pak', 'en-GB.pak', 'hi.pak']);

// REMOTEDESK_SLIM=1 also drops the software-GL / D3D12 shader stack. Saves ~36 MB but leaves
// no rendering fallback on machines with broken GPU drivers, so it stays opt-in.
if (process.env.REMOTEDESK_SLIM === '1') {
  for (const name of ['dxcompiler.dll', 'vk_swiftshader.dll', 'libvulkan-1.dll', 'd3dcompiler_47.dll']) {
    EXCLUDED.add(name);
  }
}

function keep(entry) {
  if (EXCLUDED.has(entry.name)) {
    return false;
  }
  if (entry.name.endsWith('.map')) {
    return false;
  }
  if (entry.parentDir === 'locales' && !KEEP_LOCALES.has(entry.name)) {
    return false;
  }
  return true;
}

function copyTree(src, dest, parentDir = '') {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyTree(from, to, entry.name);
      continue;
    }
    if (!keep({ name: entry.name, parentDir })) {
      continue;
    }
    fs.copyFileSync(from, to);
  }
}

if (!fs.existsSync(icon)) {
  console.error('[portable] resources/icon.ico missing - run scripts/make-icon.ps1 first');
  process.exit(1);
}

if (!fs.existsSync(helper)) {
  console.log('[portable] building input helper');
  require('./helper-build.js').ensureHelper(helper, path.join(desktopRoot, 'native', 'InputHelper.cs'));
}

console.log(`[portable] runtime -> ${outDir}`);
fs.rmSync(outDir, { recursive: true, force: true });
copyTree(electronDist, outDir);
fs.renameSync(path.join(outDir, 'electron.exe'), path.join(outDir, 'RemoteDesk.exe'));

console.log('[portable] app bundle');
fs.mkdirSync(path.join(outDir, 'resources', 'app'), { recursive: true });
copyTree(path.join(desktopRoot, 'dist'), path.join(outDir, 'resources', 'app', 'dist'));
fs.copyFileSync(helper, path.join(outDir, 'resources', 'input-helper.exe'));
fs.copyFileSync(icon, path.join(outDir, 'resources', 'icon.ico'));

const appManifest = {
  name: 'RemoteDesk',
  productName: 'RemoteDesk',
  version: '1.0.0',
  description: 'RemoteDesk - remote screen sharing and control for Windows',
  author: 'RemoteDesk',
  main: 'dist/main/index.js',
};
fs.writeFileSync(path.join(outDir, 'resources', 'app', 'package.json'), `${JSON.stringify(appManifest, null, 2)}\n`);

console.log('[portable] patching exe icon + metadata');
execFileSync(rcedit, [
  path.join(outDir, 'RemoteDesk.exe'),
  '--set-icon', icon,
  '--set-version-string', 'ProductName', 'RemoteDesk',
  '--set-version-string', 'FileDescription', 'RemoteDesk',
  '--set-version-string', 'OriginalFilename', 'RemoteDesk.exe',
  '--set-version-string', 'InternalName', 'RemoteDesk',
  '--set-version-string', 'CompanyName', 'RemoteDesk',
  '--set-version-string', 'LegalCopyright', `Copyright ${new Date().getFullYear()} RemoteDesk`,
  '--set-version-string', 'ProductVersion', '1.0.0',
  '--set-version-string', 'FileVersion', '1.0.0',
]);

console.log('[portable] ready');
