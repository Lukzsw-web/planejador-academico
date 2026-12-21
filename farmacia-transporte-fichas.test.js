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
assert.match(L.responder('Qual o horário da linha 31?').html,/--ft-route-accent:#f28c28/);
assert.match(L.responder('Qual o horário da linha 91?').html,/--ft-route-accent:#f2c94c/);
assert.match(L.responder('Qual o horário da linha 95?').html,/--ft-route-accent:#f2c94c/);
console.log('fichas BRT: '+perguntas.length+' formulações e verificações adicionais aprovadas.');
