import { createHash } from 'node:crypto';
import { defineConfig, type Plugin } from 'vite';

/** Gera o sw.js com a lista de arquivos do build, para o app abrir sem internet. */
function serviceWorker(): Plugin {
  return {
    name: 'sw',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = ['./', './manifest.webmanifest', './icon-192.png', './icon-512.png', './sons/corneta.m4a', './sons/sirene.m4a', './sons/explosao.m4a', './sons/grave.m4a', './sons/carreta.m4a', './sons/fogos.m4a', './sons/contagem.m4a', ...Object.keys(bundle).map((f) => './' + f)];
      const version = createHash('sha1').update(files.join()).digest('hex').slice(0, 8);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `const CACHE = 'mesa-${version}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const guardado = () => caches.match(e.request, { ignoreSearch: true, ignoreVary: true });
  // a página vem da internet quando dá, para as atualizações aparecerem na hora; o resto tem versão no nome
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).then((r) => (r.ok ? r : guardado().then((c) => c || r)), () => guardado()));
  else e.respondWith(guardado().then((hit) => hit || fetch(e.request)));
});
`,
      });
    },
  };
}

export default defineConfig({ base: './', plugins: [serviceWorker()] });
