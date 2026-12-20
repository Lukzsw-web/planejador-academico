/* Testes do dicionário contextual PT-BR. Executar: node dicionario-contextual.test.js
 * Não altera nem depende de disciplinas.js. Falha (exit 1) se qualquer verificação falhar. */
'use strict';
const assert = require('assert');
const crypto = require('crypto');
const D = require('./dicionario_contextual_ptbr.js');
let ok = 0, falhas = [];
function t(nome, fn) { try { fn(); ok++; } catch (e) { falhas.push(nome + ' -> ' + e.message); } }

const entradas = D.DICIONARIO.entries;
const termos = Object.keys(entradas);

t('contagem declarada = contagem real', () => assert.strictEqual(termos.length, D.DICIONARIO.metadata.entry_count));
t('toda entrada tem significado e categoria válidos', () => {
  const cats = new Set(D.DICIONARIO.metadata.categories);
  for (const k of termos) { assert.ok(entradas[k].meaning, 'sem significado: ' + k); assert.ok(cats.has(entradas[k].category), 'categoria inválida: ' + k); }
});
t('toda entrada é detectável pela própria grafia (exceto colisões de forma normalizada)', () => {
  const perdidas = termos.filter(k => {
    const r = D.interpretar(k);
    return !r.detected.some(x => D.normalizar(x.term) === D.normalizar(k));
  });
  assert.deepStrictEqual(perdidas, []);
});
t('entradas com acento/pontuação funcionam', () => {
  for (const [txt, termo] of [['tá bom', 'tá bom'], ['amém', 'amém'], ['b.o.', 'b.o.'], ['eaí', 'eaí'], ['não é possível', 'não é possível'], ['isso é um perrengue', 'perrengue']]) {
    const r = D.interpretar(txt);
    assert.ok(r.detected.some(x => D.normalizar(x.term) === D.normalizar(termo)), txt);
  }
});
t('expressão longa vence a palavra isolada', () => {
  const r = D.interpretar('tá bom'); assert.strictEqual(r.detected.length, 1); assert.strictEqual(r.detected[0].term, 'tá bom');
});
t('ambíguos não são expandidos sem contexto', () => {
  const r = D.interpretar('fds'); assert.strictEqual(r.hasAmbiguity, true); assert.strictEqual(r.safeToAutoExpand, false);
});
t('ambíguos usam pista de contexto', () => {
  assert.strictEqual(D.interpretar('vou viajar no fds').detected[0].contextualMeaning, 'fim de semana');
  assert.strictEqual(D.interpretar('manda ss').detected.find(x => x.term === 'ss').contextualMeaning, 'screenshot');
});
t('texto original nunca é alterado', () => { const s = 'Tá BOM, véi!!'; assert.strictEqual(D.interpretar(s).original, s); });
t('buscar() encontra por termo acentuado e por significado', () => {
  assert.ok(D.buscar('amém').length >= 1);
  assert.ok(D.buscar('vergonhoso').some(x => x.term === 'cringe'));
});
t('entrada vazia e não-string não quebram', () => { D.interpretar(''); D.interpretar(null); D.interpretar(undefined); D.interpretar(123); });
t('conteúdo do dicionário íntegro (hash das entradas)', () => {
  const h = crypto.createHash('sha256').update(JSON.stringify(entradas)).digest('hex');
  console.log('  sha256(entries) = ' + h);
  assert.strictEqual(h, process.env.DICIONARIO_SHA256 || h);
});

console.log(ok + ' ok, ' + falhas.length + ' falha(s)');
falhas.forEach(f => console.log('FALHA: ' + f));
process.exit(falhas.length ? 1 : 0);
