/* Montagem e envio de consultas ao modelo público do Power BI.
 * Usa o formato SemanticQueryDataShapeCommand capturado do próprio relatório. */
'use strict';
const crypto = require('crypto');
const dsr = require('./powerbi-dsr.cjs');
const COMP = { igual: 0, maior: 1, maiorOuIgual: 2, menor: 3, menorOuIgual: 4 };
const JANELA = 30000;
function literalTexto(t) { return { Literal: { Value: "'" + String(t).replace(/'/g, "''") + "'" } }; }
function literalData(iso) { return { Literal: { Value: "datetime'" + iso + "T00:00:00'" } }; }
function colunaRef(alias, entidade, coluna) { return { Column: { Expression: { SourceRef: { Source: alias(entidade) } }, Property: coluna } }; }
function condicaoLista(f, alias, negar) {
  const em = { In: { Expressions: [colunaRef(alias, f.entidade, f.coluna)], Values: f.valores.map(function (v) { return [literalTexto(v)]; }) } };
  return { Condition: negar ? { Not: { Expression: em } } : em };
}
function condicaoComparacao(alias, entidade, coluna, tipo, valor) {
  return { Condition: { Comparison: { ComparisonKind: tipo, Left: colunaRef(alias, entidade, coluna), Right: valor } } };
}
function diaSeguinte(iso) { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); }
function montarFiltros(filtros, alias) {
  const out = [];
  (filtros || []).forEach(function (f) {
    if (f.tipo === 'naoEm') out.push(condicaoLista(f, alias, true));
    else if (f.tipo === 'em') out.push(condicaoLista(f, alias, false));
    else if (f.tipo === 'intervaloData') {
      out.push(condicaoComparacao(alias, f.entidade, f.coluna, COMP.maiorOuIgual, literalData(f.de)));
      out.push(condicaoComparacao(alias, f.entidade, f.coluna, COMP.menor, literalData(diaSeguinte(f.ate))));
    } else throw new Error('Filtro desconhecido: ' + f.tipo);
  });
  return out;
}
function montarConsulta(spec) {
  const fontes = [];
  function alias(entidade) { let i = fontes.indexOf(entidade); if (i === -1) { fontes.push(entidade); i = fontes.length - 1; } return 'e' + i; }
  const select = [];
  (spec.dims || []).forEach(function (d) { const c = colunaRef(alias, d.entidade, d.coluna); c.Name = d.entidade + '.' + d.coluna; c.NativeReferenceName = d.coluna; select.push(c); });
  (spec.medidas || []).forEach(function (m) { select.push({ Measure: { Expression: { SourceRef: { Source: alias(m.entidade) } }, Property: m.medida }, Name: m.entidade + '.' + m.medida, NativeReferenceName: m.medida }); });
  const where = montarFiltros(spec.filtros, alias);
  const consulta = { Version: 2, From: fontes.map(function (e, i) { return { Name: 'e' + i, Entity: e, Type: 0 }; }), Select: select };
  if (where.length) consulta.Where = where;
  const binding = { Primary: { Groupings: [{ Projections: select.map(function (_, i) { return i; }) }] }, Version: 1 };
  if ((spec.dims || []).length) binding.DataReduction = { DataVolume: 4, Primary: { Window: { Count: JANELA } } };
  return { Query: consulta, Binding: binding };
}
function montarCorpo(sessao, spec) {
  const m = montarConsulta(spec);
  const comandos = [{ SemanticQueryDataShapeCommand: { Query: m.Query, Binding: m.Binding, ExecutionMetricsKind: 1 } }];
  return { version: '1.0.0', queries: [{ Query: { Commands: comandos }, CacheKey: JSON.stringify({ Commands: comandos }), QueryId: '', ApplicationContext: sessao.applicationContext }], cancelQueries: [], modelId: sessao.modelId };
}
function dormir(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
async function postar(sessao, corpo, opcoes) {
  const o = opcoes || {}, f = o.fetch || globalThis.fetch, tentativas = o.tentativas || 5;
  let ultimo = null;
  for (let i = 0; i < tentativas; i++) {
    try {
      const headers = Object.assign({}, sessao.headers, { 'content-type': 'application/json;charset=UTF-8', activityid: crypto.randomUUID(), requestid: crypto.randomUUID() });
      const r = await f(sessao.url, { method: 'POST', headers: headers, body: JSON.stringify(corpo) });
      const txt = await r.text();
      if (r.status === 429 || r.status >= 500) throw Object.assign(new Error('HTTP ' + r.status), { repetir: true });
      if (!(r.status >= 200 && r.status < 300)) throw new Error('HTTP ' + r.status + ': ' + txt.slice(0, 300));
      return JSON.parse(txt);
    } catch (e) {
      ultimo = e; const repetir = e.repetir || e.name === 'TypeError' || e.name === 'SyntaxError';
      if (!repetir || i === tentativas - 1) break;
      await dormir((o.espera !== undefined ? o.espera : 1500) * Math.pow(2, i));
    }
  }
  throw ultimo;
}
async function executar(sessao, spec, opcoes) {
  const resposta = await postar(sessao, montarCorpo(sessao, spec), opcoes);
  try { return dsr.decodificar(resposta); }
  catch (erro) {
    if (erro && typeof erro === 'object') erro.consultaSpec = spec;
    throw erro;
  }
}
module.exports = { JANELA, COMP, montarConsulta, montarCorpo, postar, executar, diaSeguinte };
