/* E2E no chat real: precisa de Playwright e de um servidor local (python3 -m http.server 8765).  Rodar: node farmacia-potencias-giria.e2e.js
 * Cada caso tem uma expressão regular que a resposta DEVE satisfazer e outra que NÃO pode aparecer. */
const { chromium } = require('playwright');
const CASOS = [
 ['3 elevado a 3', /3³ = 3 × 3 × 3 = 27/], ['3^3', /3³ = 3 × 3 × 3 = 27/], ['3³', /3³ = 3 × 3 × 3 = 27/], ['3 elevado ao cubo', /3³ = 3 × 3 × 3 = 27/],
 ['quanto é três na terceira potência?', /3³ = 3 × 3 × 3 = 27/], ['2 elevado a 10', /= 1\.024/], ['5 ao quadrado', /5² = 5 × 5 = 25/], ['raiz quadrada de 9', /√9 = 3/],
 ['5²', /5² = 5 × 5 = 25/], ['4³', /4³ = 4 × 4 × 4 = 64/], ['10^0', /10⁰ = 1/], ['2^-2', /2⁻² = 1 ÷ 2² = 1 ÷ 4 = 0,25/], ['9^(1/2)', /√9 = 3/], ['2^3 × 4', /= 32/], ['(2+3)^2', /= 25/],
 ['2+3×4', /3 × 4 = 12.*2 \+ 12 = 14/], ['MDS', /Oxe, o que foi\?/], ['mds', /Oxe, o que foi\?/], ['Mds kkkkk', /Hehe, o que foi\?/], ['slk', /Oxe, o que foi\?/],
 ['MDS, não entendi essa conta.', /Me manda de novo a conta/], ['Vlw, agora entendi.', /ficou claro/], ['Vlw, agora entendi o cálculo.', /ficou claro/],
 ['MDS quanto é 3 elevado a 3?', /3³ = 3 × 3 × 3 = 27/], ['Quanto é 2^10? slk', /= 1\.024/], ['Me ajuda nessa conta, n entendi.', /Me manda a conta/],
 ['1/2 + 1/3', /5\/6/], ['aumentar 10% e depois diminuir 10% em 100', /99/], ['regra de três: 5 mL = 100 mg, 15 mL = ?', /x = 300 mg/],
 ['4 operários fazem em 12 horas, 8 operários fazem em quanto tempo?', /t₂ = 6 horas/], ['0,25 em fração', /1\/4/], ['soma cinco com dez', /5 \+ 10 = 15/], ['divide vinte por quatro', /20 ÷ 4 = 5/],
];
const PROIBIDO = /não consegui ligar|não encontrei isso no material|não entendi o que/i;
(async () => {
  const b = await chromium.launch(); const pg = await (await b.newContext({ viewport: { width: 400, height: 800 } })).newPage();
  await pg.addInitScript(() => { try { localStorage.setItem('farmacia_nome', 'Teste'); } catch (_) {} });
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForTimeout(1500);
  await pg.evaluate(() => window.FarmacIA.show()); await pg.waitForTimeout(400);
  for (const q of ['Maria','ela']) { await pg.evaluate(q => window.FarmacIA.ask(q), q); await pg.waitForTimeout(700); }
  let ok = 0, falhou = 0;
  for (const [q, re] of CASOS) {
    await pg.evaluate(q => window.FarmacIA.ask(q), q);
    await pg.waitForFunction(() => !window.FarmacIA.ocupado(), null, { timeout: 8000 }).catch(()=>{});
    await pg.waitForTimeout(200);
    const r = await pg.evaluate(() => { const m = [...document.querySelectorAll('#farma-messages .farma-msg.is-bot')]; return m[m.length-1].innerText.replace(/\s+/g,' '); });
    const bom = re.test(r) && !PROIBIDO.test(r);
    if (bom) ok++; else { falhou++; console.log('FALHOU >', q, '\n    ', r.slice(0, 220)); }
  }
  console.log('e2e: ' + ok + ' ok, ' + falhou + ' falhas, de ' + CASOS.length);
  await b.close(); process.exit(falhou ? 1 : 0);
})();
