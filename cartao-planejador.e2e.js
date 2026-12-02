// E2E do cartão da aba "O que puxar?" (Playwright). Servidor em http://localhost:8765
const { chromium } = require('playwright'); const fs = require('fs'), os = require('os');
const OUT = []; const R = (n, ok, i) => { OUT.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + n + (i ? ' — ' + i : '')); };
const URL = 'http://localhost:8765/index.html';
async function abrir(b, w, perfil, dark) {
  const ctx = await b.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2, acceptDownloads: true });
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.addInitScript(pf => { localStorage.setItem('planejador_onboarded_v1', '1'); if (pf) localStorage.setItem('planejador_profile_v1', JSON.stringify(pf)); }, perfil);
  await p.goto(URL); await p.waitForTimeout(1800);
  if (dark) await p.evaluate(() => document.documentElement.classList.add('dark'));
  await p.evaluate(() => openBottomPlanner()); await p.waitForTimeout(800);
  return { ctx, p };
}
const marcar = (p, n) => p.evaluate(n => { const cs = [...document.querySelectorAll('#modal-planner .planner-card input[type=checkbox]')]; cs.forEach((c, i) => { if (c.checked !== (i < n)) { c.checked = i < n; c.dispatchEvent(new Event('change', { bubbles: true })); } }); }, n).then(() => p.waitForTimeout(500));
const lerCard = p => p.evaluate(() => ({ nome: document.getElementById('pcard-name').textContent, per: document.getElementById('pcard-period').textContent, turno: document.getElementById('pcard-shift').textContent, pills: [...document.querySelectorAll('.pcard-pill')].map(x => x.textContent), cred: document.getElementById('pcard-num-cred').textContent, horas: document.getElementById('pcard-num-hours').textContent, warn: !document.getElementById('pcard-warn').hidden, hc: document.getElementById('pcard-fill-cred').getBoundingClientRect().height, hh: document.getElementById('pcard-fill-hours').getBoundingClientRect().height, sw: document.documentElement.scrollWidth, iw: innerWidth }));
(async () => {
  const b = await chromium.launch();
  // 1 padrões do perfil
  let { ctx, p } = await abrir(b, 360, { name: 'Maria Fernanda', period: '5', shift: 'noturno' });
  let c = await lerCard(p);
  R('Nome, período e turno seguem Meu perfil', c.nome === 'Maria Fernanda' && c.per === '5º Período' && c.turno === 'Noturno', JSON.stringify([c.nome, c.per, c.turno]));
  await ctx.close();
  ({ ctx, p } = await abrir(b, 360, null));
  c = await lerCard(p);
  R('Sem dados no perfil: "Não informado"', c.per === 'Não informado' && c.turno === 'Não informado' && c.nome === 'Não informado', JSON.stringify([c.nome, c.per, c.turno]));
  R('Sem matérias: barras no mínimo e sem aviso', c.cred === '0' && c.hh <= 4 && !c.warn, JSON.stringify([c.cred, c.hh]));
  await ctx.close();

  ({ ctx, p } = await abrir(b, 360, { name: 'Maria Fernanda', period: '5', shift: 'integral' }));
  // 2 pílulas, apelidos, abreviação
  await marcar(p, 12); c = await lerCard(p);
  const ap = await p.evaluate(() => { const m = {}; disciplinas.forEach(d => { m[d.nome] = CartaoPlanejador.rotulo(d).texto; }); return m; });
  const get = n => ap[n];
  R('Apelidos: Físico-Química I/II → Fisqui I/II', get('Físico-Química I') === 'Fisqui I' && get('Físico-Química II') === 'Fisqui II', get('Físico-Química I') + ' / ' + get('Físico-Química II'));
  R('Apelidos: Cuidado Integrado em Farmácia I → CIF I; VII → CIF VII', get('Cuidado Integrado em Farmácia I') === 'CIF I' && get('Cuidado Integrado em Farmácia VII') === 'CIF VII');
  R('Apelidos: PCQ e siglas entre parênteses', get('Produção e Controle de Qualidade de Produtos Farmacêuticos I (PCQ I)') === 'PCQ I' && get('Produção e Controle de Qualidade de Produtos Farmacêuticos II') === 'PCQ II' && get('Trabalho de Conclusão de Curso (TCC)') === 'TCC');
  const LISTA = {"Bases Morfológicas Aplicadas à Farmácia": "Bases", "Bioquímica I": "BQM I", "Química Geral I": "Geral I", "Farmacêutico e Sociedade": "F&S", "Cálculo para Farmácia": "Cálculo", "Bioquímica II": "BQM II", "Fisiologia Humana": "Físio", "Físico-Química I": "Fisqui I", "Química Orgânica I": "Org I", "Química Inorgânica Estrutural FF": "Inorg", "Políticas e Planejamento em Saúde Pública": "Políticas", "Farmacocinética e Farmacodinâmica Fundamental": "F1", "Diagnóstico Laboratorial no Cuidado Farmacêutico": "Diagnóstico", "Farmácia Clínica": "FC", "Química Analítica Farmacêutica I": "Anal I", "Físico-Química II": "Fisqui II", "Química Orgânica II": "Org II", "Métodos Espectrométricos": "Métodos", "Produção e Controle de Qualidade de Produtos Farmacêuticos II": "PCQ II", "Produção e Controle de Qualidade de Produtos Farmacêuticos III": "PCQ III", "Produção e Controle de Qualidade de Produtos Farmacêuticos IV": "PCQ IV", "Produção e Controle de Qualidade de Produtos Farmacêuticos V": "PCQ V", "Produção e Controle de Qualidade de Produtos Farmacêuticos VI": "PCQ VI", "Produção e Controle de Qualidade em Farmácia VII": "PCQ VII", "Química Farmacêutica e Medicinal I": "QF I", "Química Farmacêutica II & Toxicológica": "QF II", "Métodos Computacionais Aplicados às Ciências Farmacêuticas (MACF)": "MACF", "Química Analítica Farmacêutica Experimental": "Anal Exp", "Química Analítica Farmacêutica II": "Anal II", "Química de Coordenações": "Coord.", "Química Orgânica Experimental FF": "Org Exp", "Toxicologia Geral": "Tóxico", "Gestão e Planejamento da Assistência Farmacêutica": "Planeja", "Microbiologia e Imunologia Fundamental": "MicroImuno", "Hematologia F": "Hemato", "Cuidado Integrado em Farmácia I": "CIF I", "Cuidado Integrado em Farmácia II": "CIF II", "Cuidado Integrado em Farmácia III": "CIF III", "Cuidado Integrado em Farmácia IV": "CIF IV", "Cuidado Integrado em Farmácia V": "CIF V", "Cuidado Integrado em Farmácia VI": "CIF VI", "Cuidado Integrado em Farmácia VII": "CIF VII", "Farmacobotânica": "Bot", "Gestão Farmacêutica": "Gestão", "Farmacognosia": "Gnosia", "Genética e Biologia Molecular Aplicadas": "Biomol", "Biotecnologia Farmacêutica": "BioTec", "Metodologia Científica": "Metodologia", "Processamento e Controle de Qualidade de Alimentos": "PCQA", "Farmacoterapia no Cuidado Farmacêutico": "Terapia", "Trabalho de Conclusão de Curso (TCC)": "TCC", "Economia e Administração de Empresas": "Admin", "Produção e Controle de Qualidade de Produtos Farmacêuticos I (PCQ I)": "PCQ I"};
  Object.assign(LISTA, {"Análise Proteo Apli Diag Terap": "Análise", "Bioquímica Clín Experimental": "BQM Clin", "Micologia Médica": "Mico Méd", "Hematologia Clínica": "Hemato Clin", "Citopatologia Clínica Aplicada": "Cito", "Farmacometria Lab Clínico": "Metria Lab", "Farmacologia Clínica": "Farma Clin", "Farmácia Estética": "Farma Estt", "Diabetes": "Diabetes", "Bases Mol Doenças Metabólicas": "BMDM", "Bases da Terapêutica Racional": "BTR", "Botânica Aplicada": "Bot Apli", "Bases da Fitoterapia": "Fito", "Téc Aplicações de Injetáveis": "Injetáveis", "Metabol Lipídeos e Obesidade": "Metabol", "Toxico Aplic Análises Clínicas": "Tóxico Clin", "Parasitologia Clínica Avançada": "Parasito", "Microbiologia Clínica Aplicada": "Micro Clin", "Téc de Purificação na Ind Farm": "Purifica", "Química Industr Farmacêutica": "Indústria", "Cosmetologia": "Cosme", "Biocatal Processos Industriais": "Biocatal", "Tópicos Especiais em Produtos Naturais": "Naturais", "Ctrl Micr. Drogas e Alim Orig Veg": "Controle", "Introd à Quím de Prod Naturais": "Intro Química", "Farmacotécnica Homeopática": "FarmaHome", "Cromatografia": "Croma", "Tec Prod Hemocomp Hemoderiv": "Hemocomp", "Tópicos Especiais em Cromatografia na Indústria Farmacêutica": "CromaTéc", "Tecnologia Farmacêutica": "TécFarma", "Direitos Humanos e Meio Ambiente": "DH-Ambi", "Direitos Humanos e Racismo": "DH-Raci", "Líng Bras de Sinais": "Libras", "Patentes Farmacêuticas e Farmoquímicas": "Patente", "História Descoberta Fármacos": "História", "Inovação Ciênc Farmacêuticas": "Inova", "Tópicos Especiais Farmácia II": "TEF II", "Tópicos Especiais Farmácia I": "TEF I", "Gestão de Proj e Comport Organiz": "Comport", "Gestão Farmacêutica Aplicada": "Gestão Aplic", "Empreendedorismo Ciênc Farmac": "Empreend", "Téc Mod de Proteína Ap C Farmacêuticas": "TécMod", "Botânica Forense": "Bot Foren", "Análises Forenses": "Análi Foren"});
  const erradas = Object.keys(LISTA).filter(n => get(n) !== LISTA[n]);
  R('Siglas seguem exatamente a lista do usuário (' + Object.keys(LISTA).length + ' disciplinas)', erradas.length === 0, erradas.map(n => n + '→' + get(n)).join(' | '));
  R('Nenhuma tag, de nenhuma das disciplinas, tem reticências', Object.values(ap).every(t => !/\.\.\.|…/.test(t)), Object.values(ap).filter(t => /\.\.\.|…/.test(t)).join('|'));
  R('Matérias fora da lista: nome inteiro se couber, senão primeiras palavras', get('Diabetes') === 'Diabetes' && get('Farmacoepidemiologia e Bioestatística Aplicada') === 'Farmacoepidemiologia' && get('Bioquímica Clín Experimental') === 'BQM Clin' && get('Técnicas de Socorrismo') === 'Técnicas', get('Bioquímica Clín Experimental'));
  R('Código-fonte das disciplinas intacto (112 disciplinas lidas, nenhuma alterada)', await p.evaluate(() => disciplinas.every(d => d.codigo && d.nome && !('apelido' in d))));
  // balão
  await p.evaluate(() => document.querySelector('.pcard-pill').scrollIntoView({ block: 'center' }));
  await p.locator('.pcard-pill', { hasText: /^Bases$/ }).first().click(); await p.waitForTimeout(200);
  const tip = await p.evaluate(() => { const t = document.querySelector('.pcard-tip'); if (!t) return null; const s = getComputedStyle(t); return { txt: t.textContent, sh: s.boxShadow, bf: s.backdropFilter, r: t.getBoundingClientRect().toJSON(), c: document.getElementById('planner-card').getBoundingClientRect().toJSON() }; });
  R('Toque em pílula abreviada mostra o nome completo', tip && tip.txt === 'Bases Morfológicas Aplicadas à Farmácia', tip && tip.txt);
  R('Balão sem sombra e sem blur', tip && tip.sh === 'none' && (tip.bf === 'none' || tip.bf === ''), tip && tip.sh + ' / ' + tip.bf);
  R('Balão dentro do cartão', tip && tip.r.left >= tip.c.left && tip.r.right <= tip.c.right, '');
  await p.mouse.click(5, 5); await p.waitForTimeout(150);
  R('Toque fora fecha o balão', (await p.locator('.pcard-tip').count()) === 0);
  // 3 barras proporcionais e limites
  await marcar(p, 3); const a = await lerCard(p); await marcar(p, 9); const m = await lerCard(p);
  R('Barras crescem com créditos/horas', m.hc > a.hc && m.hh > a.hh, `3 mat: ${a.cred}cr ${a.hc.toFixed(0)}px/${a.hh.toFixed(0)}px → 9 mat: ${m.cred}cr ${m.hc.toFixed(0)}px/${m.hh.toFixed(0)}px`);
  const max = await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.pcard')).getPropertyValue('--pc-bar-max')) * parseFloat(getComputedStyle(document.documentElement).fontSize));
  await marcar(p, 40); c = await lerCard(p);
  const geo = await p.evaluate(() => { const card = document.getElementById('planner-card').getBoundingClientRect(), num = document.querySelector('.pcard-bar-num').getBoundingClientRect(), fill = document.getElementById('pcard-fill-hours').getBoundingClientRect(), t = document.querySelector('.pcard-turn').getBoundingClientRect(); return { cardTop: card.top, cardBottom: card.bottom, fillTop: fill.top, numTop: num.top, turnBottom: t.bottom }; });
  R('Barra nunca passa do máximo (não atravessa o cartão nem cobre o texto)', c.hc <= max + 1 && c.hh <= max + 1 && geo.numTop >= geo.turnBottom && geo.fillTop > geo.cardTop, `max=${max.toFixed(0)}px créd=${c.hc.toFixed(0)} h=${c.hh.toFixed(0)} cred=${c.cred}`);
  // 4 >32 créditos
  R('>32 créditos: triângulo de aviso visível', c.warn && +c.cred > 32, 'cred=' + c.cred);
  const cor = await p.evaluate(() => getComputedStyle(document.getElementById('pcard-fill-cred')).backgroundColor + ' | ' + getComputedStyle(document.getElementById('pcard-fill-hours')).backgroundColor);
  R('>32: barra de créditos carmesim (horas continua verde)', cor.startsWith('rgb(220, 20, 60)') && !cor.split(' | ')[1].startsWith('rgb(220'), cor);
  const anim = await p.evaluate(() => getComputedStyle(document.getElementById('pcard-warn')).animationName);
  R('Triângulo pisca (animação ativa)', /pisca/.test(anim), anim);
  await p.click('#pcard-warn'); await p.waitForTimeout(200);
  const msg = await p.evaluate(() => document.querySelector('.pcard-tip')?.textContent);
  R('Toque no triângulo explica o limite do SIGA', /SIGA não permite mais de 32 créditos em um período\. Selecione menos\./.test(msg || ''), msg);
  await marcar(p, 5); c = await lerCard(p);
  R('Voltando a ≤32: aviso some e barra volta ao verde', !c.warn && (await p.evaluate(() => getComputedStyle(document.getElementById('pcard-fill-cred')).backgroundColor)) !== 'rgb(220, 20, 60)');
  // 5 nome do cartão (não muda o perfil nem o menu)
  await p.click('#pcard-name'); await p.fill('.pcard-name-in', 'Ana Clara'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  const nm = await p.evaluate(() => ({ cartao: document.getElementById('pcard-name').textContent, perfil: UserProfile.name(), menu: document.getElementById('profile-mini-name')?.textContent, k: localStorage.getItem('planejador_cartao_v1') }));
  R('Nome do cartão muda só no cartão', nm.cartao === 'Ana Clara' && nm.perfil === 'Maria Fernanda' && nm.menu === 'Maria Fernanda', JSON.stringify(nm));
  await p.reload(); await p.waitForTimeout(1500); await p.evaluate(() => openBottomPlanner()); await p.waitForTimeout(600);
  R('Nome do cartão persiste após recarregar', (await lerCard(p)).nome === 'Ana Clara');
  await p.click('#pcard-name'); await p.fill('.pcard-name-in', ''); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  R('Apagar o nome do cartão volta ao nome do perfil', (await lerCard(p)).nome === 'Maria Fernanda');
  await p.evaluate(() => UserProfile.set({ name: 'Joana' })); await p.waitForTimeout(200);
  R('Mudar o perfil atualiza o cartão (sem override)', (await lerCard(p)).nome === 'Joana');
  await p.evaluate(() => UserProfile.set({ period: '7', shift: 'integral' })); await p.waitForTimeout(200);
  c = await lerCard(p); R('Período e turno acompanham o perfil', c.per === '7º Período' && c.turno === 'Integral', c.per + ' ' + c.turno);
  // 6 foto: perfil como padrão; editar o cartão não muda o perfil
  const fx = require('os').tmpdir() + '/cartao-foto.png';
  await p.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 200; const x = c.getContext('2d'); x.fillStyle = '#c33'; x.fillRect(0, 0, 200, 200); localStorage.setItem('planejador_foto_v1', c.toDataURL('image/jpeg', .9)); applyProfilePhoto(); });
  await p.waitForTimeout(200);
  const bg1 = await p.evaluate(() => ({ cartao: getComputedStyle(document.getElementById('pcard-photo')).backgroundImage.length > 20, menu: getComputedStyle(document.querySelector('.profile-avatar')).backgroundImage.length > 20 }));
  R('Foto padrão do cartão = foto do perfil', bg1.cartao && bg1.menu);
  const perfilAntes = await p.evaluate(() => localStorage.getItem('planejador_foto_v1'));
  await p.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 300; const x = c.getContext('2d'); x.fillStyle = '#26a'; x.fillRect(0, 0, 300, 300); return new Promise(r => c.toBlob(b => r(), 'image/png')); });
  fs.writeFileSync(fx, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));
  await p.setInputFiles('#pcard-photo-input', fx); await p.waitForTimeout(1200);
  const ed = await p.evaluate(() => ({ editor: !!document.querySelector('.ei-root, [class*="editor-img"], #editor-imagem, .ed-img'), crop: !!document.getElementById('photo-crop') }));
  console.log('   (após escolher a imagem) editor/cropper abertos:', JSON.stringify(ed));
  // confirma no editor, se aberto
  for (const sel of ['.fed-ok', '.pc-apply']) { const l = p.locator(sel); if (await l.count()) { await l.first().click(); await p.waitForTimeout(1000); } }
  const after = await p.evaluate(() => ({ perfil: localStorage.getItem('planejador_foto_v1'), cartao: JSON.parse(localStorage.getItem('planejador_cartao_v1') || '{}').foto || '' }));
  R('Foto do cartão trocada pelo editor padrão sem alterar a do perfil', !!after.cartao && after.perfil === perfilAntes, 'cartão=' + (after.cartao.length) + ' bytes; perfil igual=' + (after.perfil === perfilAntes));
  const lapis = await p.evaluate(() => { let abriu = false; HTMLInputElement.prototype.showPicker = function () { abriu = this.id === 'pcard-photo-input'; }; document.getElementById('pcard-photo-edit').click(); return abriu; });
  R('Ícone de lápis abre o seletor de imagens', lapis);
  // 7 compartilhar: imagem exata
  await p.evaluate(() => document.getElementById('pcard-photo').scrollIntoView({ block: 'center' })); await marcar(p, 9);
  await p.click('#pcard-share'); await p.waitForSelector('.pcard-sheet-prev img', { timeout: 8000 });
  const sh = await p.evaluate(() => ({ btns: [...document.querySelectorAll('.pcard-sheet-b')].map(b => b.textContent), box: document.querySelector('.pcard-sheet-box').getBoundingClientRect().toJSON() }));
  R('Menu de compartilhamento abre com opções', sh.btns.includes('Salvar imagem'), JSON.stringify(sh.btns));
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('.pcard-sheet-b:has-text("Salvar imagem")')]);
  const arq = os.tmpdir() + '/cartao-share.png'; await dl.saveAs(arq);
  const png = fs.readFileSync(arq); const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
  const dim = await p.evaluate(() => { const r = document.getElementById('planner-card').getBoundingClientRect(); return [r.width, r.height]; });
  R('Imagem PNG com as mesmas proporções do cartão', png.slice(1, 4).toString() === 'PNG' && Math.abs(w / h - dim[0] / dim[1]) < 0.01, `${w}x${h} vs ${dim.map(v => v.toFixed(1))}`);
  await p.screenshot({ path: os.tmpdir() + '/cartao-tela.png' });
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  R('Esc fecha o menu de compartilhar', (await p.locator('.pcard-sheet').count()) === 0);
  R('Sem erros de página', p.errs.length === 0, p.errs.join('|'));
  // 7b dourado nas Condicionadas, duas colunas, bolinha preenchida
  await p.evaluate(() => CartaoPlanejador.dados({ selecionadas: disciplinas.filter(d => ['BMW103', 'IQF232', 'FFC501', 'FFW003', 'FFW361', 'IQA240'].includes(d.codigo)), creditos: 20, horas: 300 }));
  await p.waitForTimeout(250);
  const pl = await p.evaluate(() => [...document.querySelectorAll('.pcard-pill')].map(e => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return { t: e.textContent, cond: e.classList.contains('is-cond'), ink: s.color, ln: s.borderTopColor, x: Math.round(r.left), y: Math.round(r.top) }; }));
  const ob = pl.filter(x => !x.cond), cd = pl.filter(x => x.cond);
  R('Obrigatórias mantêm o verde e Condicionadas ficam douradas', ob.length === 4 && cd.length === 2 && ob.every(x => x.ln === ob[0].ln) && cd.every(x => x.ln === cd[0].ln) && ob[0].ln !== cd[0].ln && /^rgb\((1[5-9]\d|2\d\d), (1[0-9]\d), \d{1,2}\)$/.test(cd[0].ln) && /rgb\(27, 138, 43\)/.test(ob[0].ln), JSON.stringify([ob[0] && ob[0].ln, cd[0] && cd[0].ln]));
  const xs = [...new Set(pl.map(x => x.x))];
  R('Tags organizadas em duas colunas', xs.length === 2 && pl.filter(x => x.x === xs[0]).length === 3, JSON.stringify(xs));
  await p.evaluate(() => { const l = document.querySelector('#modal-planner'); l && (l.scrollTop = 0); });
  await p.evaluate(() => CartaoPlanejador.dados({ selecionadas: [], creditos: 0, horas: 0 }));
  await marcar(p, 0); await p.waitForTimeout(200);
  const bol = await p.evaluate(async () => {
    const cb = document.querySelector('#modal-planner .planner-card input[type=checkbox]'); cb.scrollIntoView({ block: 'center' });
    return cb.getBoundingClientRect().toJSON();
  });
  await p.mouse.click(bol.x + bol.width / 2, bol.y + bol.height / 2); await p.waitForTimeout(300);
  const fill = await p.evaluate(() => { const cb = document.querySelector('#modal-planner .planner-card input[type=checkbox]'), s = getComputedStyle(cb); return { ch: cb.checked, bg: s.backgroundColor, img: s.backgroundImage !== 'none' }; });
  R('Clique real na bolinha do "O que puxar?" marca e PREENCHE a bolinha', fill.ch && fill.bg !== 'rgba(0, 0, 0, 0)' && fill.img, JSON.stringify(fill));
  await p.locator('#modal-planner .planner-card input[type=checkbox]').first().click(); await p.waitForTimeout(300);
  const vaz = await p.evaluate(() => { const cb = document.querySelector('#modal-planner .planner-card input[type=checkbox]'); return { ch: cb.checked, bg: getComputedStyle(cb).backgroundColor, v: cb.value, y: Math.round(cb.getBoundingClientRect().top) }; });
  R('Segundo clique desmarca e esvazia a bolinha', !vaz.ch && vaz.bg === 'rgba(0, 0, 0, 0)', JSON.stringify([vaz, Math.round(bol.y)]));
  // 7c card de informações
  await p.evaluate(() => openSubjectDetails('FFW242')); await p.waitForTimeout(600);
  const inf = await p.evaluate(() => { const w = document.querySelector('.jw'); if (!w) return null; const q = s => w.querySelector(s); return { nome: q('.di-head h3').textContent, cod: q('.di-head .subject-code').textContent, cn: !!q('.di-copy-nome'), cc: !!q('.di-codeline .di-copy'), st: [...w.querySelectorAll('.di-stat')].map(e => e.textContent.replace(/\s+/g, '')), fechadas: w.querySelectorAll('details[open]').length, t: [...w.querySelectorAll('summary')].map(e => e.textContent.trim()), leg: [...w.querySelectorAll('.di-legend li')].map(e => e.textContent.trim()) }; });
  R('Card de informações: nome, código, copiar nome e copiar código', inf && inf.nome === 'Química Farmacêutica e Medicinal I' && inf.cod === 'FFW242' && inf.cn && inf.cc, JSON.stringify(inf));
  R('Card: Créd. 02 / Horas 30 / Períod. 4°', inf && inf.st.join('|') === 'Créd.02|Horas30|Períod.4°', inf && inf.st.join('|'));
  R('Card: caixas começam fechadas e têm os títulos pedidos', inf && inf.fechadas === 0 && inf.t[0] === 'Química Farmacêutica e Medicinal I tem como pré-requisito:' && inf.t[1] === 'Essa matéria tranca:', inf && inf.t.join(' || '));
  R('Card: legenda Cursada / Puxável / Bloqueada', inf && inf.leg.join('|') === 'Cursada|Puxável|Bloqueada');
  await p.locator('.jw-info summary').nth(0).click(); await p.locator('.jw-info summary').nth(1).click(); await p.waitForTimeout(200);
  const cores = await p.evaluate(() => [...document.querySelectorAll('.jw-info .di-item')].map(e => getComputedStyle(e).color));
  R('Card: listas abrem e só usam azul, verde ou vermelho', cores.length > 3 && cores.every(c => ['rgb(37, 99, 235)', 'rgb(5, 150, 105)', 'rgb(220, 38, 38)'].includes(c)), [...new Set(cores)].join(' '));
  await p.evaluate(() => { const cb = document.querySelector('.subject-card input[value="IQO230"]'); if (cb && !cb.checked) cb.click(); }); await p.evaluate(() => { Janelas.closeAll(); openSubjectDetails('FFW242'); }); await p.waitForTimeout(500);
  await p.locator('.jw-info summary').nth(0).click(); await p.waitForTimeout(150);
  const azul = await p.evaluate(() => [...document.querySelectorAll('.jw-info .di-item')].filter(e => /Orgânica II/.test(e.textContent)).map(e => getComputedStyle(e).color));
  R('Card: matéria cursada aparece em azul', azul.length === 1 && azul[0] === 'rgb(37, 99, 235)', azul.join());
  await p.evaluate(() => Janelas.closeAll());
  // 8 telas pequenas e escuro
  for (const [w2, d] of [[320, 0], [360, 0], [412, 1]]) {
    const o = await abrir(b, w2, { name: 'Maria Fernanda Albuquerque', period: '5', shift: 'integral' }, d);
    await marcar(o.p, 10); const k = await lerCard(o.p);
    const fora = await o.p.evaluate(() => { const card = document.getElementById('planner-card').getBoundingClientRect(); return [...document.querySelectorAll('#planner-card *')].filter(e => { if (e.closest('.planner-legacy-counts') || e.hidden || e.closest('[hidden]')) return false; const r = e.getBoundingClientRect(); return r.width && (r.right > card.right + 0.5 || r.left < card.left - 0.5 || r.bottom > card.bottom + 0.5); }).length; });
    R(`${w2}px${d ? ' (escuro)' : ''}: sem rolagem horizontal e nada vaza do cartão`, k.sw <= k.iw && fora === 0, `sw=${k.sw} fora=${fora}`);
    await o.p.locator('#planner-card').screenshot({ path: os.tmpdir() + `/cartao-${w2}-${d}.png` }); await o.ctx.close();
  }
  await ctx.close(); await b.close();
  const f = OUT.filter(x => !x).length; console.log('\nTOTAL', OUT.length, 'PASS', OUT.length - f, 'FAIL', f); process.exit(f ? 1 : 0);
})();
