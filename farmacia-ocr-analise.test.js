/* Testes da análise de imagem do OCR (inclinação, texto deitado, ruído, grade de tabela), com páginas sintéticas geradas em Node.
 * Rodar:  node farmacia-ocr-analise.test.js */
"use strict";
var A = require("./farmacia-ocr-analise.js");
var pass = 0, fail = 0, falhas = [];
function ok(nome, cond, extra) { if (cond) pass++; else { fail++; falhas.push(nome + (extra !== undefined ? "  -> " + JSON.stringify(extra) : "")); } }

// PRNG determinístico
function rng(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
// Página de "texto": N linhas de blocos (palavras) de 10-11 px de altura; depois gira por mapeamento inverso. Devolve RGBA.
function pagina(opt) {
  opt = opt || {}; var W = opt.w || 480, H = opt.h || 360, rot = (opt.rot || 0) * Math.PI / 180, r = rng(7), base = new Uint8Array(W * H).fill(255), x, y, l;
  for (l = 0; l < 9; l++) {
    var y0 = 50 + l * 28, xx = 40;
    while (xx < W - 90) { var ww = 22 + Math.floor(r() * 40); for (y = y0; y < y0 + 11; y++) for (x = xx; x < xx + ww && x < W - 40; x++) if (((x - xx) % 7) < 5) base[y * W + x] = 20; xx += ww + 9; }
  }
  if (opt.grade) { for (y = 0; y < H; y++) for (x = 0; x < W; x++) if (y % 90 < 3 || x % 160 < 3) base[y * W + x] = 20; }
  var out = new Uint8ClampedArray(W * H * 4), cx = W / 2, cy = H / 2, c = Math.cos(rot), s = Math.sin(rot), n = rng(99);
  for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
    var u = (x - cx) * c + (y - cy) * s + cx, v = -(x - cx) * s + (y - cy) * c + cy, val = 255;
    if (u >= 0 && v >= 0 && u < W - 1 && v < H - 1) val = base[Math.round(v) * W + Math.round(u)];
    if (opt.ruido) val += (n() - 0.5) * 2 * opt.ruido;
    if (opt.escuro) val = 255 - val * 0.85 - 10;   // fundo ~30, texto ~230 (slide escuro)
    val = Math.max(0, Math.min(255, val)); var i = (y * W + x) * 4; out[i] = out[i + 1] = out[i + 2] = val; out[i + 3] = 255;
  }
  return { rgba: out, w: W, h: H };
}
function mede(opt) { var p = pagina(opt); return A.analisar(p.rgba, p.w, p.h); }

// inclinação: o ângulo medido bate com o aplicado (positivo = linhas descendo para a direita), dentro de 1°
[0, 3, 7, -9, 15, -20, 24].forEach(function (g) {
  var a = mede({ rot: g });
  ok("inclinação " + g + "° detectada", Math.abs(a.inclinacao.graus - g) <= 1, a.inclinacao);
  if (Math.abs(g) >= 3) ok("inclinação " + g + "°: manda corrigir", a.corrigirInclinacao === true, a.inclinacao);
});
var reta = mede({ rot: 0 });
ok("página reta: não manda corrigir (sem reamostrar à toa)", !reta.corrigirInclinacao, reta.inclinacao);
ok("inclinação de 0,5°: não vale corrigir", mede({ rot: 0.5 }).corrigirInclinacao !== true);
// texto deitado (90°): reconhece; página reta não
ok("página reta não é 'deitada'", reta.sentido.deitada === false, reta.sentido);
ok("texto girado 90° é reconhecido como deitado", mede({ rot: 90 }).sentido.deitada === true, mede({ rot: 90 }).sentido);
ok("texto girado -90° é reconhecido como deitado", mede({ rot: -90 }).sentido.deitada === true);
ok("texto inclinado 20° não é confundido com deitado", mede({ rot: 20 }).sentido.deitada === false, mede({ rot: 20 }).sentido);
// ruído
ok("imagem limpa: ruído baixo", reta.ruido < A.RUIDO_ALTO && !reta.ruidoAlto, reta.ruido);
var rr = mede({ ruido: 40 });
ok("imagem granulada: ruído alto", rr.ruidoAlto === true, rr.ruido);
ok("ruído ainda não impede medir a inclinação", Math.abs(mede({ ruido: 40, rot: 6 }).inclinacao.graus - 6) <= 1.5, mede({ ruido: 40, rot: 6 }).inclinacao);
// escuro (slide / pouca luz): continua medindo
ok("imagem escura: reconhecida e inclinação medida", (function () { var a = mede({ escuro: true, rot: -8 }); return a.escuro === true && Math.abs(a.inclinacao.graus + 8) <= 1; })());
// grade de tabela
var g = mede({ grade: true });
ok("grade de tabela detectada", g.grade.tabela === true && g.grade.horizontais.length >= 2 && g.grade.verticais.length >= 2, g.grade);
ok("texto corrido sem grade não é tabela", reta.grade.tabela === false, reta.grade);
// imagem sem texto
var vazio = A.analisar(new Uint8ClampedArray(200 * 200 * 4).fill(255), 200, 200);
ok("imagem vazia: sem correções", !vazio.corrigirInclinacao && !vazio.sentido.deitada && !vazio.grade.tabela && vazio.inclinacao.motivo === "pouca-tinta", vazio);

console.log("passaram: " + pass + "  falharam: " + fail);
if (fail) { console.log(falhas.join("\n")); process.exit(1); }
