const { execFileSync } = require('node:child_process');
const { existsSync, mkdirSync } = require('node:fs');
const path = require('node:path');

function findCsc() {
  const windir = process.env.WINDIR || 'C:\\Windows';
  return [
    path.join(windir, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'),
    path.join(windir, 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe'),
  ].find((candidate) => existsSync(candidate));
}

function ensureHelper(outFile, sourceFile) {
  if (existsSync(outFile)) return true;
  const csc = findCsc();
  if (!csc) {
    console.warn('[helper] .NET Framework compiler not found - remote input will stay disabled');
    return false;
  }
  mkdirSync(path.dirname(outFile), { recursive: true });
  execFileSync(csc, ['/nologo', '/target:winexe', '/optimize+', `/out:${outFile}`, sourceFile], {
    stdio: 'inherit',
  });
  return true;
}

module.exports = { ensureHelper };

if (require.main === module) {
  const project = path.join(__dirname, '..');
  ensureHelper(
    path.join(project, 'resources', 'input-helper.exe'),
    path.join(project, 'native', 'InputHelper.cs'),
  );
}
