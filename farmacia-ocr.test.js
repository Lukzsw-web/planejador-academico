/* Testes das regras puras da leitura de imagens (limpeza do texto, avaliação de qualidade, escolha entre leituras).
 * Rodar:  node farmacia-ocr.test.js      A leitura em si (motor WebAssembly) é testada em farmacia-ocr.e2e.js. */
"use strict";
var O = require("./farmacia-ocr.js");
var pass = 0, fail = 0, falhas = [];
function eq(nome, got, want) { if (JSON.stringify(got) === JSON.stringify(want)) pass++; else { fail++; falhas.push(nome + "\n   esperado: " + JSON.stringify(want) + "\n   obtido:   " + JSON.stringify(got)); } }
function ln(text, confidence, words) { return { text: text, confidence: confidence, words: words }; }
function w(text, confidence) { return { text: text, confidence: confidence }; }

// limpeza
eq("junta palavra quebrada no fim da linha", O._limparTexto({ lines: [ln("o estudo da farmaco-", 90), ln("cinética é central", 90)] }), "o estudo da farmacocinética é central");
eq("hífen legítimo antes de maiúscula é mantido", O._limparTexto({ lines: [ln("anti-", 90), ln("Hipertensivo", 90)] }), "anti-\nHipertensivo");
eq("ligaduras e aspas", O._limparTexto({ lines: [ln("ﬁbra “alfa”", 90)] }), 'fibra "alfa"');
eq("linha só de símbolos sai", O._limparTexto({ lines: [ln("Questão 1", 90), ln("— = ~ |", 80), ln("Calcule a dose", 90)] }), "Questão 1\nCalcule a dose");
eq("fragmento curto e incerto sai", O._limparTexto({ lines: [ln("Calcule a dose do fármaco", 92), ln("xq wz", 20)] }), "Calcule a dose do fármaco");
eq("linha curta e incerta, mas longa o bastante, fica", O._limparTexto({ lines: [ln("Calcule a dose do fármaco", 25)] }), "Calcule a dose do fármaco");
eq("marcador lido como asterisco", O._limparTexto({ lines: [ln("* Absorção", 90), ln("• Excreção", 90)] }), "Absorção\nExcreção");
eq("marcador lido como 'e' só quando é lista (2+ linhas)", O._limparTexto({ lines: [ln("e Absorção", 90), ln("e Excreção", 90)] }), "Absorção\nExcreção");
eq("'e' de verdade não é apagado", O._limparTexto({ lines: [ln("sal e água", 90), ln("e Maria foi", 90)] }), "sal e água\ne Maria foi");
eq("palavra curta incerta (ruído) sai, a real fica",
  O._limparTexto({ lines: [ln("de ER NaCl a 0,9%", 80, [w("de", 90), w("ER", 20), w("NaCl", 88), w("a", 70), w("0,9%", 85)])] }), "de NaCl a 0,9%");
eq("número curto incerto NÃO sai (pode ser dado do problema)",
  O._limparTexto({ lines: [ln("dose de 5 mg", 70, [w("dose", 90), w("de", 90), w("5", 30), w("mg", 40)])] }), "dose de 5 mg");
eq("sem estrutura de linhas, usa o texto bruto", O._limparTexto({ text: "Linha um\n\nLinha dois\n", confidence: 90 }), "Linha um\nLinha dois");
eq("entrada vazia", O._limparTexto({}), "");
eq("entrada nula", O._limparTexto(null), "");

// avaliação
eq("texto bom", O._avaliar("Calcule a massa de NaCl necessária", 92), "ok");
eq("limite exato de confiança (70) ainda é ok", O._avaliar("Calcule a massa de NaCl necessária", 70), "ok");
eq("abaixo do limite: confere com o aluno", O._avaliar("Calcule a massa de NaCl necessária", 69), "baixa");
eq("vazio", O._avaliar("", 90), "sem-texto");
eq("quase nada", O._avaliar("a b", 95), "sem-texto");
eq("só ruído", O._avaliar("a. sa = a us - ~ . i", 95), "ilegivel");
eq("número e unidade valem como conteúdo", O._avaliar("250 mL 0,9 %", 90), "ok");

// escolha entre a leitura direta e a melhorada
function r(letrasTexto, conf) { return { texto: letrasTexto, conf: conf, letras: (letrasTexto.match(/[A-Za-zÀ-ÿ0-9]/g) || []).length }; }
var longo = "Questão 5. A dose de um fármaco é 15 mg/kg para paciente de 60 kg quantos miligramas", curto = "Questão 5. A dose de um fármaco";
eq("sombra: a leitura que reconheceu mais texto vence, mesmo com confiança menor", O._melhorDe(r(curto, 89), r(longo, 85)).texto, longo);
eq("a direta que reconheceu mais vence", O._melhorDe(r(longo, 80), r(curto, 95)).texto, longo);
eq("empate de quantidade: maior confiança", O._melhorDe(r(longo, 77), r(longo + " .", 87)).conf, 87);
eq("mais texto, mas lixo (confiança < 40): não troca", O._melhorDe(r(curto, 90), r(longo + longo, 30)).texto, curto);

console.log("passaram: " + pass + "  falharam: " + fail);
if (fail) { console.log(falhas.join("\n")); process.exit(1); }
