/* Decodificador das respostas do Power BI (formato "DataShapeResult", DSR).
 *
 * O Power BI devolve tabelas comprimidas: textos repetidos ficam num dicionário
 * (ValueDicts) e cada linha traz só índices; a máscara "R" marca colunas iguais às da
 * linha anterior e a máscara "Ø" marca colunas nulas (ambas omitidas de "C").
 * Este módulo desfaz isso e devolve linhas simples. Validado contra respostas reais
 * capturadas do relatório (ver powerbi-coleta.test.js). */
'use strict';

function converter(valor, tipo) {
  if (valor === null || valor === undefined) return null;
  // T: 1 texto, 2/3 decimal, 4 inteiro, 5 booleano, 7 data/hora (milissegundos desde 1970).
  if (typeof valor === 'string' && (tipo === 2 || tipo === 3 || tipo === 4)) {
    const n = Number(valor.replace(/[DLMdlm]$/, ''));
    return Number.isFinite(n) ? n : valor;
  }
  return valor;
}
function dataISO(ms) { return new Date(ms).toISOString().slice(0, 10); }
function extrairErro(obj) {
  let achado = null;
  (function varrer(o) {
    if (achado || !o || typeof o !== 'object') return;
    for (const k of Object.keys(o)) {
      if (k === 'odata.error' || k === 'error') { achado = o[k]; return; }
      varrer(o[k]);
    }
  })(obj);
  if (!achado) return null;
  return typeof achado === 'string' ? achado : JSON.stringify(achado).slice(0, 500);
}
function decodificar(resposta, indice) {
  const erro = extrairErro(resposta);
  if (erro) throw new Error('Power BI devolveu erro: ' + erro);
  const res = resposta && resposta.results && resposta.results[indice || 0];
  const dados = res && res.result && res.result.data;
  if (!dados || !dados.dsr) throw new Error('Resposta sem o bloco "dsr".');
  const nomes = {};
  ((dados.descriptor && dados.descriptor.Select) || []).forEach(function (s) { nomes[s.Value] = s.Name; });
  const ds = dados.dsr.DS && dados.dsr.DS[0];
  if (!ds) throw new Error('Resposta sem "DS".');
  const dicts = ds.ValueDicts || {};
  const ph = (ds.PH || [])[0];
  let brutas = [];
  if (ph) { const chave = Object.keys(ph).find(function (k) { return /^DM\d+$/.test(k); }); brutas = chave ? ph[chave] : []; }
  let esquema = null, colunas = null, anterior = null;
  const linhas = [];
  brutas.forEach(function (lin, nLinha) {
    if (lin.X) throw new Error('Linha ' + nLinha + ': estrutura hierárquica (X) não suportada.');
    if (lin.S) {
      esquema = lin.S;
      if (!colunas) colunas = esquema.map(function (c) { return { id: c.N, nome: nomes[c.N] || c.N, tipo: c.T, dic: c.DN || null }; });
      else if (esquema.length !== colunas.length || esquema.some(function (c, i) { return c.N !== colunas[i].id || c.T !== colunas[i].tipo || (c.DN || null) !== colunas[i].dic; })) throw new Error('Linha ' + nLinha + ': o esquema de colunas mudou no meio da resposta.');
    }
    if (!esquema) throw new Error('Linha ' + nLinha + ': sem esquema (S) para interpretar.');
    // O Power BI pode enviar apenas S para anunciar o esquema quando não há registros.
    if (!Object.prototype.hasOwnProperty.call(lin, 'C') &&
        !Object.prototype.hasOwnProperty.call(lin, 'R') &&
        !Object.prototype.hasOwnProperty.call(lin, 'Ø')) return;
    if (Object.prototype.hasOwnProperty.call(lin, 'C') && !Array.isArray(lin.C)) throw new Error('Linha ' + nLinha + ': campo "C" não é uma lista.');
    if (esquema.length > 31) throw new Error('Linha ' + nLinha + ': mais de 31 colunas não são suportadas pelas máscaras DSR.');
    const mascR = lin.R === undefined ? 0 : lin.R, mascN = lin['Ø'] === undefined ? 0 : lin['Ø'], C = lin.C || [];
    const limiteMascara = Math.pow(2, esquema.length);
    if (!Number.isInteger(mascR) || mascR < 0 || mascR >= limiteMascara || !Number.isInteger(mascN) || mascN < 0 || mascN >= limiteMascara || (mascR & mascN) !== 0) throw new Error('Linha ' + nLinha + ': máscara R/Ø inválida para o esquema.');
    const crua = new Array(esquema.length); let ci = 0;
    for (let i = 0; i < esquema.length; i++) {
      if ((mascN >> i) & 1) crua[i] = null;
      else if ((mascR >> i) & 1) crua[i] = anterior ? anterior[i] : null;
      else crua[i] = C[ci++];
    }
    if (ci !== C.length) throw new Error('Linha ' + nLinha + ': esperava ' + ci + ' valores em "C" e vieram ' + C.length + '. Registro: ' + JSON.stringify(lin).slice(0, 1200));
    anterior = crua;
    linhas.push(crua.map(function (v, i) {
      if (v === null || v === undefined) return null;
      const dn = esquema[i].DN;
      if (dn) {
        const d = dicts[dn];
        // DSR só usa índices numéricos para consultar ValueDicts. Strings em C
        // são valores textuais crus (inclusive quando o dicionário atingiu 100 itens).
        // Não converta strings numéricas: "76" também pode ser um valor textual real.
        if (typeof v === 'string') return converter(v, esquema[i].T);
        const indice = v;
        if (!Array.isArray(d) || !Number.isSafeInteger(indice) || indice < 0 || indice >= d.length) {
          const tamanhos = {};
          Object.keys(dicts).forEach(function (k) { tamanhos[k] = Array.isArray(dicts[k]) ? dicts[k].length : null; });
          const erro = new Error('Linha ' + nLinha + ': índice ' + v + ' fora do dicionário ' + dn + ' (tamanho: ' + (Array.isArray(d) ? d.length : 'ausente/inválido') + ').');
          erro.diagnostico = {
            tipo: 'indice_dicionario_invalido', linha: nLinha, indice: v, dicionario: dn,
            tamanhoDicionario: Array.isArray(d) ? d.length : null, tamanhosDicionarios: tamanhos,
            quantidadeDS: (dados.dsr.DS || []).length, quantidadePH: (ds.PH || []).length,
            chavesPH: ph ? Object.keys(ph) : [], esquema: esquema,
            linhaDSR: lin, descriptorSelect: (dados.descriptor && dados.descriptor.Select) || []
          };
          throw erro;
        }
        return d[indice];
      }
      return converter(v, esquema[i].T);
    }));
  });
  return { colunas: colunas || [], linhas: linhas, completo: !ds.RT, restartTokens: ds.RT || null };
}
function chaveDe(nome) { const i = String(nome).indexOf('.'); return i === -1 ? nome : nome.slice(i + 1); }
function paraObjetos(dec) {
  return dec.linhas.map(function (l) { const o = {}; dec.colunas.forEach(function (c, i) { o[chaveDe(c.nome)] = l[i]; }); return o; });
}
module.exports = { decodificar, paraObjetos, extrairErro, dataISO, chaveDe, converter };
