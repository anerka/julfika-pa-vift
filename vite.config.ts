import { defineConfig } from 'vite';

// Relativ bas gör att bygget fungerar både lokalt och under /julfika-pa-vift/ på GitHub Pages.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 1200 },
  test: { include: ['tests/**/*.test.ts'] },
});
