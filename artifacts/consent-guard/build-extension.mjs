#!/usr/bin/env node
/**
 * Consent Guard — Extension Build Script
 * Produces a loadable Chrome extension in dist-ext/
 *
 * Usage: node build-extension.mjs
 *        (requires GROQ_API_KEY, SUPABASE_URL, SUPABASE_ANON_KEY in env)
 */

import { build } from 'esbuild';
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, 'dist-ext');

const groqKey = process.env.GROQ_API_KEY ?? '';
const supabaseUrl = process.env.SUPABASE_URL ?? '';
const supabaseKey = process.env.SUPABASE_ANON_KEY ?? '';

const envDefine = {
  'import.meta.env.VITE_GROQ_API_KEY': JSON.stringify(groqKey),
  'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(supabaseUrl),
  'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(supabaseKey),
  'import.meta.env.MODE': '"production"',
  'import.meta.env.DEV': 'false',
  'import.meta.env.PROD': 'true',
};

console.log('🛡  Consent Guard — Extension Build');
console.log('──────────────────────────────────');

// Step 1: Build popup.html + dashboard.html with Vite
console.log('\n[1/4] Building popup & dashboard with Vite...');
execSync(
  'npx vite build --config vite.extension.config.mts',
  { stdio: 'inherit', cwd: __dirname },
);

// Step 2: Build background service worker with esbuild
console.log('\n[2/4] Building background service worker...');
await build({
  entryPoints: [path.join(__dirname, 'src/background/background.ts')],
  bundle: true,
  outfile: path.join(outDir, 'background.js'),
  format: 'esm',
  target: 'chrome120',
  define: envDefine,
  alias: {
    '@': path.join(__dirname, 'src'),
  },
  minify: false,
  sourcemap: false,
});

// Step 3: Build content script with esbuild (IIFE — no ES modules in content scripts)
console.log('\n[3/4] Building content script...');
await build({
  entryPoints: [path.join(__dirname, 'src/content/content-script.ts')],
  bundle: true,
  outfile: path.join(outDir, 'content-script.js'),
  format: 'iife',
  target: 'chrome120',
  define: envDefine,
  minify: false,
  sourcemap: false,
});

// Step 4: Copy static files
console.log('\n[4/4] Copying manifest and static assets...');

// manifest.json
fs.copyFileSync(
  path.join(__dirname, 'manifest.json'),
  path.join(outDir, 'manifest.json'),
);

// public/ directory contents (tracker-list.json, icons/, etc.)
const publicDir = path.join(__dirname, 'public');
if (fs.existsSync(publicDir)) {
  for (const entry of fs.readdirSync(publicDir, { withFileTypes: true })) {
    const src = path.join(publicDir, entry.name);
    const dest = path.join(outDir, entry.name);
    if (entry.isDirectory()) {
      fs.cpSync(src, dest, { recursive: true });
    } else {
      fs.copyFileSync(src, dest);
    }
  }
}

console.log('\n✅ Extension built to dist-ext/');
console.log('   Open chrome://extensions → Load unpacked → select dist-ext/');
