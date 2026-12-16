/* Planejador Acadêmico — service worker.
 * Código (HTML/JS/CSS/JSON): rede primeiro, SEMPRE revalidando com o servidor (cache: 'no-cache'), com limite de
 *   tempo, e cache como reserva offline. Assim uma correção publicada chega na próxima abertura, sem depender de
 *   número de versão nos nomes dos arquivos.
 * Fontes, imagens e ícones (não mudam): cache primeiro.
 * Motor químico (RDKit_minimal.js / RDKit_minimal.wasm, ~7,4 MB): fora da instalação, para não pesar no primeiro acesso.
 *   Entra no cache na primeira vez que a FarmácIA precisa desenhar uma molécula e, dali em diante, é cache primeiro
 *   (arquivos versionados e imutáveis: baixar de novo a cada abertura seria desperdício de dados no celular).
 * A versão oficial do site mora SÓ em app.js (APP_VERSION); nada aqui precisa ser editado a cada publicação.
 */
'use strict';

const CACHE_NAME = 'planejador-farmacia';
const NETWORK_TIMEOUT_MS = 3500;

// Arquivos fixos (não aparecem como <script>/<link> no index.html).
const FIXED_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './comunicados-equipe.js',
  './banner-ccs.jpg',
  './inter-regular.woff2',
  './inter-bold.woff2',
  './chirp-regular.woff2',
  './chirp-medium.woff2',
  './chirp-bold.woff2',
  './chirp-heavy.woff2',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './fluxograma-curriculo-novo.pdf',
  './fluxograma-curriculo-novo.webp',
  './katex.min.js',   // KaTeX (fórmulas da FarmacIA): carregado sob demanda, guardado para uso offline
  './katex.min.css',
  './mhchem.min.js',
  './KaTeX_AMS-Regular.woff2',
  './KaTeX_Caligraphic-Bold.woff2',
  './KaTeX_Caligraphic-Regular.woff2',
  './KaTeX_Fraktur-Bold.woff2',
  './KaTeX_Fraktur-Regular.woff2',
  './KaTeX_Main-Bold.woff2',
  './KaTeX_Main-BoldItalic.woff2',
  './KaTeX_Main-Italic.woff2',
  './KaTeX_Main-Regular.woff2',
  './KaTeX_Math-BoldItalic.woff2',
  './KaTeX_Math-Italic.woff2',
  './KaTeX_SansSerif-Bold.woff2',
  './KaTeX_SansSerif-Italic.woff2',
  './KaTeX_SansSerif-Regular.woff2',
  './KaTeX_Script-Regular.woff2',
  './KaTeX_Size1-Regular.woff2',
  './KaTeX_Size2-Regular.woff2',
  './KaTeX_Size3-Regular.woff2',
  './KaTeX_Size4-Regular.woff2',
  './KaTeX_Typewriter-Regular.woff2',
  './pdf-lib.min.js',   // Conversor para PDF: carregadas sob demanda, mas já guardadas para uso offline
  './jszip.min.js'
];

// Os scripts e estilos vêm do próprio index.html: acrescentar um arquivo novo lá já o coloca no uso offline.
async function listAppShell() {
  const urls = new Set(FIXED_SHELL);
  // Sem conseguir ler o HTML, não há como garantir o cache de todos os módulos.
  const res = await fetch('./index.html', { cache: 'reload' });
  if (!res.ok) throw new Error('Não foi possível obter o index.html para montar o cache offline.');
  const html = await res.text();
  for (const m of html.matchAll(/<(?:script[^>]*\\ssrc|link[^>]*\\shref)="([^"#?]+\\.(?:js|css))(?:[?#][^"]*)?"/g)) {
    urls.add('./' + m[1].replace(/^\\.\\//, ''));
  }
  return Array.from(urls);
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const shell = await listAppShell();
    const failures = [];
    let next = 0;

    // Limita downloads simultâneos para não sobrecarregar a rede nem o celular.
    async function worker() {
      while (true) {
        const index = next++;
        if (index >= shell.length) return;
        const url = shell[index];
        let stored = false;

        // Duas tentativas por arquivo. Se algum recurso essencial falhar, o SW
        // não é ativado como se o cache offline estivesse completo.
        for (let attempt = 0; attempt < 2 && !stored; attempt++) {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 12000);
          try {
            const response = await fetch(url, { cache: 'reload', signal: controller.signal });
            if (!response || !response.ok) throw new Error('HTTP ' + (response ? response.status : 'sem resposta'));
            await cache.put(url, response);
            stored = true;
          } catch (error) {
            if (attempt === 1) failures.push(url + ': ' + (error && error.message ? error.message : 'falha no download'));
          } finally {
            clearTimeout(timer);
          }
        }
      }
    }

    const workers = Math.min(4, shell.length);
    await Promise.all(Array.from({ length: workers }, () => worker()));
    if (failures.length) {
      console.error('[Planejador] Cache offline incompleto:', failures);
      throw new Error('Não foi possível armazenar todos os recursos do site. A instalação do cache será tentada novamente.');
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith('planejador-farmacia') && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

function fetchWithTimeout(request, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return fetch(request.url, {
    cache: 'no-cache',
    credentials: 'same-origin',
    signal: controller.signal
  }).finally(() => clearTimeout(timer));
}

async function networkFirst(request, cacheKey) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetchWithTimeout(request, NETWORK_TIMEOUT_MS);
    if (response && response.ok) cache.put(cacheKey || request, response.clone()).catch(() => {});
    return response;
  } catch (_) {
    const cached = (await cache.match(cacheKey || request, { ignoreSearch: true }))
      || (await caches.match(request, { ignoreSearch: true }));
    if (cached) return cached;
    throw _;
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request, { ignoreSearch: true });
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok) {
    const cache = await caches.open(CACHE_NAME);
    cache.put(request, response.clone()).catch(() => {});
  }
  return response;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, './index.html').catch(async () =>
      (await caches.match('./index.html'))
      || new Response('O Planejador Acadêmico ainda não foi armazenado para uso offline. Abra-o uma vez enquanto estiver conectado.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      })));
    return;
  }

  const isStatic = /\.(woff2?|ttf|png|jpg|jpeg|svg|ico|webp)$/i.test(url.pathname)
    || /\/(RDKit_minimal\.(js|wasm)|pdf-lib\.min\.js|jszip\.min\.js)$/.test(url.pathname);
  event.respondWith((isStatic ? cacheFirst(request) : networkFirst(request))
    .catch(() => new Response('', { status: 504, statusText: 'Offline' })));
});
