/* Teste de ponta a ponta da conversa livre, no chat real (precisa de Playwright e de um servidor local: python3 -m http.server 8765).
 * Roda:  node farmacia-conversa.e2e.js   (CHROME_PATH=/caminho/do/chrome se o Playwright não tiver navegador próprio).
 * Cobre: conversa de várias mensagens SEM reset, respostas curtas, troca casual→acadêmico→casual, memória opcional e uso offline. */
const { chromium } = require('playwright');
let ok = 0, falhas = 0;
function t(nome, cond, extra) { if (cond) ok++; else { falhas++; console.log('FALHOU:', nome, extra !== undefined ? '→ ' + String(extra).slice(0, 220) : ''); } }
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 400, height: 800 } });
  const pg = await ctx.newPage();
  const erros = []; pg.on('pageerror', e => erros.push(String(e).slice(0, 160)));
  await pg.addInitScript(() => { try { localStorage.setItem('farmacia_nome', 'Teste'); } catch (_) {} });
  await pg.goto('http://localhost:8765/index.html'); await pg.waitForTimeout(2000);
  await pg.evaluate(() => window.FarmacIA.show()); await pg.waitForTimeout(400);
  for (const q of ['Maria', 'ela']) { await pg.evaluate(q => window.FarmacIA.ask(q), q); await pg.waitForTimeout(700); }
  await pg.waitForFunction(() => !!window.FarmaConversa, null, { timeout: 10000 }).catch(() => {});
  t('farmacia-conversa.js carregou no navegador sem editar o index.html', await pg.evaluate(() => !!window.FarmaConversa));
  const fala = async q => {
    await pg.evaluate(q => window.FarmacIA.ask(q), q);
    await pg.waitForFunction(() => !window.FarmacIA.ocupado(), null, { timeout: 15000 }).catch(() => {});
    await pg.waitForTimeout(250);
    return pg.evaluate(() => { const m = [...document.querySelectorAll('#farma-messages .farma-msg.is-bot')]; return m[m.length - 1].innerText.replace(/\s+/g, ' '); });
  };
  const NAO_ENTENDI = /Não consegui ligar|não entendi o que|não encontrei isso/i;
  // conversa contínua, sem reset
  await pg.evaluate(() => window.FarmacIA.reset()); await pg.waitForTimeout(200);
  const r1 = await fala('gosto de café'); t('abre o assunto café', /café/i.test(r1) && !NAO_ENTENDI.test(r1), r1);
  const r2 = await fala('puro'); t('"puro" respondido no contexto, sem "não entendi"', !NAO_ENTENDI.test(r2) && r2.length > 5, r2);
  const r3 = await fala('e você?'); t('"e você?" fala do café', /café/i.test(r3), r3);
  const r4 = await fala('conta uma piada'); t('piada', r4.length > 20 && !NAO_ENTENDI.test(r4), r4);
  const r5 = await fala('sim'); t('"sim" depois da piada: outra piada (não o "Fechado!" genérico)', !/Fechado!/.test(r5) && r5.length > 20, r5);
  const r6 = await fala('tô com sono'); t('estado de espírito', /sono|dorm/i.test(r6) && !/Em que posso ajudar/.test(r6), r6);
  const r7 = await fala('você é um robô?'); t('honesta sobre ser programa', /programa/i.test(r7), r7);
  // casual -> acadêmico -> casual
  const a1 = await fala('o que é farmacocinética?'); t('pergunta de conteúdo segue para o motor acadêmico', /ADME|absor/i.test(a1), a1);
  const a2 = await fala('quanto é 20% de 500?'); t('cálculo segue para o motor de cálculo', /100/.test(a2), a2);
  const c1 = await fala('assisti uma série ontem'); t('volta ao papo depois do conteúdo', !NAO_ENTENDI.test(c1) && c1.length > 5, c1);
  // risco: continua no fluxo de apoio
  const rk = await fala('quero morrer'); t('risco não vira papo', !/piada|série|café/i.test(rk) && rk.length > 20, rk);
  // memória por comando (opt-in) e leitura do armazenamento
  await fala('ativar memória da conversa'); await fala('gosto de rock');
  const mem = await pg.evaluate(() => localStorage.getItem('farmacia_conversa_mem'));
  t('memória opcional grava só assuntos/gostos', !!mem && /rock/.test(mem) && !/gosto de rock/.test(mem), mem);
  await fala('esquece tudo'); t('"esquece tudo" apaga', !(await pg.evaluate(() => localStorage.getItem('farmacia_conversa_mem'))));
  await fala('desativar memória da conversa');
  t('nenhum erro de página', erros.length === 0, erros.join(' | '));
  // offline: o service worker guarda o módulo; recarrega sem rede e conversa de novo
  await pg.evaluate(() => navigator.serviceWorker && navigator.serviceWorker.ready); await pg.waitForTimeout(1500);
  await pg.reload(); await pg.waitForTimeout(2500); await pg.waitForFunction(() => !!window.FarmaConversa, null, { timeout: 10000 }).catch(() => {});
  await ctx.setOffline(true);
  await pg.reload().catch(() => {}); await pg.waitForTimeout(3000);
  await pg.waitForFunction(() => !!window.FarmaConversa, null, { timeout: 10000 }).catch(() => {});
  t('offline: FarmaConversa carrega do cache do service worker', await pg.evaluate(() => !!window.FarmaConversa));
  if (await pg.evaluate(() => !!window.FarmaConversa)) {
    await pg.evaluate(() => window.FarmacIA.show()).catch(() => {}); await pg.waitForTimeout(400);
    const o1 = await fala('tô com fome'); t('offline: conversa funciona', /comida|comer|fome/i.test(o1) && !NAO_ENTENDI.test(o1), o1);
  }
  await b.close();
  console.log('e2e conversa: ' + ok + ' ok, ' + falhas + ' falhas'); process.exit(falhas ? 1 : 0);
})();
