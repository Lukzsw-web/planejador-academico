/* Confere o formato dos dados curriculares que o checkReqs (nucleo.js) sabe avaliar. Não altera disciplinas.js.
 * checkReqs entende "A E B", "A; B" e "A OU B" sem parênteses. Uma regra como "A E (B OU C)" seria lida errado
 * e liberaria a disciplina sem o pré-requisito. Se este teste falhar, o parser precisa ser trocado ANTES de publicar.
 * Rodar: node curriculo.test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, 'disciplinas.js'), 'utf8') + '\n;this.lista = disciplinas;', ctx);
const lista = ctx.lista;
assert.ok(Array.isArray(lista) && lista.length > 0, 'disciplinas.js não carregou');
const problemas = [];
lista.forEach(d => {
  const pre = String(d.pre || '');
  if (/[()\[\]]/.test(pre)) problemas.push(d.codigo + ': parênteses em "' + pre + '"');
  if (/\bOU\b/i.test(pre) && /(\bE\b|;)/i.test(pre)) problemas.push(d.codigo + ': mistura de E com OU em "' + pre + '"');
});
assert.deepStrictEqual(problemas, [], 'Pré-requisitos que o checkReqs avaliaria errado:\n' + problemas.join('\n'));
console.log('Currículo: ' + lista.length + ' disciplinas, pré-requisitos em formato suportado.');
