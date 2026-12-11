import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const contentSecurityPolicy: Plugin = {
  name: 'inject-csp',
  apply: 'build',
  transformIndexHtml(html) {
    const policy = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "media-src 'self' blob:",
      'connect-src \'self\' ws: wss:',
    ].join('; ');
    return html.replace(
      '<head>',
      `<head>\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`,
    );
  },
};

export default defineConfig({
  base: './',
  plugins: [react(), contentSecurityPolicy],
  server: {
    port: 5173,
    strictPort: true,
    fs: { allow: ['..'] },
  },
  build: {
    outDir: 'dist/renderer',
    emptyOutDir: true,
  },
});
