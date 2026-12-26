'use strict';
const assert=require('node:assert/strict');
const L=require('./farmacia-transporte-linhas.js');
global.FarmaTransporteLinhas=L;
require('./farmacia-transporte-fichas.js');
const perguntas=[
 'Qual o horário de funcionamento da linha 46?',
 'Até que horas a linha 46 roda?',
 'A linha 46 roda hoje?',
 'Hoje passa a 46?',
 'Hoje passa 46?',
 '46 roda hoje?',
 'Tem 46 hoje?',
 'A 46 circula agora?',
 'A 46 funciona domingo?',
 'Que horas começa a circular o ônibus 46?',
 'Qual é o último horário da linha 46?',
 'Tem BRT 46 de madrugada?',
 'Me mostra a ficha da linha 28.',
 'A linha 52 opera aos sábados?',
 'Horário do serviço 90',
 'A linha 10 funciona amanhã?',
 'Qual horário da 46?',
 'A 46 passa de madrugada?',
 'Qual o primeiro ônibus da linha 46?',
 'Qual é a tabela de horários do BRT 46?',
 'A linha 46 circula no feriado?',
 'Tem ônibus 46 à noite?',
 'Até quando a linha 46 funciona?',
 'Me diga o horário de operação da linha 46.',
 'Ql a hr da TIG X GIG',
 'QL A HR DA TIG X GIG???',
 'ql hr linha XLVI',
 'Qual a hr da linha xlvi',
 'QUAL O HORARIO DA LINHA 46!!!',
 'qual hr da linha 46',
 'qual o horario da linha 46 sem ponto final'
];
for(const q of perguntas)assert.ok(L.responder(q),q);
assert.match(L.responder('A linha 46 roda hoje?').html,/Referência para hoje/);
assert.match(L.responder('Qual o horário da linha 46?').html,/Penha x Alvorada/);
assert.match(L.responder('Qual o horário da linha 46?').html,/Alvorada x Penha/);
assert.match(L.responder('Qual o horário da linha 46?').html,/TRANS CARIOCA|TRANSCARIOCA/);
assert.equal(L.responder('Quantos passageiros a linha 46 transportou este mês?'),null);
assert.equal(L.fichasOperacionais.length,26);
assert.match(L.responder('horário 46').html,/ft-ficha-card/);
assert.match(L.responder('horário 46').html,/Penha x Alvorada/);
assert.match(L.responder('horário 46').html,/Alvorada x Penha/);
const linha73=L.responder('horário 73');
// A 73 segue o mesmo modelo textual da 46: nomes curtos e "Segunda a sexta: ...".
assert.match(linha73.html,/Gentileza x Margaridas/);
assert.match(linha73.html,/Margaridas x Gentileza/);
assert.match(linha73.html,/Segunda a sexta: 05h–09h e 16h–19h</);
assert.match(linha73.html,/Segunda a sexta: 05h30–09h e 16h–19h30/);
assert.doesNotMatch(linha73.html,/Terminal Margaridas x Terminal Gentileza/);
assert.ok(L.responder('Qual o horário do TIG x GIG?'));
assert.ok(L.responder('Ql a hr da TIG X GIG'));
assert.ok(L.responder('QL A HR DA TIG X GIG???'));
assert.ok(L.responder('ql hr linha XLVI'));
assert.ok(L.responder('Qual a hr da linha xlvi'));
assert.ok(L.responder('Qual o horário da linha 31?'));
for(const id of ['14','16','18','19','31','41','43','61','73','91','95','ESP01']){
 const r=L.responder('Qual o horário da linha '+id+'?');
 assert.ok(r,'linha '+id+' precisa responder');
 assert.match(r.html,/ft-ficha-card/);
 assert.match(r.html,/ft-ficha-number/);
 assert.match(r.html,/ft-ficha-direction/);
}
assert.match(L.responder('Qual o horário da linha 31?').html,/--ficha-accent:#EC6D24/);
assert.match(L.responder('Qual o horário da linha 91?').html,/--ficha-accent:#F7AB18/);
assert.match(L.responder('Qual o horário da linha 95?').html,/--ficha-accent:#F7AB18/);
// Todas as linhas com ficha usam o mesmo modelo (cabeçalho, corredor, número, dois sentidos, estações).
const todas=L.fichasOperacionais.concat(L.fichasComplementares);
assert.equal(todas.length,37);
for(const f of todas){
 if(f.id==='28')continue; // desativada: coberta abaixo
 const r=L.responderFichaPDF('Qual o horário da linha '+(f.id==='TIGxGIG'?'TIG x GIG':f.id)+'?');
 assert.ok(r,f.id);
 assert.match(r.html,/ft-ficha-corridor/,f.id);
 assert.equal((r.html.match(/class="ft-ficha-direction"/g)||[]).length,2,f.id);
 assert.match(r.html,/ft-ficha-stops/,f.id);
 assert.doesNotMatch(r.html,/Dias úteis/,f.id);
}
// Estações: a linha 43 sai do Fundão, para em Santa Luzia, Penha 1, Vicente de Carvalho...
const p43=L.paradasPorLinha['43'].p;
assert.deepEqual(p43.slice(0,4),['Terminal Fundão (Aroldo Melodia)','Santa Luzia','Penha 1','Vicente de Carvalho']);
const h43=L.responder('Qual o horário da linha 43?').html;
assert.deepEqual([...h43.matchAll(/class="ft-parada">([^<]+)</g)].slice(0,4).map(m=>m[1]),['Terminal Fundão (Aroldo Melodia)','Santa Luzia','Penha 1','Vicente de Carvalho']);
assert.match(h43,/<li class="is-end"><button [^>]*class="ft-parada">Terminal Fundão/);
// Linhas sem lista confirmada não inventam estações.
// Trajetos das capturas de 24/12/2026.
for(const [id,n,de,ate] of [['17',25,'Terminal Santa Cruz','Terminal Campo Grande'],['22',9,'Terminal Alvorada','Terminal Jardim Oceânico'],['50',17,'Terminal Centro Olímpico','Terminal Jardim Oceânico'],['51',19,'Terminal Deodoro','Terminal Recreio'],['52',22,'Terminal Deodoro','Terminal Alvorada'],['54',60,'Anil - Jardim Clarice','Terminal Centro Olímpico']]){
 const p=L.paradasPorLinha[id].p;assert.deepEqual([p[0],p[p.length-1]],[de,ate],id);assert.ok(p.length>=n-2,id+' '+p.length);
}
// Listas estimadas ficam identificadas como tal.
// Notas sob a legenda removidas a pedido (25/12/2026).
assert.doesNotMatch(L.responder('Qual o horário da linha 12?').html,/Lista estimada|ft-ficha-stops-note/);
assert.doesNotMatch(L.responder('Qual o horário da linha 10?').html,/Lista estimada/);
// Nenhuma lista tem estação repetida em sequência nem nome vazio.
for(const [id,d] of Object.entries(L.paradasPorLinha)){
 assert.ok(d.p.length>=2,id);
 d.p.forEach((s,i)=>{assert.ok(s&&s.trim(),id);if(i)assert.notEqual(s,d.p[i-1],id);});
}
// Trens, metrô e VLT.
const M=L.trilhos;
assert.deepEqual([M.trem.linhas.length,M.metro.linhas.length,M.vlt.linhas.length],[8,3,4]);
for(const [modo,q] of [['trem',l=>'quais as estações do '+(l.nome.startsWith('Ramal')?l.nome:'trem '+l.nome)],['metro',l=>l.nome+' do metrô'],['vlt',l=>l.nome+' do VLT']]){
 for(const l of M[modo].linhas){
  const r=L.responder(q(l));
  assert.ok(r,q(l));
  // Metrô 1 e 4 são uma operação só: o mesmo cartão "Linha Bicolor", com o trajeto completo.
  const bi=modo==='metro'&&l.id!=='2';
  const paradas=bi?M.metro.linhas[0].p.concat(M.metro.linhas[2].p.slice(1)):l.p;
  assert.ok(r.html.includes('aria-label="'+M[modo].rotulo+', '+(bi?'Linha Bicolor (1/4)':l.nome)+'"'),q(l));
  assert.equal((r.html.match(/class="ft-parada"/g)||[]).length,paradas.length,q(l));
  assert.equal((r.html.match(/<li class="is-end\b/g)||[]).length,l.id==='saracuruna'?3:2,q(l));
  // mesmo molde da ficha do BRT
  for(const c of ['ft-ficha-top','ft-ficha-corridor','ft-ficha-number','ft-ficha-directions','<details class="ft-ficha-stops"'])assert.ok(r.html.includes(c),l.nome+' '+c);
  assert.ok(r.html.includes('>Linha '+(bi?'Bicolor':l.corNome)+'<'),l.nome);
  assert.equal(new Set(l.p).size,l.p.length,'estação repetida em '+l.nome);
 }
}
// Toda estação citada numa integração existe no modal indicado.
const nomesBrt=new Set(Object.values(L.paradasPorLinha).flatMap(d=>d.p).concat('Del Castilho'));
for(const h of L.integracoes)for(const m of ['trem','metro','vlt','brt'])for(const n of h[m]||[])
 assert.ok(m==='brt'?nomesBrt.has(n):M[m].linhas.some(l=>l.p.includes(n)),m+': '+n);
const chave=(modo,id,s)=>L.integracoesDe(modo,id,s).map(x=>x.modo+(x.linha?':'+x.linha.id:''));
assert.deepEqual(chave('metro','2','Pavuna'),['trem:belford-roxo']);
assert.deepEqual(chave('metro','4','General Osório'),['metro:1']);
assert.deepEqual(chave('vlt','1','Sete de Setembro'),['vlt:2','vlt:3','vlt:4']);
assert.deepEqual(chave('brt','46','Vicente de Carvalho'),['metro:2']);
assert.deepEqual(chave('brt','60','Irajá'),[]);
// Passageiros continuam no Power BI; BRT continua no BRT.
assert.equal(L.responderTrilho('Quantos passageiros o VLT linha 1 transportou?'),null);
assert.equal(L.responderTrilho('Qual o horário do BRT para Santa Cruz?'),null);
assert.equal(L.responderTrilho('Qual o horário da linha 46?'),null);
// Linhas 1 e 4 viram um atalho só.
assert.equal(L.responder('metrô').chips.length,2);
assert.equal(L.responderTrilho('quanto é 1 metro 3 em centímetros'),null);
assert.equal(L.responderTrilho('hoje o metrô linha 1 estava tão cheio que eu quase perdi a prova de farmacologia'),null);
// Quadros de linha das imagens do VLT: para cada parada, as outras linhas indicadas.
const quadros={1:'4 24 24 24 24 - - - - - 3 234 3 3 3 3',2:'4 134 4 4 34 34 14 14 14 14 -',3:'1 1 1 1 124 1 - - 24 24',4:'2 123 2 2 23 23 2 12 12 12 1'};
for(const l of M.vlt.linhas){
 const q=quadros[l.id].split(' ');assert.equal(q.length,l.p.length,l.nome);
 l.p.forEach((s,i)=>{
  const obtido=L.integracoesDe('vlt',l.id,s).filter(x=>x.modo==='vlt').map(x=>x.linha.id).join('')||'-';
  // Única divergência: Vila Olímpica mostra só a linha 2, mas Gamboa (linhas 1 e 2) é a mesma parada.
  assert.equal(obtido,s==='Vila Olímpica'?'12':q[i],l.nome+' '+s);
 });
}
const sara=L.responder('ramal saracuruna').html;
assert.match(sara,/<li class="is-end"><button [^>]*class="ft-parada">Gramacho</);
assert.match(sara,/<span>Ramal<\/span><strong class="is-nome">Saracuruna<\/strong><span>Trens RJ<\/span>/);
const m2=L.responder('linha 2 do metrô').html;
assert.match(m2,/<span>Linha<\/span><strong>02<\/strong><span>MetrôRio<\/span>/);
for(const nome of ['Integração com as linhas da Conexão BRT','Integração com as linhas da Transcarioca'])assert.ok(m2.includes('<span>'+nome+'</span></div>'),'legenda '+nome);
assert.match(m2,/<span>Ramais [^<]+ e [^<]+<\/span><\/div>/); // vários ramais: um ícone dividido, uma legenda só
assert.ok(L.responder('horário da linha 46').html.includes('<span>Linha 2 do metrô</span></div>'));
// Trajetos das capturas de 23/12/2026.
assert.deepEqual(L.paradasPorLinha['31'].p,['Terminal Alvorada','Madureira (Manaceia)','Vicente de Carvalho']);
for(const [id,n,de,ate] of [['68',12,'Terminal Bangu - Buraco do Faim','Terminal Deodoro'],['91',64,'Del Castilho – Nova América','Bananal'],['95',29,'Aeroporto do Galeão (Área de Apoio)','Del Castilho – Nova América']]){
 const p=L.paradasPorLinha[id].p;assert.deepEqual([p.length,p[0],p[p.length-1]],[n,de,ate],id);
}
// Linha 28 desativada: sempre o aviso da 828, sem ficha nem horário antigo.
for(const q of ['linha 28','Qual o horário da linha 28?','a linha 28 ainda roda?','28 do BRT','ônibus 828','horário 28']){
 const r=L.responder(q);assert.ok(r,q);assert.match(r.html,/828/,q);assert.match(r.html,/Santa Cruz/,q);assert.doesNotMatch(r.html,/ft-ficha-direction/,q);
}
assert.equal(L.responderCedo('Quantos passageiros a linha 28 transportou?'),null);
assert.equal(L.responderCedo('tenho prova dia 28'),null);
// Quadro por corredor: uma caixa por linha, cada uma abrindo a ficha que existe.
for(const [q,ids] of [['linhas da TransOeste','10 11 12 13 14 15 16 17 18 19 20 22 25'],['quais as linhas da Trans-Brasil?','60 61 70 73 80 90 TIGxGIG'],['linhas da trans carioca','31 35 40 41 42 43 46'],['Linhas da Transolímpica','50 51 52 53'],['linhas da conexão BRT','54 67 68 91 95']]){
 const r=L.responderCedo(q);assert.ok(r,q);
 const pedidos=[...r.html.matchAll(/class="ft-caixa" data-farma-ask="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(pedidos.length,ids.split(' ').length,q);
 pedidos.forEach(p=>assert.match(L.responder(p).html,/ft-ficha-number/,p));
}
assert.equal(L.responderCedo('O que é conexão BRT?'),null);
assert.equal(L.responderCedo('qual o horário da linha 42 da transcarioca'),null);
assert.equal(L.responderCedo('quantos passageiros a transcarioca transportou?'),null);
// Balão da estação: linhas de todos os modais, com horário.
const penha=L.balaoEstacao('trem','Penha');
for(const t of ['Ramal Saracuruna','Último trem saindo da Central','04h30–22h50','Qual o horário da linha 46?','Qual o horário da linha 80?','Transcarioca','TransBrasil'])assert.ok(penha.includes(t),t);
const sc=L.balaoEstacao('trem','Santa Cruz');
assert.ok(sc.includes('22h46')&&sc.includes('03h30–22h00')&&sc.includes('Qual o horário da linha 10?'));
assert.ok(L.balaoEstacao('metro','Central').includes('05h00–00h00'));
assert.match(L.balaoEstacao('brt','Praça das Juras'),/linha 68/);
// Toda estação de todo trajeto abre um balão com pelo menos uma linha.
for(const m of ['trem','metro','vlt'])for(const l of M[m].linhas)for(const e of l.p)assert.ok(L.balaoEstacao(m,e).includes('ft-balao-linha'),m+' '+e);
for(const d of Object.values(L.paradasPorLinha))for(const e of d.p)assert.ok(L.balaoEstacao('brt',e).includes('ft-balao-linha'),'brt '+e);
// Fichas cabem no histórico de conversas (limite de 24 mil caracteres por resposta).
const tamanhos=[];
for(const m of ['trem','metro','vlt'])for(const l of M[m].linhas)tamanhos.push([m+l.id,L.responder(m==='trem'?'quais as estações do '+(l.nome.startsWith('Ramal')?l.nome:'trem '+l.nome):l.nome+' do '+(m==='vlt'?'VLT':'metrô')).html.length]);
for(const id of Object.keys(L.paradasPorLinha))tamanhos.push([id,L.responder('Qual o horário da linha '+(id==='TIGxGIG'?'TIG x GIG':id)+'?').html.length]);
console.log('acima de 24000:',JSON.stringify(tamanhos.filter(t=>t[1]>24000)));
// Penha Circular sem BRT; Penha e Ramos com as linhas informadas.
const brtDe=(m,e)=>[...L.balaoEstacao(m,e).matchAll(/class="ft-balao-num"[^>]*>([^<]+)</g)].map(x=>x[1]);
assert.deepEqual(brtDe('trem','Penha Circular'),[]);
assert.deepEqual(brtDe('trem','Penha'),['42','43','46','80']);
assert.deepEqual(brtDe('trem','Ramos'),['42','80']);
// Cartão compacto: nenhum modal aberto e horário da própria estação no selo.
const bal=L.balaoEstacao('trem','Madureira','santa-cruz');
assert.doesNotMatch(bal,/aria-pressed="true"/);
assert.ok(bal.includes('</svg>04h20–23h20</span>'));
assert.ok(L.balaoEstacao('brt','Santa Eugênia','17').includes('</svg>24h</span>'));
assert.ok(L.balaoEstacao('brt','General Olímpio','17').includes('</svg>04h–00h</span>'));
assert.ok(L.balaoEstacao('brt','Terminal Santa Cruz','17').includes('</svg>24h</span>'));
// Central -> destino: último trem.
assert.match(L.responder('ramal japeri').html,/Último trem<\/p><ul><li><b>Seg–sex:<\/b> 23h01/);
// Pedido de 24/12/2026 (tarde): paradora/expressa, "para em", fichas de estação, contexto e Caju.
const cedo=q=>L.responderCedo(q),limpo=()=>L.limparContexto(),rotulo=r=>(/aria-label="([^"]+)"/.exec(r.html)||[])[1];
L.definirRelogio(()=>new Date('2026-12-24T07:00:00-03:00'));
limpo();assert.match(cedo('o 70 do BRT é paradora?').html,/Sim.*paradora.*expressa <strong>73<\/strong>/s);
L.definirRelogio(()=>new Date('2026-12-24T12:00:00-03:00'));
limpo();assert.match(cedo('70 do brt é paradora?').html,/não há expressa/);
limpo();assert.equal(rotulo(cedo('qual estação a 73 para?')),'Ficha de funcionamento da linha 73');
limpo();assert.match(cedo('a 73 para na baixa do sapateiro?').html,/não para.*60.*70/s);
limpo();cedo('linha 31 do brt');assert.match(rotulo(cedo('46')),/linha 46/);
limpo();cedo('metrô linha 1');assert.equal(rotulo(cedo('agora a linha 2')),'Metrô, Linha 2');
limpo();assert.match(cedo('L1').html,/de onde/);assert.equal(rotulo(cedo('VLT')),'VLT, Linha 1');
limpo();assert.equal(rotulo(cedo('L3')),'VLT, Linha 3');
limpo();assert.equal(cedo('46'),null);
limpo();cedo('linha 31 do brt');for(let i=0;i<5;i++)cedo('oi');assert.equal(cedo('46'),null);
limpo();assert.equal(rotulo(cedo('ramal gramacho')),'Trem, Ramal Saracuruna');
limpo();assert.equal(rotulo(cedo('quais linhas passam no terminal alvorada')),'Linhas em Terminal Alvorada');
limpo();assert.equal(rotulo(cedo('linhas do galeão')),'Linhas em Estação Galeão');
assert.ok(L.paradasPorLinha['60'].p.join('>').includes('Vasco da Gama>Caju (Bonfim)>INTO'));
assert.ok(L.balaoEstacao('brt','Caju (Bonfim)','60').includes('04h–00h'));
for(const n of ['Alvorada','Central do Brasil','Gentileza','Deodoro'])assert.ok(L.cartaoEstacao(n).length<24000,n);
const D=require('./farmacia-dialogo.js');D.reset();D.completar('o que é farmacocinética?');
assert.equal(D.completar('e farmacodinâmica?'),'o que é farmacodinâmica?');
D.reset();D.completar('20% de 150');assert.equal(D.completar('e de 300?'),'20% de 300');assert.equal(D.completar('e aí?'),null);
console.log('trens, metrô, VLT e integrações: aprovados.');
// Mapa do Sistema de BRT (25/12/2026): vazada = 24h, cheia = 04h–00h.
const selo=(n)=>L.balaoEstacao('brt',n).match(/<\/svg>([^<]+)<\/span>/)[1];
for(const n of ['Gastão Rangel','Riomar','Novo Leblon','Barra Shopping','Campinho','Penha','Santa Luzia','Olaria','Rio 2','Vigário Geral - Praça Dois','Terminal Gentileza'])assert.equal(selo(n),'24h',n);
for(const n of ['Cesarão II','Aracy Cabral','Parque Olímpico','Marinha Mercante','INTO','Benfica','Terminal Sulacap'])assert.equal(selo(n),'04h–00h',n);
for(const d of Object.entries(L.paradasPorLinha))if(!['28','31','54','91','95'].includes(d[0]))for(const e of d[1].p)if(!/^Ceasa/.test(e))assert.doesNotMatch(L.balaoEstacao('brt',e),/Estação sem horário|não cadastrado/,e);
const limpa=()=>L.limparContexto(),ask=(q)=>{const r=L.responderCedo(q);return r?r.html:'';};
const texto=(h)=>h.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
L.definirRelogio(()=>new Date('2026-12-23T15:00:00-03:00'));
for(const q of ['horários das estações','quais estações do BRT ficam abertas 24h?','horário das estações da TransCarioca']){limpa();const h=ask(q);assert.match(h,/ft-horarios/,q);assert.ok(h.length<24000,q);}
limpa();assert.match(ask('estou no terminal fundão e quero ir até a Maria Mercante'),/Entendi que você quer ir de[^]*Pegue BRT 90[^]*Pegue BRT 60 ou 70[^]*Você chega em/);
limpa();assert.match(ask('quero ir para Marinha Mercante'),/estação ou terminal/);assert.match(texto(ask('tô no terminal Fundão')),/SEU CAMINHO/);
L.definirRelogio(()=>new Date('2026-12-23T02:00:00-03:00'));
limpa();assert.match(texto(ask('estou no fundão e quero ir até a marinha mercante')),/Fechadas agora \(abrem às 04h\): Marinha Mercante/);
limpa();assert.doesNotMatch(texto(ask('estou em deodoro e quero ir até o jardim oceânico')),/Pegue (Trem|Metrô)/);
// Menos trocas primeiro: com a 90 rodando, uma só; fora do horário dela, o aviso diz qual seria.
L.definirRelogio(()=>new Date('2026-12-25T11:33:00-03:00'));
limpa();assert.equal((ask('estou no fundão e quero ir até a marinha mercante').match(/ft-grupo ft-perna/g)||[]).length,2);
L.definirRelogio(()=>new Date('2026-12-25T02:00:00-03:00'));
limpa();assert.match(texto(ask('estou no fundão e quero ir até a marinha mercante')),/menos trocas, mas fora do horário agora: BRT 90, depois BRT 60 ou 70/);
L.definirRelogio(()=>new Date());
limpa();assert.match(texto(ask('a 70 para na estação Caju?')),/Não, a 70 não para/);assert.match(texto(ask('e a 60?')),/Sim, a 60 para.*das 04h à 00h/);
for(const [m,l,e,c] of [['brt','10','Terminal Alvorada','transcarioca'],['brt','51','Terminal Recreio','transolimpica']])assert.ok(L.integracoesDe(m,l,e).some(x=>x.corredor===c),e);
assert.match(D.corrigir('Linhae do Terminal Alvorada').texto,/linhas? do Terminal Alvorada/i);
console.log('fichas BRT: '+perguntas.length+' formulações e verificações adicionais aprovadas.');
