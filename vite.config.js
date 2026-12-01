import { defineConfig } from 'vite';

// Relative base so the same build works from file:// (Electron), the Capacitor
// WebView and any static host subdirectory.
// Temporary public tunnel domains used for remote play-testing. Vite rejects
// unknown Host headers by default (DNS-rebinding protection), which turns every
// tunneled request into a 403. Suffix entries cover the random subdomains.
const tunnelHosts = [
  '.lhr.life',
  '.localhost.run',
  '.serveousercontent.com',
  '.trycloudflare.com',
];

export default defineConfig({
  base: './',
  server: {
    port: 5173,
    strictPort: true,
    allowedHosts: tunnelHosts,
    // Native packaging writes large, briefly-locked files. Watching those
    // folders makes the dev server crash on Windows (EBUSY), so ignore them.
    watch: {
      ignored: ['**/release/**', '**/android/**', '**/.toolchain/**', '**/playwright-report/**', '**/test-results/**'],
    },
  },
  preview: {
    port: 4173,
    strictPort: true,
    allowedHosts: tunnelHosts,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2020',
    assetsInlineLimit: 4096,
    sourcemap: false,
  },
  test: {
    include: ['tests/**/*.test.js'],
    environment: 'node',
    reporters: ['default'],
  },
});
