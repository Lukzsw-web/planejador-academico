/* E2E da camada química no chat real. Precisa de Playwright e de servidor local:
 *   python3 -m http.server 8765   (na raiz do projeto)   e depois   node farmacia-quimica.e2e.js [pasta-de-capturas]
 * Confere: carga sob demanda do RDKit (nenhuma requisição antes do 1º pedido, uma só depois), ausência de CDN,
 * desenho no balão, estruturas inválidas sem desenho, histórico e funcionamento OFFLINE via Service Worker. */
const { chromium } = require('playwright');
const fs = require('fs');
const SHOTS = process.argv[2] || null;
let ok = 0, falhas = 0;
const t = (n, c, x) => { if (c) ok++; else { falhas++; console.log('FALHOU: ' + n + (x !== undefined ? ' → ' + JSON.stringify(x) : '')); } };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2 });
  const pg = await ctx.newPage();
  const reqs = [], externas = [], erros = [];
  pg.on('request', r => { const u = r.url(); reqs.push(u); if (!u.startsWith('http://localhost:8765') && !u.startsWith('data:') && !u.startsWith('blob:')) externas.push(u); });
  // (o Supabase já fazia parte do app; o que não pode existir é CDN/biblioteca externa para a química)
  pg.on('pageerror', e => erros.push(String(e)));
  await pg.addInitScript(() => { try { localStorage.setItem('farmacia_nome', 'Teste'); } catch (_) {} });
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForTimeout(2500);
  await pg.evaluate(() => window.FarmacIA.show()); await pg.waitForTimeout(400);
  for (const q of ['Maria', 'ela']) { await pg.evaluate(q => window.FarmacIA.ask(q), q); await pg.waitForTimeout(700); }
  t('nenhuma requisição ao RDKit antes do 1º pedido químico', !reqs.some(u => /RDKit_minimal/.test(u)));
  const ultimo = () => pg.evaluate(() => { const m = [...document.querySelectorAll('#farma-messages .farma-msg.is-bot')]; return m[m.length - 1]; }).then(() => null);
  const perguntar = async (q, esperaFigura) => {
    await pg.evaluate(q => window.FarmacIA.ask(q), q);
    await pg.waitForFunction(() => !window.FarmacIA.ocupado(), null, { timeout: 60000 }).catch(() => {});
    if (esperaFigura) await pg.waitForSelector('#farma-messages .farma-msg.is-bot:last-child figure.farma-mol.is-pronta svg', { timeout: 30000 }).catch(() => {});
    await pg.waitForTimeout(250);
    return pg.evaluate(() => {
      const m = [...document.querySelectorAll('#farma-messages .farma-msg.is-bot')].pop();
      const f = m.querySelector('figure.farma-mol'); const svg = f && f.querySelector('svg');
      return { texto: m.innerText.replace(/\s+/g, ' '), figura: !!f, svg: !!svg, pronta: !!(f && f.classList.contains('is-pronta')), erro: !!(f && f.classList.contains('is-erro')),
        atomos: svg ? new Set((svg.outerHTML.match(/atom-\d+/g) || [])).size : 0, ligacoes: svg ? new Set((svg.outerHTML.match(/bond-\d+/g) || [])).size : 0,
        larg: svg ? Math.round(svg.getBoundingClientRect().width) : 0, aria: svg ? svg.getAttribute('aria-label') : null };
    });
  };
  const tela = async (n) => { if (SHOTS) { const el = await pg.$('#farma-messages .farma-msg.is-bot:last-child'); if (el) await el.screenshot({ path: SHOTS + '/' + n + '.png' }); } };

  const nomes = [['estrutura do etanol', 3, 2, /Etanol/], ['desenhe a molécula de benzeno', 6, 6, /Benzeno/], ['estrutura da cafeína', 14, 15, /Cafeína/], ['estrutura da glicose', 12, 12, /Glicose/]];
  let primeiro = true;
  for (const [q, na, nb, re] of nomes) {
    const r = await perguntar(q, true);
    t(q + ': figura desenhada', r.figura && r.svg && r.pronta, r);
    t(q + ': átomos/ligações do desenho', r.atomos === na && r.ligacoes === nb, [r.atomos, r.ligacoes]);
    t(q + ': texto cita a substância', re.test(r.texto), r.texto.slice(0, 160));
    t(q + ': cabe na tela do celular (≤ 400 px)', r.larg > 100 && r.larg <= 400, r.larg);
    t(q + ': rótulo acessível', /Estrutura química 2D/.test(r.aria || ''), r.aria);
    await tela(q.replace(/\W+/g, '_'));
    if (primeiro) { primeiro = false; t('RDKit foi pedido após o 1º pedido', reqs.some(u => /RDKit_minimal\.wasm/.test(u)) && reqs.some(u => /RDKit_minimal\.js/.test(u))); }
  }
  const nWasm = reqs.filter(u => /RDKit_minimal\.wasm/.test(u)).length, nJs = reqs.filter(u => /RDKit_minimal\.js/.test(u)).length;
  t('motor carregado uma só vez nas 4 mensagens (wasm=' + nWasm + ', js=' + nJs + ')', nWasm === 1 && nJs === 1);
  t('nenhuma requisição externa de scripts/wasm (sem CDN)', externas.filter(u => !/\.supabase\.co\//.test(u)).length === 0, externas);

  // inválido / desconhecido / sugestão
  let r = await perguntar('desenhe o SMILES C(C', false);
  t('SMILES inválido: sem desenho', !r.figura && !r.svg && /não é uma estrutura química válida/.test(r.texto), r.texto.slice(0, 200));
  await tela('invalido');
  r = await perguntar('desenhe a molécula de xyzzonina', false);
  t('desconhecida: não identificada e sem desenho', !r.figura && /Não consegui identificar/.test(r.texto), r.texto.slice(0, 200));
  r = await perguntar('estrutura da cafeinna', false);
  t('typo: pergunta "quis dizer"', !r.figura && /quis dizer/.test(r.texto));
  r = await perguntar('estrutura da amoxicilina', true);
  t('molécula grande (amoxicilina) desenhada', r.pronta && r.atomos === 26 && r.ligacoes === 28, [r.atomos, r.ligacoes]);   // 25 átomos pesados + 1 H explícito desenhado no estereocentro (cunha tracejada)
  await tela('amoxicilina');

  // conversas normais continuam fluindo
  r = await perguntar('qual a estrutura curricular do curso?', false);
  t('"estrutura curricular" não vira pedido químico', !r.figura && !/Não consegui identificar essa molécula/.test(r.texto), r.texto.slice(0, 160));
  r = await perguntar('quanto é 2 + 2', false);
  t('conta continua no motor de cálculo', /= 4|4/.test(r.texto) && !r.figura);

  // histórico: guarda só o marcador e redesenha ao reabrir
  const hist = await pg.evaluate(() => JSON.stringify(Object.keys(localStorage).map(k => [k, (localStorage.getItem(k) || '').length])));
  const temSvgNoHist = await pg.evaluate(() => Object.keys(localStorage).some(k => /atom-\d/.test(localStorage.getItem(k) || '') && /farma/i.test(k)));
  t('histórico não guarda SVG (só o marcador data-smiles)', !temSvgNoHist, hist.slice(0, 200));
  const restaurou = await pg.evaluate(async () => {
    const V = window.FarmaVisual; const ids = V && V.historico && V.historico.listar ? V.historico.listar() : [];
    return ids.length;
  });
  console.log('   (conversas no histórico: ' + restaurou + ')');

  // ---- OFFLINE: o SW guardou o motor? ----
  await pg.waitForTimeout(800);
  const sw = await pg.evaluate(async () => { const reg = await navigator.serviceWorker.getRegistration(); const ks = await caches.keys(); const c = ks.length ? await caches.open(ks[0]) : null; const reqs = c ? (await c.keys()).map(r => r.url) : []; return { reg: !!reg && !!reg.active, wasm: reqs.some(u => /RDKit_minimal\.wasm/.test(u)), js: reqs.some(u => /RDKit_minimal\.js/.test(u)), base: reqs.some(u => /farmacia-quimica\.js/.test(u)) && reqs.some(u => /farmacia-quimica-base\.js/.test(u)) }; });
  t('SW ativo', sw.reg, sw);
  t('SW guardou RDKit_minimal.js e .wasm no cache', sw.wasm && sw.js, sw);
  t('SW guardou os módulos químicos no pré-cache da instalação', sw.base, sw);
  await ctx.setOffline(true);
  const pg2 = await ctx.newPage();
  const falhasOff = [];
  pg2.on('requestfailed', rq => falhasOff.push(rq.url()));
  await pg2.addInitScript(() => { try { localStorage.setItem('farmacia_nome', 'Teste'); } catch (_) {} });
  await pg2.goto('http://localhost:8765/index.html').catch(() => {}); await pg2.waitForTimeout(2500);
  await pg2.evaluate(() => window.FarmacIA.show()).catch(() => {}); await pg2.waitForTimeout(400);
  for (const q of ['Maria', 'ela']) { await pg2.evaluate(q => window.FarmacIA.ask(q), q); await pg2.waitForTimeout(700); }
  await pg2.evaluate(() => window.FarmacIA.ask('estrutura da cafeína'));
  await pg2.waitForFunction(() => !window.FarmacIA.ocupado(), null, { timeout: 60000 }).catch(() => {});
  await pg2.waitForSelector('#farma-messages .farma-msg.is-bot:last-child figure.farma-mol.is-pronta svg', { timeout: 30000 }).catch(() => {});
  const off = await pg2.evaluate(() => { const m = [...document.querySelectorAll('#farma-messages .farma-msg.is-bot')].pop(); const f = m.querySelector('figure.farma-mol'); return { pronta: !!(f && f.classList.contains('is-pronta') && f.querySelector('svg')), atomos: f && f.querySelector('svg') ? new Set(f.querySelector('svg').outerHTML.match(/atom-\d+/g)).size : 0 }; });
  t('OFFLINE: cafeína desenhada sem rede (motor vindo do cache)', off.pronta && off.atomos === 14, off);
  if (SHOTS) { const el = await pg2.$('#farma-messages .farma-msg.is-bot:last-child'); if (el) await el.screenshot({ path: SHOTS + '/offline_cafeina.png' }); }
  t('sem erros de JavaScript na página', erros.length === 0, erros);
  console.log('e2e química: ' + ok + ' ok, ' + falhas + ' falhas');
  await b.close(); process.exit(falhas ? 1 : 0);
})();
