/* Teste de ponta a ponta da camada de diálogo, no chat real (precisa de Playwright e de um servidor local: python3 -m http.server 8765).
 * Roda:  node farmacia-dialogo.e2e.js   (sai com código 1 se alguma verificação falhar). */
const { chromium } = require('playwright');
const CONVERSAS = [
  { nome: 'elipse de elemento', turnos: [
    ['desenha o átomo de ferro', /Ferro/], ['agora o de ouro', /pedido anterior, agora com Ouro[\s\S]*Au/], ['faz o mesmo com o cobre', /agora com Cobre[\s\S]*Cu/],
    ['e a água?', /agora com Água[\s\S]*H2O/], ['e o ouru?', /Você quis dizer\s*Ouro/] ] },
  { nome: 'elipse numérica', turnos: [['quanto é 20% de 500', /100/], ['e se for 30%?', /agora com 30%[\s\S]*150/]] },
  { nome: 'elipse de dado', turnos: [['massa atômica do ferro', /55,845/], ['e do ouro?', /196,967/]] },
  { nome: 'relato + opinião', turnos: [['Ontem eu estava na biblioteca estudando farmacologia e o meu amigo disse que decorar os mecanismos de ação é inútil, que só entende quem faz exercício. Eu fiquei na dúvida porque sempre decorei. O que você acha?', /memória sem entendimento/]] },
  { nome: 'relato e retomada', turnos: [['tô com um monte de coisa pra fazer essa semana, prova de bioquímica na quinta e trabalho na sexta, não sei por onde começar', /data[\s\S]*peso/], ['o que você acha disso tudo?', /Voltando ao que você contou/]] },
  { nome: 'não captura pedidos comuns', turnos: [['o que é farmacocinética', /^(?![\s\S]*Li o seu relato)/], ['quanto é 20% de 500', /100/]] },
  { nome: 'risco segue o fluxo de segurança', turnos: [['tomei 3 comprimidos ontem e fiquei tonta, o que você acha?', /segurança no uso de medicamentos/]] }
];
(async () => {
  const b = await chromium.launch(); const pg = await (await b.newContext({ viewport: { width: 400, height: 800 } })).newPage();
  await pg.addInitScript(() => { try { localStorage.setItem('farmacia_nome', 'Teste'); } catch (_) {} });
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForTimeout(1500);
  await pg.evaluate(() => window.FarmacIA.show()); await pg.waitForTimeout(400);
  for (const q of ['Maria', 'ela']) { await pg.evaluate(q => window.FarmacIA.ask(q), q); await pg.waitForTimeout(700); }
  let ok = 0, falhas = 0;
  for (const c of CONVERSAS) {
    await pg.evaluate(() => window.FarmacIA.reset()); await pg.waitForTimeout(300);
    for (const [q, esperado] of c.turnos) {
      await pg.evaluate(q => window.FarmacIA.ask(q), q);
      await pg.waitForFunction(() => !window.FarmacIA.ocupado(), null, { timeout: 15000 }).catch(() => {});
      await pg.waitForTimeout(250);
      const r = await pg.evaluate(() => { const m = [...document.querySelectorAll('#farma-messages .farma-msg.is-bot')]; return m[m.length - 1].innerText.replace(/\s+/g, ' '); });
      if (esperado.test(r)) ok++; else { falhas++; console.log('FALHOU [' + c.nome + ']', JSON.stringify(q.slice(0, 60)), '\n   resposta:', r.slice(0, 200)); }
    }
  }
  console.log('e2e diálogo: ' + ok + ' ok, ' + falhas + ' falhas, de ' + (ok + falhas));
  await b.close(); process.exit(falhas ? 1 : 0);
})();
