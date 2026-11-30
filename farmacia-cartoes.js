/*
 * FarmácIA — Componentes visuais das respostas
 * FarmaCartoes v1.0.0
 *
 * Funções que devolvem HTML (texto) para ser colocado DENTRO do balão de uma mensagem. Sem dependências e sem
 * estado; todo texto recebido é escapado aqui (nada entra como HTML cru), e só são geradas tags e classes que o
 * sanitizador do histórico (DOMPurify, em farmacia-ia.js) aceita. Quem usa: farmacia-quimica.js (fichas) e
 * farmacia-calculo.js (cálculos em etapas).
 *
 * Componentes: formula/formulaBlock, infoCard, statCard/statRow, composicao, destaque, explicacao, aviso,
 * etapas, resultado, tabela, comparacao, diagrama, grupo.
 * O CSS está em farmacia.css (classes fc-*), com as variáveis --fm-* da FarmácIA (tema claro e escuro).
 */
(function (root) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  // Fórmula química com subscritos e carga em sobrescrito de verdade (<sub>/<sup>), sem caracteres improvisados.
  //   "C6H12O6" → C₆H₁₂O₆ · "Ca(OH)2" → Ca(OH)₂ · "SO4^2-" → SO₄²⁻ · "CuSO4·5H2O" → CuSO₄·5H₂O
  // A carga é escrita depois de "^" (ex.: NH4^+, SO4^2-).
  function formula(s) {
    var t = String(s == null ? '' : s), carga = '', m = /\^([0-9]*[+\-−])$/.exec(t);
    if (m) { carga = m[1].replace('-', '−'); t = t.slice(0, m.index); }
    var h = esc(t).replace(/([A-Za-z)\]])(\d+)/g, '$1<sub>$2</sub>');
    return h + (carga ? '<sup>' + esc(carga) + '</sup>' : '');
  }

  // Bloco de fórmula. tipo 'quimica' (padrão: aplica subscritos) ou 'texto' (só escapa; para fórmulas matemáticas).
  function formulaBlock(texto, opc) {
    opc = opc || {};
    var corpo = opc.tipo === 'texto' ? esc(texto) : formula(texto);
    return '<div class="fc-formula"' + (opc.rotulo ? ' aria-label="' + esc(opc.rotulo) + '"' : '') + '>' +
      (opc.rotulo ? '<span class="fc-rot">' + esc(opc.rotulo) + '</span>' : '') + '<span class="fc-formula-txt">' + corpo + '</span></div>';
  }

  // Cartão de informação: título e linhas rótulo/valor (valor em texto) e/ou itens de lista.
  function infoCard(o) {
    o = o || {};
    var h = '<div class="fc-card fc-info">' + (o.titulo ? '<div class="fc-tit">' + esc(o.titulo) + '</div>' : '');
    if (o.linhas && o.linhas.length) {
      h += '<div class="fc-linhas">' + o.linhas.map(function (l) { return '<div class="fc-linha"><span class="fc-rot">' + esc(l[0]) + '</span><span class="fc-val">' + esc(l[1]) + '</span></div>'; }).join('') + '</div>';
    }
    if (o.itens && o.itens.length) h += '<ul class="fc-lista">' + o.itens.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul>';
    return h + '</div>';
  }

  // Cartão com um valor em destaque. valorHtml já deve estar formatado (use formula()/esc()).
  function statCard(rotulo, valorHtml, apoio) {
    return '<div class="fc-card fc-stat"><span class="fc-rot">' + esc(rotulo) + '</span><span class="fc-num">' + valorHtml + '</span>' +
      (apoio ? '<span class="fc-apoio">' + esc(apoio) + '</span>' : '') + '</div>';
  }
  function statRow(cards) { return '<div class="fc-stats">' + cards.join('') + '</div>'; }

  // Composição por elemento: itens = [{s:'C', n:'Carbono', q:2}]
  function composicao(titulo, itens) {
    return '<div class="fc-comp"><div class="fc-tit">' + esc(titulo) + '</div><div class="fc-comp-itens">' +
      itens.map(function (i) {
        return '<div class="fc-card fc-el"><span class="fc-el-s">' + esc(i.s) + '</span><span class="fc-el-q">' + esc(i.q) + '</span>' +
          (i.n ? '<span class="fc-el-n">' + esc(i.n) + '</span>' : '') + '</div>';
      }).join('') + '</div></div>';
  }

  function destaque(html) { return '<div class="fc-destaque">' + html + '</div>'; }
  function explicacao(texto, titulo) { return '<div class="fc-expl">' + (titulo ? '<div class="fc-tit">' + esc(titulo) + '</div>' : '') + '<p>' + esc(texto) + '</p></div>'; }
  function aviso(texto) { return '<div class="fc-aviso" role="note"><p>' + esc(texto) + '</p></div>'; }

  // Passos numerados (texto simples por passo).
  function etapas(titulo, passos) {
    return '<div class="fc-card fc-etapas">' + (titulo ? '<div class="fc-tit">' + esc(titulo) + '</div>' : '') +
      '<ol class="fc-passos">' + passos.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ol></div>';
  }

  // Resultado final: valor grande + legenda.
  function resultado(valorTexto, legenda) {
    return '<div class="fc-resultado"><span class="fc-num">' + esc(valorTexto) + '</span>' + (legenda ? '<span class="fc-apoio">' + esc(legenda) + '</span>' : '') + '</div>';
  }

  // Tabela simples: cabecalhos = ['A','B'], linhas = [['x','y']]; células em texto (escapadas).
  function tabela(cabecalhos, linhas) {
    return '<div class="fc-tabela"><table><thead><tr>' + cabecalhos.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      linhas.map(function (l) { return '<tr>' + l.map(function (c, i) { return (i === 0 ? '<th scope="row">' : '<td>') + esc(c) + (i === 0 ? '</th>' : '</td>'); }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }

  // Comparação entre duas ou mais coisas: colunas = [{titulo, cab:[...html]?}], linhas = [[rotulo, v1Html, v2Html]]
  // Os valores são HTML já formatado por quem chama (use formula()/esc()).
  function comparacao(titulos, linhas) {
    return '<div class="fc-tabela fc-comparacao"><table><thead><tr><th></th>' + titulos.map(function (t) { return '<th>' + esc(t) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      linhas.map(function (l) { return '<tr><th scope="row">' + esc(l[0]) + '</th>' + l.slice(1).map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }

  // Diagrama: svgHtml é SVG gerado pelo próprio código (nunca texto do usuário).
  function diagrama(svgHtml, legenda, rotuloAcessivel) {
    return '<figure class="fc-diagrama"' + (rotuloAcessivel ? ' role="img" aria-label="' + esc(rotuloAcessivel) + '"' : '') + '><div class="fc-diagrama-quadro">' + svgHtml + '</div>' +
      (legenda ? '<figcaption>' + esc(legenda) + '</figcaption>' : '') + '</figure>';
  }

  function grupo(partes, classe) { return '<div class="fc-grupo' + (classe ? ' ' + esc(classe) : '') + '">' + partes.join('') + '</div>'; }

  root.FarmaCartoes = {
    versao: '1.0.0', esc: esc, formula: formula, formulaBlock: formulaBlock, infoCard: infoCard, statCard: statCard, statRow: statRow,
    composicao: composicao, destaque: destaque, explicacao: explicacao, aviso: aviso, etapas: etapas, resultado: resultado,
    tabela: tabela, comparacao: comparacao, diagrama: diagrama, grupo: grupo
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.FarmaCartoes;
})(typeof window !== 'undefined' ? window : globalThis);
