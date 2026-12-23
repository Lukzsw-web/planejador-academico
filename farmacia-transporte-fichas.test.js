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
assert.match(h43,/<li class="is-end"><span class="ft-parada">Terminal Fundão/);
// Linhas sem lista confirmada não inventam estações.
for(const id of ['17','22','28','31','50','51','52','54','68','91','95']){
 assert.equal(L.paradasPorLinha[id],undefined,id);
 assert.match(L.responder('Qual o horário da linha '+id+'?').html,/ainda não confirmada/,id);
}
// Listas estimadas ficam identificadas como tal.
assert.match(L.responder('Qual o horário da linha 12?').html,/Lista estimada/);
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
  assert.match(r.html,new RegExp('aria-label="'+M[modo].rotulo+', '+l.nome+'"'),q(l));
  assert.equal((r.html.match(/class="ft-parada"/g)||[]).length,l.p.length,q(l));
  assert.equal((r.html.match(/<li class="is-end">/g)||[]).length,l.id==='saracuruna'?3:2,q(l));
  // mesmo molde da ficha do BRT
  for(const c of ['ft-ficha-top','ft-ficha-corridor','ft-ficha-number','ft-ficha-directions','<details class="ft-ficha-stops"'])assert.ok(r.html.includes(c),l.nome+' '+c);
  assert.ok(r.html.includes('>Linha '+l.corNome+'<'),l.nome);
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
assert.equal(L.responder('metrô').chips.length,3);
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
assert.match(sara,/<li class="is-end"><span class="ft-parada">Gramacho</);
assert.match(sara,/<span>Ramal<\/span><strong class="is-nome">Saracuruna<\/strong><span>Trens RJ<\/span>/);
const m2=L.responder('linha 2 do metrô').html;
assert.match(m2,/<span>Linha<\/span><strong>02<\/strong><span>MetrôRio<\/span>/);
for(const nome of ['Ramal Saracuruna','Ramal Deodoro','BRT'])assert.ok(m2.includes('<span>'+nome+'</span></div>'),'legenda '+nome);
assert.ok(L.responder('horário da linha 46').html.includes('<span>Linha 2 do metrô</span></div>'));
console.log('trens, metrô, VLT e integrações: aprovados.');
console.log('fichas BRT: '+perguntas.length+' formulações e verificações adicionais aprovadas.');
