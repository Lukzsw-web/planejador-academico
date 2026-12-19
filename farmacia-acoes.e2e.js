/* Comandos e tabela interativa no chat da FarmácIA, num Chrome real (precisa de Playwright e do app servido:
 *   python3 -m http.server 8765 ).  Roda:  node farmacia-acoes.e2e.js   (código 1 se algo falhar). */
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('planejador_onboarded_v1', '1'); localStorage.setItem('planejador_profile_v1', JSON.stringify({ name: 'Maria', period: '3', shift: 'integral' })); localStorage.setItem('planejador_grade_atual_v1', JSON.stringify(['IQF235', 'FFW121', 'BQM103'])); });
  await p.goto('http://localhost:8765/index.html'); await p.waitForTimeout(1800);
  await p.click('#bottom-nav-farmacia'); await p.waitForTimeout(1200);
  if (await p.evaluate(() => window.FarmacIA._state().awaiting)) { await p.evaluate(() => window.FarmacIA.ask('Maria')); await p.waitForTimeout(900); }
  let ok = 0, falhas = 0; const t = (n, c, x) => { if (c) ok++; else { falhas++; console.log('FALHOU:', n, x !== undefined ? JSON.stringify(x).slice(0, 300) : ''); } };
  const dizer = async q => { await p.evaluate(q => window.FarmacIA.ask(q), q); await p.waitForTimeout(1400); return p.evaluate(() => { const bs = document.querySelectorAll('#modal-farmacia .farma-bubble'); return bs.length ? bs[bs.length - 1].innerText.replace(/\s+/g, ' ').trim() : ''; }); };

  t('tema escuro', /modo escuro/i.test(await dizer('ativa o modo escuro')) && await p.evaluate(() => document.documentElement.classList.contains('dark')));
  t('tema claro', /modo claro/i.test(await dizer('coloca no modo claro')) && await p.evaluate(() => !document.documentElement.classList.contains('dark')));
  t('timer de 30 segundos', /30 segundos/.test(await dizer('timer de 30 segundos')) && await p.evaluate(() => { const e = Relogio._estado().tp; return !!e.rodando; }));
  await dizer('cancela o timer');
  t('cronômetro inicia', /iniciado/.test(await dizer('inicia o cronômetro')) && await p.evaluate(() => Relogio._estado().cr.rodando === true));
  await dizer('pausa o cronômetro'); await dizer('zera o cronômetro'); await p.evaluate(() => { try { Relogio.fechar(); } catch (_) {} });

  // grade atual como tabela interativa
  const g = await dizer('qual minha grade atual');
  t('grade atual lista 3 disciplinas', /3 disciplinas/.test(g), g);
  t('tabela com 3 linhas', await p.evaluate(() => document.querySelectorAll('#modal-farmacia .fg:last-of-type .fg-r, #modal-farmacia .farma-bubble:last-of-type .fg-r').length) === 3);
  await p.evaluate(() => { const bs = document.querySelectorAll('#modal-farmacia .farma-bubble'); const r = bs[bs.length - 1].querySelector('.fg-r[data-fg-cod="IQF235"]'); r.scrollIntoView({ block: 'center' }); });
  await p.click('.farma-bubble:last-of-type .fg-r[data-fg-cod="IQF235"], #modal-farmacia .fg-r[data-fg-cod="IQF235"]'); await p.waitForTimeout(500);
  const det = await p.evaluate(() => { const r = [...document.querySelectorAll('.fg-r[data-fg-cod="IQF235"]')].pop(), it = r.closest('.fg-item'); return { aberto: it.classList.contains('is-open'), exp: r.getAttribute('aria-expanded'), txt: (it.querySelector('.fg-d') || {}).innerText || '', h: it.querySelector('.fg-d') ? it.querySelector('.fg-d').getBoundingClientRect().height : 0 }; });
  t('toque abre o resumo', det.aberto && det.exp === 'true' && det.h > 40, det);
  t('resumo traz período, créditos, tranca e libera', /Créditos/i.test(det.txt) && /Tranca/i.test(det.txt) && /Libera/i.test(det.txt), det.txt);
  await p.click('.fg-r[data-fg-cod="IQF235"]:last-of-type, #modal-farmacia .farma-bubble:last-of-type .fg-r[data-fg-cod="IQF235"]'); await p.waitForTimeout(400);
  t('segundo toque fecha', await p.evaluate(() => ![...document.querySelectorAll('.fg-r[data-fg-cod="IQF235"]')].pop().closest('.fg-item').classList.contains('is-open')));
  await p.screenshot({ path: 'chat-tabela.png' });

  // faltômetro
  const f1 = await dizer('faltei hoje em Fisqui 1');
  t('pede o horário da aula', /Qual o horário da aula/i.test(f1), f1);
  const f2 = await dizer('8h às 10h');
  t('registra e confirma', /Consegui colocar/.test(f2), f2);
  const gravado = await p.evaluate(() => JSON.parse(localStorage.getItem('planejador_faltas_v1')).d.IQF235);
  t('falta gravada no faltômetro com horário', gravado && gravado.f.length === 1 && gravado.i === '08:00' && gravado.e === '10:00', gravado);
  t('sem dia: pergunta "Que dia?"', /Que dia\?/.test(await dizer('faltei em Fisqui 1')));
  t('responde "ontem" e registra direto (horário já conhecido)', /Consegui colocar/.test(await dizer('ontem')));
  t('typo pede confirmação', /Você está se referindo à matéria.*Políticas/.test(await dizer('faltei hoje em Politucas')));
  await dizer('não'); await dizer('cancela');

  // calendário
  const e1 = await dizer('marca pra dia 23 de agosto prova de farmacobotânica');
  const ano = new Date().getFullYear() + 1;
  t('data passada pergunta com o ano seguinte', new RegExp('já passou\\. Nós estamos no dia \\d+ de \\w+\\. Gostaria de marcar nessa data para ' + ano + '\\?').test(e1), e1);
  t('sim cria o evento', /marquei/i.test(await dizer('sim')));
  const evs = await p.evaluate(() => JSON.parse(localStorage.getItem('planejador_calendario_v1') || localStorage.getItem(Object.keys(localStorage).find(k => /calend/i.test(k)) || '') || '[]'));
  t('evento salvo com data e título', evs.some(e => e.data === ano + '-08-23' && /farmacobot/i.test(e.titulo)), evs);

  // comparação visual
  await dizer('compare Bioquímica I e Química Geral I e Cálculo para Farmácia');
  const cmp = await p.evaluate(() => { const bs = document.querySelectorAll('#modal-farmacia .farma-bubble'), u = bs[bs.length - 1]; return { tab: u.querySelectorAll('.fg').length, graf: u.querySelectorAll('.fg-chart').length, barras: [...u.querySelectorAll('.fg-bar')].map(x => x.style.width) }; });
  t('comparação tem tabela e 2 gráficos', cmp.tab === 1 && cmp.graf === 2, cmp);
  t('barras ganham largura proporcional', cmp.barras.length >= 6 && cmp.barras.some(w => w === '100%'), cmp);
  await p.screenshot({ path: 'chat-comparacao.png' });
  t('sem erros de página', errs.length === 0, errs);
  console.log(`farmacia-acoes e2e: ${ok} ok, ${falhas} falhas`);
  await b.close(); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
