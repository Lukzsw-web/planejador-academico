/* Testes da consulta aos glossários da FarmácIA (parte pura, sem navegador).  Rodar:  node farmacia-glossario.test.js
 * O fluxo completo no chat está em farmacia-glossario.e2e.js. */
"use strict";
global.window = global;
var G = require("./farmacia-girias.js");
var I = require("./farmacia-interpretacao.js");
var Gl = require("./farmacia-glossario.js");
var pass = 0, fail = 0, falhas = [];
function eq(nome, got, want) { if (got === want) pass++; else { fail++; falhas.push(nome + "\n   esperado: " + JSON.stringify(want) + "\n   obtido:   " + JSON.stringify(got)); } }
function ok(nome, c) { eq(nome, !!c, true); }
function txt(h) { return String(h || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(); }

Gl.carregar().then(function (D) {
  ok("dicionário carregou", D && D.DICIONARIO.metadata.entry_count === 998);

  // 1. "Oi klo": klo = amigo/mano (vocativo); a saudação não é perdida
  ["Oi klo", "oi klo", "Oii klooo", "e aí klo", "oi, klo!"].forEach(function (s) {
    var r = I.preparar(s);
    eq("'" + s + "' vira saudação", r.canonico, "oi"); eq("'" + s + "' intenção social", r.intencao, "giria:social");
  });
  var a = Gl.analisar("Oi klo");
  eq("klo é vocativo", a.tokens[1].info && a.tokens[1].info.categoria, "vocativo"); eq("sem desconhecidos", a.desconhecidos.length, 0);

  // 2. S, SS, N, NN
  eq("ss = sim", Gl.analisar("ss").tokens[0].info.sentido, "sim"); eq("s = sim", Gl.analisar("s").tokens[0].info.sentido, "sim");
  eq("n = não", Gl.analisar("n").tokens[0].info.sentido, "não");
  ok("nn = não", /nao|não/.test(Gl.analisar("nn").tokens[0].info.sentido));
  eq("'manda ss' continua sendo captura de tela", Gl.analisar("manda ss").tokens[1].info.sentido, "screenshot");
  eq("respostas curtas não viram 'gíria explicada'", Gl.conversar("ss") || Gl.conversar("s") || Gl.conversar("n") || Gl.conversar("nn"), null);

  // 3. L e W soltos são ignorados (litro/watt)
  eq("l ignorado", Gl.analisar("l").reconhecidos.length, 0); eq("w ignorado", Gl.analisar("w").reconhecidos.length, 0);
  eq("'10 l de água' não é conversa", Gl.conversar("10 L de água"), null);

  // 4. gíria conhecida recebe resposta com o sentido; conteúdo e pergunta passam direto
  var c = Gl.conversar("cringe"); ok("cringe explicado", c && /vergonh/.test(txt(c.html)));
  ok("cringe pelo interpretador", /vergonh/.test(txt(I.preparar("cringe").resposta && I.preparar("cringe").resposta.html)));
  ["explica farmacocinética", "o que é cringe?", "quanto é 20% de 500", "paracetamol", "massa molar do NaCl", "oi", "bom dia", "10 mg em 2 mL", "me ajuda com a prova de farmacologia", "tbh a disciplina de química é difícil"].forEach(function (s) {
    eq("não intercepta: " + s, Gl.conversar(s), null);
  });

  // 5. fallback: o que os glossários reconheceram vale mais que "não consegui ligar"
  var f = Gl.fallback("oi blablabla");
  ok("saudação + desconhecido: cumprimenta", f && /^Oi!/.test(txt(f.html)) && /blablabla/.test(txt(f.html)) && !/Não consegui ligar/.test(txt(f.html)));
  ok("esclarecer usa o fallback", /^Oi!/.test(txt(I.esclarecer("oi blablabla").html)));
  ok("bom dia alongado", /^Bom dia!/.test(txt(Gl.fallback("bom dia xablau").html)));
  ok("'oi tudo bem' não chama 'bem' de desconhecido", Gl.analisar("oi tudo bem").desconhecidos.length === 0);
  eq("pergunta não cai no fallback", Gl.fallback("quanto é xablau?"), null);
  eq("número não cai no fallback", Gl.fallback("oi 2 + 2"), null);
  var f2 = Gl.fallback("ngl xablau"); ok("gíria + desconhecido explica o que entendeu", f2 && /não vou mentir/.test(txt(f2.html)) && /xablau/.test(txt(f2.html)));

  // 6. expansões seguras entram no FarmaGirias; símbolos de elementos e siglas científicas ficam de fora
  eq("krl", G.ABREV.krl, "caralho"); eq("qlq", G.ABREV.qlq, "qualquer"); eq("tdb", G.ABREV.tdb, "tudo bem");
  ["ne", "ce", "db", "int", "neg", "l", "w"].forEach(function (k) { ok("'" + k + "' não é expandido", G._EXPANSOES === undefined && Gl._EXPANSOES[k] === undefined && (G.ABREV[k] === undefined || k === "ne")); });
  eq("normaliza 'qlq coisa'", G.normalizar("qlq coisa"), "qualquer coisa");

  // 6b. "fds": fim de semana com pista de calendário; sozinho continua tratado como desabafo (comportamento anterior)
  ["vou viajar no fds", "no fds tem prova?", "esse fds eu estudo", "fds passado foi bom"].forEach(function (x) {
    var r = I.preparar(x); eq("fds=fim de semana: " + x, /fim de semana/.test(r.normalizado) && r.intencao !== "giria", true);
  });
  eq("'fds' sozinho segue como antes", I.preparar("fds").intencao, "giria");
  ok("explicação de gíria soa natural", /quer dizer/.test(txt(Gl.conversar("cringe").html)) && !/ é vergonhoso/.test(txt(Gl.conversar("cringe").html)));

  // 7. regressão: mensagens de conteúdo recebem exatamente o mesmo tratamento com e sem a camada de glossário
  var frases = ["oq é farmacocinética", "quanto é 20% de 500", "me explica biodisponibilidade", "n entendi oq é meia vida", "vlw, agora entendi", "mds quanto é 3 elevado a 3?",
    "tá osso essa matéria", "oxe, n entendi", "divou", "me ajuda numa conta", "oi", "e aí mano", "fala tu", "pq o ferro é Fe", "paracetamol 500 mg", "disciplina de farmacologia", "kkkk", "qual a boa"];
  var com = frases.map(function (s) { var r = I.preparar(s); return JSON.stringify([r.canonico, r.intencao, r.resposta && txt(r.resposta.html)]); });
  var salvo = global.FarmaGlossario; delete global.FarmaGlossario;
  var sem = frases.map(function (s) { var r = I.preparar(s); return JSON.stringify([r.canonico, r.intencao, r.resposta && txt(r.resposta.html)]); });
  global.FarmaGlossario = salvo;
  frases.forEach(function (s, i) { eq("regressão: " + s, com[i], sem[i]); });

  console.log("passaram: " + pass + "  falharam: " + fail);
  falhas.forEach(function (x) { console.log(" ✗ " + x); });
  process.exit(fail ? 1 : 0);
});
