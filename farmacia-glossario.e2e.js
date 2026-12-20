/* Teste de ponta a ponta da consulta aos glossários, no chat real (precisa de Playwright e de um servidor local: python3 -m http.server 8765).
 * Roda:  node farmacia-glossario.e2e.js   (CHROME_PATH=/caminho/do/chrome se o Playwright não tiver navegador próprio).
 * Sai com código 1 se alguma verificação falhar. */
const { chromium } = require('playwright');
const NAO_ENTENDI = /Não consegui ligar|não entendi o que|não encontrei isso/i;
const CONVERSAS = [
  ['Oi klo', /Maria[\s\S]*ajudar/, NAO_ENTENDI], ['Oii klooo', /Maria[\s\S]*ajudar/, NAO_ENTENDI], ['e aí klo', /Maria[\s\S]*ajudar/, NAO_ENTENDI],
  ['vlw klo', /De nada/, NAO_ENTENDI],
  ['oi blablabla', /^Oi! Tô por aqui\. Não peguei bem o “blablabla”/, NAO_ENTENDI],
  ['cringe', /“cringe” quer dizer vergonhoso/, NAO_ENTENDI], ['tbh', /“tbh” quer dizer para ser sincero/, NAO_ENTENDI], ['mood', /“mood” quer dizer estado de espírito/, NAO_ENTENDI],
  ['ss', /Certo!/, NAO_ENTENDI],
  ['quanto é 20% de 500', /FÓRMULA[\s\S]*100/, /quer dizer/],
  ['o que é farmacocinética', /ADME/, /quer dizer/],
  ['explica biodisponibilidade tbh', /Biodisponibilidade[\s\S]*DEFINIÇÃO/, /quer dizer/],
  ['vou viajar no fds', null, /Tá puxado/]
];
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
  const pg = await (await b.newContext({ viewport: { width: 400, height: 800 } })).newPage();
  const erros = []; pg.on('pageerror', e => erros.push(String(e).slice(0, 160)));
  await pg.addInitScript(() => { try { localStorage.setItem('farmacia_nome', 'Teste'); } catch (_) {} });
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForTimeout(2500);
  await pg.evaluate(() => window.FarmacIA.show()); await pg.waitForTimeout(400);
  for (const q of ['Maria', 'ela']) { await pg.evaluate(q => window.FarmacIA.ask(q), q); await pg.waitForTimeout(700); }
  let ok = 0, falhas = 0;
  if (await pg.evaluate(() => !!window.DicionarioGiriasPTBR && !!window.FarmaGlossario)) ok++; else { falhas++; console.log('FALHOU: dicionário/FarmaGlossario não carregaram no navegador'); }
  for (const [q, quer, naoQuer] of CONVERSAS) {
    await pg.evaluate(() => window.FarmacIA.reset()); await pg.waitForTimeout(200);
    await pg.evaluate(q => window.FarmacIA.ask(q), q);
    await pg.waitForFunction(() => !window.FarmacIA.ocupado(), null, { timeout: 15000 }).catch(() => {});
    await pg.waitForTimeout(250);
    const r = await pg.evaluate(() => { const m = [...document.querySelectorAll('#farma-messages .farma-msg.is-bot')]; return m[m.length - 1].innerText.replace(/\s+/g, ' '); });
    if ((!quer || quer.test(r)) && !(naoQuer && naoQuer.test(r))) ok++; else { falhas++; console.log('FALHOU', JSON.stringify(q), '\n   resposta:', r.slice(0, 200)); }
  }
  if (erros.length) { falhas++; console.log('FALHOU: erros de página', erros); } else ok++;
  console.log('e2e glossário: ' + ok + ' ok, ' + falhas + ' falhas');
  await b.close(); process.exit(falhas ? 1 : 0);
})();
