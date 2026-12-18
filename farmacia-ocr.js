/* FarmacIA · leitura de imagens (OCR no próprio aparelho: sem rede para ler, sem custo, a foto nunca sai do celular).
 *
 *   FarmaOCR.disponivel()                       -> o navegador tem Worker + WebAssembly + canvas?
 *   FarmaOCR.ler(arquivos, { aoProgresso })     -> Promise<[{ nome, ok, texto, confianca, motivo }]>
 *        motivo (quando ok === false): 'rede' (não baixou o motor), 'formato' (não abriu a imagem), 'sem-texto', 'ilegivel', 'baixa', 'tempo', 'erro'
 *        'baixa' traz o texto lido mesmo assim: quem chama decide se mostra para conferência em vez de responder.
 *   FarmaOCR.parar()                            -> cancela e libera a memória
 *
 * O que ele FAZ: lê o TEXTO que aparece na imagem (enunciados, slides, caderno impresso, rótulos, fórmulas em texto).
 * O que ele NÃO faz: entender desenhos, esquemas, estruturas químicas ou fotos em geral; letra de mão é lida mal.
 *
 * Motor: Tesseract.js 5.1.1 (Apache 2.0, ver LICENSE-TESSERACT.txt) com modelo "fast" de português, todos na raiz do site.
 * Nada é baixado no carregamento da página: o motor (~6 MB) só vem na primeira imagem e o Service Worker o guarda para o offline.
 * O worker é encerrado depois de 90 s sem uso para devolver a memória (o que importa em celular Android modesto).
 */
(function (root) {
  'use strict';

  var ARQ = { lib: 'tesseract-ocr.min.js', worker: 'tesseract-ocr-worker.min.js', coreSimd: 'tesseract-core-simd-lstm.wasm.js', core: 'tesseract-core-lstm.wasm.js', analise: 'farmacia-ocr-analise.js', validar: 'farmacia-ocr-validar.js' };
  var MAX_IMAGENS = 3, TEMPO_MAX = 100000, OCIOSO = 90000, LADO_MAX = 2200, LADO_MIN = 1500, CONF_MIN = 70, CONF_ILEGIVEL = 25, LETRAS_MIN = 6;

  // Pasta de onde este script foi carregado (a raiz do site, também quando publicado em subpasta no GitHub Pages).
  var BASE = (function () {
    try { var s = document.currentScript && document.currentScript.src; if (s) return s.replace(/[^\/?#]*([?#].*)?$/, ''); } catch (_) { /* usa a página */ }
    try { return new URL('./', location.href).href; } catch (_) { return './'; }
  })();

  /* ---------- 1. texto: limpeza e avaliação (parte pura, testável em Node) ---------- */
  function contar(re, s) { var m = String(s).match(re); return m ? m.length : 0; }
  // Palavra curta e incerta (1 a 2 letras, confiança baixa) quase sempre é ruído de borda/sombra ("ER", "EE"); as palavras curtas reais do português ficam.
  var CURTAS = /^(a|e|o|é|à|ao|as|os|de|do|da|em|no|na|um|se|ou|eu|me|te|já|há|ex|vs|mg|ml|kg|mm|cm|g|l|h|ph|ii|iv|vi|ix|xi|oh|nh|co|na|k|c|n|p|s|t|x|y|z)$/i;
  // tabela: colunas separadas por " | " quando o vão entre duas palavras é bem maior que a altura da letra (a estrutura não vira uma sopa de palavras)
  function juntarComColunas(ws) {
    var alturas = ws.map(function (w) { return w.bbox ? w.bbox.y1 - w.bbox.y0 : 0; }).filter(Boolean).sort(function (a, b) { return a - b; });
    var alt = alturas.length ? alturas[Math.floor(alturas.length / 2)] : 0, out = '';
    ws.forEach(function (w, i) {
      var t = String(w.text).trim();
      if (i === 0) { out = t; return; }
      var gap = (w.bbox && ws[i - 1].bbox) ? w.bbox.x0 - ws[i - 1].bbox.x1 : 0;
      out += (alt && gap > alt * 1.3 ? ' | ' : ' ') + t;
    });
    return out;
  }
  function textoDaLinha(l, tabela) {
    if (l.words && l.words.length) {
      var ws = l.words.filter(function (w) {
        var t = String(w.text || '').trim(); if (!t) return false;
        if (t.length <= 2 && typeof w.confidence === 'number' && w.confidence < 45 && !/\d/.test(t) && !CURTAS.test(t)) return false;
        return true;
      });
      if (tabela) return juntarComColunas(ws).replace(/[ \t]+/g, ' ').trim();
      return ws.map(function (w) { return String(w.text).trim(); }).join(' ').replace(/\s+/g, ' ').trim();
    }
    return String(l.text || '').replace(/\s+/g, ' ').trim();
  }
  function limparTexto(dados, tabela) {
    dados = dados || {};
    var linhas = (dados.lines && dados.lines.length) ? dados.lines : String(dados.text || '').split('\n').map(function (t) { return { text: t, confidence: dados.confidence }; });
    var out = [];
    linhas.forEach(function (l) {
      var t = textoDaLinha(l, tabela); if (!t) return;
      var letras = contar(/[A-Za-zÀ-ÿ0-9]/g, t);
      if (letras < 2) return;                                         // só símbolos: sujeira de borda ou de desenho
      if (typeof l.confidence === 'number' && l.confidence < 30 && letras < 10) return;   // fragmento curto e incerto
      out.push(t);
    });
    // marcadores de lista (•) costumam ser lidos como "e", "*", "©": "e" só sai quando 2+ linhas começam assim ("e Absorção", "e Excreção")
    var comE = out.filter(function (t) { return /^e [A-ZÀ-Ý]/.test(t); }).length;
    out = out.map(function (t) { t = t.replace(/^[*•·©®»°]+\s+(?=\S)/, ''); return comE >= 2 ? t.replace(/^e (?=[A-ZÀ-Ý])/, '') : t; });
    var s = out.join('\n')
      .replace(/ﬁ/g, 'fi').replace(/ﬂ/g, 'fl').replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
      .replace(/([A-Za-zÀ-ÿ])-\n([a-zà-ÿ])/g, '$1$2')                // palavra quebrada no fim da linha: "farmaco-\ncinética"
      .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    return s;
  }
  // 'ok' | 'baixa' (há texto, mas incerto: mostrar para conferir) | 'ilegivel' (só ruído) | 'sem-texto'
  function avaliar(texto, confianca) {
    var letras = contar(/[A-Za-zÀ-ÿ0-9]/g, texto);
    if (letras < LETRAS_MIN) return 'sem-texto';
    var palavras = String(texto).split(/\s+/).filter(Boolean), boas = palavras.filter(function (w) { return /[A-Za-zÀ-ÿ]{2,}/.test(w) || /\d/.test(w); }).length;
    if (palavras.length >= 4 && boas / palavras.length < 0.5) return 'ilegivel';   // maioria de símbolos soltos: ruído, não vale nem mostrar
    if (typeof confianca === 'number' && confianca < CONF_ILEGIVEL) return 'ilegivel';   // confiança irrisória: é ruído lido como letras; nem vale mostrar
    return (typeof confianca === 'number' && confianca < CONF_MIN) ? 'baixa' : 'ok';
  }

  /* ---------- 2. imagem: preparar para o OCR ---------- */
  function abrirImagem(arquivo) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(arquivo), im = new Image();
      im.onload = function () { resolve({ fonte: im, w: im.naturalWidth, h: im.naturalHeight, fim: function () { URL.revokeObjectURL(url); } }); };
      im.onerror = function () { URL.revokeObjectURL(url); reject(new Error('formato')); };
      im.src = url;   // o navegador já aplica a orientação EXIF (foto tirada de lado/de cabeça para baixo)
    });
  }
  function percentil(hist, total, p) { var acc = 0, alvo = total * p; for (var i = 0; i < 256; i++) { acc += hist[i]; if (acc >= alvo) return i; } return 255; }
  // cinza + fundo escuro invertido + correção de sombra (divide pelo fundo local) + esticamento de contraste
  function melhorar(ctx, w, h, suave) {
    var img = ctx.getImageData(0, 0, w, h), d = img.data, n = w * h, g = new Uint8ClampedArray(n), i, soma = 0;
    for (i = 0; i < n; i++) { var v = (d[i * 4] * 299 + d[i * 4 + 1] * 587 + d[i * 4 + 2] * 114) / 1000; g[i] = v; soma += v; }
    if (suave) {   // foto granulada (pouca luz): borrão [1 2 1] separável tira o grão sem apagar o traço do texto; só quando o ruído medido é alto
      var tmp = new Uint8ClampedArray(n), xx, yy;
      for (yy = 0; yy < h; yy++) for (xx = 0; xx < w; xx++) { var a0 = g[yy * w + (xx > 0 ? xx - 1 : xx)], a1 = g[yy * w + xx], a2 = g[yy * w + (xx < w - 1 ? xx + 1 : xx)]; tmp[yy * w + xx] = (a0 + 2 * a1 + a2) >> 2; }
      for (yy = 0; yy < h; yy++) for (xx = 0; xx < w; xx++) { var b0 = tmp[(yy > 0 ? yy - 1 : yy) * w + xx], b1 = tmp[yy * w + xx], b2 = tmp[(yy < h - 1 ? yy + 1 : yy) * w + xx]; g[yy * w + xx] = (b0 + 2 * b1 + b2) >> 2; }
    }
    if (soma / n < 105) for (i = 0; i < n; i++) g[i] = 255 - g[i];                      // slide/tela escura: texto claro sobre fundo escuro
    var B = Math.max(24, Math.round(Math.min(w, h) / 20)), gx = Math.ceil(w / B), gy = Math.ceil(h / B), bg = new Float32Array(gx * gy), bx, by, x, y;
    for (by = 0; by < gy; by++) for (bx = 0; bx < gx; bx++) {                          // fundo de cada bloco = percentil 85 (o papel, não a tinta)
      var hist = new Uint32Array(256), cont = 0, x1 = Math.min(w, (bx + 1) * B), y1 = Math.min(h, (by + 1) * B);
      for (y = by * B; y < y1; y++) for (x = bx * B; x < x1; x++) { hist[g[y * w + x]]++; cont++; }
      bg[by * gx + bx] = Math.max(percentil(hist, cont, 0.85), 40);
    }
    var sm = new Float32Array(bg.length);                                                // suaviza a grade 3x3
    for (by = 0; by < gy; by++) for (bx = 0; bx < gx; bx++) {
      var s = 0, c = 0; for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { var yy = by + dy, xx = bx + dx; if (yy >= 0 && yy < gy && xx >= 0 && xx < gx) { s += bg[yy * gx + xx]; c++; } }
      sm[by * gx + bx] = s / c;
    }
    var hist2 = new Uint32Array(256), out = new Uint8ClampedArray(n);
    for (y = 0; y < h; y++) {
      var fy = Math.min(gy - 1, Math.max(0, y / B - 0.5)), y0 = Math.floor(fy), y1b = Math.min(gy - 1, y0 + 1), ty = fy - y0;
      for (x = 0; x < w; x++) {
        var fx = Math.min(gx - 1, Math.max(0, x / B - 0.5)), x0 = Math.floor(fx), x1b = Math.min(gx - 1, x0 + 1), tx = fx - x0;
        var f = (sm[y0 * gx + x0] * (1 - tx) + sm[y0 * gx + x1b] * tx) * (1 - ty) + (sm[y1b * gx + x0] * (1 - tx) + sm[y1b * gx + x1b] * tx) * ty;
        var o = g[y * w + x] / f * 240; if (o > 255) o = 255; out[y * w + x] = o; hist2[o | 0]++;
      }
    }
    var lo = percentil(hist2, n, 0.01), hi = Math.max(percentil(hist2, n, 0.995), lo + 40), k = 255 / (hi - lo);
    for (i = 0; i < n; i++) { var q = (out[i] - lo) * k; q = q < 0 ? 0 : q > 255 ? 255 : q; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = q; d[i * 4 + 3] = 255; }
    ctx.putImageData(img, 0, 0);
  }
  // quanto a iluminação varia pela página (sombra forte = o OCR perde metade do texto mesmo com alta confiança no que leu)
  function medirDesigualdade(cv) {
    var W = 160, esc = Math.min(1, W / Math.max(cv.width, cv.height)), w = Math.max(8, Math.round(cv.width * esc)), h = Math.max(8, Math.round(cv.height * esc));
    var p = document.createElement('canvas'); p.width = w; p.height = h;
    var c = p.getContext('2d', { willReadFrequently: true }); c.drawImage(cv, 0, 0, w, h);
    var d = c.getImageData(0, 0, w, h).data, n = w * h, g = new Uint8ClampedArray(n), i, soma = 0;
    for (i = 0; i < n; i++) { var v = (d[i * 4] * 299 + d[i * 4 + 1] * 587 + d[i * 4 + 2] * 114) / 1000; g[i] = v; soma += v; }
    if (soma / n < 105) for (i = 0; i < n; i++) g[i] = 255 - g[i];
    var B = 12, fundos = [], bx, by, x, y;
    for (by = 0; by + B <= h; by += B) for (bx = 0; bx + B <= w; bx += B) {
      var hist = new Uint32Array(256);
      for (y = by; y < by + B; y++) for (x = bx; x < bx + B; x++) hist[g[y * w + x]]++;
      fundos.push(percentil(hist, B * B, 0.85));
    }
    if (fundos.length < 4) return 1;
    fundos.sort(function (a, b) { return a - b; });
    var lo = Math.max(fundos[Math.floor(fundos.length * 0.05)], 40), hi = fundos[Math.floor(fundos.length * 0.95)];
    return hi / lo;
  }
  // Quadro reduzido (uns 520 px) para a análise: barato, e suficiente para medir inclinação, ruído e grade.
  function quadroPequeno(cv) {
    var esc = Math.min(1, 520 / Math.max(cv.width, cv.height)), w = Math.max(8, Math.round(cv.width * esc)), h = Math.max(8, Math.round(cv.height * esc));
    var p = document.createElement('canvas'); p.width = w; p.height = h;
    var c = p.getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'medium'; c.drawImage(cv, 0, 0, w, h);
    return { rgba: c.getImageData(0, 0, w, h).data, w: w, h: h, esc: esc };
  }
  function corDosCantos(cv) {
    var c = cv.getContext('2d', { willReadFrequently: true }), r = 0, g = 0, b = 0, n = 0, k = Math.min(6, cv.width >> 2, cv.height >> 2) || 1;
    [[0, 0], [cv.width - k, 0], [0, cv.height - k], [cv.width - k, cv.height - k]].forEach(function (q) { var d = c.getImageData(q[0], q[1], k, k).data; for (var i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } });
    return 'rgb(' + Math.round(r / n) + ',' + Math.round(g / n) + ',' + Math.round(b / n) + ')';
  }
  // Gira o quadro (graus > 0 = sentido horário), aumentando a tela para não cortar os cantos; o vazio sai com a cor dos cantos da foto.
  function girarQuadro(cv, graus) {
    var rad = graus * Math.PI / 180, c = Math.abs(Math.cos(rad)), s = Math.abs(Math.sin(rad)), nw = Math.round(cv.width * c + cv.height * s), nh = Math.round(cv.width * s + cv.height * c);
    var lim = LADO_MAX * 1.5; if (Math.max(nw, nh) > lim) { var f = lim / Math.max(nw, nh); nw = Math.round(nw * f); nh = Math.round(nh * f); }
    var o = document.createElement('canvas'); o.width = nw; o.height = nh;
    var x = o.getContext('2d', { willReadFrequently: true }); x.fillStyle = corDosCantos(cv); x.fillRect(0, 0, nw, nh);
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.translate(nw / 2, nh / 2); x.rotate(rad);
    var k = nw / (cv.width * c + cv.height * s) || 1; x.scale(k, k); x.drawImage(cv, -cv.width / 2, -cv.height / 2);
    return o;
  }
  // Apaga as linhas da grade de uma tabela (com a cor do papel); o texto fica nas células, entre as linhas.
  function apagarGrade(cv, g, esc, papel) {
    var x = cv.getContext('2d'); x.fillStyle = 'rgb(' + papel + ',' + papel + ',' + papel + ')';
    g.horizontais.forEach(function (l) { var t = Math.max(3, Math.round(l.esp / esc) + 4); x.fillRect(0, Math.round(l.pos / esc - t / 2), cv.width, t); });
    g.verticais.forEach(function (l) { var t = Math.max(3, Math.round(l.esp / esc) + 4); x.fillRect(Math.round(l.pos / esc - t / 2), 0, t, cv.height); });
  }
  // opcoes: { melhorar, analise (objeto de FarmaOCRAnalise, ou null), info (análise já feita), giro (0|90|270) }. Booleano = semMelhoria (compatível).
  function prepararImagem(arquivo, opcoes) {
    if (typeof opcoes !== 'object' || opcoes === null) opcoes = { melhorar: !opcoes };
    return abrirImagem(arquivo).then(function (a) {
      var maior = Math.max(a.w, a.h), esc = maior > LADO_MAX ? LADO_MAX / maior : (maior < LADO_MIN ? Math.min(3, LADO_MIN / maior) : 1);
      var w = Math.max(1, Math.round(a.w * esc)), h = Math.max(1, Math.round(a.h * esc)), cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      var ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(a.fonte, 0, 0, w, h); a.fim();
      var A = opcoes.analise, info = opcoes.info || null, correcoes = [];
      if (A && !info) {
        var q = quadroPequeno(cv); info = A.analisar(q.rgba, q.w, q.h); info.esc = q.esc;
        // o grão some na versão reduzida: o ruído é medido no tamanho real de leitura, num recorte central
        var rw = Math.min(cv.width, 800), rh = Math.min(cv.height, 800), rc = ctx.getImageData((cv.width - rw) >> 1, (cv.height - rh) >> 1, rw, rh);
        info.ruido = A.ruido(A.cinzaDe(rc.data, rw, rh), rw, rh); info.ruidoAlto = info.ruido >= A.RUIDO_ALTO;
      }
      var original = info;   // medidas da foto como veio (reaproveitadas na 2ª passada: não repete a análise)
      if (info && A) {
        var giro = opcoes.giro != null ? opcoes.giro : (info.sentido && info.sentido.deitada ? 90 : 0);
        if (info.sentido && info.sentido.deitada && giro) { cv = girarQuadro(cv, giro); correcoes.push('giro ' + giro + '°'); ctx = cv.getContext('2d', { willReadFrequently: true }); var q2 = quadroPequeno(cv); var depois = A.analisar(q2.rgba, q2.w, q2.h); depois.esc = q2.esc; depois.giroAplicado = giro; info = Object.assign({}, depois, { deitada: true }); }
        if (info.corrigirInclinacao) { cv = girarQuadro(cv, -info.inclinacao.graus); correcoes.push('inclinação ' + info.inclinacao.graus + '°'); ctx = cv.getContext('2d', { willReadFrequently: true }); var q3 = quadroPequeno(cv); var dep3 = A.analisar(q3.rgba, q3.w, q3.h); dep3.esc = q3.esc; dep3.inclinacaoCorrigida = info.inclinacao.graus; dep3.deitada = info.deitada; info = dep3; }
        if (info.grade && info.grade.tabela) { apagarGrade(cv, info.grade, info.esc, info.papel); correcoes.push('grade de tabela'); }
      }
      var desigual = opcoes.melhorar ? 1 : medirDesigualdade(cv);
      var suave = !!(info && info.ruidoAlto);
      if (opcoes.melhorar || suave) { melhorar(cv.getContext('2d', { willReadFrequently: true }), cv.width, cv.height, suave); if (suave) correcoes.push('ruído'); }
      return new Promise(function (resolve, reject) { cv.toBlob(function (b) { b ? resolve({ blob: b, desigual: desigual, info: info, original: original, correcoes: correcoes, tabela: !!(info && info.grade && info.grade.tabela) }) : reject(new Error('formato')); }, 'image/png'); });
    });
  }

  /* ---------- 3. motor: carregar sob demanda, um worker, fila e ociosidade ---------- */
  var fatiaAtual = [0, 1], libP = null, workerP = null, ociosoT = null, fila = Promise.resolve(), cancelado = 0, aoProg = null;
  function suportaSimd() { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch (_) { return false; } }
  function disponivel() {
    try { return typeof Worker !== 'undefined' && typeof WebAssembly === 'object' && !!document.createElement('canvas').getContext && typeof Blob !== 'undefined' && typeof URL !== 'undefined'; } catch (_) { return false; }
  }
  function carregarLib() {
    if (root.Tesseract && root.Tesseract.createWorker) return Promise.resolve(root.Tesseract);
    if (libP) return libP;
    libP = new Promise(function (resolve, reject) {
      var s = document.createElement('script'); s.src = BASE + ARQ.lib; s.async = true;
      s.onload = function () { root.Tesseract && root.Tesseract.createWorker ? resolve(root.Tesseract) : reject(new Error('rede')); };
      s.onerror = function () { libP = null; if (s.parentNode) s.parentNode.removeChild(s); reject(new Error('rede')); };
      document.head.appendChild(s);
    });
    return libP;
  }
  // Módulos auxiliares pequenos (análise da imagem): carregados na primeira leitura. Se não carregarem, o OCR segue sem eles.
  var modP = {};
  function carregarModulo(arq, nomeGlobal) {
    if (root[nomeGlobal]) return Promise.resolve(root[nomeGlobal]);
    if (modP[arq]) return modP[arq];
    modP[arq] = new Promise(function (resolve) {
      var s = document.createElement('script'); s.src = BASE + arq; s.async = true;
      s.onload = function () { resolve(root[nomeGlobal] || null); };
      s.onerror = function () { delete modP[arq]; if (s.parentNode) s.parentNode.removeChild(s); resolve(null); };
      document.head.appendChild(s);
    });
    return modP[arq];
  }
  function logger(m) {
    if (!aoProg || !m) return;
    var st = String(m.status || ''), f = typeof m.progress === 'number' ? m.progress : 0;
    if (/recognizing/.test(st)) aoProg({ etapa: 'lendo', fracao: fatiaAtual[0] + f * (fatiaAtual[1] - fatiaAtual[0]) }); else aoProg({ etapa: 'preparando', fracao: f });
  }
  var encerrados = 0;   // quantas vezes o Worker (e sua memória de WASM) foi liberado; só diagnóstico
  function obterWorker() {
    if (workerP) return workerP;
    workerP = carregarLib().then(function (T) {
      return T.createWorker('por', 1, {
        workerPath: BASE + ARQ.worker, corePath: BASE + (suportaSimd() ? ARQ.coreSimd : ARQ.core), langPath: BASE.replace(/\/$/, ''),
        gzip: false, cacheMethod: 'none', workerBlobURL: false, logger: logger
      });
    }).then(function (w) {
      return w.setParameters({ preserve_interword_spaces: '1', user_defined_dpi: '300' }).then(function () { return w; });
    }).catch(function (e) { workerP = null; throw e; });
    return workerP;
  }
  function encerrar() {
    var p = workerP; workerP = null; clearTimeout(ociosoT); ociosoT = null;
    if (p) { encerrados++; p.then(function (w) { return w.terminate(); }).catch(function () {}); }
  }
  function agendarOcioso() { clearTimeout(ociosoT); ociosoT = setTimeout(encerrar, OCIOSO); }
  function comTempo(promessa, ms) {
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () { reject(new Error('tempo')); }, ms);
      promessa.then(function (v) { clearTimeout(t); resolve(v); }, function (e) { clearTimeout(t); reject(e); });
    });
  }
  function classificar(e) {
    var m = String((e && e.message) || e || '');
    if (/^(rede|formato|tempo)$/.test(m)) return m;
    return /network|fetch|load|importScripts|NetworkError/i.test(m) ? 'rede' : 'erro';
  }

  function resumir(r, tabela) {
    var d = r.data || {}, t = limparTexto(d, tabela), inc = (d.words || []).filter(function (w) { return typeof w.confidence === 'number' && w.confidence < 65 && w.text && String(w.text).trim().length <= 24; }).map(function (w) { return String(w.text).trim(); }); return { texto: t, conf: typeof d.confidence === 'number' ? d.confidence : 0, letras: contar(/[A-Za-zÀ-ÿ0-9]/g, t), incertas: inc };
  }
  // A confiança sozinha não basta (sombra forte: metade do texto lida com 89%). Mais texto reconhecido vence; em empate, maior confiança.
  function melhorDe(a, b) {
    if (b.letras > a.letras * 1.15) return b.conf >= 40 ? b : a;
    if (a.letras > b.letras * 1.15) return a.conf >= 40 ? a : b;
    return b.conf > a.conf ? b : a;
  }
  var LENTO = 20000, CONF_BOA = 92, DESIGUAL_MAX = 1.5;   // leitura direta já excelente: não vale gastar a segunda passada (cada uma custa segundos num celular modesto)
  function lerUma(arquivo, indice, total, semMelhoria) {
    var nome = arquivo.name || 'imagem';
    var emit = function (o) { if (aoProg) { o.indice = indice; o.total = total; aoProg(o); } };
    emit({ etapa: 'preparando', fracao: 0 });
    var t0 = Date.now();
    var A = null, V = null, original = null, correcoes = [];
    var passada = function (w, melhorada, ini, fim, giro) {
      var desigual = 1, tabela = false;
      return prepararImagem(arquivo, { melhorar: melhorada, analise: A, info: original, giro: giro }).then(function (p) {
        desigual = p.desigual; tabela = p.tabela; if (!original && p.original) original = p.original;
        p.correcoes.forEach(function (c) { if (correcoes.indexOf(c) < 0) correcoes.push(c); });
        fatiaAtual = [ini, fim]; return w.recognize(p.blob);
      }).then(function (r) { var x = resumir(r, tabela); x.desigual = desigual; x.tabela = tabela; return x; });
    };
    var fraca = function (x) { return contar(/[A-Za-zÀ-ÿ0-9]/g, x.texto) < LETRAS_MIN * 3 || x.conf < 50; };
    return comTempo(Promise.all([obterWorker(), carregarModulo(ARQ.analise, 'FarmaOCRAnalise'), carregarModulo(ARQ.validar, 'FarmaOCRValidar')]).then(function (rs) {
      var w = rs[0]; A = rs[1]; V = rs[2];
      emit({ etapa: 'lendo', fracao: 0 });
      return passada(w, false, 0, 0.5).then(function (a) {
        a.passadas = 1;
        // foto de lado: a primeira tentativa gira 90°; se não deu leitura, tenta o outro sentido (270°)
        if (original && original.sentido && original.sentido.deitada && fraca(a)) {
          return passada(w, false, 0.5, 0.75, 270).then(function (a2) { var m = melhorDe(a, a2); m.passadas = 2; m.desigual = a.desigual; return m; });
        }
        // ruído já foi tratado (suavização) na 1ª passada: repetir não traria nada
        if (semMelhoria === true || correcoes.indexOf('ruído') >= 0 || (a.conf >= CONF_BOA && a.desigual < DESIGUAL_MAX) || Date.now() - t0 > LENTO) return a;   // aparelho lento: uma passada só
        return passada(w, true, 0.5, 1).then(function (b) { var m = melhorDe(a, b); m.passadas = 2; m.desigual = a.desigual; m.tabela = a.tabela || b.tabela; return m; });
      });
    }), TEMPO_MAX).then(function (m) {
      var texto = m.texto, conf = m.conf, av = avaliar(texto, conf), val = (V && av !== 'sem-texto' && av !== 'ilegivel') ? V.validar(texto, m.incertas) : { alertas: [], precisaConfirmar: false };
      return { nome: nome, ok: av === 'ok', texto: texto, confianca: Math.round(conf), motivo: av === 'ok' ? null : av, passadas: m.passadas || 1, desigual: Math.round((m.desigual || 1) * 100) / 100, alertas: val.alertas, precisaConfirmar: val.precisaConfirmar, correcoes: correcoes.slice(), tabela: !!m.tabela, ruido: original ? original.ruido : null, inclinacao: original && original.inclinacao ? original.inclinacao.graus : null };
    }).catch(function (e) {
      var mot = classificar(e);
      if (mot === 'tempo' || mot === 'erro') encerrar();   // worker possivelmente travado: recomeça limpo na próxima
      return { nome: nome, ok: false, texto: '', confianca: 0, motivo: mot };
    });
  }
  function ler(arquivos, opcoes) {
    var lista = Array.prototype.slice.call(arquivos || []).slice(0, MAX_IMAGENS), minha = cancelado;
    var ret = fila.then(function () {
      aoProg = (opcoes && opcoes.aoProgresso) || null; clearTimeout(ociosoT);
      var res = [], seq = Promise.resolve();
      lista.forEach(function (a, i) { seq = seq.then(function () { if (minha !== cancelado) return; return lerUma(a, i, lista.length, !!(opcoes && opcoes.semMelhoria)).then(function (r) { res.push(r); }); }); });
      return seq.then(function () { aoProg = null; agendarOcioso(); return res; });
    });
    fila = ret.catch(function () {});
    return ret;
  }
  function parar() { cancelado++; aoProg = null; encerrar(); }

  root.FarmaOCR = { versao: '1.0.0', disponivel: disponivel, ler: ler, parar: parar, maxImagens: MAX_IMAGENS, _limparTexto: limparTexto, _avaliar: avaliar, _melhorDe: melhorDe, _preparar: prepararImagem, _base: function () { return BASE; },
    // diagnóstico e testes: estado do Worker e ajuste dos limites (ociosidade/tempo) sem esperar 90–100 s
    estado: function () { return { worker: !!workerP, encerrados: encerrados, ocioso: !!ociosoT }; },
    _config: function (o) { o = o || {}; if (o.ocioso > 0) OCIOSO = o.ocioso; if (o.tempoMax > 0) TEMPO_MAX = o.tempoMax; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.FarmaOCR;
})(typeof window !== 'undefined' ? window : globalThis);
