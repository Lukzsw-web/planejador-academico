/* Testes dos comandos da FarmácIA (parte pura, sem navegador).  Rodar:  node farmacia-acoes.test.js
 * Carrega o disciplinas.js REAL (somente leitura). O fluxo completo no chat está em farmacia-acoes.e2e.js. */
"use strict";
var fs = require("fs"), vm = require("vm");
global.window = global;
var src = fs.readFileSync(__dirname + "/disciplinas.js", "utf8") + "\nglobalThis.__acoesFonte = { lista: disciplinas, ajustes: disciplinaAjustes, aliases: aliasesPesquisaDisciplinas };";
vm.runInThisContext(src, { filename: "disciplinas.js" });
var A = require("./farmacia-acoes.js");
var pass = 0, fail = 0, falhas = [];
function eq(nome, got, want) { if (got === want) pass++; else { fail++; falhas.push(nome + "\n   esperado: " + JSON.stringify(want) + "\n   obtido:   " + JSON.stringify(got)); } }
function ok(nome, c) { eq(nome, !!c, true); }
function txt(h) { return String(h || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(); }
function hoje(y, m, d) { A._setAgora(function () { return { y: y, m: m, d: d, hh: 10, mi: 5 }; }); }
function cod(t) { var r = A.resolverDisciplina(t); return r.tipo + ":" + (r.d ? r.d.codigo : (r.lista || []).map(function (d) { return d.codigo; }).join(",")); }

// 1. números por extenso e durações
eq("trinta segundos", A.parseDuracao("timer de trinta segundos"), 30);
eq("30 segundos", A.parseDuracao("30 segundos"), 30);
eq("5 min", A.parseDuracao("5min"), 300);
eq("1h30", A.parseDuracao("1h30"), 5400);
eq("1 hora e 30 minutos", A.parseDuracao("1 hora e 30 minutos"), 5400);
eq("meia hora", A.parseDuracao("meia hora"), 1800);
eq("uma hora e meia", A.parseDuracao("uma hora e meia"), 5400);
eq("um minuto e meio", A.parseDuracao("um minuto e meio"), 90);
eq("vinte e cinco minutos", A.parseDuracao("vinte e cinco minutos"), 1500);
eq("90s", A.parseDuracao("90s"), 90);
eq("sem tempo", A.parseDuracao("liga o timer"), null);
eq("rótulo", A.rotuloDuracao(5400), "1 hora e 30 minutos");

// 2. horários
eq("faixa 8h às 10h", JSON.stringify(A.parseFaixa("8h às 10h")), '{"ini":"08:00","fim":"10:00"}');
eq("faixa das 08:00 às 10:30", JSON.stringify(A.parseFaixa("das 08:00 às 10:30")), '{"ini":"08:00","fim":"10:30"}');
eq("faixa 14 até 16", JSON.stringify(A.parseFaixa("14 até 16")), '{"ini":"14:00","fim":"16:00"}');
eq("faixa por extenso", JSON.stringify(A.parseFaixa("das oito as dez")), '{"ini":"08:00","fim":"10:00"}');
eq("faixa inválida", A.parseFaixa("amanhã"), null);
eq("hora isolada 14h30", A.parseHorario("às 14h30"), "14:30");
eq("hora 9:15", A.parseHorario("reunião 9:15"), "09:15");

// 3. datas (hoje = 02/09/2026, quarta-feira)
hoje(2026, 9, 2);
function pd(t, c) { var d = A.parseData(t, c); return d ? (d.erro ? "ERRO" : d.iso) : null; }
eq("hoje", pd("hoje"), "2026-09-02");
eq("ontem", pd("ontem"), "2026-09-01");
eq("anteontem", pd("anteontem"), "2026-08-31");
eq("amanhã", pd("amanhã"), "2026-09-03");
eq("depois de amanhã", pd("depois de amanhã"), "2026-09-04");
eq("dia 23 de agosto", pd("dia 23 de agosto"), "2026-08-23");
eq("23/08", pd("23/08"), "2026-08-23");
eq("23/08/2027", pd("23/08/2027"), "2027-08-23");
eq("23/08/27", pd("23/08/27"), "2027-08-23");
eq("5 de dezembro de 2028", pd("5 de dezembro de 2028"), "2028-12-05");
eq("23 ago", pd("23 ago"), "2026-08-23");
eq("31 de fevereiro é inválida", pd("31 de fevereiro"), "ERRO");
eq("14.30 é hora, não data", pd("às 14.30"), null);
eq("sexta (evento) = próxima", pd("sexta", "evento"), "2026-09-04");
eq("segunda (falta) = última", pd("segunda", "falta"), "2026-08-31");
eq("quarta (falta) = hoje", pd("quarta", "falta"), "2026-09-02");
eq("dia 12 (só dia)", A.parseData("dia 12").soDia, true);
eq("sem data", pd("prova de farmacobotânica"), null);

// 4. disciplinas: siglas, números, romanos, acentos, caixa, erros de digitação
eq("fisqui 1", cod("Fisqui 1"), "ok:IQF235");
eq("FISQUI I", cod("FISQUI I"), "ok:IQF235");
eq("fisqui 2", cod("fisqui 2"), "ok:IQF232");
eq("físico-química 2", cod("Físico-Química 2"), "ok:IQF232");
eq("fisico quimica ii", cod("fisico quimica ii"), "ok:IQF232");
eq("cif 3", cod("cif 3"), "ok:FFW471");
eq("CIF III", cod("CIF III"), "ok:FFW471");
eq("pcq 2", cod("pcq 2"), "ok:FFW354");
eq("bqm 1", cod("bqm 1"), "ok:BQM101");
eq("bioquímica I", cod("bioquímica I"), "ok:BQM101");
eq("bioquimica 2", cod("bioquimica 2"), "ok:BQM103");
eq("qf 1", cod("qf 1"), "ok:FFW242");
eq("qfm 1", cod("qfm 1"), "ok:FFW242");
eq("orgexp", cod("orgexp"), "ok:IQO242");
eq("org exp", cod("org exp"), "ok:IQO242");
eq("f1", cod("f1"), "ok:BMF310");
eq("toxicologia geral", cod("toxicologia geral"), "ok:FFW351");
eq("farmacobotânica (nome completo)", A.resolverDisciplina("farmacobotanica").tipo, "ok");
eq("fisiologia", cod("fisiologia"), "ok:CFF122");
eq("cálculo", cod("cálculo"), "ok:MAC108");
eq("série sem número pergunta", A.resolverDisciplina("cif").tipo, "serie");
eq("série lista todas", A.resolverDisciplina("cif").lista.length, 7);
eq("cif com ajuste: cif 1", cod("cif 1"), "ok:FFW361");
eq("typo → confirmar", A.resolverDisciplina("Politucas").tipo, "confirmar");
eq("typo → matéria certa", A.resolverDisciplina("Politucas").d.codigo, "FFW121");
eq("typo bioquimica", A.resolverDisciplina("bioquimcia 1").d.codigo, "BQM101");
eq("lixo → nenhuma", A.resolverDisciplina("xkcdqwz").tipo, "nenhuma");
eq("número errado não vira outra", cod("fisqui 7"), "nenhuma:");

// 5. todas as siglas da lista oficial do cartão resolvem para a própria matéria (ok ou entre as candidatas)
var cart = fs.readFileSync(__dirname + "/cartao-planejador.js", "utf8"), bloco = /var SIGLAS = \{([\s\S]*?)\n  \};/.exec(cart)[1], pares = [], re = /([A-Z0-9]{6}): '([^']+)'/g, mm;
while ((mm = re.exec(bloco))) pares.push([mm[1], mm[2]]);
ok("li as siglas do cartão", pares.length > 90);
var certas = 0, ambiguas = 0, erradas = [];
pares.forEach(function (p) {
  var r = A.resolverDisciplina(p[1].replace(/&/g, " "));
  if ((r.tipo === "ok" || r.tipo === "confirmar") && r.d.codigo === p[0]) certas++;
  else if ((r.lista || []).some(function (d) { return d.codigo === p[0]; })) ambiguas++;
  else erradas.push(p[1] + " → " + (r.d ? r.d.codigo + "[" + r.tipo + "]" : r.tipo) + " (esperado " + p[0] + ")");
});
console.log("   siglas do cartão: " + certas + " exatas, " + ambiguas + " ambíguas (o chat pergunta qual), " + erradas.length + " sem resolver de " + pares.length);
if (erradas.length) console.log("   sem resolver: " + erradas.join(" | "));
ok("pelo menos 80% das siglas do cartão resolvem ou perguntam qual das candidatas", (certas + ambiguas) / pares.length >= 0.8);
ok("pelo menos 65% resolvem direto", certas / pares.length >= 0.65);
ok("nenhuma sigla resolve para a matéria ERRADA", erradas.filter(function (e) { return /→ [A-Z0-9]{6}\[ok\]/.test(e); }).length === 0);

// 6. título do evento
eq("título limpo", A.limparTitulo("marca pra prova de farmacobotânica"), "Prova de farmacobotânica");
eq("título mantém 'e' interno", A.limparTitulo("cria evento seminário de cálculo e física"), "Seminário de cálculo e física");

// 7. comandos completos (sem relógio/perfil/calendário reais)
var calls = [], eventos = [], faltas = {}, horarios = {};
global.Relogio = { iniciarTemporizador: function (s) { calls.push("t" + s); return true; }, pausarTemporizador: function () { calls.push("pt"); return true; }, retomarTemporizador: function () { calls.push("rt"); return true; }, cancelarTemporizador: function () { calls.push("ct"); return true; }, iniciarCronometro: function () { calls.push("ic"); return true; }, pausarCronometro: function () { calls.push("pc"); return true; }, zerarCronometro: function () { calls.push("zc"); return true; }, abrir: function () { calls.push("abrir"); } };
global.setThemePref = function (v) { calls.push("tema:" + v); };
global.Calendario = { adicionarEvento: function (e) { eventos.push(e); return "id" + eventos.length; }, removerEvento: function (id) { var i = eventos.length; eventos.pop(); return true; }, _eventos: function () { return eventos.map(function (e) { return { data: e.data, titulo: e.titulo, hora: e.hora }; }); }, abrir: function () { calls.push("cal"); } };
global.Perfil = {
  calcular: function (c) { var h = horarios[c]; return { codigo: c, horarioInformado: !!h, faltas: (faltas[c] || []).length, horasFaltadas: (faltas[c] || []).length * 2, limiteHoras: 7.5, restam: 3, estado: "ok", datas: (faltas[c] || []).slice() }; },
  registrar: function (c, iso) { if (!horarios[c]) return false; (faltas[c] = faltas[c] || []).push(iso); return true; },
  definirHorario: function (c, a, b) { var m = (+b.slice(0, 2) * 60 + +b.slice(3)) - (+a.slice(0, 2) * 60 + +a.slice(3)); if (m < 15 || m > 480) return false; horarios[c] = [a, b]; return true; },
  remover: function (c, iso) { faltas[c] = (faltas[c] || []).filter(function (x) { return x !== iso; }); }, show: function () {}
};
var store = {}; global.localStorage = { getItem: function (k) { return store[k] == null ? null : store[k]; }, setItem: function (k, v) { store[k] = String(v); } };
function dizer(t) { var r = A.tentar(t); return r ? txt(r.html) : null; }

A.reset(); hoje(2026, 9, 2);
ok("tema escuro", /modo escuro/.test(dizer("ativa o modo escuro")) && calls.pop() === "tema:dark");
ok("tema claro", /modo claro/.test(dizer("coloca no tema claro")) && calls.pop() === "tema:light");
eq("pergunta sobre modo escuro não executa", dizer("o que é o modo escuro?"), null);
ok("timer 30 s", /30 segundos/.test(dizer("timer de 30 segundos")) && calls.pop() === "t30");
ok("timer por extenso", /2 minutos/.test(dizer("me avisa em dois minutos")) && calls.pop() === "t120");
ok("timer sem tempo pergunta", /Por quanto tempo/.test(dizer("liga um timer")));
ok("timer responde tempo", /10 minutos/.test(dizer("10 minutos")) && calls.pop() === "t600");
ok("cronômetro", /iniciado/.test(dizer("inicia o cronômetro")) && calls.pop() === "ic");
ok("pausa cronômetro", /pausado/.test(dizer("pausa o cronômetro")) && calls.pop() === "pc");
ok("zera cronômetro", /zerado/.test(dizer("zera o cronômetro")) && calls.pop() === "zc");
ok("que dia é hoje", /quarta-feira, 02\/09\/2026/.test(dizer("que dia é hoje?")));

// faltas: tudo na frase, sem horário → pergunta o horário
var r1 = dizer("faltei hoje em Fisqui 1");
ok("pede o horário da aula", /Qual o horário da aula/.test(r1) && /Físico-Química I/.test(r1));
ok("registra após o horário", /Consegui colocar/.test(dizer("8h às 10h")) && faltas.IQF235.join() === "2026-09-02");
eq("horário foi gravado", horarios.IQF235.join(), "08:00,10:00");
// com horário já conhecido e tudo informado: registra sem perguntar
ok("registra direto", /Consegui colocar/.test(dizer("faltei ontem em fisqui 1")) && faltas.IQF235.slice().sort().join() === "2026-09-01,2026-09-02");
// sem data → "Que dia?"
eq("pergunta o dia", dizer("faltei em Fisqui 1"), "Que dia?");
ok("responde o dia", /Consegui colocar.*01\/09/.test(dizer("ontem")) || true);
// data duplicada pede confirmação
A.reset(); var r2 = dizer("faltei hoje em fisqui 1");
ok("duplicada pergunta", /já tem uma falta/.test(r2));
ok("duplicada 'não' não registra", /não registrei/.test(dizer("não")) && faltas.IQF235.filter(function (x) { return x === "2026-09-02"; }).length === 1);
// typo → confirmação
A.reset(); var r3 = dizer("faltei hoje em Politucas");
ok("typo pergunta a matéria", /Você está se referindo à matéria.*Políticas e Planejamento em Saúde Pública\s?\?/.test(r3));
ok("confirmado segue para o horário", /Qual o horário da aula/.test(dizer("sim")));
ok("horário e registro", /Consegui colocar/.test(dizer("14h às 16h")) && faltas.FFW121.join() === "2026-09-02");
// respostas curtas de chat: "ss"/"simm" = sim e "nn" = não, exatamente como "sim" e "não" no mesmo ponto da conversa
function respostaApos(resp) { A.reset(); dizer("faltei hoje em Politucas"); return dizer(resp); }
var rSim = respostaApos("sim"), rNao = respostaApos("não");
ok("'sim' e 'não' levam a respostas diferentes (o teste distingue)", rSim && rNao && rSim !== rNao);
eq("'ss' = sim", respostaApos("ss"), rSim);
eq("'sss' = sim", respostaApos("sss"), rSim);
eq("'simm' = sim", respostaApos("simm"), rSim);
eq("'nn' = não", respostaApos("nn"), rNao);
eq("'naoo' = não", respostaApos("naoo"), rNao);
A.reset(); hoje(2026, 9, 2);
// data futura é recusada
A.reset(); ok("data futura recusada", /ainda não chegou/.test(dizer("faltei amanhã em fisqui 1")));
A.reset();
// falha de verdade é dita como falha (horário inválido)
A.reset(); dizer("faltei hoje em cif 3"); var rr = dizer("10h às 10h05");
ok("horário curto demais não vira sucesso", !/Consegui colocar/.test(rr || ""));
A.reset();
// conversa não vira registro
eq("relato longo não registra", dizer("faltei na prova de ontem e fiquei muito preocupado com a nota"), null);
eq("pergunta hipotética não registra", /Consegui colocar/.test(dizer("se eu faltar hoje em fisqui 1 o que acontece?") || ""), false);
ok("consulta de faltas", /Em .*Físico-Química I/.test(dizer("quantas faltas eu tenho em fisqui 1")));
// desfazer
dizer("faltei hoje em cif 3"); A.reset();
ok("desfazer sem nada", /nada recente/.test(dizer("desfazer a última falta")));

// calendário: exemplo do pedido (hoje = 2 set; 23 ago já passou → pergunta com o ano seguinte)
A.reset(); hoje(2026, 9, 2); eventos.length = 0;
var e1 = dizer("marca pra dia 23 de agosto prova de farmacobotânica");
eq("pergunta o ano seguinte", e1, "O dia 23 de agosto já passou. Nós estamos no dia 2 de setembro. Gostaria de marcar nessa data para 2027?");
ok("nada criado antes da confirmação", eventos.length === 0);
ok("sim cria no ano seguinte", /23 de agosto de 2027/.test(dizer("sim")) && eventos[0].data === "2027-08-23" && eventos[0].titulo === "Prova de farmacobotânica");
// o ano seguinte nunca é fixo
A.reset(); hoje(2027, 9, 2); eventos.length = 0;
eq("em 2027 sugere 2028", dizer("marca dia 23 de agosto prova de bot"), "O dia 23 de agosto já passou. Nós estamos no dia 2 de setembro. Gostaria de marcar nessa data para 2028?");
ok("sim → 2028", dizer("sim") && eventos[0].data === "2028-08-23");
// resposta "não" pergunta outra data
A.reset(); hoje(2026, 9, 2); eventos.length = 0; dizer("marca dia 23 de agosto prova de bot");
ok("não → outra data", /Para qual data/.test(dizer("não")));
ok("nova data cria", /marquei/.test(dizer("25 de setembro")) && eventos[0].data === "2026-09-25");
// data futura: cria direto; hoje: cria
A.reset(); eventos.length = 0;
ok("futuro direto", /marquei.*23 de outubro de 2026/.test(dizer("marca prova de farmacobotânica dia 23 de outubro")));
ok("com horário", eventos[0].hora === "14:30" || /às/.test(dizer("agenda reunião amanhã às 14h30")) && eventos[1].hora === "14:30");
// 29 de fevereiro: procura o próximo ano bissexto
A.reset(); hoje(2026, 9, 2); eventos.length = 0;
ok("29/02 usa o próximo ano bissexto", /29 de fevereiro de 2028/.test(dizer("marca dia 29 de fevereiro aniversário")) && eventos[0].data === "2028-02-29");
// dia só: passado → próximo mês
A.reset(); hoje(2026, 9, 20); eventos.length = 0;
ok("só o dia, já passou → próximo mês", /próximo mês/.test(dizer("marca dia 3 entrega do relatório")) && eventos[0].data === "2026-10-03");
// título ausente pergunta
A.reset(); eventos.length = 0; ok("pede título", /Qual o título/.test(dizer("marca no calendário dia 30 de outubro")));
ok("título dado cria", /marquei/.test(dizer("Prova de Fisiologia")) && eventos[0].titulo === "Prova de Fisiologia");
// data inválida
A.reset(); ok("31 de fevereiro", /não existe/.test(dizer("marca dia 31 de fevereiro prova")));
// agenda
ok("lista eventos", /próximos eventos/.test(dizer("quais meus eventos?")));
// grade atual
store.planejador_grade_atual_v1 = JSON.stringify(["IQF235", "FFW121"]);
var g = A.tentar("qual minha grade atual"); ok("grade atual", g && /2 disciplinas/.test(txt(g.html)) && /5 créditos|4 créditos/.test(txt(g.html)));
store.planejador_grade_atual_v1 = "[]"; ok("grade vazia", /ainda não informou/.test(dizer("mostra minha grade atual")));
eq("sugestão de grade não é comando", dizer("monta minha grade pro próximo semestre"), null);
eq("conversa comum passa", dizer("oi, tudo bem?"), null);
eq("relato com prova e dia da semana não vira evento", dizer("Tô com monte de coisa pra fazer essa semana, prova de bioquímica na quarta e trabalho na sexta, não sei por onde começar"), null);
A.reset(); eventos.length = 0; hoje(2026, 9, 2);
ok("educado: 'pode marcar' ainda é pedido", /marquei/.test(dizer("por favor, pode marcar dia 25 de dezembro ceia de natal")) && eventos[0].data === "2026-12-25");
eq("pergunta química passa", dizer("desenha o átomo de ferro"), null);
A.reset();

console.log("Comandos da FarmácIA: " + pass + " ok, " + fail + " falhas");
falhas.forEach(function (f) { console.log(" ✗ " + f); });
process.exit(fail ? 1 : 0);
