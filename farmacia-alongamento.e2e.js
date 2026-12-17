/* Letras repetidas, caixa e erro de digitação não mudam o sentido, no chat real (Playwright + python3 -m http.server 8765).
 * Roda:  node farmacia-alongamento.e2e.js */
const { chromium } = require('playwright');
const GRUPOS = [
  { nome: 'oi', base: 'oi', variantes: ['ooooooooooi', 'oiiiiiiii', 'OIII', 'oii', 'ooi', 'OOOOI', 'Oiii!', 'oI'] },
  { nome: 'obrigado', base: 'obrigado', variantes: ['obrigadooooo', 'obrigadoo', 'OBRIGADOOO', 'obrigaaaado'] },
  { nome: 'bom dia', base: 'bom dia', variantes: ['boooom dia', 'bommm diiia', 'BOM DIAAAA'] },
  { nome: 'pergunta', base: 'o que é ATP', variantes: ['o que éééé ATP', 'OOOO QUE E ATPPP?'], igual: true }
];
(async () => {
  const b = await chromium.launch(); const pg = await (await b.newContext({ viewport: { width: 400, height: 800 } })).newPage();
  await pg.addInitScript(() => { try { localStorage.setItem('farmacia_nome', 'Teste'); } catch (_) {} });
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForTimeout(1500);
  await pg.evaluate(() => window.FarmacIA.show()); await pg.waitForTimeout(400);
  for (const q of ['Maria', 'ela']) { await pg.evaluate(q => window.FarmacIA.ask(q), q); await pg.waitForTimeout(700); }
  const perguntar = async q => {
    await pg.evaluate(q => window.FarmacIA.ask(q), q);
    await pg.waitForFunction(() => !window.FarmacIA.ocupado(), null, { timeout: 15000 }).catch(() => {}); await pg.waitForTimeout(250);
    return pg.evaluate(() => { const m = [...document.querySelectorAll('#farma-messages .farma-msg.is-bot')]; return m[m.length - 1].innerText.replace(/\s+/g, ' ').trim(); });
  };
  let ok = 0, falhas = 0;
  for (const g of GRUPOS) {
    await pg.evaluate(() => window.FarmacIA.reset()); await pg.waitForTimeout(300);
    const conhecidas = new Set();                       // respostas possíveis da forma limpa (a saudação varia)
    for (let i = 0; i < (g.igual ? 1 : 8); i++) conhecidas.add(await perguntar(g.base));
    for (const v of g.variantes) {
      const r = await perguntar(v);
      const bom = !/n[ãa]o entendi/i.test(r) && [...conhecidas].some(c => c.slice(0, 120) === r.slice(0, 120));
      if (bom) ok++; else { falhas++; console.log('FALHOU [' + g.nome + ']', JSON.stringify(v), '\n   resposta:', r.slice(0, 160), '\n   esperava uma de:', [...conhecidas].map(x => x.slice(0, 60))); }
    }
  }
  console.log('e2e alongamento: ' + ok + ' ok, ' + falhas + ' falhas, de ' + (ok + falhas));
  await b.close(); process.exit(falhas ? 1 : 0);
})();
