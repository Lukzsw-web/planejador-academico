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

  var ARQ = { lib: 'tesseract-ocr.min.js', worker: 'tesseract-ocr-worker.min.js', coreSimd: 'tesseract-core-simd-lstm.wasm.js', core: 'tesseract-core-lstm.wasm.js' };
  var MAX_IMAGENS = 3, TEMPO_MAX = 100000, OCIOSO = 90000, LADO_MAX = 2200, LADO_MIN = 1500, CONF_MIN = 70, LETRAS_MIN = 6;

  // Pasta de onde este script foi carregado (a raiz do site, também quando publicado em subpasta no GitHub Pages).
  var BASE = (function () {
    try { var s = document.currentScript && document.currentScript.src; if (s) return s.replace(/[^\/?#]*([?#].*)?$/, ''); } catch (_) { /* usa a página */ }
    try { return new URL('./', location.href).href; } catch (_) { return './'; }
  })();

  /* ---------- 1. texto: limpeza e avaliação (parte pura, testável em Node) ---------- */
  function contar(re, s) { var m = String(s).match(re); return m ? m.length : 0; }
  // Palavra curta e incerta (1 a 2 letras, confiança baixa) quase sempre é ruído de borda/sombra ("ER", "EE"); as palavras curtas reais do português ficam.
  var CURTAS = /^(a|e|o|é|à|ao|as|os|de|do|da|em|no|na|um|se|ou|eu|me|te|já|há|ex|vs|mg|ml|kg|mm|cm|g|l|h|ph|ii|iv|vi|ix|xi|oh|nh|co|na|k|c|n|p|s|t|x|y|z)$/i;
  function textoDaLinha(l) {
    if (l.words && l.words.length) {
      var ps = l.words.filter(function (w) {
        var t = String(w.text || '').trim(); if (!t) return false;
        if (t.length <= 2 && typeof w.confidence === 'number' && w.confidence < 45 && !/\d/.test(t) && !CURTAS.test(t)) return false;
        return true;
      }).map(function (w) { return String(w.text).trim(); });
      return ps.join(' ').replace(/\s+/g, ' ').trim();
    }
    return String(l.text || '').replace(/\s+/g, ' ').trim();
  }
  function limparTexto(dados) {
    dados = dados || {};
    var linhas = (dados.lines && dados.lines.length) ? dados.lines : String(dados.text || '').split('\n').map(function (t) { return { text: t, confidence: dados.confidence }; });
    var out = [];
    linhas.forEach(function (l) {
      var t = textoDaLinha(l); if (!t) return;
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
  function melhorar(ctx, w, h) {
    var img = ctx.getImageData(0, 0, w, h), d = img.data, n = w * h, g = new Uint8ClampedArray(n), i, soma = 0;
    for (i = 0; i < n; i++) { var v = (d[i * 4] * 299 + d[i * 4 + 1] * 587 + d[i * 4 + 2] * 114) / 1000; g[i] = v; soma += v; }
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
  function prepararImagem(arquivo, semMelhoria) {
    return abrirImagem(arquivo).then(function (a) {
      var maior = Math.max(a.w, a.h), esc = maior > LADO_MAX ? LADO_MAX / maior : (maior < LADO_MIN ? Math.min(3, LADO_MIN / maior) : 1);
      var w = Math.max(1, Math.round(a.w * esc)), h = Math.max(1, Math.round(a.h * esc)), cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      var ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(a.fonte, 0, 0, w, h); a.fim();
      var desigual = semMelhoria ? medirDesigualdade(cv) : 1;
      if (!semMelhoria) melhorar(ctx, w, h);
      return new Promise(function (resolve, reject) { cv.toBlob(function (b) { b ? resolve({ blob: b, desigual: desigual }) : reject(new Error('formato')); }, 'image/png'); });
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
  function logger(m) {
    if (!aoProg || !m) return;
    var st = String(m.status || ''), f = typeof m.progress === 'number' ? m.progress : 0;
    if (/recognizing/.test(st)) aoProg({ etapa: 'lendo', fracao: fatiaAtual[0] + f * (fatiaAtual[1] - fatiaAtual[0]) }); else aoProg({ etapa: 'preparando', fracao: f });
  }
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
    if (p) p.then(function (w) { return w.terminate(); }).catch(function () {});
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

  function resumir(r) {
    var d = r.data || {}, t = limparTexto(d); return { texto: t, conf: typeof d.confidence === 'number' ? d.confidence : 0, letras: contar(/[A-Za-zÀ-ÿ0-9]/g, t) };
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
    var passada = function (w, melhorada, ini, fim) {
      var desigual = 1;
      return prepararImagem(arquivo, !melhorada).then(function (p) { desigual = p.desigual; fatiaAtual = [ini, fim]; return w.recognize(p.blob); }).then(resumir).then(function (r) { r.desigual = desigual; return r; });
    };
    return comTempo(obterWorker().then(function (w) {
      emit({ etapa: 'lendo', fracao: 0 });
      return passada(w, false, 0, 0.5).then(function (a) {
        if (semMelhoria === true || (a.conf >= CONF_BOA && a.desigual < DESIGUAL_MAX) || Date.now() - t0 > LENTO) return a;   // aparelho lento: uma passada só
        return passada(w, true, 0.5, 1).then(function (b) { return melhorDe(a, b); });
      });
    }), TEMPO_MAX).then(function (m) {
      var texto = m.texto, conf = m.conf, av = avaliar(texto, conf);
      return { nome: nome, ok: av === 'ok', texto: texto, confianca: Math.round(conf), motivo: av === 'ok' ? null : av };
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

  root.FarmaOCR = { versao: '1.0.0', disponivel: disponivel, ler: ler, parar: parar, maxImagens: MAX_IMAGENS, _limparTexto: limparTexto, _avaliar: avaliar, _melhorDe: melhorDe, _preparar: prepararImagem, _base: function () { return BASE; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.FarmaOCR;
})(typeof window !== 'undefined' ? window : globalThis);
