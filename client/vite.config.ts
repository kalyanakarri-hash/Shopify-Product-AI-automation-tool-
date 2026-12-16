import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';
import path from 'path';

const apiTarget = `http://localhost:${process.env.PORT || 3001}`;

export default defineConfig({
  root: path.resolve(__dirname),
  plugins: [react()],
  resolve: {
    // Tailwind 3's package entry is JavaScript and its default stylesheet omits cascade layers.
    alias: [{ find: /^tailwindcss$/, replacement: path.resolve(__dirname, 'src/tailwind.css') }],
  },
  css: {
    postcss: {
      plugins: [
        tailwindcss(path.resolve(__dirname, 'tailwind.config.cjs')),
        autoprefixer(),
      ],
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
      },
      '/processed-images': {
        target: apiTarget,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: path.resolve(__dirname, '../dist/client'),
    emptyOutDir: true,
  },
});
