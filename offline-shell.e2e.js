/* Carregamento sob demanda + offline, com Service Worker REAL num Chrome (precisa de Playwright e de um servidor local:
 *   python3 -m http.server 8765 ).  Roda:  node offline-shell.e2e.js   (código 1 se algo falhar). */
const { chromium } = require('playwright');
const URL0 = 'http://localhost:8765/index.html';
const PESADO = /\/(RDKit_minimal\.(js|wasm)|katex\.min\.(js|css)|mhchem\.min\.js|KaTeX_[^/]+\.woff2|pdf-lib\.min\.js|jszip\.min\.js|tesseract-[^/]+|por\.traineddata)$/;
let ok = 0, falhas = 0;
const t = (nome, cond, extra) => { if (cond) ok++; else { falhas++; console.log('FALHOU:', nome, extra !== undefined ? JSON.stringify(extra).slice(0, 300) : ''); } };
const cacheUrls = pg => pg.evaluate(async () => { const out = []; for (const k of await caches.keys()) { const c = await caches.open(k); out.push(...(await c.keys()).map(r => new URL(r.url).pathname)); } return out; });

(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 400, height: 800 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('planejador_onboarded_v1', '1'); } catch (_) {} });
  const pg = await ctx.newPage(); const reqs = []; pg.on('request', r => reqs.push(r.url()));
  await pg.goto(URL0); await pg.evaluate(() => navigator.serviceWorker.ready); await pg.waitForTimeout(2500);

  // 1. instalação: essencial sim, pesado não
  let urls = await cacheUrls(pg);
  t('instalação guardou index.html e scripts do app', urls.includes('/index.html') && urls.includes('/farmacia.js'), urls.length);
  t('instalação NÃO guardou bibliotecas sob demanda', !urls.some(u => PESADO.test(u)), urls.filter(u => PESADO.test(u)));
  t('instalação não baixou RDKit nem OCR da rede', !reqs.some(u => /RDKit_minimal|tesseract-|por\.traineddata|pdf-lib|jszip|katex\.min/.test(u)), reqs.filter(u => /RDKit|tesseract|por\.train|pdf-lib|jszip|katex/.test(u)));

  // 2. primeiro uso, online: tudo vem da rede e fica guardado
  await pg.reload(); await pg.waitForTimeout(800);
  const katex = await pg.evaluate(async () => { const r = await window.FarmaKatex.pronto(); const el = document.createElement('div'); document.body.appendChild(el); return r && window.FarmaKatex.desenhar(el, '\\ce{H2O + CO2 -> H2CO3} \\frac{a}{b}', true) && el.querySelector('.katex') !== null; });
  t('KaTeX carrega no 1º uso e desenha (inclui mhchem)', katex === true, katex);
  const lib = async src => pg.evaluate(src => new Promise(res => { const s = document.createElement('script'); s.src = src; s.onload = () => res(true); s.onerror = () => res(false); document.head.appendChild(s); }), src);
  t('pdf-lib carrega no 1º uso', await lib('pdf-lib.min.js'));
  t('jszip carrega no 1º uso', await lib('jszip.min.js'));
  t('RDKit (js) carrega no 1º uso', await lib('RDKit_minimal.js'));
  const wasm = await pg.evaluate(async () => { const r = await fetch('RDKit_minimal.wasm'); const b = await r.arrayBuffer(); return { ok: r.ok, bytes: b.byteLength }; });
  t('RDKit (wasm) baixa inteiro no 1º uso', wasm.ok && wasm.bytes > 7000000, wasm);
  await pg.waitForTimeout(4000);   // o SW completa em segundo plano as fontes do KaTeX
  urls = await cacheUrls(pg);
  for (const f of ['katex.min.js', 'katex.min.css', 'mhchem.min.js', 'pdf-lib.min.js', 'jszip.min.js', 'RDKit_minimal.js', 'RDKit_minimal.wasm']) t('guardado após o 1º uso: ' + f, urls.includes('/' + f), urls.length);
  const fontes = urls.filter(u => /KaTeX_.*\.woff2$/.test(u));
  t('as 20 fontes do KaTeX foram completadas em segundo plano', fontes.length === 20, fontes.length);

  // 3. offline: nova aba, nada de rede
  await ctx.setOffline(true);
  const p2 = await ctx.newPage(); const falhasRede = []; p2.on('requestfailed', r => falhasRede.push(r.url())); const erros = []; p2.on('pageerror', e => erros.push(e.message));
  await p2.goto(URL0); await p2.waitForTimeout(1500);
  t('offline: o app abre', await p2.evaluate(() => !!document.getElementById('bottom-nav-farmacia') || document.body.children.length > 0));
  const off = await p2.evaluate(async () => {
    const ler = src => new Promise(res => { const s = document.createElement('script'); s.src = src; s.onload = () => res(true); s.onerror = () => res(false); document.head.appendChild(s); });
    const r = { katex: await window.FarmaKatex.pronto() };
    const el = document.createElement('div'); document.body.appendChild(el);
    r.formula = window.FarmaKatex.desenhar(el, '\\mathfrak{R} \\mathbb{N} \\mathcal{F} \\ce{Na+ + Cl- -> NaCl}', false);
    r.pdf = await ler('pdf-lib.min.js'); r.zip = await ler('jszip.min.js'); r.rdkit = await ler('RDKit_minimal.js');
    const w = await fetch('RDKit_minimal.wasm'); r.wasm = w.ok && (await w.arrayBuffer()).byteLength > 7000000;
    await document.fonts.ready;
    return r;
  });
  t('offline: KaTeX + mhchem disponíveis do cache', off.katex === true, off);
  t('offline: fórmula com fontes que o 1º uso não tocou (Fraktur, AMS, Caligraphic) desenha', off.formula === true, off);
  t('offline: pdf-lib, jszip, RDKit js e wasm do cache', off.pdf && off.zip && off.rdkit && off.wasm, off);
  const foraDoLocal = falhasRede.filter(u => !/supabase|google/.test(u) && /localhost/.test(u));
  t('offline: nenhum arquivo local falhou', foraDoLocal.length === 0, foraDoLocal);
  t('offline: sem erro de página', erros.length === 0, erros);
  console.log('e2e offline/sob demanda: ' + ok + ' ok, ' + falhas + ' falhas, de ' + (ok + falhas));
  await b.close(); process.exit(falhas ? 1 : 0);
})();
