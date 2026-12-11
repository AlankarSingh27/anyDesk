const path = require('node:path');
const fs = require('node:fs');
const installer = require('electron-winstaller');

const desktopRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(desktopRoot, '..');
const appDirectory = path.join(desktopRoot, 'out', 'RemoteDesk');
const outputDirectory = path.join(desktopRoot, 'out', 'installer');
const icon = path.join(desktopRoot, 'resources', 'icon.ico');

if (!fs.existsSync(path.join(appDirectory, 'RemoteDesk.exe'))) {
  console.error(`[installer] ${appDirectory} is not assembled yet - run scripts/make-portable.js first`);
  process.exit(1);
}

fs.mkdirSync(outputDirectory, { recursive: true });

// Squirrel shells out to a sibling "7z.exe" when zipping the release, but electron-winstaller
// only ships 7z-x64.exe / 7z-arm64.exe, so repack dies with "The system cannot find the file
// specified". Mirror the vendor folder locally and add the name it looks for.
const sourceVendor = path.join(repoRoot, 'node_modules', 'electron-winstaller', 'vendor');
const vendorDirectory = path.join(desktopRoot, 'out', 'squirrel-vendor');
fs.rmSync(vendorDirectory, { recursive: true, force: true });
fs.cpSync(sourceVendor, vendorDirectory, { recursive: true });
fs.copyFileSync(path.join(vendorDirectory, '7z-x64.exe'), path.join(vendorDirectory, '7z.exe'));
fs.copyFileSync(path.join(vendorDirectory, '7z-x64.dll'), path.join(vendorDirectory, '7z.dll'));

// The nuspec template only globs *.dll/*.pak/*.bin/locales/resources, so the extensionless
// Electron version marker has to be listed explicitly.
const additionalFiles = [
  { src: 'version', target: 'lib\\net45\\version' },
];

installer
  .createWindowsInstaller({
    appDirectory,
    outputDirectory,
    vendorDirectory,
    name: 'RemoteDesk',
    title: 'RemoteDesk',
    exe: 'RemoteDesk.exe',
    version: '1.0.0',
    authors: 'RemoteDesk',
    description: 'RemoteDesk - remote screen sharing and control for Windows',
    setupIcon: icon,
    iconUrl: icon,
    noMsi: true,
    additionalFiles,
  })
  .then(() => {
    console.log(`[installer] done -> ${outputDirectory}`);
    for (const file of fs.readdirSync(outputDirectory)) {
      console.log(`  ${file}  ${(fs.statSync(path.join(outputDirectory, file)).size / 1048576).toFixed(1)} MB`);
    }
  })
  .catch((error) => {
    console.error('[installer] failed:', error.message);
    process.exit(1);
  });
