import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    base: '/bismillah-traders-ledger/',
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error) {
          if (error) return;
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(__dirname, 'dist/src/assets');
          if (fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true });
          }
        },
      },
    ],
  };
});
