/* Planejador Acadêmico — service worker.
 * Código (HTML/JS/CSS/JSON): rede primeiro, SEMPRE revalidando com o servidor (cache: 'no-cache'), com limite de
 *   tempo, e cache como reserva offline. Assim uma correção publicada chega na próxima abertura, sem depender de
 *   número de versão nos nomes dos arquivos.
 * Fontes, imagens e ícones (não mudam): cache primeiro.
 *
 * INSTALAÇÃO (leve): só o essencial do app. Cada arquivo tem limite de tempo e duas tentativas; as falhas passam por uma
 *   rodada final de recuperação. Falha em arquivo CRÍTICO (index.html, manifest, scripts e estilos do index) aborta a
 *   instalação (o navegador tenta de novo na próxima visita, sem declarar offline algo incompleto). Falha em arquivo
 *   OPCIONAL (fontes, imagens, PDF do fluxograma) só é registrada: ele entra no cache quando for usado.
 *
 * SOB DEMANDA (fora da instalação, para não pesar no primeiro acesso, sobretudo em celular com plano de dados):
 *   RDKit (~7,4 MB), KaTeX + mhchem + fontes, PDF-lib, JSZip e o leitor de imagens da FarmácIA (Tesseract + modelo, ~6 MB).
 *   São arquivos versionados e imutáveis: na primeira vez que a página os pede, passam pelo SW (cache primeiro) e ficam
 *   guardados; dali em diante funcionam offline. As fontes do KaTeX só são baixadas se usadas, então no 1º uso do KaTeX o
 *   SW completa em segundo plano o conjunto inteiro (GRUPOS_COMPLETAR), senão uma fórmula com outro estilo falharia offline.
 *   Para trocar um desses arquivos, troque o nome dele ou o CACHE_NAME.
 * A versão oficial do site mora SÓ em app.js (APP_VERSION); nada aqui precisa ser editado a cada publicação.
 */
'use strict';

const CACHE_NAME = 'planejador-farmacia';
const NETWORK_TIMEOUT_MS = 3500;

// Essenciais que não aparecem como <script>/<link> no index.html. Nada pesado aqui (ver SOB_DEMANDA).
const FIXED_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './comunicados-equipe.js',
  './farmacia-conversa.js',   // conversa livre da FarmácIA: carregada pelo farmacia-glossario.js; opcional na instalação
  './dicionario_contextual_ptbr.js',   // glossário de gírias da FarmácIA: carregado sob demanda pelo farmacia-glossario.js; opcional na instalação
  './farmacia-aovivo.js',   // ônibus ao vivo: carregado só ao abrir; guardado para avisar direito quando não houver rede
  './farmacia-aovivo.css',
  './farmacia-onibus.js',   // linhas de ônibus e rota por endereço: carregado sob demanda
  './transporte-onibus.json',
  './banner-ccs.jpg',
  './inter-regular.woff2',
  './inter-bold.woff2',
  './chirp-regular.woff2',
  './chirp-medium.woff2',
  './chirp-bold.woff2',
  './chirp-heavy.woff2',
  './icon-192.png',
  './icon-512.png',
  './fluxograma-curriculo-novo.pdf',
  './fluxograma-curriculo-novo.webp'
];
// Dentro do FIXED_SHELL, só estes impedem a instalação se falharem; os demais são opcionais.
const CRITICOS_FIXOS = new Set(['./', './index.html', './manifest.json']);

// Bibliotecas pesadas: NÃO entram na instalação. Cache primeiro, guardadas no 1º uso.
const SOB_DEMANDA = /\/(RDKit_minimal\.(js|wasm)|katex\.min\.(js|css)|mhchem\.min\.js|pdf-lib\.min\.js|jszip\.min\.js|tesseract-ocr(-worker)?\.min\.js|tesseract-core(-simd)?-lstm\.wasm\.js|por\.traineddata)$/;

// Conjuntos que precisam estar completos para funcionar offline mesmo que o 1º uso só tenha tocado parte deles.
// (RDKit, PDF-lib, JSZip e o OCR pedem tudo o que usam já no 1º uso; só as fontes do KaTeX dependem do conteúdo.)
const GRUPOS_COMPLETAR = {
  katex: {
    gatilho: /\/(katex\.min\.(js|css)|mhchem\.min\.js)$/,
    arquivos: [
      './katex.min.js', './katex.min.css', './mhchem.min.js',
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
      './KaTeX_Typewriter-Regular.woff2'
    ]
  }
};

const TEMPO_ARQUIVO_MS = 12000, TEMPO_ARQUIVO_GRANDE_MS = 25000, TEMPO_RECUPERACAO_MS = 40000, SIMULTANEOS = 4;
const tempoDe = url => /\.(pdf|webp|wasm)(?:$|[?#])/.test(url) ? TEMPO_ARQUIVO_GRANDE_MS : TEMPO_ARQUIVO_MS;

// Os scripts e estilos vêm do próprio index.html: acrescentar um arquivo novo lá já o coloca no uso offline.
async function listAppShell() {
  const criticos = new Set(CRITICOS_FIXOS), todos = new Set(FIXED_SHELL);
  // Sem conseguir ler o HTML, não há como garantir o cache de todos os módulos.
  const res = await fetch('./index.html', { cache: 'reload' });
  if (!res.ok) throw new Error('Não foi possível obter o index.html para montar o cache offline.');
  const html = await res.text();
  for (const m of html.matchAll(/<(?:script[^>]*\ssrc|link[^>]*\shref)="([^"#?]+\.(?:js|css))(?:[?#][^"]*)?"/g)) {
    const url = './' + m[1].replace(/^\.\//, '');
    todos.add(url); criticos.add(url);
  }
  return { todos: Array.from(todos), criticos };
}

async function baixarPara(cache, url, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const response = await fetch(url, { cache: 'reload', signal: controller.signal });
    if (!response || !response.ok || response.status !== 200) throw new Error('HTTP ' + (response ? response.status : 'sem resposta'));
    await cache.put(url, response);
  } finally { clearTimeout(timer); }
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const { todos, criticos } = await listAppShell();
    const falhas = new Map();
    let proximo = 0;

    // Limita downloads simultâneos (rede e memória do celular). Duas tentativas por arquivo, cada uma com limite de tempo.
    async function trabalhador() {
      while (true) {
        const i = proximo++;
        if (i >= todos.length) return;
        const url = todos[i];
        for (let tentativa = 0; tentativa < 2; tentativa++) {
          try { await baixarPara(cache, url, tempoDe(url)); falhas.delete(url); break; }
          catch (erro) { falhas.set(url, erro && erro.message ? erro.message : 'falha no download'); }
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(SIMULTANEOS, todos.length) }, trabalhador));

    // Rodada de recuperação: rede lenta costuma falhar em rajada; uma última tentativa, um arquivo por vez e com mais tempo.
    for (const url of Array.from(falhas.keys())) {
      try { await baixarPara(cache, url, Math.max(TEMPO_RECUPERACAO_MS, tempoDe(url))); falhas.delete(url); }
      catch (erro) { falhas.set(url, erro && erro.message ? erro.message : 'falha no download'); }
    }

    const fatais = Array.from(falhas.keys()).filter(url => criticos.has(url));
    if (falhas.size) console.warn('[Planejador] Arquivos não guardados na instalação (entram no cache quando forem usados):', Array.from(falhas.entries()));
    if (fatais.length) {
      throw new Error('Instalação offline incompleta (' + fatais.join(', ') + '). Será tentada de novo na próxima visita.');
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
    // Limpeza das entradas antigas de código com "?v=" (versões velhas que o offline poderia devolver no lugar da atual).
    try {
      const cache = await caches.open(CACHE_NAME);
      for (const req of await cache.keys()) {
        const u = new URL(req.url);
        if (u.search && /\.(js|css|json|html)$/i.test(u.pathname)) await cache.delete(req);
      }
    } catch (_) { /* limpeza é opcional */ }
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

// Uma única entrada por arquivo: a chave NÃO leva o "?v=..." da URL. Antes, cada troca de versão criava outra entrada
// (paginas.css?v=A, paginas.css?v=B…) e o modo offline, que ignora o "?v=", devolvia a MAIS ANTIGA: CSS velho com JS novo
// (ícone do e-mail enorme, cores e balões sem estilo, reações quebradas).
function chaveDoArquivo(request) {
  const u = new URL(request.url);
  return new Request(u.origin + u.pathname);
}

async function networkFirst(request, cacheKey) {
  const cache = await caches.open(CACHE_NAME);
  const chave = cacheKey || chaveDoArquivo(request);
  try {
    const response = await fetchWithTimeout(request, NETWORK_TIMEOUT_MS);
    if (response && response.ok && response.status === 200) cache.put(chave, response.clone()).catch(() => {});
    return response;
  } catch (_) {
    const cached = (await cache.match(chave))
      || (await caches.match(request, { ignoreSearch: true }));   // reserva para arquivos guardados por versões antigas do SW
    if (cached) return cached;
    throw _;
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request, { ignoreSearch: true });
  if (cached) return cached;
  const response = await fetch(request);
  // só respostas completas (200): um 206 parcial nunca vira "arquivo guardado"
  if (response && response.ok && response.status === 200) {
    const cache = await caches.open(CACHE_NAME);
    cache.put(request, response.clone()).catch(() => {});
  }
  return response;
}

// Completa, em segundo plano e uma vez por execução do SW, os arquivos de um conjunto que ainda não estão no cache.
const completando = new Set();
async function completarGrupo(nome) {
  if (completando.has(nome)) return;
  completando.add(nome);
  try {
    await new Promise(r => setTimeout(r, 1500));   // deixa a própria página terminar de pedir o que precisa (evita baixar em dobro)
    const cache = await caches.open(CACHE_NAME);
    const faltam = [];
    for (const url of GRUPOS_COMPLETAR[nome].arquivos) if (!(await cache.match(url, { ignoreSearch: true }))) faltam.push(url);
    let proximo = 0, faltou = false;
    await Promise.all(Array.from({ length: Math.min(2, faltam.length) }, async () => {
      while (proximo < faltam.length) {
        const url = faltam[proximo++];
        try { await baixarPara(cache, url, TEMPO_ARQUIVO_MS); } catch (_) { faltou = true; }
      }
    }));
    if (faltou) completando.delete(nome);   // sem rede agora: tenta de novo no próximo uso
  } catch (_) { completando.delete(nome); }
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

  const surDemanda = SOB_DEMANDA.test(url.pathname);
  const isStatic = surDemanda || /\.(woff2?|ttf|png|jpg|jpeg|svg|ico|webp)$/i.test(url.pathname);
  for (const nome of Object.keys(GRUPOS_COMPLETAR)) {
    if (GRUPOS_COMPLETAR[nome].gatilho.test(url.pathname)) event.waitUntil(completarGrupo(nome));
  }
  event.respondWith((isStatic ? cacheFirst(request) : networkFirst(request))
    .catch(() => new Response('', { status: 504, statusText: 'Offline' })));
});
