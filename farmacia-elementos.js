/*
 * FarmácIA — Cadastro dos 118 elementos químicos
 * FarmaElementos v1.0.0   (independente: não depende do RDKit nem de nenhum outro módulo)
 *
 * Campos de identificação (relação fornecida pelo projeto, preservada sem alterações):
 *   z = número atômico · s = símbolo · n = nome em português.
 * Campo adicional, identificado como tal:
 *   m = massa atômica relativa (u) conforme a tabela periódica embutida no RDKit 2026.09.2 (lida por RDKit_minimal,
 *       gravada aqui para que mostrar um elemento NÃO exija carregar o RDKit). NÃO é o intervalo IUPAC atual (ex.: Cl
 *       aparece como 35,453). Quando o 6º valor é 1 (r), o elemento não tem massa atômica padrão: m é o número de
 *       massa de um isótopo, e a interface o mostra entre colchetes. Não há propriedades físicas nem estados físicos.
 *   Conferência: para os 118 itens, o RDKit confirmou que o símbolo corresponde ao número atômico gravado.
 *
 * Busca (buscar): nome (com/sem acento, variações usuais), símbolo (SÓ com a capitalização correta: "Co" é cobalto,
 * "CO" não é elemento) e número atômico (só quando se pergunta por número).
 */
(function (root) {
  'use strict';
  var BRUTO = [
  [1, "H", "Hidrogênio", 1.008],
  [2, "He", "Hélio", 4.003],
  [3, "Li", "Lítio", 6.941],
  [4, "Be", "Berílio", 9.012],
  [5, "B", "Boro", 10.812],
  [6, "C", "Carbono", 12.011],
  [7, "N", "Nitrogênio", 14.007],
  [8, "O", "Oxigênio", 15.999],
  [9, "F", "Flúor", 18.998],
  [10, "Ne", "Neônio", 20.18],
  [11, "Na", "Sódio", 22.99],
  [12, "Mg", "Magnésio", 24.305],
  [13, "Al", "Alumínio", 26.982],
  [14, "Si", "Silício", 28.086],
  [15, "P", "Fósforo", 30.974],
  [16, "S", "Enxofre", 32.067],
  [17, "Cl", "Cloro", 35.453],
  [18, "Ar", "Argônio", 39.948],
  [19, "K", "Potássio", 39.098],
  [20, "Ca", "Cálcio", 40.078],
  [21, "Sc", "Escândio", 44.956],
  [22, "Ti", "Titânio", 47.867],
  [23, "V", "Vanádio", 50.944],
  [24, "Cr", "Crômio", 51.996],
  [25, "Mn", "Manganês", 54.938],
  [26, "Fe", "Ferro", 55.845],
  [27, "Co", "Cobalto", 58.933],
  [28, "Ni", "Níquel", 58.693],
  [29, "Cu", "Cobre", 63.546],
  [30, "Zn", "Zinco", 65.39],
  [31, "Ga", "Gálio", 69.723],
  [32, "Ge", "Germânio", 72.61],
  [33, "As", "Arsênio", 74.922],
  [34, "Se", "Selênio", 78.96],
  [35, "Br", "Bromo", 79.904],
  [36, "Kr", "Criptônio", 83.8],
  [37, "Rb", "Rubídio", 85.468],
  [38, "Sr", "Estrôncio", 87.62],
  [39, "Y", "Ítrio", 88.906],
  [40, "Zr", "Zircônio", 91.224],
  [41, "Nb", "Nióbio", 92.906],
  [42, "Mo", "Molibdênio", 95.94],
  [43, "Tc", "Tecnécio", 98, 1],
  [44, "Ru", "Rutênio", 101.07],
  [45, "Rh", "Ródio", 102.906],
  [46, "Pd", "Paládio", 106.42],
  [47, "Ag", "Prata", 107.868],
  [48, "Cd", "Cádmio", 112.412],
  [49, "In", "Índio", 114.818],
  [50, "Sn", "Estanho", 118.711],
  [51, "Sb", "Antimônio", 121.76],
  [52, "Te", "Telúrio", 127.6],
  [53, "I", "Iodo", 126.904],
  [54, "Xe", "Xenônio", 131.29],
  [55, "Cs", "Césio", 132.905],
  [56, "Ba", "Bário", 137.328],
  [57, "La", "Lantânio", 138.906],
  [58, "Ce", "Cério", 140.116],
  [59, "Pr", "Praseodímio", 140.908],
  [60, "Nd", "Neodímio", 144.24],
  [61, "Pm", "Promécio", 145, 1],
  [62, "Sm", "Samário", 150.36],
  [63, "Eu", "Európio", 151.964],
  [64, "Gd", "Gadolínio", 157.25],
  [65, "Tb", "Térbio", 158.925],
  [66, "Dy", "Disprósio", 162.5],
  [67, "Ho", "Hólmio", 164.93],
  [68, "Er", "Érbio", 167.26],
  [69, "Tm", "Túlio", 168.934],
  [70, "Yb", "Itérbio", 173.04],
  [71, "Lu", "Lutécio", 174.967],
  [72, "Hf", "Háfnio", 178.49],
  [73, "Ta", "Tântalo", 180.948],
  [74, "W", "Tungstênio", 183.84],
  [75, "Re", "Rênio", 186.207],
  [76, "Os", "Ósmio", 190.23],
  [77, "Ir", "Irídio", 192.217],
  [78, "Pt", "Platina", 195.078],
  [79, "Au", "Ouro", 196.967],
  [80, "Hg", "Mercúrio", 200.59],
  [81, "Tl", "Tálio", 204.383],
  [82, "Pb", "Chumbo", 207.2],
  [83, "Bi", "Bismuto", 208.98],
  [84, "Po", "Polônio", 209, 1],
  [85, "At", "Astato", 210, 1],
  [86, "Rn", "Radônio", 222, 1],
  [87, "Fr", "Frâncio", 223, 1],
  [88, "Ra", "Rádio", 226, 1],
  [89, "Ac", "Actínio", 227, 1],
  [90, "Th", "Tório", 232.038],
  [91, "Pa", "Protactínio", 231.036],
  [92, "U", "Urânio", 238.029],
  [93, "Np", "Netúnio", 237, 1],
  [94, "Pu", "Plutônio", 244, 1],
  [95, "Am", "Amerício", 243, 1],
  [96, "Cm", "Cúrio", 247, 1],
  [97, "Bk", "Berquélio", 247, 1],
  [98, "Cf", "Califórnio", 251, 1],
  [99, "Es", "Einstênio", 252, 1],
  [100, "Fm", "Férmio", 257, 1],
  [101, "Md", "Mendelévio", 258, 1],
  [102, "No", "Nobélio", 259, 1],
  [103, "Lr", "Laurêncio", 262, 1],
  [104, "Rf", "Rutherfórdio", 267, 1],
  [105, "Db", "Dúbnio", 268, 1],
  [106, "Sg", "Seabórgio", 269, 1],
  [107, "Bh", "Bóhrio", 270, 1],
  [108, "Hs", "Hássio", 269, 1],
  [109, "Mt", "Meitnério", 278, 1],
  [110, "Ds", "Darmstádtio", 281, 1],
  [111, "Rg", "Roentgênio", 281, 1],
  [112, "Cn", "Copernício", 285, 1],
  [113, "Nh", "Nihônio", 284, 1],
  [114, "Fl", "Fleróvio", 289, 1],
  [115, "Mc", "Moscóvio", 288, 1],
  [116, "Lv", "Livermório", 293, 1],
  [117, "Ts", "Tenessino", 292, 1],
  [118, "Og", "Oganessônio", 294, 1]
  ];

  var LISTA = BRUTO.map(function (r) {
    var e = { z: r[0], s: r[1], n: r[2], m: r[3] };
    if (r[4]) e.r = true;
    return e;
  });
  var PORZ = Object.create(null), PORS = Object.create(null), PORN = Object.create(null);

  function chave(t) {
    return String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }
  // variações de grafia usuais (pt-BR/pt-PT e forma curta); nenhuma delas é nome de outro elemento
  var ALIAS = {
    azoto: 7, wolframio: 74, wolfram: 74, neon: 10, argon: 18, cripton: 36, kripton: 36, xenon: 54, radon: 86,
    aluminio: 13, magnesio: 12, antimonio: 51, estroncio: 38, hidrogenio: 1, bohrio: 107, darmstadtio: 110, roentgenio: 111
  };
  LISTA.forEach(function (e) { PORZ[e.z] = e; PORS[e.s] = e; PORN[chave(e.n)] = e; });
  Object.keys(ALIAS).forEach(function (k) { if (!PORN[k]) PORN[k] = PORZ[ALIAS[k]]; });

  function porNumero(z) { var n = typeof z === 'number' ? z : (/^\d{1,3}$/.test(String(z).trim()) ? parseInt(z, 10) : NaN); return PORZ[n] || null; }
  function porSimbolo(s) { return PORS[String(s == null ? '' : s).trim()] || null; }   // exato: respeita maiúsculas/minúsculas
  function porNome(t) { return PORN[chave(t)] || null; }

  // buscar("oxigênio") | buscar("O") | buscar("8", {numero:true}).  Devolve { tipo, elemento } ou null.
  // Um símbolo só vale com a capitalização oficial; "co" e "CO" NÃO viram cobalto.
  function buscar(consulta, opc) {
    var q = String(consulta == null ? '' : consulta).trim();
    if (!q) return null;
    var e = PORS[q];
    if (e) return { tipo: 'simbolo', elemento: e };
    e = PORN[chave(q)];
    if (e) return { tipo: 'nome', elemento: e };
    if (opc && opc.numero && /^\d{1,3}$/.test(q)) { e = PORZ[parseInt(q, 10)]; if (e) return { tipo: 'numero', elemento: e }; }
    return null;
  }

  root.FarmaElementos = {
    versao: '1.0.0',
    lista: LISTA,
    porNumero: porNumero, porSimbolo: porSimbolo, porNome: porNome, buscar: buscar, chave: chave,
    nomes: PORN, simbolos: PORS
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.FarmaElementos;
})(typeof window !== 'undefined' ? window : globalThis);
