import { cpSync, rmSync } from 'node:fs';
import { defineConfig, mergeConfig } from 'vite';
import base from './vite.config';
// The same app, packed inside the iPhone app (ios/web). Run `npm run native` before building in Xcode.
const out = process.env.OUT ?? '../ios/web';
export default mergeConfig(base, defineConfig({
  publicDir: false,
  build: { outDir: out, emptyOutDir: true },
  plugins: [{
    name: 'native-files',
    closeBundle() {
      // Everything in public/ except the website, the install guide, the service worker and the videos (22 MB).
      cpSync('public', out, { recursive: true, filter: f => !/^public\/(site|install|tutorial|sw\.js|manifest\.webmanifest)/.test(f) });
      rmSync(out + '/manifest.webmanifest', { force: true });
    }
  }]
}));
