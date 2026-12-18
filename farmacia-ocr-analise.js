/* FarmácIA — análise da imagem antes do OCR (funções puras sobre pixels; testável em Node: farmacia-ocr.test.js).
 * Carregado sob demanda pelo farmacia-ocr.js (só quando alguém manda uma imagem). Nada aqui toca o DOM.
 *
 * Mede, numa versão reduzida da imagem, o que realmente atrapalha o OCR, para que cada correção só rode quando precisa:
 *   - inclinação (foto torta):         perfil de projeção das linhas de texto, busca grossa -> fina de -25° a +25°
 *   - texto deitado (rotação de 90°):  texto na horizontal tem perfil de linhas muito mais "listrado" que o de colunas
 *   - ruído:                           mediana da diferença entre vizinhos (as bordas do texto são minoria; o ruído, não)
 *   - grade de tabela:                 linhas horizontais/verticais longas (atrapalham o OCR de texto e viram "sem texto")
 * Não tenta adivinhar conteúdo: só devolve números e decisões simples (cada uma com o valor medido, para diagnóstico).
 */
(function (root) {
  'use strict';

  function cinzaDe(rgba, w, h) {
    var n = w * h, g = new Uint8ClampedArray(n);
    for (var i = 0; i < n; i++) g[i] = (rgba[i * 4] * 299 + rgba[i * 4 + 1] * 587 + rgba[i * 4 + 2] * 114) / 1000;
    return g;
  }
  function media(g) { var s = 0; for (var i = 0; i < g.length; i++) s += g[i]; return s / g.length; }

  // Máscara de "tinta" (1 = traço do texto): pixel bem mais escuro que o fundo local (percentil 85 do bloco). Inverte se a imagem for escura.
  function tinta(g, w, h) {
    var escuro = media(g) < 105, n = w * h, v = g, i;
    if (escuro) { v = new Uint8ClampedArray(n); for (i = 0; i < n; i++) v[i] = 255 - g[i]; }
    var B = 16, gx = Math.ceil(w / B), gy = Math.ceil(h / B), fundo = new Float32Array(gx * gy), bx, by, x, y;
    for (by = 0; by < gy; by++) for (bx = 0; bx < gx; bx++) {
      var hist = new Uint32Array(256), c = 0, x1 = Math.min(w, (bx + 1) * B), y1 = Math.min(h, (by + 1) * B);
      for (y = by * B; y < y1; y++) for (x = bx * B; x < x1; x++) { hist[v[y * w + x]]++; c++; }
      var acc = 0, alvo = c * 0.85, p = 255; for (i = 0; i < 256; i++) { acc += hist[i]; if (acc >= alvo) { p = i; break; } }
      fundo[by * gx + bx] = Math.max(p, 40);
    }
    var m = new Uint8Array(n);
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var f = fundo[((y / B) | 0) * gx + ((x / B) | 0)];
      if (v[y * w + x] < f * 0.72) m[y * w + x] = 1;
    }
    return { mascara: m, escuro: escuro };
  }

  // Ruído do sensor: mediana de |pixel - vizinho da direita|. Papel liso e texto limpo dão ~0-2; foto granulada em pouca luz dá bem mais.
  function ruido(g, w, h) {
    var passo = Math.max(1, Math.floor(Math.min(w, h) / 200)), hist = new Uint32Array(256), total = 0, x, y;
    for (y = 0; y < h; y += passo) for (x = 0; x + 1 < w; x += passo) { var d = g[y * w + x] - g[y * w + x + 1]; hist[d < 0 ? -d : d]++; total++; }
    var acc = 0, alvo = total / 2;
    for (var i = 0; i < 256; i++) { acc += hist[i]; if (acc >= alvo) return i; }
    return 0;
  }

  // Pontuação de um ângulo: projeta cada pixel de tinta no eixo perpendicular às linhas supostas e soma o quadrado das contagens
  // (linhas de texto bem alinhadas = poucas faixas muito cheias = pontuação alta). Não gira a imagem: só uma conta por pixel de tinta.
  function pontuar(pts, w, h, graus) {
    var r = graus * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), off = Math.ceil(Math.abs(w * s)) + 2, bins = new Float64Array(Math.ceil(h * Math.abs(c) + Math.abs(w * s)) + 8);
    for (var i = 0; i < pts.length; i += 2) {
      var k = Math.round(pts[i + 1] * c - pts[i] * s) + off;
      if (k >= 0 && k < bins.length) bins[k]++;
    }
    var q = 0; for (var j = 0; j < bins.length; j++) q += bins[j] * bins[j];
    return q;
  }
  function pontos(mascara, w, h, limite) {
    var arr = [], x, y, n = 0;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (mascara[y * w + x]) { arr.push(x, y); n++; }
    if (n > limite) { var passo = Math.ceil(n / limite), out = []; for (var i = 0; i < arr.length; i += 2 * passo) out.push(arr[i], arr[i + 1]); return out; }
    return arr;
  }
  // graus > 0: as linhas descem para a direita (texto girado no sentido horário); girar a imagem -graus endireita.
  function inclinacao(mascara, w, h) {
    var pts = pontos(mascara, w, h, 60000);
    if (pts.length < 400) return { graus: 0, ganho: 1, motivo: 'pouca-tinta' };
    var base = pontuar(pts, w, h, 0), melhor = 0, bs = base, a, s;
    for (a = -25; a <= 25; a += 5) { s = pontuar(pts, w, h, a); if (s > bs) { bs = s; melhor = a; } }
    var c1 = melhor; for (a = c1 - 4; a <= c1 + 4; a += 1) { s = pontuar(pts, w, h, a); if (s > bs) { bs = s; melhor = a; } }
    var c2 = melhor; for (a = c2 - 0.8; a <= c2 + 0.81; a += 0.2) { s = pontuar(pts, w, h, a); if (s > bs) { bs = s; melhor = a; } }
    return { graus: Math.round(melhor * 10) / 10, ganho: base > 0 ? bs / base : 1 };
  }

  // Texto deitado (foto de lado): compara a "listragem" do perfil de linhas (0°) com a do perfil de colunas (90°).
  function sentido(mascara, w, h) {
    var pts = pontos(mascara, w, h, 60000);
    if (pts.length < 400) return { razao: 1, deitada: false };
    var linhas = pontuar(pts, w, h, 0), colunas = pontuar(pts, w, h, 90);
    var razao = colunas > 0 ? linhas / colunas : 99;
    return { razao: Math.round(razao * 100) / 100, deitada: razao < 0.6 };
  }

  // Linhas longas de grade (tabela): trechos contínuos de tinta com pelo menos 35% da largura (ou da altura).
  function grade(mascara, w, h) {
    function agrupar(pos) { var out = [], ini = -1, prev = -9; pos.forEach(function (p) { if (p - prev > 2) { if (ini >= 0) out.push({ pos: Math.round((ini + prev) / 2), esp: prev - ini + 1 }); ini = p; } prev = p; }); if (ini >= 0) out.push({ pos: Math.round((ini + prev) / 2), esp: prev - ini + 1 }); return out; }
    function maxRun(get, len) { var best = 0, cur = 0; for (var i = 0; i < len; i++) { if (get(i)) { cur++; if (cur > best) best = cur; } else cur = 0; } return best; }
    var hs = [], vs = [], x, y;
    for (y = 0; y < h; y++) if (maxRun(function (i) { return mascara[y * w + i]; }, w) >= w * 0.35) hs.push(y);
    for (x = 0; x < w; x++) if (maxRun(function (i) { return mascara[i * w + x]; }, h) >= h * 0.35) vs.push(x);
    var H = agrupar(hs), V = agrupar(vs);
    return { horizontais: H, verticais: V, tabela: H.length >= 2 && V.length >= 2 };
  }

  // Análise completa de um quadro RGBA já reduzido (uns 400-600 px). Devolve as medidas e o que fazer.
  function analisar(rgba, w, h) {
    var g = cinzaDe(rgba, w, h), t = tinta(g, w, h), n = ruido(g, w, h), dens = 0, i;
    for (i = 0; i < t.mascara.length; i++) dens += t.mascara[i];
    dens /= t.mascara.length;
    var res = { w: w, h: h, escuro: t.escuro, ruido: n, densidadeTinta: Math.round(dens * 1000) / 1000, inclinacao: { graus: 0, ganho: 1 }, sentido: { razao: 1, deitada: false }, grade: { tabela: false, horizontais: [], verticais: [] } };
    res.grade = grade(t.mascara, w, h);
    res.sentido = sentido(t.mascara, w, h);
    if (!res.sentido.deitada) {
      var inc = inclinacao(t.mascara, w, h);
      res.inclinacao = inc;
      res.corrigirInclinacao = Math.abs(inc.graus) >= 1 && inc.ganho >= 1.08;   // ângulo pequeno ou ganho irrelevante: não vale reamostrar a foto
    }
    res.ruidoAlto = n >= RUIDO_ALTO;
    // cor do papel (cinza): o percentil 85 numa página clara, o 15 numa escura; usada para apagar linhas de grade sem deixar marca
    var hist = new Uint32Array(256); for (i = 0; i < g.length; i++) hist[g[i]]++;
    var acc = 0, alvo = g.length * (t.escuro ? 0.15 : 0.85), papel = t.escuro ? 20 : 240; for (i = 0; i < 256; i++) { acc += hist[i]; if (acc >= alvo) { papel = i; break; } }
    res.papel = papel;
    return res;
  }
  var RUIDO_ALTO = 4;   // calibrado em tamanho real de leitura: imagens limpas medem 0-1; foto granulada sintética (±20 níveis) mede 6+

  var api = { versao: '1.0.0', analisar: analisar, cinzaDe: cinzaDe, tinta: tinta, ruido: ruido, inclinacao: inclinacao, sentido: sentido, grade: grade, RUIDO_ALTO: RUIDO_ALTO };
  root.FarmaOCRAnalise = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
