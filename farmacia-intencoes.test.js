/* Testes do classificador local: node farmacia-intencoes.test.js */
"use strict";
var C=require("./farmacia-intencoes.js"),pass=0,fail=0;
function eq(name,got,want){if(got===want)pass++;else{fail++;console.error(name+" esperado="+want+" obtido="+got);}}
[
 ["oi","saudacao"],["eai mano","saudacao"],["me ajuda por favor","ajuda"],
 ["calcula a concentracao dessa solucao","calculo_farmaceutico"],["quanto e 20% de 500","calculo_farmaceutico"],
 ["converte 2 gramas em miligramas","conversao_unidades"],["o que e ligacao ionica","quimica"],
 ["o que e farmacocinetica","farmacologia"],["me explica esse conceito","explicacao"],
 ["faz um resumo desse texto","resumo"],["crie questoes sobre farmacologia","questoes"],
 ["crie flashcards de quimica","flashcards"],["minha grade curricular","grade_academica"],
 ["tem algum comunicado novo","comunicados"],["asdjkl xyz qwerty","desconhecida"]
].forEach(function(x){eq(x[0],C.classificar_intencao(x[0]),x[1]);});
console.log("passaram: "+pass+"; falharam: "+fail);
if(fail)process.exit(1);
