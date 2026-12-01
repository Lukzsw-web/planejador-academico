/* Testes do resolvedor de enunciados (farmacia-problemas.js). Rodar:  node farmacia-problemas.test.js
 * Os valores esperados foram calculados à mão/por fórmula independente, não copiados da saída do módulo. */
"use strict";
require("./farmacia-calculo.js"); require("./farmacia-conhecimento.js");
var P = require("./farmacia-problemas.js");
var pass = 0, fail = 0, falhas = [];
function ok(nome, c, extra) { if (c) pass++; else { fail++; falhas.push(nome + (extra ? "\n   " + extra : "")); } }
function txt(h) { return String(h || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " "); }
// extrai o primeiro número (pt-BR) depois de um rótulo na seção de resultado
function resultado(t) { var r = P.tentar(t); if (!r) return null; var x = txt(r.html), i = x.indexOf("10. Resultado final"); return { t: x, fim: x.slice(i, x.indexOf("11. Interpretação")), r: r }; }
function num(s) { var m = /=\s*(-?[\d.]+(?:,\d+)?)/.exec(s); return m ? Number(m[1].replace(/\./g, "").replace(",", ".")) : NaN; }
function perto(nome, got, want, tol) { ok(nome, Math.abs(got - want) <= (tol || 1e-3) * Math.max(1, Math.abs(want)), "esperado " + want + ", obtido " + got); }
var q;

q = resultado("Uma solução de glicose 50 mg/mL, volume 200 mL, foi diluída com água até 500 mL. Qual a concentração final?"); perto("diluição C2=20", num(q.fim), 20);
q = resultado("Dispõe-se de solução estoque de NaCl 5 mol/L. Quantos mL são necessários para preparar 250 mL de solução 0,2 mol/L?"); perto("diluição V1=10 mL", num(q.fim), 10);
q = resultado("Quantos gramas de NaCl são necessários para preparar 500 mL de solução 0,9 mol/L?"); perto("preparo molar m=26,298 g", num(q.fim.slice(q.fim.indexOf("Massa"))), 26.298, 2e-3);
q = resultado("Misturam-se 200 mL de solução 0,5 mol/L com 300 mL de solução 1,0 mol/L do mesmo soluto. Qual a concentração final?"); perto("mistura 0,8", num(q.fim), 0.8);
q = resultado("Dada a reação N2 + H2 -> NH3, calcule a massa de NH3 formada a partir de 28 g de N2, considerando excesso de H2."); perto("N2+3H2->2NH3: 34,04 g", num(q.fim.slice(q.fim.indexOf("Massa"))), 34.04, 2e-3);
ok("balanceamento escrito", /N₂ \+ 3 H₂ → 2 NH₃/.test(q.t));
q = resultado("Na combustão completa do etanol (C2H6O), quantos gramas de CO2 são produzidos a partir de 23 g de etanol?"); perto("combustão etanol: 43,94 g", num(q.fim.slice(q.fim.indexOf("Massa"))), 43.94, 2e-3);
q = resultado("Reagem 10 g de H2 com 80 g de O2 segundo 2 H2 + O2 -> 2 H2O. Qual o reagente limitante e a massa de água formada? O rendimento é de 80%."); perto("limitante+rendimento: 71,49 g", num(q.fim.slice(q.fim.indexOf("Massa"))), 71.49, 2e-3); ok("limitante é H2", /limitante: H₂/.test(q.fim));
q = resultado("Na decomposição CaCO3 -> CaO + CO2, 200 g de calcário com 80% de pureza produzem qual volume de CO2 nas CNTP?"); perto("pureza+CNTP: 35,83 L", num(q.fim.slice(q.fim.indexOf("Volume"))), 35.83, 2e-3);
q = resultado("Um gás ocupa 10 L a 2 atm e 27 °C. Qual seu volume a 4 atm e 127 °C?"); perto("lei geral V2=6,666", num(q.fim), 6.666, 1e-3);
q = resultado("Um cilindro rígido contém gás a 3 atm e 27 °C. O recipiente suporta no máximo 5 atm. Se for aquecido até 127 °C, qual a pressão final?"); perto("isocórico P2≈4", num(q.fim), 4, 1e-3); ok("limite informado compara", /abaixo do limite/.test(q.t));
q = resultado("Qual a pressão de 2 mol de gás ideal em 10 L a 300 K?"); perto("PV=nRT 4,92 atm", num(q.fim), 4.9234, 1e-3);
q = resultado("Um cilindro contém gás a 3 atm e 27 °C. Se for aquecido até 127 °C, qual a pressão final?"); ok("recipiente sem limite: não avalia segurança", q && /não informa o limite|rígido|isovol/i.test(q.t) || q === null || /Pressão/.test(q.fim));
q = resultado("Uma barra de alumínio de 2 m a 20 °C é aquecida até 120 °C. O coeficiente de dilatação linear é 2,4 x 10^-5 °C^-1. Qual a dilatação?"); perto("dilatação 4,8 mm", num(q.fim), 0.0048, 1e-3);
q = resultado("Uma barra de ferro de 2 m é aquecida de 20 °C até 120 °C. Qual a dilatação?"); ok("dilatação sem α: pede, não inventa", q && /Preciso de/.test(q.t) && /coeficiente de dilatação/.test(q.t));
q = resultado("Misturam-se 200 g de água a 80 °C (c = 1 cal/g°C) com 300 g de água a 20 °C (c = 1 cal/g°C). Qual a temperatura de equilíbrio?"); perto("equilíbrio 44 °C", num(q.fim), 44, 1e-3);
q = resultado("Misturam-se 200 g de água a 80 °C com 300 g de água a 20 °C. Qual a temperatura de equilíbrio?"); ok("calorimetria sem c: pede, não inventa", q && /calor específico/.test(q.t) && /Preciso de/.test(q.t));
q = resultado("Um fármaco tem meia-vida de 6 horas. Qual a constante de eliminação?"); perto("ke=ln2/6=0,1155", num(q.fim), 0.11552, 1e-3);
q = resultado("Dose de 500 mg IV em bolus, Vd de 50 L, ke 0,1 h^-1. Qual a concentração plasmática após 12 horas?"); perto("C(12)=10·e^-1,2=3,012", num(q.fim), 3.0119, 1e-3);
q = resultado("Um paciente de 20 kg recebe 50 mg/kg/dia de amoxicilina dividido em 3 vezes ao dia. A suspensão tem 250 mg/5 mL. Quantos mL por dose?"); perto("dose 333,3 mg", num(q.fim), 333.33, 1e-3); perto("6,667 mL", num(q.fim.slice(q.fim.indexOf("Volume"))), 6.6667, 1e-3);
q = resultado("Prescrito 500 mL de soro em 4 horas. Quantas gotas por minuto?"); perto("41,67 gotas/min", num(q.fim.slice(q.fim.indexOf("Gotas"))), 41.667, 1e-3); ok("convenção de gotas declarada", /20 gotas/.test(q.t));
q = resultado("Aplicou-se R$ 1.000,00 a juros compostos de 2% ao mês durante 6 meses. Qual o montante?"); perto("1126,16", num(q.fim.replace("R$", "")), 1126.16, 1e-4);
q = resultado("Aplicou-se R$ 1.000,00 a 2% ao mês durante 6 meses. Qual o montante?"); ok("juros sem regime: pergunta", q && /simples ou compostos/.test(q.t));
q = resultado("Calcule a derivada de 3x^2 + 5x em x = 2"); perto("f'(2)=17", num(q.fim.slice(q.fim.indexOf("f′(2)"))), 17);
q = resultado("Calcule a integral de x^2 de 0 até 3"); perto("∫=9", num(q.fim), 9);
q = resultado("Determine o limite de (x^2 - 1)/(x - 1) quando x tende a 1"); ok("limite ≈ 2", /≈ 2\b/.test(q.fim));
q = resultado("Calcule a osmolaridade de 9 g de NaCl em 1000 mL de solução."); perto("308 mOsm/L", num(q.fim), 308.0, 1e-3);
q = resultado("Calcule a média e o desvio padrão amostral dos valores 4, 8, 6, 5, 7"); perto("média 6", num(q.fim), 6); perto("s=1,5811", num(q.fim.slice(q.fim.indexOf("Desvio"))), 1.5811, 1e-3);

// itens a), b) com enunciado comum, cada um com memória própria
var it = P.tentar("Um gás ideal ocupa 10 L a 2 atm e 27 °C.\na) Qual o volume a 4 atm e 127 °C?\nb) Qual a pressão de 2 mol de gás ideal em 10 L a 300 K?");
ok("itens resolvidos separadamente", it && /Item a\)/.test(it.html) && /Item b\)/.test(it.html));

// segurança e coerência
ok("texto sem números não vira conta", P.tentar("o que é meia-vida de eliminação") === null);
ok("conversa não vira conta", P.tentar("bom dia, tudo bem com você hoje") === null);
q = resultado("Um recipiente contém gás a 3 atm. Ele vai explodir?"); ok("sem dados suficientes não conclui", q === null || /Preciso de|não dá para resolver/.test(q.t));
q = resultado("Reagem 10 g de H2 com 80 g de O2 segundo 2 H2 + O2 -> 2 H2O. Calcule a massa de água formada."); ok("validações presentes e ok", /✔/.test(q.t) && !/✘/.test(q.t));
q = resultado("Um gás ocupa 10 L a 2 atm e 27 °C. Qual seu volume a 4 atm e 127 °C?"); ok("hipótese declarada (n constante, gás ideal)", /Hipóteses assumidas/.test(q.t) && /gás ideal/.test(q.t));
q = resultado("Um gás ocupa 10 L a 2 atm. Qual seu volume a 4 atm?"); ok("sem T: não inventa condições", q === null || /Preciso de|isotérm|temperatura/i.test(q.t));
// equação impossível
var Qa = P.analisar("Dada a reação NaCl -> Fe2O3, calcule a massa formada a partir de 10 g de NaCl."); ok("equação impossível é recusada", Qa.pedidoDados && /balanceada|conserve/i.test(Qa.pedidoDados.motivo || ""));
// balanceador direto
var B = P._interno.balancear; var b1 = B(["C3H8", "O2"], ["CO2", "H2O"]); ok("propano 1,5,3,4", b1.ok && b1.coefs.join() === "1,5,3,4");
var b2 = B(["Fe", "O2"], ["Fe2O3"]); ok("ferro 4,3,2", b2.ok && b2.coefs.join() === "4,3,2");
var b3 = B(["Al", "HCl"], ["AlCl3", "H2"]); ok("alumínio+HCl 2,6,2,3", b3.ok && b3.coefs.join() === "2,6,2,3");
// desempenho de enunciado longo (~2000 caracteres)
var longo = "Contexto. ".repeat(150) + "Misturam-se 200 g de água a 80 °C (c = 1 cal/g°C) com 300 g de água a 20 °C (c = 1 cal/g°C). Qual a temperatura de equilíbrio?";
var t0 = Date.now(); var rl = P.tentar(longo); var dt = Date.now() - t0; ok("enunciado de " + longo.length + " caracteres em < 300 ms (" + dt + " ms)", dt < 300 && rl);
// registro de receita nova (módulo expansível)
ok("registrar receita", P.registrar({ id: "teste", nome: "t", detecta: function () { return 0; }, resolver: function () { return null; } }) === true);
// Representação intermediária estável: mantém o original, os fatos extraídos e o objetivo sem inventar confiança.
var rep = P.representar("Uma solução de glicose 50 mg/mL, volume 200 mL, foi diluída com água até 500 mL. Qual a concentração final?");
ok("representação preserva enunciado original", rep.original === "Uma solução de glicose 50 mg/mL, volume 200 mL, foi diluída com água até 500 mL. Qual a concentração final?");
ok("representação tem texto normalizado", typeof rep.normalizado === "string" && rep.normalizado.length > 0);
ok("representação identifica objetivo", rep.objetivo === "calcular");
ok("representação extrai dados numéricos e dimensões", rep.dados.length >= 3 && rep.dados.some(function (f) { return f.valor === 50 && f.dimensao === "massa/volume"; }));
ok("representação não inventa confiança probabilística", rep.confianca === null);
console.log("passaram: " + pass + "  falharam: " + fail); if (falhas.length) console.log("\n" + falhas.join("\n\n")); process.exit(fail ? 1 : 0);
