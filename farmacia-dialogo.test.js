/* Testes da camada de diálogo (parte pura, sem navegador).  Rodar:  node farmacia-dialogo.test.js
 * Carrega as bases reais de elementos e compostos; a conferência no chat completo está em farmacia-dialogo.e2e.js. */
"use strict";
global.window = global;
["farmacia-elementos", "farmacia-substancias-simples", "farmacia-quimica-base", "farmacia-quimica"].forEach(function (f) { require("./" + f + ".js"); });
var D = require("./farmacia-dialogo.js"), I = require("./farmacia-interpretacao.js"), Q = global.FarmaQuimica;
var pass = 0, fail = 0, falhas = [];
function eq(nome, got, want) { if (got === want) pass++; else { fail++; falhas.push(nome + "\n   esperado: " + JSON.stringify(want) + "\n   obtido:   " + JSON.stringify(got)); } }
function ok(nome, cond) { eq(nome, !!cond, true); }
function txt(h) { return String(h || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(); }
function re(s) { var r = D.analisar(s); return r && r.ato === "elipse" ? r.reescrito : (r ? r.ato : null); }

// 1. itens reconhecidos
eq("achar elemento", D.achar("o de ouro").map(function (e) { return e.rotulo; }).join(), "Ouro");
eq("achar composto", D.achar("a água").map(function (e) { return e.tipo; }).join(), "composto");
eq("símbolo solto não vira item", D.achar("o de a").length, 0);

// 2. elipse com o pedido anterior (o exemplo do relato: átomo de ferro -> "agora o de ouro")
D.reset(); D.lembrar({ texto: "desenha o átomo de ferro" });
eq("agora o de ouro", re("agora o de ouro"), "desenha o atomo de ouro");
eq("e o de prata?", re("e o de prata?"), "desenha o atomo de prata");
eq("e a prata", re("e a prata"), "desenha o atomo de prata");
eq("faz o mesmo com o cobre", re("faz o mesmo com o cobre"), "desenha o atomo de cobre");
eq("mesma coisa pro sódio", re("mesma coisa pro sódio"), "desenha o atomo de sodio");
eq("elemento -> composto adapta o objeto", re("e a água?"), "desenha estrutura da molecula de agua");
ok("o motor de química entende o pedido reescrito", Q.tentar(re("agora o de ouro")) && Q.tentar(re("agora o de ouro")).id === "quimica");
eq("prefixo diz o que foi entendido", D.analisar("agora o de ouro").prefixo, "Entendi como o pedido anterior, agora com Ouro.");
// erro de digitação vira sugestão, nunca aplicação
var sug = D.analisar("e o ouru?");
eq("typo: ato", sug && sug.ato, "elipse?");
ok("typo: sugere Ouro", sug && /Ouro/.test(txt(sug.resposta.html)));
ok("typo: não aplica sozinho", sug && !sug.reescrito);
// o que NÃO é elipse
eq("pergunta nova sobre o item", D.analisar("e o ouro é metal?"), null);
eq("pedido completo", D.analisar("desenha o ouro"), null);
eq("pergunta longa", D.analisar("agora me explica como funciona o mecanismo da penicilina"), null);
D.reset();
eq("sem memória não há elipse", D.analisar("agora o de ouro"), null);
// um pedido elíptico nunca vira base da memória
D.lembrar({ texto: "desenha o átomo de prata" }); D.lembrar({ texto: "faz o mesmo com o cobre" });
eq("elíptico não contamina a base", re("e a água?"), "desenha estrutura da molecula de agua");
// validade da memória: passou o limite de trocas, esquece
D.reset(); D.lembrar({ texto: "desenha o átomo de ferro" });
for (var i = 0; i < 8; i++) D.lembrar({ texto: "oi tudo bem" });
eq("memória expira", D.analisar("agora o de ouro"), null);

// 3. elipse numérica
D.reset(); D.lembrar({ texto: "quanto é 20% de 500" });
eq("e se for 30%?", re("e se for 30%?"), "quanto e 30% de 500");
eq("número sem unidade e ambíguo: não chuta", D.analisar("e se for 600?"), null);
D.reset(); D.lembrar({ texto: "converter 2,5 g em mg" });
eq("troca só o valor da unidade citada", re("agora com 4 g"), "converter 4 g em mg");

// 4. relato e pedido de opinião
D.reset();
var hist = "Ontem eu estava na biblioteca estudando farmacologia e o meu amigo disse que decorar os mecanismos de ação é inútil, que só entende quem faz exercício. Eu fiquei na dúvida porque sempre decorei. O que você acha?";
var r1 = D.analisar(hist);
eq("história + opinião: ato", r1 && r1.ato, "relato+opiniao");
ok("responde sobre decorar x entender", r1 && /memória sem entendimento/.test(txt(r1.resposta.html)));
ok("manda para a IA só o texto enxuto (<=480)", r1 && r1.ia && r1.ia.texto.length <= 480 && /O que você acha\?$/.test(r1.ia.texto));
var longo = new Array(30).join("Eu fui à aula e o professor falou sobre vários assuntos diferentes. ") + "O que você acha?";
var r2 = D.analisar(longo);
ok("relato enorme: limite respeitado e pergunta final preservada", r2 && r2.ia.texto.length <= 480 && /O que você acha\?$/.test(r2.ia.texto));
var r3 = D.analisar("tô com um monte de coisa pra fazer essa semana, prova de bioquímica na quinta e trabalho na sexta, não sei por onde começar");
eq("acúmulo de tarefas: ato", r3 && r3.ato, "relato");
ok("acúmulo: orienta priorização", r3 && /data/.test(txt(r3.resposta.html)));
var r4 = D.analisar("o que você acha disso tudo?");
eq("opinião sem objeto, com relato na memória", r4 && r4.ato, "opiniao");
ok("retoma o relato", r4 && /Voltando ao que você contou/.test(txt(r4.resposta.html)));
D.reset();
var r5 = D.analisar("o que você acha disso tudo?");
ok("opinião sem nada antes: pergunta o contexto, sem inventar", r5 && /Sobre o que você quer a minha opinião/.test(txt(r5.resposta.html)));
var r6 = D.analisar("ontem meu cachorro fugiu e eu fui atrás dele a rua toda, o que você acha que aconteceu com ele?");
ok("fora do escopo: diz com honestidade que não tem base", r6 && /não tenho base para opinar/.test(txt(r6.resposta.html)));

// 5. o que NÃO pode ser capturado (segue para os motores de sempre)
["Estou no 5º período e já fiz Farmacologia I. Quais disciplinas posso puxar?", "quanto é 20% de 500", "me explica o que é farmacocinética",
 "o que você acha da dipirona?", "qual o pré-requisito de Farmacologia II", "oi", "ontem fui no lab e o professor perguntou como se calcula a molaridade, me explica?",
 "Tenho 500 mg em 100 mL, qual é a concentração?"].forEach(function (s) { D.reset(); eq("não captura: " + s.slice(0, 40), D.analisar(s), null); });
// risco e saúde pessoal: nunca passam por aqui
["tomei 3 comprimidos ontem e fiquei tonta, o que você acha?", "estou grávida e fui tomar um remédio, o que você acha? ontem eu já tinha tomado outro",
 "eu queria sumir hoje, a semana foi horrível e eu não aguento mais, o que você acha?"].forEach(function (s) { D.reset(); eq("risco devolve null: " + s.slice(0, 30), D.analisar(s), null); });
// e a camada de interpretação trata o sofrimento forte com acolhimento
var ap = I.preparar("eu queria sumir hoje, a semana foi horrível e eu não aguento mais, o que você acha?");
ok("sofrimento com sinal de risco de vida -> acolhimento com CVV, não catálogo", ap.resposta && /188/.test(txt(ap.resposta.html)));
var pv = I.preparar("não quero mais viver, estou no 5º período");
ok("risco de vida com número também recebe acolhimento (CVV)", pv.resposta && /188/.test(txt(pv.resposta.html)));
ok("conta com 'desesperado' continua sendo conta", !I.preparar("tô desesperado, quanto é 20% de 500?").resposta);

// 6. integração com FarmaInterp: memória + elipse de ponta a ponta (sem navegador)
D.reset();
var a = I.preparar("desenha o átomo de ferro"), b = I.preparar("agora o de ouro");
eq("interp: elipse vira pedido completo", b.canonico, "desenha o atomo de ouro");
eq("interp: corpo igual ao pedido completo", b.corpo, "desenha o atomo de ouro");
eq("interp: intenção", b.intencao, "dialogo:elipse");
ok("interp: a conhecimento responde e mantém o prefixo", (function () { D.reset(); I.preparar("massa atômica do ferro"); var x = I.preparar("e do ouro?"); return x.resposta ? /Entendi como o pedido anterior/.test(txt(x.resposta.html)) && /Ouro/.test(txt(x.resposta.html)) : x.canonico === "massa atomica de ouro" || /ouro/.test(x.canonico || ""); })());
ok("interp: esclarecer aproveita o item reconhecido", /Reconheci/.test(txt(I.esclarecer("ouro ouro ferro blá").html)));
ok("interp: a base de relato não vaza para frases comuns", !I.preparar("me explica a disciplina de farmacologia").resposta);

// 7. confirmar: um "não consegui" não vira base preferencial
D.reset(); D.lembrar({ texto: "desenha o átomo de ferro" }); D.confirmar("<p>Não consegui ligar isso</p>");
eq("estado após falha ainda guarda o pedido", D.estado().pedidos, 1);

console.log("passaram: " + pass + "  falharam: " + fail);
if (fail) { console.log(falhas.join("\n")); process.exit(1); }
