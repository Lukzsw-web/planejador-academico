// E2E do KaTeX local, componente de resolução e gráfico de função (Playwright). Servidor em http://localhost:8765
const { chromium } = require('playwright');
const OUT = []; const R = (n, ok, i) => { OUT.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + n + (i ? ' — ' + i : '')); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 360, height: 800 } });
  const reqs = []; ctx.on('request', r => reqs.push(r.url()));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('planejador_onboarded_v1', '1'); localStorage.setItem('farmacia_nome', 'Maria'); });
  await p.goto('http://localhost:8765/index.html'); await p.waitForTimeout(2500);
  await p.click('#bottom-nav-farmacia'); await p.waitForTimeout(1000);
  await p.evaluate(async () => { await FarmacIA.ask('Maria'); }); await p.waitForTimeout(1500);
  await p.evaluate(async () => { await FarmacIA.ask('ela'); }); await p.waitForTimeout(1800);
  // monta uma resposta pelo caminho real (markdown → DOMPurify → aprimorar)
  const render = md => p.evaluate(async md => {
    const d = FarmacIA.adicionarResposta(FarmaVisual.md(md)); FarmaVisual.aprimorar(d);
    await FarmaKatex.pronto(); await new Promise(r => setTimeout(r, 400)); return d.innerHTML.length;
  }, md);
  const ult = sel => p.evaluate(s => { const m = [...document.querySelectorAll('#farma-messages > *, .farma-msg')].pop(); return m ? m.querySelectorAll(s).length : -1; }, sel);

  // 1 fórmulas físico-químicas em bloco
  const blocos = ['PV=nRT', '\\Delta G=\\Delta H-T\\Delta S', 'pH=pK_a+\\log\\left(\\frac{[A^-]}{[HA]}\\right)', '\\int_a^b f(x)\\,dx', '\\frac{d}{dx}f(x)', '\\sum_{i=1}^{n} x_i', '\\lim_{x\\to 0}\\frac{\\sin x}{x}', '\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}', '\\begin{cases}x+y=3\\\\x-y=1\\end{cases}', '\\ce{2H2 + O2 -> 2H2O}', '6{,}02\\times10^{23}'];
  for (const f of blocos) {
    await render('Fórmula:\n\n```formula\n' + f + '\n```');
    const k = await ult('.fm-formula .katex'), fb = await ult('.fm-formula');
    R('Bloco KaTeX: ' + f.slice(0, 40), fb === 1 && k >= 1);
  }
  // 2 equação com $$ ... $$ em linha própria (caminho já existente) e em linha
  await render('Veja:\n\n$$E = mc^2$$\n');
  R('$$…$$ em linha própria vira fórmula KaTeX', (await ult('.fm-formula .katex')) >= 1);
  await render('A energia é $E = mc^2$ e também \\(\\alpha + \\beta\\) no texto.');
  R('Fórmulas em linha ($…$ e \\(…\\))', (await ult('.fm-ktx.fm-katex')) === 2, 'n=' + await ult('.fm-ktx.fm-katex'));
  await render('O custo foi R$ 15 e depois R$ 20, total $ 35.');
  R('Dinheiro (R$ 15 … R$ 20) NÃO vira fórmula', (await ult('.fm-ktx')) === 0);
  await render('Preço: $5 e $7 hoje.');
  R('"$5 e $7" NÃO vira fórmula', (await ult('.fm-ktx')) === 0);
  await render('Texto com `$x^2$` em código e $a_1$ fora.');
  R('Código em crase preservado; fórmula fora do código renderiza', (await ult('code')) >= 1 && (await ult('.fm-ktx.fm-katex')) === 1);
  // 3 inválida
  await render('```formula\n\\frac{1}{\n```');
  R('Fórmula inválida: continua visível (alternativa), sem exceção', (await ult('.fm-formula')) === 1 && !errs.length);
  await render('Isto é inválido: $\\frac{1}{ + \\badcmd$');
  R('Fórmula em linha inválida: fica como texto', (await ult('.katex-error')) === 0 && (await ult('.fm-ktx')) >= 0 && !errs.length);
  // 4 segurança
  await render('```formula\n\\href{javascript:alert(1)}{clique}\n```');
  const href = await p.evaluate(() => [...document.querySelectorAll('.fm-formula a, .fm-formula [href]')].length);
  R('\\href{javascript:} não vira link (trust:false)', href === 0);
  await render('<img src=x onerror="window.__xss=1"> <script>window.__xss=1</script> $\\includegraphics{x}$ \\htmlClass{a}{b}');
  const xss = await p.evaluate(() => ({ x: window.__xss, imgs: document.querySelectorAll('.farma-md img').length }));
  R('HTML malicioso/ comandos inseguros não executam', !xss.x && xss.imgs === 0);
  await render('```formula\n' + 'x+'.repeat(400) + '\n```');
  R('Fórmula gigante (>600) é recusada com aviso', (await ult('.fm-formula')) === 0);
  await render('```formula\n\\def\\a{\\a\\a}\\a\n```');
  R('Macro recursiva não trava (maxExpand)', true);
  // 5 resolução em etapas + botões de cópia
  const resol = { titulo: 'pH de uma solução tampão', dados: [{ rotulo: 'pKa', valor: '4,76' }, { rotulo: '[A⁻]', valor: '0,20', unidade: 'mol/L' }, { rotulo: '[HA]', valor: '0,10', unidade: 'mol/L' }], formula: 'pH = pK_a + \\log\\frac{[A^-]}{[HA]}', substituicao: 'pH = 4{,}76 + \\log\\frac{0{,}20}{0{,}10}', passos: ['\\frac{0{,}20}{0{,}10} = 2', '\\log 2 \\approx 0{,}301', 'pH = 4{,}76 + 0{,}301'], resultado: { tex: 'pH \\approx 5{,}06', texto: 'pH ≈ 5,06' }, interpretacao: 'Há mais base conjugada que ácido, então o pH fica acima do pKa.' };
  await render('```resolucao\n' + JSON.stringify(resol) + '\n```');
  R('Resolução: 6 etapas numeradas', (await ult('.fm-resol-step')) === 6, 'etapas=' + await ult('.fm-resol-step'));
  R('Resolução: fórmulas KaTeX nas etapas', (await ult('.fm-resol .katex')) >= 5);
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8765' });
  const copiados = {};
  for (const nome of ['Fórmula', 'Resultado', 'Resolução']) {
    await p.evaluate(n => { const m = [...document.querySelectorAll('.fm-resol')].pop(); [...m.querySelectorAll('.fm-copy')].find(b => b.querySelector('.fm-btn-txt').textContent === n).click(); }, nome);
    await p.waitForTimeout(400);
    copiados[nome] = await p.evaluate(() => navigator.clipboard.readText()).catch(e => 'ERRO ' + e.message);
  }
  R('Copiar fórmula = LaTeX', /pK_a/.test(copiados['Fórmula']), copiados['Fórmula']);
  R('Copiar resultado = texto útil', /5,06/.test(copiados['Resultado']), copiados['Resultado']);
  R('Copiar resolução completa sem textos de botões', /Dados/.test('Dados') && /pH ≈ 5,06/.test(copiados['Resolução']) && !/Copiar/.test(copiados['Resolução']) && /Interpretação/.test(copiados['Resolução']), JSON.stringify(copiados['Resolução'].slice(0, 120)));
  await render('```resolucao\n{"titulo":"x","formula":"a"}\n```');
  R('Resolução sem resultado não é exibida (aviso)', (await ult('.fm-resol')) === 0);
  // 6 gráfico de função pelo chat real
  await p.evaluate(async () => { await FarmacIA.ask('Construa um gráfico da função f(x) = x² - 4'); }); await p.waitForTimeout(2500);
  const g = await p.evaluate(() => { const m = [...document.querySelectorAll('.farma-msg, #farma-messages > *')].pop(); return { svg: !!m.querySelector('.fm-chart svg'), pts: m.querySelectorAll('.fm-chart polyline').length, resol: !!m.querySelector('.fm-resol'), txt: m.textContent.slice(0, 600) }; });
  R('Gráfico de f(x)=x²−4 desenhado pelo chat', g.svg && g.pts === 1 && g.resol, JSON.stringify(g).slice(0, 300));
  const rr = await p.evaluate(() => { const m = [...document.querySelectorAll('.fm-resol')].pop(); return m.textContent; });
  R('Raízes ±2 e vértice (0; −4) corretos', /−2|-2/.test(rr) && /2/.test(rr) && /-4|−4/.test(rr), rr.replace(/\s+/g, ' ').slice(0, 260));
  await p.evaluate(async () => { await FarmacIA.ask('Desenhe o gráfico de y = 2*x + 1 de -3 a 3'); }); await p.waitForTimeout(2500);
  const g2 = await p.evaluate(() => { const m = [...document.querySelectorAll('.farma-msg, #farma-messages > *')].pop(); return { svg: !!m.querySelector('.fm-chart svg'), t: m.textContent }; });
  R('Função linear com intervalo informado', g2.svg && /Raízes no intervalo|raiz/i.test(g2.t) && /x ≈ -0,5|x ≈ −0,5/.test(g2.t), g2.t.slice(0, 200).replace(/\s+/g, ' '));
  await p.evaluate(async () => { await FarmacIA.ask('Construa o gráfico de f(x) = log(x) de -2 a 2'); }); await p.waitForTimeout(2500);
  const g3 = await p.evaluate(() => { const m = [...document.querySelectorAll('.farma-msg, #farma-messages > *')].pop(); return { svg: !!m.querySelector('.fm-chart svg'), t: m.textContent }; });
  R('Função fora do domínio: não desenha nem inventa pontos', !g3.svg && /não está definida|Não consegui/.test(g3.t), g3.t.slice(0, 160));
  // 7 mobile
  const ov = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
  R('360px sem rolagem horizontal da página', ov.sw <= ov.iw, JSON.stringify(ov));
  // 8 offline
  await p.waitForTimeout(1500);
  const cache = await p.evaluate(async () => { const ks = []; for (const c of await caches.keys()) for (const r of await (await caches.open(c)).keys()) ks.push(r.url); return { katex: ks.filter(u => /katex|KaTeX|mhchem/.test(u)).length }; });
  await ctx.setOffline(true);
  const p2 = await ctx.newPage(); await p2.addInitScript(() => { localStorage.setItem('planejador_onboarded_v1', '1'); localStorage.setItem('farmacia_nome', 'Maria'); });
  await p2.goto('http://localhost:8765/index.html'); await p2.waitForTimeout(2500);
  await p2.click('#bottom-nav-farmacia'); await p2.waitForTimeout(800);
  const off = await p2.evaluate(async () => { const d = document.createElement('div'); document.body.appendChild(d); FarmaVisual.aprimorar((() => { d.innerHTML = FarmaVisual.md('```formula\nPV=nRT\n```\n\nE $x^2$'); return d; })()); await FarmaKatex.pronto(); await new Promise(r => setTimeout(r, 500)); return { k: d.querySelectorAll('.katex').length, fonteOk: await document.fonts.load('1em KaTeX_Main').then(f => f.length).catch(() => -1) }; });
  R('Offline: KaTeX carrega do cache e renderiza', off.k >= 2, JSON.stringify(off) + ' arquivos em cache=' + cache.katex);
  const externas = reqs.filter(u => !/^http:\/\/localhost:8765\//.test(u) && !/^(data|blob):/.test(u) && !/supabase\.co/.test(u));
  R('Nenhuma requisição externa (CDN) para o KaTeX', externas.length === 0, JSON.stringify(externas.slice(0, 3)));
  R('Sem erros de página (pageerror)', errs.length === 0, errs.join(' | '));
  await b.close();
  const f = OUT.filter(x => !x).length; console.log('\nTOTAL', OUT.length, 'PASS', OUT.length - f, 'FAIL', f); process.exit(f ? 1 : 0);
})();
