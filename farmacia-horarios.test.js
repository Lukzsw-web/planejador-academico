// Horários em texto, apelidos de estação, abreviações e integração do Saara.
const assert = require('assert');
global.FarmaTransporteLinhas = require('./farmacia-transporte-linhas.js');
const T = require('./farmacia-transporte-fichas.js');
T.definirRelogio(() => new Date('2026-12-23T14:00:00-03:00')); // quarta-feira

const texto = r => r ? r.html.replace(/<span class="ft-int">[\s\S]*?<\/span>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ') : '';
function conversa(...perguntas) { T.limparContexto(); return perguntas.map(q => T.responderCedo(q)).pop(); }
function contem(perguntas, ...trechos) {
  const t = texto(conversa(...[].concat(perguntas)));
  trechos.forEach(x => assert.ok(t.includes(x), `${[].concat(perguntas).join(' > ')}: faltou "${x}" em "${t.slice(0, 300)}"`));
}
let n = 0; const teste = (nome, f) => { f(); n++; console.log('ok -', nome); };

teste('estação e terminal respondem em texto', () => {
  contem('que horas a estação Penha fecha?', 'Estação Penha', 'fecha às 22h50', '24 horas');
  contem('Que horas fecha o terminal Alvorada', 'Terminal Alvorada', '24 horas');
  assert.ok(!conversa('que horas a estação Penha fecha?').html.startsWith('<article'));
});
teste('Central e Dom Pedro II são a Central do Brasil', () => {
  contem('que horas fecha a estação Dom Pedro II', 'Central do Brasil');
  contem('que hrs fecha a Central?', 'Central do Brasil');
});
teste('passar, rodar, circular e estar na pista', () => {
  ['passar', 'rodar', 'circular'].forEach(v => {
    contem(`que horas a linha 46 para de ${v}?`, 'para às 22h10', 'para às 23h25');
    contem(`que horas a linha 46 começa a ${v}?`, 'começa às 04h', 'começa às 04h05');
  });
  contem('a 46 tá na pista?', 'pelo horário cadastrado', 'na pista até 22h10');
  contem('a 46 está passando?', 'na pista até 22h10');
});
teste('continuação da conversa', () => {
  contem(['que horas a linha 46 para de passar?', 'e começa que horas?'], 'começa às 04h');
  contem(['que horas a linha 46 para de passar?', 'e a 80?'], 'Linha 80');
});
teste('abreviações oq, q, hr e hrs', () => {
  contem('q hr começa a linha 46?', 'começa às 04h');
  contem('que hrs a 46 para de passar', 'para às 22h10');
});
teste('linha sem horário cadastrado não é inventada', () => {
  contem('que horas o 474 para de passar?', 'Não tenho o horário');
});
teste('apelidos de estação', () => {
  contem('to em Lucas', 'Parada de Lucas', 'Para onde');
  contem(['to em Lucas', 'quero ir pra Central'], 'Parada de Lucas', 'Central do Brasil');
  contem('To em Vicente, quero ir pra Barra da Tijuca', 'Vicente de Carvalho', 'Alvorada');
  contem('quero ir pra Barra', 'destino: Alvorada');
  contem('quero ir de Vigário pra Estação Dom Pedro II', 'Vigário Geral', 'Central do Brasil');
  assert.ok(!texto(conversa('quero ir de Lucas pra Central')).includes('Entendi que você'));
  contem(['quero ir pra Barra', 'Vigário'], 'Vigário Geral', 'Alvorada');
  contem('que horas abre o Barra Shopping', 'Barra Shopping');
});
teste('Saara integra com as linhas 1/4 e 2 do metrô', () => {
  contem('que horas a estação Saara fecha?', 'Metrô (linhas 1/4 e 2)');
});
teste('perguntas fora de transporte não são capturadas', () => {
  ['que horas fecha o bandejão', 'que horas são'].forEach(q => assert.strictEqual(conversa(q), null, q));
});
console.log(n + ' testes passaram');
