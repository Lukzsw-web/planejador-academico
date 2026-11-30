/* E2E das fichas visuais, elementos e substâncias simples no chat real (navegador, Service Worker, offline, histórico).
 *   (na raiz)  python3 -m http.server 8765   e depois   node farmacia-elementos.e2e.js [pasta-de-capturas]
 * Requer Playwright. Confere também: ausência de rolagem horizontal, tema claro/escuro, botão copiar e erros de JS. */
const { chromium } = require('playwright');
const SHOTS = process.argv[2] || null;
let ok = 0, falhas = 0;
const t = (n, c, x) => { if (c) ok++; else { falhas++; console.log('FALHOU: ' + n + (x !== undefined ? ' → ' + JSON.stringify(x).slice(0, 300) : '')); } };
const URL = 'http://localhost:8765/index.html';
async function abrir(ctx, largura, escuro) {
  const pg = await ctx.newPage(); await pg.setViewportSize({ width: largura, height: 860 });
  await pg.addInitScript((d) => { try { localStorage.setItem('farmacia_nome', 'Teste'); localStorage.setItem('planejador_onboarded_v1', '1'); if (d) document.documentElement.classList.add('dark'); } catch (_) {} }, !!escuro);
  await pg.goto(URL); await pg.waitForTimeout(2200);
  await pg.getByText('FarmacIA', { exact: false }).first().click().catch(() => {});
  await pg.evaluate(() => window.FarmacIA.show()).catch(() => {}); await pg.waitForTimeout(500);
  for (const q of ['Maria', 'ela']) { await pg.evaluate(q => window.FarmacIA.ask(q), q); await pg.waitForTimeout(650); }
  return pg;
}
async function perguntar(pg, q, esperaSvg) {
  await pg.evaluate(q => window.FarmacIA.ask(q), q);
  await pg.waitForFunction(() => !window.FarmacIA.ocupado(), null, { timeout: 60000 }).catch(() => {});
  if (esperaSvg) await pg.waitForSelector('#farma-messages .farma-msg.is-bot:last-child figure.farma-mol.is-pronta svg', { timeout: 30000 }).catch(() => {});
  await pg.waitForTimeout(300);
  return pg.evaluate(() => {
    const m = [...document.querySelectorAll('#farma-messages .farma-msg.is-bot')].pop(), b = m.querySelector('.farma-bubble');
    const c = document.querySelector('#farma-messages');
    const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT); const ps = []; while (w.nextNode()) ps.push(w.currentNode.nodeValue);   // textContent com espaço entre blocos (o CSS põe rótulos em maiúsculas; innerText as devolveria assim)
    return { txt: ps.join(' ').replace(/\s+/g, ' ').trim(), fichas: b.querySelectorAll('.fc-ficha').length, cartoes: b.querySelectorAll('.fc-card, .fc-destaque, .fc-expl, .fc-aviso').length,
      figuras: b.querySelectorAll('figure.farma-mol').length, svgs: b.querySelectorAll('figure.farma-mol svg').length, atomo: !!b.querySelector('.fc-diagrama svg .fc-nuc'),
      subs: b.querySelectorAll('sub').length, sups: b.querySelectorAll('sup').length, chips: document.querySelectorAll('#farma-chips .farma-chip, #farma-messages .farma-chip, .farma-chips .farma-chip').length,
      overflow: Math.max(b.scrollWidth - b.clientWidth, c ? c.scrollWidth - c.clientWidth : 0), larguraBolha: Math.round(b.getBoundingClientRect().width) };
  });
}
const tela = async (pg, nome) => { if (SHOTS) await pg.screenshot({ path: SHOTS + '/' + nome + '.png' }); };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ deviceScaleFactor: 2 });
  const reqs = [], erros = [];
  const pg = await abrir(ctx, 400, false);
  pg.on('request', r => reqs.push(r.url()));   // só o que a página pede (o Service Worker não conta)
  pg.on('pageerror', e => erros.push(String(e))); pg.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|supabase/i.test(m.text())) erros.push(m.text()); });
  const rdkit = () => reqs.filter(u => /RDKit_minimal/.test(u)).length;

  // --- elemento / átomo isolado: não pode baixar o RDKit
  let r = await perguntar(pg, 'desenhe o átomo de oxigênio', false);
  t('átomo de oxigênio: ficha com SVG do átomo e cartões', r.atomo && r.cartoes >= 4 && /Oxigênio/.test(r.txt) && /Número atômico 8/.test(r.txt) && /8 prótons · 8 elétrons/.test(r.txt), r);
  t('átomo isolado NÃO baixou o RDKit', rdkit() === 0, rdkit());
  await tela(pg, 'el_oxigenio');
  r = await perguntar(pg, 'desenhe o bóhrio', false); t('bóhrio (107) e não boro', /Bóhrio/.test(r.txt) && /Número atômico 107/.test(r.txt) && !/Número atômico 5\b/.test(r.txt) && r.atomo, r.txt);
  r = await perguntar(pg, 'desenhe o boro', false); t('boro (5), sem molécula', /Número atômico 5\b/.test(r.txt) && r.figuras === 0 && r.atomo, r.txt);
  await tela(pg, 'el_boro');
  r = await perguntar(pg, 'desenhe o grafite', false); t('grafite: aviso de rede covalente, sem figura molecular', /Não há molécula para desenhar/.test(r.txt) && r.figuras === 0, r.txt);
  t('nada disso baixou o RDKit', rdkit() === 0);

  // --- ambiguidade e chips
  r = await perguntar(pg, 'desenhe o oxigênio', false);
  t('oxigênio: pergunta e oferece opções (chips)', /pode ser/.test(r.txt) && r.figuras === 0 && r.chips >= 3, r);
  await tela(pg, 'ambiguo');
  const clicou = await pg.evaluate(() => { const bt = [...document.querySelectorAll('.farma-chip[data-farma-ask]')].find(x => /O₂/.test(x.textContent)); if (bt) { bt.click(); return true; } return false; });
  await pg.waitForFunction(() => !window.FarmacIA.ocupado(), null, { timeout: 60000 }).catch(() => {});
  await pg.waitForSelector('#farma-messages .farma-msg.is-bot:last-child figure.farma-mol.is-pronta svg', { timeout: 30000 }).catch(() => {});
  r = await pg.evaluate(() => { const b = [...document.querySelectorAll('#farma-messages .farma-msg.is-bot')].pop().querySelector('.farma-bubble'); return { txt: b.innerText.replace(/\s+/g, ' '), svg: !!b.querySelector('figure.farma-mol svg') }; });
  t('chip "O₂" levou à molécula O₂ desenhada', clicou && r.svg && /Oxigênio gasoso/.test(r.txt) && /2 átomos · 16 prótons · 16 elétrons/.test(r.txt), [clicou, r.txt.slice(0, 200)]);
  t('só agora o RDKit foi baixado (uma vez)', rdkit() === 2, rdkit());   // .js + .wasm
  await tela(pg, 'o2');

  // --- fichas de composto
  r = await perguntar(pg, 'desenhe o etanol', true);
  t('etanol: ficha com figura, estatísticas, composição, destaque e resumo', r.svgs === 1 && r.cartoes >= 6 && /Etanol/.test(r.txt) && /46,07 g\/mol/.test(r.txt) && /9 átomos · 26 prótons · 26 elétrons/.test(r.txt), r);
  t('etanol: subscritos reais (<sub>) e sem metadados técnicos', r.subs >= 2 && !/SMILES|InChI|RDKit|OPSIN|cache|Service Worker/i.test(r.txt), r.txt);
  t('etanol: sem rolagem horizontal (400 px)', r.overflow <= 1, r.overflow);
  await tela(pg, 'etanol');
  r = await perguntar(pg, 'estrutura do íon amônio', true); t('íon com carga: NH₄⁺ com sobrescrito e elétrons corretos', r.sups >= 1 && /5 átomos · 11 prótons · 10 elétrons · carga \+1/.test(r.txt), r.txt);
  r = await perguntar(pg, 'desenhe a cafeína', true); t('cafeína desenhada (14 átomos pesados)', r.svgs === 1 && /24 átomos · 102 prótons · 102 elétrons/.test(r.txt));
  const nAtomos = await pg.evaluate(() => new Set(document.querySelector('#farma-messages .farma-msg.is-bot:last-child figure.farma-mol svg').outerHTML.match(/atom-\d+/g)).size);
  t('cafeína: desenho com 14 átomos', nAtomos === 14, nAtomos);
  await tela(pg, 'cafeina');
  r = await perguntar(pg, 'desenhe a glicose', true); t('glicose: 24 átomos · 96 prótons', /24 átomos · 96 prótons · 96 elétrons/.test(r.txt));
  r = await perguntar(pg, 'compare etanol e metanol', true); t('comparação: duas figuras e tabela', r.figuras === 2 && r.svgs === 2 && /32,04 g\/mol/.test(r.txt), r);
  await tela(pg, 'comparacao');
  r = await perguntar(pg, 'desenhe o SMILES C(C', false); t('SMILES inválido: sem figura', r.figuras === 0 && /não é uma estrutura química válida/.test(r.txt), r.txt);

  // --- ampliar a estrutura
  await perguntar(pg, 'desenhe a cafeína', true);
  await pg.evaluate(() => document.querySelector('#farma-messages .farma-msg.is-bot:last-child figure.farma-mol svg').dispatchEvent(new MouseEvent('click', { bubbles: true })));
  await pg.waitForTimeout(200);
  const zoom = await pg.evaluate(() => { const z = document.querySelector('.fc-zoom'); return z ? { svg: !!z.querySelector('svg'), dialogo: z.getAttribute('role') === 'dialog' } : null; });
  t('ampliar abre sobreposição com a estrutura', zoom && zoom.svg && zoom.dialogo, zoom);
  await tela(pg, 'zoom');
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(150);
  t('Esc fecha a ampliação', await pg.evaluate(() => !document.querySelector('.fc-zoom')));

  // --- cálculo em etapas visuais
  r = await perguntar(pg, 'tenho 10 g de soluto em 2 L de solução, qual a concentração?', false);
  const calc = await pg.evaluate(() => { const b = [...document.querySelectorAll('#farma-messages .farma-msg.is-bot')].pop().querySelector('.farma-bubble'); return { calc: !!b.querySelector('.fc-calc'), info: !!b.querySelector('.fc-info'), formula: !!b.querySelector('.fc-formula'), etapas: !!b.querySelector('.fc-etapas'), res: (b.querySelector('.fc-resultado') || {}).textContent || '' }; });
  t('cálculo: dados, fórmula, etapas e resultado 5 g/L', calc.calc && calc.info && calc.formula && calc.etapas && /5\s*g\/L/.test(calc.res), calc);
  await tela(pg, 'calculo');
  r = await perguntar(pg, 'quanto é 2 + 2', false); t('pergunta simples continua curta (sem cartões)', r.cartoes === 0, r);

  // --- botão copiar: texto legível
  const copiado = await pg.evaluate(() => { const b = [...document.querySelectorAll('#farma-messages .farma-msg.is-bot')].filter(m => m.querySelector('figure.farma-mol[data-nome="Etanol"]'))[0].querySelector('.farma-bubble'); return window.FarmaVisual.textoDaResposta(b); });
  t('texto copiado traz nome, fórmula e massa (sem lixo de SVG/botão)', /Etanol/.test(copiado) && /C2H6O|C₂H₆O/.test(copiado) && /46,07/.test(copiado) && !/<svg|Ampliar|atom-\d/.test(copiado), copiado.slice(0, 300));

  // --- histórico: recarregar preserva a apresentação
  await pg.waitForTimeout(500);
  await pg.reload(); await pg.waitForTimeout(2500);
  await pg.getByText('FarmacIA', { exact: false }).first().click().catch(() => {}); await pg.evaluate(() => window.FarmacIA.show()).catch(() => {}); await pg.waitForTimeout(800);
  await pg.evaluate(() => { const V = window.FarmaVisual, l = V.historico.listar(); window.FarmacIA.restaurar(V.historico.obter(l[0].id)); });   // o mesmo caminho do menu "Histórico → continuar"
  await pg.waitForTimeout(3500);
  const h = await pg.evaluate(() => { const fs = [...document.querySelectorAll('#farma-messages .fc-ficha')]; return { fichas: fs.length, subs: document.querySelectorAll('#farma-messages .fc-ficha sub').length, comSvg: document.querySelectorAll('#farma-messages figure.farma-mol svg').length, atomos: document.querySelectorAll('#farma-messages .fc-diagrama svg .fc-nuc').length, calc: document.querySelectorAll('#farma-messages .fc-calc').length, res: document.querySelectorAll('#farma-messages .fc-resultado').length }; });
  t('histórico: fichas restauradas com subscritos, átomo e calc', h.fichas >= 8 && h.subs >= 5 && h.atomos >= 2 && h.calc >= 1 && h.res >= 1, h);
  t('histórico: estruturas redesenhadas a partir do marcador', h.comSvg >= 5, h);
  await tela(pg, 'historico');

  // --- Service Worker + offline
  const sw = await pg.evaluate(async () => { const ks = await caches.keys(); const c = await caches.open(ks[0]); const u = (await c.keys()).map(r => r.url); return { wasm: u.some(x => /RDKit_minimal\.wasm/.test(x)), js: u.some(x => /RDKit_minimal\.js/.test(x)), mods: ['farmacia-elementos.js', 'farmacia-substancias-simples.js', 'farmacia-cartoes.js', 'farmacia-quimica.js', 'farmacia-quimica-base.js'].every(f => u.some(x => x.endsWith('/' + f))) }; });
  t('SW: 5 módulos novos no pré-cache e motor RDKit no cache', sw.mods && sw.wasm && sw.js, sw);
  await ctx.setOffline(true);
  const off = await abrir(ctx, 400, false);
  r = await perguntar(off, 'desenhe o átomo de ouro', false); t('OFFLINE: átomo de ouro (Au, 79)', /Número atômico 79/.test(r.txt) && r.atomo, r.txt);
  r = await perguntar(off, 'desenhe o oxigênio molecular', true); t('OFFLINE: O₂ desenhado (motor vindo do cache)', r.svgs === 1 && /Oxigênio gasoso/.test(r.txt), r.txt);
  r = await perguntar(off, 'desenhe o etanol', true); t('OFFLINE: ficha de etanol completa', r.svgs === 1 && /9 átomos · 26 prótons/.test(r.txt), r.txt);
  await off.close(); await ctx.setOffline(false);

  // --- responsividade e temas
  for (const [w, nome, escuro] of [[320, 'w320', false], [360, 'w360', false], [412, 'w412_escuro', true], [820, 'w820', false]]) {
    const p2 = await abrir(ctx, w, escuro);
    for (const q of ['desenhe o etanol', 'desenhe o átomo de ferro', 'desenhe a glicose']) r = await perguntar(p2, q, /etanol|glicose/.test(q));
    t(nome + ': sem rolagem horizontal na conversa', r.overflow <= 1, r.overflow);
    const rolagem = await p2.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    t(nome + ': página sem rolagem horizontal', rolagem <= 1, rolagem);
    await tela(p2, nome); await p2.close();
  }
  t('sem erros de JavaScript/console', erros.length === 0, erros);
  console.log('e2e fichas: ' + ok + ' ok, ' + falhas + ' falhas');
  await b.close(); process.exit(falhas ? 1 : 0);
})();
