'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const checkedJs = new Set();

const root = __dirname;
const failures = [];

function existsInRepo(relativePath, source) {
  const clean = decodeURIComponent(String(relativePath).split(/[?#]/, 1)[0]).replace(/^\.\//, '');
  if (!clean || /^(?:https?:|data:|#)/i.test(clean)) return;
  const absolute = path.resolve(root, clean);
  if (!fs.existsSync(absolute)) {
    failures.push(source + ' aponta para arquivo inexistente: ' + clean);
    return;
  }
  if (path.extname(clean).toLowerCase() === '.js' && !checkedJs.has(absolute)) {
    checkedJs.add(absolute);
    const result = spawnSync(process.execPath, ['--check', absolute], { encoding: 'utf8' });
    if (result.status !== 0) failures.push('Erro de sintaxe em ' + clean + ': ' + (result.stderr || result.stdout || 'node --check falhou').trim());
  }
}

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const refs = /<(?:script|link)\b[^>]*?\b(?:src|href)\s*=\s*["']([^"']+)["'][^>]*>/gi;
let match;
let htmlCount = 0;
while ((match = refs.exec(html))) {
  const ref = match[1];
  if (!/^(?:https?:|data:|#)/i.test(ref)) {
    existsInRepo(ref, 'index.html');
    htmlCount++;
  }
}

const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const shellMatch = sw.match(/const\s+FIXED_SHELL\s*=\s*\[([\s\S]*?)\];/);
if (!shellMatch) {
  failures.push('Não foi possível localizar FIXED_SHELL no sw.js.');
} else {
  const shellRefs = [...shellMatch[1].matchAll(/["']([^"']+)["']/g)].map(item => item[1]);
  for (const ref of shellRefs) existsInRepo(ref, 'FIXED_SHELL');
  // Carregamento sob demanda: nada pesado pode estar no cache inicial.
  const PESADOS = /^(?:RDKit_minimal\.(?:js|wasm)|katex\.min\.(?:js|css)|mhchem\.min\.js|KaTeX_.*\.woff2|pdf-lib\.min\.js|jszip\.min\.js|tesseract-.*|por\.traineddata)$/;
  for (const ref of shellRefs) {
    if (PESADOS.test(ref.replace(/^\.\//, ''))) failures.push('FIXED_SHELL inclui biblioteca sob demanda (deve ficar fora da instalação): ' + ref);
  }
  const htmlLocal = [...html.matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/gi)].map(m => m[1].replace(/^\.\//, ''));
  for (const ref of htmlLocal) {
    if (PESADOS.test(ref)) failures.push('index.html carrega biblioteca sob demanda de forma estática (entraria na instalação): ' + ref);
  }
}

// Todo arquivo pesado precisa (a) existir no repositório e (b) ser tratado pelo SW como "sob demanda" (cache primeiro).
const swSrc = sw;
const demanda = swSrc.match(/const\s+SOB_DEMANDA\s*=\s*(\/.*\/);/);
if (!demanda) failures.push('SOB_DEMANDA não encontrado no sw.js.');
else {
  const reDemanda = new RegExp(demanda[1].slice(1, -1));
  const pesados = ['RDKit_minimal.js', 'RDKit_minimal.wasm', 'katex.min.js', 'katex.min.css', 'mhchem.min.js', 'pdf-lib.min.js', 'jszip.min.js',
    'tesseract-ocr.min.js', 'tesseract-ocr-worker.min.js', 'tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'por.traineddata'];
  for (const f of pesados) {
    existsInRepo(f, 'SOB_DEMANDA');
    if (!reDemanda.test('/' + f)) failures.push('O SW não trata como sob demanda: ' + f);
  }
}
{
  const grupos = swSrc.match(/GRUPOS_COMPLETAR\s*=\s*\{([\s\S]*?)\n\};/);
  if (!grupos) failures.push('GRUPOS_COMPLETAR não encontrado no sw.js.');
  else {
    const arquivos = [...grupos[1].matchAll(/'(\.\/[^']+)'/g)].map(m => m[1]);
    for (const a of arquivos) existsInRepo(a, 'GRUPOS_COMPLETAR');
    const fontes = fs.readdirSync(root).filter(f => /^KaTeX_.*\.woff2$/.test(f));
    for (const f of fontes) if (!arquivos.includes('./' + f)) failures.push('Fonte do KaTeX fora do conjunto que o SW completa offline: ' + f);
  }
}

const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
for (const icon of manifest.icons || []) existsInRepo(icon.src, 'manifest.json');

/* ---------- comportamento real do Service Worker (executa o sw.js de verdade, com cache/rede simulados) ---------- */
const vm = require('node:vm');
const swCode = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function criarAmbiente(rede) {
  // rede(url, opcoes) -> Promise<Response-like>; opcoes.signal respeitado pelo ambiente
  const armazenamento = new Map(), ouvintes = {}, pedidos = [];
  const chave = u => String(u && u.url ? u.url : u);
  const resp = (corpo, status) => ({ ok: status >= 200 && status < 300, status: status || 200, clone() { return this; }, text: async () => corpo });
  const cache = {
    put: async (u, r) => { armazenamento.set(chave(u), r); },
    match: async u => armazenamento.get(chave(u)) || undefined
  };
  const ctx = {
    console: { warn() {}, error() {}, log() {} },
    URL, AbortController, Response: function (b, o) { return Object.assign(resp(b, o && o.status), { body: b }); },
    caches: { open: async () => cache, keys: async () => [], delete: async () => true, match: async u => armazenamento.get(chave(u)) },
    fetch: (u, o) => { pedidos.push(String(u)); return rede(String(u), o || {}, resp); },
    setTimeout: (fn, ms) => setTimeout(fn, Math.min(ms, 30)),   // acelera os limites de tempo: 12 s viram 30 ms
    clearTimeout,
    self: { location: { origin: 'https://x.test' }, addEventListener(n, f) { ouvintes[n] = f; }, skipWaiting: async () => { ctx.__skip = true; }, clients: { claim: async () => {} } }
  };
  ctx.self.self = ctx.self;
  vm.createContext(ctx);
  vm.runInContext(swCode, ctx);
  return { ctx, armazenamento, ouvintes, pedidos, resp };
}
async function instalar(amb) {
  let p = null;
  amb.ouvintes.install({ waitUntil: x => { p = x; } });
  try { await p; return { ok: true }; } catch (e) { return { ok: false, erro: e.message }; }
}
const naoResponde = (u, o) => new Promise((_, rej) => { o.signal && o.signal.addEventListener('abort', () => rej(new Error('aborted'))); });

async function testesSW() {
  const ok = (cond, msg) => { if (!cond) failures.push('SW: ' + msg); };
  const redeBoa = (u, o, resp) => Promise.resolve(u.endsWith('index.html') ? resp(indexHtml, 200) : resp('conteudo de ' + u, 200));

  // 1. instalação normal: guarda o essencial e NENHUMA biblioteca pesada
  let a = criarAmbiente(redeBoa), r = await instalar(a);
  ok(r.ok && a.ctx.__skip, 'instalação normal deveria concluir e ativar');
  const guardados = [...a.armazenamento.keys()];
  ok(guardados.includes('./index.html') && guardados.includes('./farmacia.js'), 'index.html e scripts do index precisam estar no cache inicial');
  const pesadosNoInicio = guardados.filter(u => /^\.\/(RDKit_minimal|katex\.min|mhchem|KaTeX_|pdf-lib|jszip|tesseract-|por\.traineddata)/.test(u));
  ok(pesadosNoInicio.length === 0, 'cache inicial contém bibliotecas sob demanda: ' + pesadosNoInicio.join(', '));
  ok(!a.pedidos.some(u => /RDKit_minimal|tesseract|por\.traineddata|pdf-lib|jszip/.test(u)), 'a instalação baixou biblioteca pesada');

  // 2. arquivo opcional lento/ausente não trava nem derruba a instalação
  a = criarAmbiente((u, o, resp) => /fluxograma-curriculo-novo\.pdf$/.test(u) ? naoResponde(u, o) : redeBoa(u, o, resp)); r = await instalar(a);
  ok(r.ok, 'arquivo opcional que nunca responde (rede lenta) não pode travar a instalação: ' + (r.erro || ''));
  ok(!a.armazenamento.has('./fluxograma-curriculo-novo.pdf'), 'arquivo que não baixou não pode constar como guardado');
  a = criarAmbiente((u, o, resp) => /banner-ccs\.jpg$/.test(u) ? Promise.resolve(resp('', 404)) : redeBoa(u, o, resp)); r = await instalar(a);
  ok(r.ok, 'arquivo opcional inexistente (404) não pode impedir a instalação');

  // 3. tentativas e recuperação: falha na 1ª e na 2ª, funciona na rodada de recuperação
  let tent = 0;
  a = criarAmbiente((u, o, resp) => { if (/farmacia\.js$/.test(u) && ++tent <= 2) return Promise.reject(new Error('rede caiu')); return redeBoa(u, o, resp); }); r = await instalar(a);
  ok(r.ok && tent === 3, 'falha passageira de arquivo crítico deveria ser recuperada (tentativas=' + tent + ')');
  tent = 0;
  a = criarAmbiente((u, o, resp) => { if (/farmacia\.js$/.test(u) && ++tent === 1) return Promise.reject(new Error('rede caiu')); return redeBoa(u, o, resp); }); r = await instalar(a);
  ok(r.ok && tent === 2, 'a 2ª tentativa deveria resolver (tentativas=' + tent + ')');

  // 4. arquivo crítico que nunca baixa: a instalação falha (não declara offline algo incompleto) e não fica pendurada
  a = criarAmbiente((u, o, resp) => /farmacia\.js$/.test(u) ? naoResponde(u, o) : redeBoa(u, o, resp));
  const t0 = Date.now(); r = await instalar(a);
  ok(!r.ok && !a.ctx.__skip, 'falha definitiva em arquivo crítico deveria abortar a instalação');
  ok(Date.now() - t0 < 5000, 'a instalação não pode ficar pendurada em rede que não responde');
  a = criarAmbiente((u, o, resp) => /index\.html$/.test(u) ? Promise.reject(new Error('sem rede')) : redeBoa(u, o, resp)); r = await instalar(a);
  ok(!r.ok, 'sem conseguir o index.html a instalação deveria falhar');

  // 5. primeiro uso sob demanda: o SW busca, guarda; no uso seguinte sem rede entrega do cache
  a = criarAmbiente(redeBoa); await instalar(a);
  const req = u => ({ method: 'GET', url: 'https://x.test' + u, mode: 'no-cors' });
  const despachar = async u => { let p; a.ouvintes.fetch({ request: req(u), respondWith: x => { p = x; }, waitUntil: x => { (a.espera = a.espera || []).push(x); } }); return p; };
  let resposta = await despachar('/RDKit_minimal.wasm');
  ok(resposta && resposta.ok, 'primeiro uso do RDKit deveria vir da rede');
  ok(a.armazenamento.has('https://x.test/RDKit_minimal.wasm'), 'RDKit precisa ser guardado após o primeiro uso');
  const antes = a.pedidos.length;
  a.ctx.fetch = () => Promise.reject(new Error('offline'));
  resposta = await despachar('/RDKit_minimal.wasm');
  ok(resposta && resposta.ok && a.pedidos.length === antes, 'RDKit guardado deveria funcionar offline sem tocar a rede');
  for (const f of ['pdf-lib.min.js', 'jszip.min.js', 'por.traineddata', 'tesseract-ocr.min.js']) {
    a = criarAmbiente(redeBoa); await instalar(a);
    const d = async u => { let p; a.ouvintes.fetch({ request: req(u), respondWith: x => { p = x; }, waitUntil: x => {} }); return p; };
    await d('/' + f); a.ctx.fetch = () => Promise.reject(new Error('offline'));
    const rr = await d('/' + f);
    ok(rr && rr.ok, f + ' deveria ficar disponível offline após o primeiro uso');
  }
  // resposta parcial (206) nunca é guardada como arquivo completo
  a = criarAmbiente((u, o, resp) => Promise.resolve(resp('parcial', 206))); await instalar(a).catch(() => {});
  a = criarAmbiente(redeBoa); await instalar(a);
  a.ctx.fetch = () => Promise.resolve({ ok: true, status: 206, clone() { return this; } });
  await (async () => { let p; a.ouvintes.fetch({ request: req('/RDKit_minimal.js'), respondWith: x => { p = x; }, waitUntil: () => {} }); await p; })();
  ok(!a.armazenamento.has('https://x.test/RDKit_minimal.js'), 'resposta parcial 206 não pode ser guardada');

  // 6. KaTeX: o 1º uso completa o conjunto de fontes (senão outra fórmula falharia offline)
  a = criarAmbiente(redeBoa); await instalar(a);
  let espera = [];
  a.ouvintes.fetch({ request: req('/katex.min.css'), respondWith: () => {}, waitUntil: x => espera.push(x) });
  await Promise.all(espera);
  const fontesGuardadas = [...a.armazenamento.keys()].filter(u => /KaTeX_.*\.woff2$/.test(u));
  ok(fontesGuardadas.length === 20, 'o 1º uso do KaTeX deveria completar as 20 fontes (obtido ' + fontesGuardadas.length + ')');
  ok(a.armazenamento.has('./katex.min.js') && a.armazenamento.has('./mhchem.min.js'), 'o 1º uso do KaTeX deveria completar katex.min.js e mhchem.min.js');
}

const vigia = setTimeout(() => { console.error('Os testes do SW travaram (instalação pendurada?).'); process.exit(1); }, 20000);
testesSW().then(() => {
  clearTimeout(vigia);
if (failures.length) {
    console.error('Falha na validação dos recursos offline:');
    failures.forEach(item => console.error('- ' + item));
    process.exitCode = 1;
  } else {
    console.log('Cache offline validado: ' + htmlCount + ' referências locais do index, FIXED_SHELL e ícones do manifest existem; bibliotecas pesadas ficam fora da instalação e são guardadas no 1º uso; timeout, tentativas e recuperação da instalação verificados.');
  }
}).catch(e => { console.error('Erro inesperado nos testes do SW:', e); process.exit(1); });
