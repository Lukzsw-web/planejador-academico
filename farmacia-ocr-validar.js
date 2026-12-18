/* FarmácIA — conferência determinística do texto lido de uma imagem (puro; testável em Node: farmacia-ocr-validar.test.js).
 * Carregado sob demanda pelo farmacia-ocr.js. REGRA DE OURO: nada aqui corrige o texto. Cada achado vira um alerta com o trecho,
 * o motivo e, quando existe, uma HIPÓTESE ("talvez seja H2O") que só é mostrada ao aluno; o texto original segue intacto.
 * Gravidade:
 *   'alta'  -> a leitura pode mudar uma conta ou uma fórmula (subscrito virou vírgula, O/0 ambíguo, "Mg" no lugar de "mg",
 *              letra no meio de um número). O chat mostra o texto e pede confirmação em vez de responder em cima dele.
 *   'media' -> provável erro de caixa/estrutura; a resposta segue, com o aviso.
 */
(function (root) {
  'use strict';

  var ELEMENTOS = 'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'.split(' ');
  var SIMBOLO = {}, SIMBOLO_MIN = {};
  ELEMENTOS.forEach(function (e) { SIMBOLO[e] = 1; SIMBOLO_MIN[e.toLowerCase()] = e; });

  // Lê uma fórmula "H2O", "Ca(OH)2", "C6H12O6", "Na+", "SO4 2-" (sem espaços aqui). Devolve true se TODA a cadeia for símbolos válidos + índices.
  function formulaValida(s) {
    var i = 0, n = s.length, profund = 0, viu = false;
    while (i < n) {
      var c = s.charAt(i);
      if (c === '(' || c === '[') { profund++; i++; continue; }
      if (c === ')' || c === ']') { if (--profund < 0) return false; i++; while (i < n && /\d/.test(s.charAt(i))) i++; continue; }
      if (/[A-Z]/.test(c)) {
        var dois = c + (s.charAt(i + 1) || '');
        if (/[a-z]/.test(s.charAt(i + 1)) && SIMBOLO[dois]) i += 2; else if (SIMBOLO[c]) i += 1; else return false;
        viu = true; while (i < n && /\d/.test(s.charAt(i))) i++; continue;
      }
      if (/[+\-\u2212]/.test(c)) { i++; continue; }          // carga
      return false;
    }
    return viu && profund === 0;
  }
  // Só símbolos de elementos, números, parênteses, cargas e pontuação (nenhuma palavra comum no meio).
  function soSimbolos(s) {
    var letras = s.replace(/[0-9(),.\[\]+\u2212*\-]/g, ''); if (!letras) return false;
    var m = letras.match(/[A-Z][a-z]?|[a-z]+/g) || [];
    return m.length > 0 && m.join('') === letras && m.every(function (x) { return SIMBOLO[x] === 1; });
  }
  function elementosDe(s) { var m = s.match(/[A-Z][a-z]?/g) || []; return m.filter(function (e) { return SIMBOLO[e]; }).length; }
  function marcaDeFormula(s) {   // parece fórmula? (para não mexer em palavras comuns)
    return /^[A-Z(\[]/.test(s) && /[A-Z][a-z]?\d|[A-Z][a-z]?[,.]\d|\)\d|\(|[A-Z][a-z]?[A-Z]/.test(s) && s.length <= 24 && elementosDe(s) >= 2;
  }

  var UNIDADES_OK = /^(mg|g|kg|mcg|µg|ug|ng|l|ml|dl|cl|h|hs|min|s|seg|%|meq|mmol|mol|ui|u|m|mm|cm|km|°c|ºc|gotas?|comp|cp|caps?|amp|mg\/ml|mg\/kg|mg\/dl|g\/l|g\/ml|ml\/h|ml\/kg|mcg\/kg|ui\/ml|meq\/l|mmol\/l|%\(?m\/v\)?|m\/v|v\/v|dias?|horas?|semanas?|meses|mes)$/i;
  // pares "número + unidade" em que a caixa muda o significado (Mg = magnésio; ML/Ml; Kg; G; MCG é aceito)
  var CAIXA_ERRADA = { 'Mg': 'mg', 'MG': 'mg', 'Kg': 'kg', 'KG': 'kg', 'ML': 'mL', 'Ml': 'mL', 'mL': null, 'mg': null, 'MCG': 'mcg' };

  // Palavras comuns que, sem contexto, poderiam ser confundidas com símbolos ("Sal" = S + Al): nunca viram alerta de fórmula.
  var PALAVRAS = {};
  'sal base agua água soro dose via oral nasal mal gel cal sol mel pele rim fígado figado sangue ácido acido cada dia dias hora horas vez vezes tomar tome uso soma nome tipo nota gota gotas caso casa mesa lado nada todo toda mais meio tabela item itens fase etapa massa mol molar pasta bula'.split(' ').forEach(function (w) { PALAVRAS[w] = 1; });
  // A linha tem outro sinal de química (fórmula com índice, seta, "+" entre espécies)? Sem isso, "Nacl" sozinho numa frase não é alertado.
  function contextoQuimico(t, pos) {
    var ini = t.lastIndexOf('\n', pos) + 1, fim = t.indexOf('\n', pos); var linha = t.slice(ini, fim < 0 ? t.length : fim);
    return /->|→|=>|<=>|[A-Z][a-z]?\d|\)\d|\s\+\s/.test(linha);
  }
  function add(lista, a) { for (var i = 0; i < lista.length; i++) if (lista[i].tipo === a.tipo && lista[i].trecho === a.trecho) return; lista.push(a); }

  /* texto: string já limpa. incertas: palavras que o OCR leu com baixa confiança (opcional). */
  function validar(texto, incertas) {
    var alertas = [], t = String(texto || ''), linhas = t.split('\n');
    var m, re;

    // 1. fórmulas químicas
    re = /[A-Za-z0-9()\[\],.+\u2212*\-]{3,}/g;
    while ((m = re.exec(t))) {
      var tok = m[0].replace(/^[,.;:]+|[,.;:]+$/g, ''), core = tok.replace(/^\d+/, '');   // sem o coeficiente: "2H2O" -> "H2O"
      if (core.length < 2 || !/^[A-Z(\[]/.test(core)) continue;
      // 1a. subscrito lido como vírgula/ponto: "H,0", "2H,+0,", "C,H,,06": pontuação colada entre elemento, número e parêntese
      if (core.length <= 24 && /[A-Za-z)\]][,.]+(?=[0-9(+A-Z])|[,.]{2,}|[0-9)][,.]+[A-Z(]/.test(core) && soSimbolos(core)) {
        add(alertas, { tipo: 'formula-virgula', gravidade: 'alta', trecho: tok, motivo: 'vírgula ou ponto dentro de fórmula: provavelmente é um subscrito (número pequeno) lido como pontuação', sugestao: null });
        continue;
      }
      var base = core.replace(/[+\-\u2212]+$/, '');
      if (!marcaDeFormula(base)) {
        // 1b. caixa do símbolo: "Nacl", "Cacl2" (parece fórmula, mas não é uma; só vira hipótese se a mesma sequência fecha com outra caixa)
        if (/^[A-Z][a-z]?[A-Za-z]{1,6}\d*$/.test(base) && /[a-z]/.test(base) && base.length <= 8 && !formulaValida(base) && !PALAVRAS[base.toLowerCase()] && contextoQuimico(t, m.index)) {
          var hip = hipoteseCaixa(base);
          if (hip && hip !== base && elementosDe(hip) >= 2) add(alertas, { tipo: 'formula-caixa', gravidade: 'media', trecho: tok, motivo: 'maiúsculas e minúsculas de símbolo químico: confira se não é uma fórmula', sugestao: hip });
        }
        continue;
      }
      // 1c. zero (0) no lugar da letra O: "Ca(0H)": só como fórmula não fecha; trocando por O fecha
      var comO = base.replace(/(?<=[A-Za-z)(])0(?=[A-Za-z(])/g, 'O');
      if (/0/.test(base) && comO !== base && formulaValida(comO) && !formulaValida(base)) add(alertas, { tipo: 'formula-zero', gravidade: 'alta', trecho: tok, motivo: 'o zero (0) pode ser a letra O: do jeito que está não é uma fórmula válida', sugestao: comO });
      // 1d. índice de 4+ dígitos ("C6H1206"): improvável; quase sempre é "12" + letra O lida como 0 + "6"
      var mIdx = base.match(/[A-Z][a-z]?(\d{4,})/);
      if (mIdx) {
        var hipO = base.replace(/(?<=\d)0(?=\d)/g, 'O');
        add(alertas, { tipo: 'formula-indice', gravidade: 'alta', trecho: tok, motivo: 'índice com ' + mIdx[1].length + ' dígitos seguidos: improvável numa fórmula; pode haver a letra O lida como 0', sugestao: hipO !== base && formulaValida(hipO) ? hipO : null });
      }
      // 1e. símbolo que não existe na tabela periódica
      if (!formulaValida(base) && !alertas.some(function (a) { return a.trecho === tok; })) add(alertas, { tipo: 'formula-invalida', gravidade: 'media', trecho: tok, motivo: 'símbolo que não existe na tabela periódica (ou fórmula incompleta)', sugestao: hipoteseCaixa(base) });
    }

    // 2. números e unidades
    re = /(?<![A-Za-z])(\d+(?:[.,]\d+)?)\s*([A-Za-zµ°º%][A-Za-zµ°º%\/().]*)(?![A-Za-z0-9])/g;
    while ((m = re.exec(t))) {
      var un = m[2].replace(/[.,;:)]+$/, ''), numero = m[1];
      var partes = un.split('/'), p0 = partes[0];   // (em equação, "2 Mg" é coeficiente + magnésio, não dose: ver contextoQuimico)
      if (Object.prototype.hasOwnProperty.call(CAIXA_ERRADA, p0) && CAIXA_ERRADA[p0] && !contextoQuimico(t, m.index)) add(alertas, { tipo: 'unidade-caixa', gravidade: 'alta', trecho: numero + ' ' + un, motivo: '"' + p0 + '" muda de significado conforme a caixa (Mg é magnésio; a unidade de massa é mg): numa dose isso importa', sugestao: numero + ' ' + CAIXA_ERRADA[p0] + (partes.length > 1 ? '/' + partes.slice(1).join('/') : '') });
    }
    // letra no meio de número: 1O0, l5, 2,O mL, 5I mg
    re = /(?:^|[\s(])(\d+[OolI]\d*|[OolI]\d+(?:[.,]\d+)?)(?=\s*(?:mg|g|kg|mcg|ml|mL|l|L|h|%|UI|mEq|mmol)\b)/g;
    while ((m = re.exec(t))) add(alertas, { tipo: 'numero-letra', gravidade: 'alta', trecho: m[1], motivo: 'letra (O, l, I) misturada num número que acompanha uma unidade: pode ser 0 ou 1', sugestao: m[1].replace(/[Oo]/g, '0').replace(/[lI]/g, '1') });
    re = /\d[.,]{2,}\d|\d[.,]\s?[.,]\d/g;
    while ((m = re.exec(t))) add(alertas, { tipo: 'numero-pontuacao', gravidade: 'alta', trecho: m[0], motivo: 'duas vírgulas/pontos seguidos dentro de um número', sugestao: null });

    // 3. parênteses e colchetes
    linhas.forEach(function (l) {
      l = l.replace(/^\s*\(?[a-eA-E1-9][).]\s/, '');   // "a) ..." é marcador de alternativa/lista, não parêntese aberto
      ['()', '[]'].forEach(function (par) {
        var a = (l.split(par.charAt(0)).length - 1), f = (l.split(par.charAt(1)).length - 1);
        if (a !== f && l.length < 200) add(alertas, { tipo: 'parenteses', gravidade: 'media', trecho: l.slice(0, 60), motivo: 'parêntese ou colchete sem par nesta linha', sugestao: null });
      });
    });

    // 4. alternativas: a) b) c) d) com uma letra faltando no meio
    var letras = []; linhas.forEach(function (l) { var mm = l.match(/^\s*\(?([a-e])[).]\s+\S/i); if (mm) letras.push(mm[1].toLowerCase()); });
    if (letras.length >= 2) {
      var ult = letras[letras.length - 1].charCodeAt(0), faltam = [];
      for (var c = 97; c < ult; c++) if (letras.indexOf(String.fromCharCode(c)) < 0) faltam.push(String.fromCharCode(c) + ')');
      if (faltam.length) add(alertas, { tipo: 'alternativa', gravidade: 'media', trecho: faltam.join(' '), motivo: 'alternativa(s) que deveriam existir não foram lidas', sugestao: null });
    }

    // 5. palavras que o OCR mesmo marcou como incertas e que carregam número, unidade ou fórmula
    (incertas || []).forEach(function (w) {
      w = String(w || '').trim(); if (!w || w.length > 24) return;
      if (/\d/.test(w) || marcaDeFormula(w) || UNIDADES_OK.test(w)) add(alertas, { tipo: 'incerta', gravidade: 'media', trecho: w, motivo: 'o leitor teve pouca certeza desta palavra', sugestao: null });
    });
    var ordem = { alta: 0, media: 1 };
    alertas.sort(function (a, b) { return ordem[a.gravidade] - ordem[b.gravidade]; });
    return { alertas: alertas, precisaConfirmar: alertas.some(function (a) { return a.gravidade === 'alta'; }) };
  }

  // Nacl -> NaCl: reinterpreta a sequência de letras ignorando a caixa; só devolve se TODA a cadeia virar símbolos válidos (hipótese, nunca aplicada).
  function hipoteseCaixa(tok) {
    var m = tok.match(/^([A-Za-z]+)(.*)$/); if (!m) return null;
    var letras = m[1].toLowerCase(), resto = m[2];
    function dec(pos) {
      if (pos === letras.length) return '';
      var dois = letras.substr(pos, 2), um = letras.substr(pos, 1), r;
      if (dois.length === 2 && SIMBOLO_MIN[dois]) { r = dec(pos + 2); if (r !== null) return SIMBOLO_MIN[dois] + r; }
      if (SIMBOLO_MIN[um]) { r = dec(pos + 1); if (r !== null) return SIMBOLO_MIN[um] + r; }
      return null;
    }
    var d = dec(0); return d === null ? null : d + resto;
  }

  function escapar(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  // Texto (escapado) com os trechos duvidosos dentro de <mark class="farma-duvida">; o texto em si não muda.
  function marcar(texto, alertas) {
    var t = String(texto || ''), partes = [], usados = [];
    (alertas || []).forEach(function (a) {
      var k = a.tipo === 'unidade-caixa' || a.tipo === 'alternativa' || a.tipo === 'parenteses' ? -1 : t.indexOf(a.trecho);
      var pos = k >= 0 ? k : (a.tipo === 'unidade-caixa' ? t.indexOf(a.trecho) : -1);
      if (pos < 0) return;
      var fim = pos + a.trecho.length;
      if (usados.some(function (u) { return pos < u[1] && fim > u[0]; })) return;
      usados.push([pos, fim]);
    });
    usados.sort(function (a, b) { return a[0] - b[0]; });
    var cur = 0;
    usados.forEach(function (u) { partes.push(escapar(t.slice(cur, u[0]))); partes.push('<mark class="farma-duvida">' + escapar(t.slice(u[0], u[1])) + '</mark>'); cur = u[1]; });
    partes.push(escapar(t.slice(cur)));
    return partes.join('');
  }

  var api = { versao: '1.0.0', validar: validar, marcar: marcar, formulaValida: formulaValida, hipoteseCaixa: hipoteseCaixa };
  root.FarmaOCRValidar = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
