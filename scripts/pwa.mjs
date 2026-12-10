// Uzupełnia eksport web (dist/) o elementy PWA:
// 1. wstawia podścieżkę hostingu (PODCHODY_BASE_URL, np. /geo-guess) w index.html i manifeście,
// 2. generuje service worker (Workbox), który zapisuje aplikację do działania offline.
// Uruchamiane przez `npm run build:web` (po `expo export --platform web`).
import { readFile, writeFile } from 'node:fs/promises';
import { generateSW } from 'workbox-build';

const dist = 'dist';
const base = (process.env.PODCHODY_BASE_URL ?? '').replace(/\/+$/, '');

for (const file of ['index.html', 'manifest.webmanifest']) {
  const path = `${dist}/${file}`;
  const text = await readFile(path, 'utf8');
  await writeFile(path, text.replaceAll('%BASE_URL%', base));
}

const { count, size, warnings } = await generateSW({
  globDirectory: dist,
  globPatterns: ['**/*.{html,js,css,json,webmanifest,wasm,png,jpg,svg,ico,ttf,woff,woff2,mp3}'],
  globIgnores: ['404.html', 'sw.js', 'workbox-*.js'],
  swDest: `${dist}/sw.js`,
  modifyURLPrefix: base ? { '': `${base}/` } : undefined,
  // Duży plik wasm (expo-sqlite) też musi trafić do pamięci offline.
  maximumFileSizeToCacheInBytes: 20 * 1024 * 1024,
  // Pliki z hashem w nazwie nie potrzebują dodatkowego parametru wersji.
  dontCacheBustURLsMatching: /\/_expo\/static\//,
  // Podstrony SPA (np. /play/123) działają offline dzięki index.html.
  navigateFallback: `${base}/index.html`,
  // Nowa wersja aplikacji przejmuje kontrolę od razu po wdrożeniu.
  skipWaiting: true,
  clientsClaim: true,
  cleanupOutdatedCaches: true,
  sourcemap: false,
});

for (const w of warnings) console.warn('workbox:', w);
console.log(`PWA: service worker zapisuje ${count} plików (${(size / 1024 / 1024).toFixed(1)} MB), base="${base || '/'}"`);
