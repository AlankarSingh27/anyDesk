import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

await build({
  entryPoints: {
    index: path.join(project, 'src', 'main', 'index.ts'),
    preload: path.join(project, 'src', 'preload', 'index.ts'),
  },
  outdir: path.join(project, 'dist', 'main'),
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  external: ['electron'],
  sourcemap: true,
  logLevel: 'info',
});
