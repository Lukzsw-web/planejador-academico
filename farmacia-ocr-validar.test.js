/* Testes da conferência determinística do texto lido de imagens. Rodar:  node farmacia-ocr-validar.test.js
 * Cada caso exige o alerta certo (e, nos casos limpos, NENHUM alerta: sem falso positivo). Nada corrige o texto: só sinaliza. */
"use strict";
var V = require("./farmacia-ocr-validar.js");
var pass = 0, fail = 0, falhas = [];
function ok(nome, cond, extra) { if (cond) pass++; else { fail++; falhas.push(nome + (extra !== undefined ? "  -> " + JSON.stringify(extra) : "")); } }
function tipos(t, inc) { return V.validar(t, inc).alertas.map(function (a) { return a.tipo; }); }
function tem(t, tipo, trecho, grav) { return V.validar(t).alertas.some(function (a) { return a.tipo === tipo && (!trecho || a.trecho === trecho) && (!grav || a.gravidade === grav); }); }
function limpo(nome, t) { var a = V.validar(t); ok("sem alerta: " + nome, a.alertas.length === 0 && !a.precisaConfirmar, a.alertas); }

// ---- textos corretos: nenhum alerta ----
limpo("água", "A água é H2O.");
limpo("sal e glicose", "Sal NaCl, água H2O, glicose C6H12O6.");
limpo("base e ácido", "Ca(OH)2 + 2 HCl -> CaCl2 + 2 H2O");
limpo("carga", "Na+ + Cl- -> NaCl");
limpo("dose", "Administrar 500 mg a cada 8 h, 15 mg/kg, 250 mg/5 mL, 0,9% em 250 mL.");
limpo("alternativas completas", "a) 12 mL\nb) 15 mL\nc) 20 mL\nd) 25 mL");
limpo("frase comum com palavras que parecem símbolos", "Sal: use a base com cuidado; Cada dia uma dose. Nota: tabela de massa molar.");
limpo("número decimal e lista", "Diluir 2,5 g em 100 mL; 1.000 mL; 0,9% (m/v).");
limpo("lista de elementos", "Elementos: Fe, Cu, Zn e Mg.");
limpo("marcador de lista não é parêntese", "a) primeira\nb) segunda");
limpo("coeficiente antes da fórmula", "2 H2 + O2 -> 2 H2O");
limpo("magnésio com coeficiente numa reação", "2 Mg + O2 -> 2 MgO");
limpo("magnésio com coeficiente (sem seta)", "Mg + 2 HCl -> MgCl2 + H2");

// ---- subscrito lido como vírgula ----
ok("H,0 -> formula-virgula (alta)", tem("Reação 2H,0 final", "formula-virgula", "2H,0", "alta"));
ok("C,H,,06 -> formula-virgula (alta)", tem("Glicose: C,H,,06", "formula-virgula", "C,H,,06", "alta"));
ok("Ca(0H), -> zero no lugar de O (alta, com hipótese)", V.validar("Base: Ca(0H),").alertas.some(function (a) { return a.tipo === "formula-zero" && a.sugestao === "Ca(OH)"; }), V.validar("Base: Ca(0H),").alertas);
// ---- O/0 ----
ok("C6H1206 -> índice impossível, com hipótese C6H12O6", V.validar("Glicose C6H1206").alertas.some(function (a) { return a.tipo === "formula-indice" && a.sugestao === "C6H12O6" && a.gravidade === "alta"; }));
ok("C6H12O6 correto não gera alerta", V.validar("C6H12O6").alertas.length === 0);
// ---- caixa ----
ok("Nacl numa reação -> sugere NaCl (média)", V.validar("Nacl + H2O -> Na+ + Cl-").alertas.some(function (a) { return a.tipo === "formula-caixa" && a.sugestao === "NaCl" && a.gravidade === "media"; }));
ok("Nacl solto numa frase sem contexto químico: sem alerta", !tem("O Nacl foi dissolvido", "formula-caixa"));
// ---- unidades ----
ok("15 Mg/kg -> alta (Mg é magnésio)", tem("Dose de 15 Mg/kg para 60 kg", "unidade-caixa", "15 Mg/kg", "alta"));
ok("5 ML -> alta", tem("Tomar 5 ML por dia", "unidade-caixa", "5 ML", "alta"));
ok("2 Kg -> alta", tem("Peso 2 Kg", "unidade-caixa", "2 Kg", "alta"));
ok("mg minúsculo está certo", !tem("500 mg", "unidade-caixa"));
ok("'2 H2O' não vira unidade H", tipos("2 H2O + 3 H2").indexOf("unidade-caixa") < 0);
// ---- números ----
ok("1O0 mg -> letra no número (alta)", tem("Dose 1O0 mg", "numero-letra", "1O0", "alta"));
ok("l5 mL -> letra no número", tem("Tomar l5 mL", "numero-letra", "l5", "alta"));
ok("2,,5 mL -> pontuação dupla (alta)", tem("Tomar 2,,5 mL", "numero-pontuacao", "2,,5", "alta"));
ok("'Sala 10' não é número com letra", tipos("Sala 10 do prédio").indexOf("numero-letra") < 0);
// ---- estrutura ----
ok("alternativa b) faltando", tem("a) 12 mL\nc) 20 mL\nd) 25 mL", "alternativa", "b)", "media"));
ok("parêntese sem par", tipos("Calcule (a dose de 15 mg").indexOf("parenteses") >= 0);
ok("parênteses pareados: sem alerta", tipos("Calcule (a dose) de 15 mg").indexOf("parenteses") < 0);
// ---- palavras incertas do próprio OCR ----
ok("palavra incerta com número vira alerta (média)", V.validar("Tomar 60 kg", ["60"]).alertas.some(function (a) { return a.tipo === "incerta"; }));
ok("palavra incerta comum (sem número/unidade/fórmula) é ignorada", V.validar("Tomar com agua", ["agua"]).alertas.length === 0);
// ---- precisaConfirmar ----
ok("gravidade alta -> precisaConfirmar", V.validar("Dose 15 Mg/kg").precisaConfirmar === true);
ok("só média -> não trava a resposta", V.validar("a) 1\nc) 2").precisaConfirmar === false);
// ---- hipóteses e marcação nunca alteram o texto ----
ok("hipoteseCaixa: Nacl -> NaCl", V.hipoteseCaixa("Nacl") === "NaCl");
ok("hipoteseCaixa: Cacl2 -> CaCl2", V.hipoteseCaixa("Cacl2") === "CaCl2");
ok("hipoteseCaixa: sem solução devolve null", V.hipoteseCaixa("Xyz") === null);
var txt = "Dose 15 Mg/kg de <b>x</b>", al = V.validar(txt).alertas, html = V.marcar(txt, al);
ok("marcar: o trecho duvidoso fica dentro de <mark>", /<mark class="farma-duvida">15 Mg\/kg<\/mark>/.test(html), html);
ok("marcar: HTML do texto é escapado", html.indexOf("<b>") < 0 && html.indexOf("&lt;b&gt;") >= 0, html);
ok("marcar: sem alertas, só escapa", V.marcar("a < b", []) === "a &lt; b");
ok("validar não altera a string recebida", (function () { var s = "Glicose C6H1206"; V.validar(s); return s === "Glicose C6H1206"; })());
ok("validar aceita vazio/undefined", V.validar("").alertas.length === 0 && V.validar(undefined).alertas.length === 0);
// ---- fórmulas válidas ----
ok("formulaValida H2O/Ca(OH)2/C6H12O6", V.formulaValida("H2O") && V.formulaValida("Ca(OH)2") && V.formulaValida("C6H12O6"));
ok("formulaValida rejeita Xx2 e parêntese aberto", !V.formulaValida("Xx2") && !V.formulaValida("Ca(OH2"));

console.log("passaram: " + pass + "  falharam: " + fail);
if (fail) { console.log(falhas.join("\n")); process.exit(1); }
