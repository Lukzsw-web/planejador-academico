/* FarmacIA — KaTeX local (window.FarmaKatex) e gráfico de funções (window.FarmaGraficoFn).
 *
 * KaTeX 0.19.1 fica na raiz do projeto (katex.min.js, katex.min.css, KaTeX_*.woff2, mhchem.min.js) e é carregado
 * SOB DEMANDA, só quando uma resposta tem fórmula. Offline funciona porque o Service Worker guarda esses arquivos.
 * Enquanto o KaTeX não chega (ou se falhar), a fórmula continua visível pelo renderizador próprio de farmacia-ia.js:
 * esta camada só melhora o que já está na tela, nunca esconde conteúdo.
 *
 * Segurança: trust:false (sem \href, \url, \includegraphics, \htmlClass…), maxExpand e maxSize limitados,
 * tamanho máximo da fórmula, e o LaTeX entra no DOM sempre por katex.render (nunca por innerHTML de texto recebido). */
(function (root) {
  'use strict';
  var doc = root.document;
  if (!doc || (root.FarmaKatex && root.FarmaKatex.versao)) return;

  var MAX_TEX = 600;
  var carregando = null;

  function carregarCss(href) {
    return new Promise(function (ok, erro) {
      if (doc.querySelector('link[data-farma-katex]')) return ok();
      var l = doc.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.setAttribute('data-farma-katex', '1');
      l.onload = function () { ok(); }; l.onerror = function () { erro(new Error(href)); };
      doc.head.appendChild(l);
    });
  }
  function carregarScript(src) {
    return new Promise(function (ok, erro) {
      var s = doc.createElement('script'); s.src = src; s.async = true;
      s.onload = function () { ok(); }; s.onerror = function () { s.remove(); erro(new Error(src)); };
      doc.head.appendChild(s);
    });
  }
  /** Promise<boolean>: true quando o KaTeX está pronto. Falha de rede/cache não derruba nada (tenta de novo na próxima vez). */
  function pronto() {
    if (root.katex && root.katex.render) return Promise.resolve(true);
    if (!carregando) {
      carregando = Promise.all([carregarCss('katex.min.css'), carregarScript('katex.min.js')])
        .then(function () { return carregarScript('mhchem.min.js').catch(function () { /* sem \ce{}; o resto segue */ }); })
        .then(function () { return !!(root.katex && root.katex.render); })
        .catch(function () { carregando = null; return false; });
    }
    return carregando;
  }

  var OPCOES = { throwOnError: true, trust: false, strict: 'ignore', maxSize: 30, maxExpand: 400, output: 'htmlAndMathml', errorColor: '#B03020' };

  /** Desenha o LaTeX dentro de `alvo`. Devolve true/false; em erro, não mexe no alvo. */
  function desenhar(alvo, src, bloco) {
    src = String(src == null ? '' : src);
    if (!src.trim() || src.length > MAX_TEX || !root.katex) return false;
    var tmp = doc.createElement('span');
    try { root.katex.render(src, tmp, { throwOnError: true, trust: false, strict: 'ignore', maxSize: 30, maxExpand: 400, output: 'htmlAndMathml', displayMode: !!bloco }); }
    catch (_) { return false; }
    alvo.textContent = '';
    while (tmp.firstChild) alvo.appendChild(tmp.firstChild);
    alvo.classList.add('fm-katex');
    return true;
  }
  /** Troca o conteúdo provisório de `alvo` pela fórmula do KaTeX quando ele estiver disponível. */
  function melhorar(alvo, src, bloco) {
    if (!alvo) return;
    pronto().then(function (ok) { if (ok) desenhar(alvo, src, bloco); });
  }

  // ---------- fórmulas no meio do texto: $...$, \(...\), \[...\], $$...$$ ----------
  var MATEMATICO = /[\\^_={}]|^[A-Za-z]{1,2}$|^\d+(?:[.,]\d+)?\s*[+\-*/×÷]\s*\d/;   // evita confundir "R$ 5 e R$ 6" com fórmula
  var PADRAO = /\\\(([\s\S]{1,500}?)\\\)|\\\[([\s\S]{1,500}?)\\\]|\$\$([^$]{1,500}?)\$\$|(^|[^\\\w$])\$(?!\s)((?:[^$\n]|\\\$){1,300}?)\$(?![\w$])/g;
  var PULAR = 'PRE,CODE,A,BUTTON,TEXTAREA,SCRIPT,STYLE,.katex,.fm-katex,.fm-formula,.fm-resol,[data-fm-ui],.fm-chart';

  function criarEmLinha(src, bloco) {
    var s = doc.createElement('span'); s.className = bloco ? 'fm-ktx fm-ktx-bloco' : 'fm-ktx';
    s.setAttribute('data-tex', src);
    s.textContent = src.replace(/\\(?:left|right)/g, '').replace(/\\([A-Za-z]+)/g, '$1').replace(/[{}]/g, '');   // alternativa textual até o KaTeX chegar
    melhorar(s, src, bloco);
    return s;
  }
  function emLinha(raiz) {
    if (!raiz || !raiz.querySelectorAll) return 0;
    var total = 0;
    // 1) fórmulas já reconhecidas pelo Markdown (<span class="fm-ktx-src">LaTeX</span>)
    Array.prototype.slice.call(raiz.querySelectorAll('.fm-ktx-src')).forEach(function (sp) {
      var src = sp.textContent; if (sp.closest('pre,code')) return;
      sp.replaceWith(criarEmLinha(src.trim(), sp.classList.contains('is-bloco'))); total++;
    });
    // 2) HTML de outros motores (sem Markdown): procura $…$ / \(…\) no texto
    var w = doc.createTreeWalker(raiz, 4, null), nos = [], n;
    while ((n = w.nextNode())) {
      if (!/[$\\]/.test(n.nodeValue)) continue;
      var p = n.parentNode;
      if (p && p.closest && p.closest(PULAR)) continue;
      nos.push(n);
    }
    nos.forEach(function (no) {
      var t = no.nodeValue, ultimo = 0, m, frag = null;
      PADRAO.lastIndex = 0;
      while ((m = PADRAO.exec(t))) {
        var src, bloco = false, ini = m.index, pre = '';
        if (m[1] != null) src = m[1]; else if (m[2] != null) { src = m[2]; bloco = true; } else if (m[3] != null) { src = m[3]; bloco = true; }
        else { pre = m[4] || ''; src = m[5]; if (/\s$/.test(src) || !MATEMATICO.test(src.trim())) { PADRAO.lastIndex = m.index + m[0].length - 1; continue; } }
        src = src.trim();
        if (!src) continue;
        if (!frag) frag = doc.createDocumentFragment();
        frag.appendChild(doc.createTextNode(t.slice(ultimo, ini) + pre));
        frag.appendChild(criarEmLinha(src, bloco));
        ultimo = m.index + m[0].length; total++;
      }
      if (frag) { frag.appendChild(doc.createTextNode(t.slice(ultimo))); no.parentNode.replaceChild(frag, no); }
    });
    return total;
  }

  root.FarmaKatex = { versao: '0.19.1', pronto: pronto, desenhar: desenhar, melhorar: melhorar, emLinha: emLinha, _padrao: PADRAO };
})(window);

/* ---------------------------------------------------------------------------------------------------------
 * Gráfico de funções (window.FarmaGraficoFn): "construa o gráfico de f(x) = x² - 4".
 * Os pontos vêm de FarmaCalculo.avaliar (parser próprio, sem eval) para a expressão e o intervalo pedidos.
 * Nada é inventado: se a função não está definida em todo o intervalo, o gráfico não é desenhado.
 * A resposta é Markdown com blocos ```grafico (tipo "funcao") e ```resolucao, desenhados por farmacia-ia.js.
 * ------------------------------------------------------------------------------------------------------- */
(function (root) {
  'use strict';
  if (root.FarmaGraficoFn) return;
  var PEDIDO = /(?:gr[aá]fico|plot\w*|desenh\w+|tra[cç]\w+|constru\w+|esbo[cç]\w+|represent\w+)[^=\n]{0,60}?(?:f\s*\(\s*x\s*\)|y)\s*=\s*([^\n]+)/i;
  var INTERVALO = /\s+(?:para\s+x\s+)?(?:de|entre|no intervalo(?: de)?|com x entre)\s+(-?\d+(?:[.,]\d+)?)\s*(?:a|e|at[eé]|e|,|;)\s*(-?\d+(?:[.,]\d+)?)\s*[?.!]*\s*$/i;

  function num(s) { return parseFloat(String(s).replace(',', '.')); }
  function fmt(v) { var r = Math.round(v * 1e6) / 1e6; return (Object.is(r, -0) ? 0 : r); }
  function texNum(v) { return String(fmt(v)).replace('-', '-').replace('.', '{,}'); }
  function plano(v) { return String(fmt(v)).replace('.', ','); }

  /** Texto do pedido -> { expr, de, ate } ou null. */
  function ler(q) {
    var m = PEDIDO.exec(String(q || '')); if (!m) return null;
    var expr = m[1].trim(), de = -5, ate = 5, i = INTERVALO.exec(expr);
    if (i) { de = num(i[1]); ate = num(i[2]); expr = expr.slice(0, i.index).trim(); }
    expr = expr.replace(/[?!.;]+$/, '').replace(/²/g, '^2').replace(/³/g, '^3').replace(/[·×]/g, '*').replace(/[−–]/g, '-').trim();
    if (!expr || expr.length > 120) return null;
    return { expr: expr, de: de, ate: ate };
  }
  function avaliador(expr) {
    var C = root.FarmaCalculo; if (!C || !C.avaliar) return null;
    return function (x) { var v = C.avaliar(expr, { x: x }); return typeof v === 'number' ? v : (v && typeof v.valueOf() === 'number' ? v.valueOf() : NaN); };
  }
  function raizes(f, de, ate) {
    var n = 400, out = [], xa = de, ya = f(xa);
    for (var i = 1; i <= n; i++) {
      var xb = de + (ate - de) * i / n, yb = f(xb);
      if (ya === 0) out.push(xa);
      else if (ya * yb < 0) { var a = xa, b = xb, fa = ya; for (var k = 0; k < 60; k++) { var mid = (a + b) / 2, fm = f(mid); if (fa * fm <= 0) b = mid; else { a = mid; fa = fm; } } out.push((a + b) / 2); }
      xa = xb; ya = yb;
    }
    if (ya === 0) out.push(ate);
    return out.filter(function (r, j) { return !j || Math.abs(r - out[j - 1]) > 1e-9; });
  }
  /** a, b, c se f for exatamente quadrática (confere em 3 pontos extras), senão null. */
  function quadratica(f) {
    try {
      var f0 = f(0), f1 = f(1), fm = f(-1), a = (f1 + fm) / 2 - f0, b = (f1 - fm) / 2, c = f0;
      if (!isFinite(a + b + c) || Math.abs(a) < 1e-12) return null;
      var ok = [2, -3, 0.5, 7].every(function (x) { var esperado = a * x * x + b * x + c; return Math.abs(f(x) - esperado) <= 1e-9 * Math.max(1, Math.abs(esperado)); });
      return ok ? { a: a, b: b, c: c } : null;
    } catch (_) { return null; }
  }
  function termoTex(a, b, c) {
    var s = '';
    function t(coef, v, primeiro) { if (!coef) return ''; var sinal = coef < 0 ? '-' : (primeiro ? '' : '+'), abs = Math.abs(coef), cf = (abs === 1 && v) ? '' : texNum(abs); return sinal + cf + v; }
    s += t(a, 'x^{2}', true); s += t(b, 'x', !s); s += t(c, '', !s);
    return s || '0';
  }

  /** Monta a resposta; devolve { md } ou { erro }. */
  function montar(p) {
    var f = avaliador(p.expr); if (!f) return { erro: 'O motor de cálculo não está disponível.' };
    if (!isFinite(p.de) || !isFinite(p.ate) || p.de >= p.ate || p.ate - p.de > 1e6) return { erro: 'O intervalo precisa ter início menor que o fim (e até 1.000.000 de largura).' };
    var N = 60, xs = [], ys = [];
    try {
      for (var i = 0; i <= N; i++) { var x = p.de + (p.ate - p.de) * i / N, y = f(x); if (typeof y !== 'number' || !isFinite(y)) return { erro: 'A função não está definida em todo o intervalo ' + plano(p.de) + ' a ' + plano(p.ate) + ' (em x = ' + plano(x) + ' o resultado não é um número real). Para não inventar pontos, o gráfico não foi desenhado; tente um intervalo onde ela exista.' }; xs.push(x); ys.push(y); }
    } catch (e) {
      var definida = false; for (var j = 0; j <= 20 && !definida; j++) { try { var yy = f(p.de + (p.ate - p.de) * j / 20); if (typeof yy === 'number' && isFinite(yy)) definida = true; } catch (_) { /* ponto fora do domínio */ } }
      return { erro: definida ? 'A função não está definida em todo o intervalo ' + plano(p.de) + ' a ' + plano(p.ate) + '. Para não inventar pontos, o gráfico não foi desenhado; tente um intervalo onde ela exista.' : 'Não consegui interpretar a expressão "' + p.expr + '". Escreva, por exemplo: f(x) = x^2 - 4.' };
    }
    var dados = { tipo: 'linhas', titulo: 'f(x) = ' + p.expr, eixoX: 'x', eixoY: 'f(x)', rotulos: xs.map(function (v) { return plano(v); }), series: [{ nome: 'f(x)', valores: ys.map(fmt) }] };
    var md = 'Gráfico de **f(x) = ' + p.expr.replace(/\*/g, '\\*') + '** para x de ' + plano(p.de) + ' a ' + plano(p.ate) + '. Os 61 pontos foram calculados a partir da própria expressão.\n\n```grafico\n' + JSON.stringify(dados) + '\n```\n';
    var rs = raizes(f, p.de, p.ate), q = quadratica(f), linhas = [];
    if (q) {
      var a = q.a, b = q.b, c = q.c, delta = b * b - 4 * a * c, xv = -b / (2 * a), yv = f(xv);
      var passos = [];
      passos.push('\\Delta = b^{2} - 4ac = ' + texNum(b) + '^{2} - 4\\cdot(' + texNum(a) + ')\\cdot(' + texNum(c) + ') = ' + texNum(delta));
      var resTxt;
      if (delta > 0) {
        var r1 = (-b - Math.sqrt(delta)) / (2 * a), r2 = (-b + Math.sqrt(delta)) / (2 * a);
        passos.push('x = \\dfrac{-b \\pm \\sqrt{\\Delta}}{2a} = \\dfrac{' + texNum(-b) + ' \\pm \\sqrt{' + texNum(delta) + '}}{' + texNum(2 * a) + '}');
        passos.push('x_{1} = ' + texNum(Math.min(r1, r2)) + ', \\quad x_{2} = ' + texNum(Math.max(r1, r2)));
        resTxt = { tex: 'x_{1} = ' + texNum(Math.min(r1, r2)) + ',\\; x_{2} = ' + texNum(Math.max(r1, r2)), texto: 'x = ' + plano(Math.min(r1, r2)) + ' ou x = ' + plano(Math.max(r1, r2)) };
        var conf = [r1, r2].every(function (r) { return Math.abs(f(r)) < 1e-9 * Math.max(1, Math.abs(b), Math.abs(c)); });
        passos.push('\\text{Verificação: } f(' + texNum(Math.min(r1, r2)) + ') = ' + texNum(f(Math.min(r1, r2))) + ',\\; f(' + texNum(Math.max(r1, r2)) + ') = ' + texNum(f(Math.max(r1, r2))) + (conf ? '' : ' \\;(\\text{aproximado})'));
      } else if (delta === 0) {
        passos.push('x = \\dfrac{-b}{2a} = ' + texNum(xv));
        resTxt = { tex: 'x = ' + texNum(xv), texto: 'x = ' + plano(xv) + ' (raiz dupla)' };
      } else {
        resTxt = { tex: '\\Delta < 0', texto: 'Δ < 0: não há raízes reais; a parábola não cruza o eixo x.' };
      }
      var interp = (a > 0 ? 'Como a > 0, a parábola abre para cima e o vértice é o ponto de mínimo.' : 'Como a < 0, a parábola abre para baixo e o vértice é o ponto de máximo.') + ' Vértice: (' + plano(xv) + '; ' + plano(yv) + '). Cruza o eixo y em ' + plano(c) + '.';
      var res = { titulo: 'Raízes e vértice da parábola',
        dados: [{ rotulo: 'a', valor: plano(a) }, { rotulo: 'b', valor: plano(b) }, { rotulo: 'c', valor: plano(c) }],
        formula: 'f(x) = ax^{2} + bx + c', substituicao: 'f(x) = ' + termoTex(a, b, c), passos: passos, resultado: resTxt, interpretacao: interp };
      md += '\n```resolucao\n' + JSON.stringify(res) + '\n```\n';
    } else {
      if (rs.length) linhas.push('**Raízes no intervalo** (f(x) = 0, por busca numérica): ' + rs.map(function (r) { return 'x ≈ ' + plano(r); }).join('; ') + '.');
      else linhas.push('Nenhuma raiz encontrada neste intervalo (a curva não cruza o eixo x entre ' + plano(p.de) + ' e ' + plano(p.ate) + ').');
      if (p.de <= 0 && p.ate >= 0) linhas.push('**Cruza o eixo y em** f(0) = ' + plano(f(0)) + '.');
      var iMax = ys.indexOf(Math.max.apply(null, ys)), iMin = ys.indexOf(Math.min.apply(null, ys));
      linhas.push('Maior valor calculado no intervalo: ' + plano(ys[iMax]) + ' (x ≈ ' + plano(xs[iMax]) + '); menor: ' + plano(ys[iMin]) + ' (x ≈ ' + plano(xs[iMin]) + '). São valores amostrados nos 61 pontos, não extremos exatos.');
      md += '\n' + linhas.join('\n\n') + '\n';
    }
    return { md: md };
  }

  function tentar(q) {
    var p = ler(q); if (!p) return null;
    var r = montar(p), V = root.FarmaVisual;
    if (!V || !V.md) return null;
    var chips = [{ label: 'De -10 a 10', q: 'Construa o gráfico de f(x) = ' + p.expr + ' de -10 a 10' }];
    if (r.erro) return { html: V.md('Não consegui montar esse gráfico. ' + r.erro), chips: [] };
    return { id: 'grafico-funcao', html: V.md(r.md), chips: chips };
  }
  root.FarmaGraficoFn = { versao: '1.0.0', tentar: tentar, ler: ler, montar: montar, _quadratica: quadratica, _raizes: raizes };
})(window);
