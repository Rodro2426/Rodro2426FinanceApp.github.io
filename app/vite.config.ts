import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';

const BUILD_ID = String(Date.now());

/** Writes version.json next to the app so open copies can tell a newer build exists. */
const versionFile = (): Plugin => ({
  name: 'version-file',
  generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ id: BUILD_ID }) }); }
});

/** Allows exactly the page's own inline scripts in the security policy, by their hash, so any other inline script is refused. */
const cspHashes = (): Plugin => ({
  name: 'csp-hashes',
  transformIndexHtml: {
    order: 'post',
    handler(html, ctx) {
      // The dev server adds its own inline scripts (hot reload): no policy there.
      if (ctx.server) return html.replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]*>/, '');
      const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
      // Only in a test build, which talks to the bridge on this Mac (scripts/claude-bridge.cjs).
      const near = process.env.VITE_AGENT ? ` ${new URL(process.env.VITE_AGENT).origin}` : '';
      return html.replace('__INLINE__', hashes.join(' ')).replace("connect-src 'self'", `connect-src 'self'${near}`);
    }
  }
});

export default defineConfig({
  base: './',
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  plugins: [react(), versionFile(), cspHashes()],
  build: {
    chunkSizeWarningLimit: 1000,
    // Libraries change far less often than the app: in files of their own, an update doesn't download them again.
    rollupOptions: { output: { manualChunks: id => (/node_modules\/(@firebase|firebase|idb\/|tslib)/.test(id) ? 'firebase' : /node_modules\/(react|react-dom|scheduler)\//.test(id) ? 'react' : undefined) } }
  }
});
