/**
 * Vite config for the Chrome extension build.
 * Builds popup.html + dashboard.html into dist-ext/.
 * Used by build-extension.mjs — NOT the Replit dev server.
 */
import path from 'path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
    dedupe: ['react', 'react-dom'],
  },
  define: {
    'import.meta.env.VITE_GROQ_API_KEY': JSON.stringify(process.env.GROQ_API_KEY ?? ''),
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(process.env.SUPABASE_URL ?? ''),
    'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(process.env.SUPABASE_ANON_KEY ?? ''),
  },
  build: {
    outDir: 'dist-ext',
    emptyOutDir: false, // don't wipe background.js / content-script.js
    rollupOptions: {
      input: {
        popup: path.resolve(import.meta.dirname, 'popup.html'),
        dashboard: path.resolve(import.meta.dirname, 'dashboard.html'),
      },
    },
  },
});
