import { defineConfig } from 'vite';
// Packs the money logic into one file for the iPhone app (ios/). Run `npm run native` after changing anything in src/lib.
export default defineConfig({
  define: { 'process.env.NODE_ENV': '"production"' },
  publicDir: false,
  build: { target: 'safari18', outDir: '../ios/Pockets', emptyOutDir: false, lib: { entry: 'src/native/brain.ts', name: 'POCKETS', formats: ['iife'], fileName: () => 'brain.jsbundle' } }
});
