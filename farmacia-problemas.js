/*
 * FarmácIA — Resolvedor de enunciados completos (sistema especialista offline)
 * Determinístico, 100% local, sem eval()/Function(), sem rede, sem IA generativa.
 * Camadas: (1) preparo do texto  (2) extração de fatos  (3) memória temporária da questão
 *          (4) grafo de dependências + análise dimensional  (5) receitas por área
 *          (6) validação independente  (7) resposta didática.
 * Depende de FarmaCalculo (farmacia-calculo.js, carregado antes). FarmaConhecimento é opcional.
 * API: FarmaProblemas.tentar(texto) -> { id, html, chips } | null
 *      FarmaProblemas.analisar(texto) -> objeto Q (memória temporária) para testes/depuração
 *      FarmaProblemas.registrar(receita) -> acrescenta uma receita (módulo de conhecimento expansível)
 */
(function (root) {
  "use strict";
  if (root.FarmaProblemas && root.FarmaProblemas.versao) return;
  var FC = root.FarmaCalculo;
  if (!FC || !FC._interno) return;
  var I = FC._interno, semAcento = I.semAcento, esc = I.esc, MA = I.MA, lerUn = I.lerUnidade, fmtN = FC._fmt;

  // Elementos que o motor base não conhecia (massas do pacote de conhecimento); nunca sobrescreve o que já existe.
  try {
    var KK = root.FarmaConhecimento;
    if (KK && KK.dados && KK.dados.elementos) KK.dados.elementos.forEach(function (e) { if (MA[e[1]] == null && typeof e[4] === "number") MA[e[1]] = e[4]; });
  } catch (_) { /* pacote ausente: segue só com o motor */ }

  // ======================= 1. UTILIDADES =======================
  var LIMITE_TEXTO = 8000;
  function sig(x, n) { return Number(Number(x).toPrecision(n || 12)); }
  function f6(x) { return fmtN(x, { sig: 6 }); }
  function ErroP(msg) { this.message = msg; }
  function falha(m) { throw new ErroP(m); }
  var R_ATM = 8.314462618 / 101325 * 1000;   // L·atm/(mol·K), CODATA 2018
  var R_J = 8.314462618;
  var T0 = 273.15;
  var VM_CNTP = R_ATM * T0 / 1;               // L/mol a 273,15 K e 1 atm

  // ---- dimensões: vetor de expoentes [M, L, T, N, Θ] ----
  var D = { adim: [0, 0, 0, 0, 0], massa: [1, 0, 0, 0, 0], comp: [0, 1, 0, 0, 0], tempo: [0, 0, 1, 0, 0], mol: [0, 0, 0, 1, 0], temp: [0, 0, 0, 0, 1], vol: [0, 3, 0, 0, 0] };
  function dmul(a, b) { return a.map(function (x, i) { return x + b[i]; }); }
  function ddiv(a, b) { return a.map(function (x, i) { return x - b[i]; }); }
  function dpot(a, k) { return a.map(function (x) { return x * k; }); }
  function digual(a, b) { for (var i = 0; i < 5; i++) if (a[i] !== b[i]) return false; return true; }
  D.pres = [1, -1, -2, 0, 0]; D.ener = [1, 2, -2, 0, 0];
  D.cmass = ddiv(D.massa, D.vol); D.cmol = ddiv(D.mol, D.vol); D.mm = ddiv(D.massa, D.mol);
  D.taxa = ddiv(D.adim, D.tempo); D.volt = ddiv(D.vol, D.tempo); D.massat = ddiv(D.massa, D.tempo);
  D.R = ddiv(ddiv(D.ener, D.mol), D.temp);        // J/(mol·K)
  D.cesp = ddiv(D.ener, dmul(D.massa, D.temp));  // J/(g·K)
  D.alfa = ddiv(D.adim, D.temp);
  D.dosepeso = ddiv(D.massa, D.massa);            // mg/kg: razão de massas (adimensional)
  D.dosepesot = ddiv(D.dosepeso, D.tempo);
  D.cl = D.volt;
  function nomeDim(d) {
    var nm = ["M", "L", "T", "N", "Θ"], p = [];
    for (var i = 0; i < 5; i++) if (d[i]) p.push(nm[i] + (d[i] !== 1 ? "^" + d[i] : ""));
    return p.length ? p.join("·") : "adimensional";
  }

  // ---- unidades de exibição (valores internos em g, L, mol, s, Pa, J, K) ----
  var CUSTOM = { "h⁻¹": 1 / 3600, "min⁻¹": 1 / 60, "s⁻¹": 1, "d⁻¹": 1 / 86400, "mg/kg": 1e-6, "g/kg": 1e-3, "µg/kg": 1e-9,
    "mg/kg/h": 1e-6 / 3600, "mg/kg/dia": 1e-6 / 86400, "cal/g°C": 4.184, "J/g·K": 1, "g/mol": 1, "°C⁻¹": 1, "K⁻¹": 1, "": 1, "%": 0.01, "adim": 1, "gotas": 1, "comprimidos": 1, "vezes": 1,
    "L/h/kg": 1 / 3600, "gotas/mL": 1000, "mOsm/L": 1e-3, "R$": 1, "mg/h": 1e-3 / 3600, "mg/dia": 1e-3 / 86400, "L/kg": 1e-3, "g·s/L": 1, "L·Pa/(mol·K)": 1, "L/mol": 1, "mL/min": 1e-3 / 60, "gotas/min": 1 / 60 };
  var AUTO = { massa: [["kg", 1e3], ["g", 1], ["mg", 1e-3], ["µg", 1e-6], ["ng", 1e-9]], vol: [["L", 1], ["mL", 1e-3], ["µL", 1e-6]], mol: [["mol", 1], ["mmol", 1e-3], ["µmol", 1e-6], ["nmol", 1e-9]],
    tempo: [["d", 86400], ["h", 3600], ["min", 60], ["s", 1]], cmass: [["g/L", 1], ["mg/mL", 1], ["µg/mL", 1e-3], ["ng/mL", 1e-6]] };
  function UN(r) {
    if (r === "C") return { rot: "°C", f: 1, off: T0 };
    if (r === "K") return { rot: "K", f: 1, off: 0 };
    if (r === "dC") return { rot: "°C", f: 1, off: 0 };
    if (r.indexOf("auto:") === 0) return { auto: r.slice(5), rot: "", f: 1, off: 0 };
    if (Object.prototype.hasOwnProperty.call(CUSTOM, r)) return { rot: r, f: CUSTOM[r], off: 0 };
    var u = null; try { u = lerUn(r); } catch (_) { u = null; }
    return { rot: u && u.rot ? r : r, f: u ? u.f : 1, off: 0 };
  }
  function mostrar(un, v) {   // devolve {t: "valor unidade", v: valor exibido, rot}
    var u = un;
    if (u.auto) {
      var lst = AUTO[u.auto], esc0 = lst[lst.length - 1], a = Math.abs(v);
      if (v === 0) esc0 = lst.filter(function (e) { return e[1] === 1; })[0] || lst[0];
      else for (var i = 0; i < lst.length; i++) if (a >= lst[i][1] * 0.9999999) { esc0 = lst[i]; break; }
      u = { rot: esc0[0], f: esc0[1], off: 0 };
    }
    var x = (v - (u.off || 0)) / u.f;
    if (u.rot === "R$") return { v: x, rot: "R$", t: "R$ " + fmtN(x, { dec: 2 }) };
    return { v: x, rot: u.rot, t: f6(x) + (u.rot ? " " + u.rot : "") };
  }

  // ======================= 2. GRAFO DE DEPENDÊNCIAS =======================
  function Grafo() { this.n = {}; this.ord = []; }
  Grafo.prototype.dado = function (id, o) {
    this.n[id] = { id: id, tipo: "dado", rot: o.rot, v: o.v, dim: o.dim, un: UN(o.un || ""), papel: o.papel || "fornecido", orig: o.orig || "", oculto: o.oculto };
    return this;
  };
  Grafo.prototype.calc = function (id, o) {
    this.n[id] = { id: id, tipo: "calc", rot: o.rot, usa: o.usa || [], fn: o.fn, dimFn: o.dimFn, dim: o.dim, formula: o.formula || "", subst: o.subst || o.formula || "",
      un: UN(o.un || ""), hip: o.hip, pos: o.pos, nota: o.nota };
    return this;
  };
  Grafo.prototype.val = function (id) {
    var n = this.n[id]; if (!n) falha("Nó inexistente no grafo: " + id);
    if (n.v !== undefined) return n.v;
    if (n.em) falha("Dependência circular em " + id);
    n.em = true; var a = {}, self = this;
    n.usa.forEach(function (k) { a[k] = self.val(k); });
    n.v = n.fn(a); n.em = false; this.ord.push(id);
    return n.v;
  };
  Grafo.prototype.dim = function (id) {
    var n = this.n[id], self = this;
    if (n.tipo === "dado" || !n.dimFn) return n.dim;
    var a = {}; n.usa.forEach(function (k) { a[k] = self.dim(k); });
    return n.dimFn(a);
  };
  Grafo.prototype.txt = function (id) { var n = this.n[id]; return mostrar(n.un, this.val(id)).t; };
  Grafo.prototype.sub = function (id) {
    var self = this, n = this.n[id];
    return n.subst.replace(/\{([a-zA-Z0-9_]+)\}/g, function (_, k) { return self.n[k] ? self.txt(k) : "{" + k + "}"; });
  };
  // execução + validações automáticas: dimensional, domínio numérico, sinal físico declarado
  Grafo.prototype.executar = function (alvos, Q) {
    var self = this;
    alvos.forEach(function (a) { self.val(a); });
    this.ord.forEach(function (id) {
      var n = self.n[id], v = n.v;
      if (!isFinite(v)) { Q.validacoes.push({ tipo: "matemática", ok: false, texto: n.rot + " resultou em valor indefinido ou infinito (divisão por zero ou operação fora do domínio)." }); return; }
      if (n.dim && n.dimFn) {
        var calc = self.dim(id), ok = digual(calc, n.dim);
        Q.validacoes.push({ tipo: "dimensional", ok: ok, texto: n.rot + ": [" + nomeDim(calc) + "]" + (ok ? " = dimensão esperada" : " ≠ esperada [" + nomeDim(n.dim) + "]") });
      }
      if (n.pos && v < -1e-12) Q.validacoes.push({ tipo: "física", ok: false, texto: n.rot + " saiu negativo (" + mostrar(n.un, v).t + "); matematicamente é possível, mas fisicamente indica dados incoerentes com o modelo." });
    });
  };

  // ======================= 3. PREPARO DO TEXTO E EXTRAÇÃO =======================
  var SUP = { "⁻": "-", "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9" };
  var SUBS = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9" };
  function limpar(t) {
    var s = String(t == null ? "" : t).slice(0, LIMITE_TEXTO).replace(/\r/g, "");
    s = s.replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, function (m) { return "^" + m.split("").map(function (c) { return SUP[c]; }).join(""); });
    s = s.replace(/[₀₁₂₃₄₅₆₇₈₉]/g, function (c) { return SUBS[c]; });
    s = s.replace(/[−–—]/g, "-").replace(/[⟶→⇒]/g, " -> ").replace(/⇌|⇄/g, " -> ").replace(/[ \t]+/g, " ");
    s = s.replace(/(\d)\s*[×x]\s*10\s*\^?\s*\{?(-?\d+)\}?/g, "$1 x 10^$2");
    s = s.replace(/[°º˚]\s*([Cc])\b/g, " celsius").replace(/(\d)\s*(?:°|º|˚)\s*([Ff])\b/g, "$1 f").replace(/(\d)\s*(?:graus?\s+)?celsius\b/gi, "$1 celsius").replace(/(\d)\s*kelvins?\b/gi, "$1 kelvin");
    s = s.replace(/(\d)\s+C\b(?!\w)/g, "$1 celsius").replace(/(\d)\s+K\b(?!\w)/g, "$1 kelvin");
    s = s.replace(/(\d)\s*(?:µ|μ)/g, "$1 u");
    return s;
  }
  function partirFrases(t) {
    return t.split(/\n+|[.?!;]\s+|[.?!;]$/).map(function (x) { return x.trim(); }).filter(Boolean);
  }

  // ---- fórmulas químicas ----
  var RE_FORM = /^(?:[A-Z][a-z]?\d*|\((?:[A-Z][a-z]?\d*)+\)\d*|\[(?:[A-Z][a-z]?\d*)+\]\d*)+(?:\.\d*H2O)?$/;
  function formulaValida(w) {
    if (!RE_FORM.test(w)) return false;
    try { I.parseFormula(w); return true; } catch (_) { return false; }
  }
  var NAO_FORM = /^(A|E|O|I|As|No|Se|In|Be|Co|Em|Um|Se|Na|He|Ne|Ca|Ar|Si|Al|Mg)$/;
  function limpaFase(w) { return w.replace(/\((?:s|l|g|aq)\)$/i, ""); }

  // ---- equações químicas ----
  function extrairEquacao(s) {
    var toks = s.replace(/\+/g, " + ").replace(/->/g, " -> ").replace(/\s+/g, " ").split(" "), i, k;
    var arrows = [];
    for (i = 0; i < toks.length; i++) if (toks[i] === "->" || toks[i] === "=" || toks[i] === "=>") arrows.push(i);
    function ehEsp(w) { w = limpaFase(w.replace(/[,.:;]+$/, "")); return /^[A-Z(\[]/.test(w) && formulaValida(w); }
    for (var a = 0; a < arrows.length; a++) {
      var p = arrows[a], esq = [], dir = [], j = p - 1, algo = false;
      while (j >= 0) { var w = toks[j]; if (w === "+") { esq.unshift(w); j--; } else if (ehEsp(w)) { esq.unshift(w); j--; if (j >= 0 && /^\d+$/.test(toks[j]) && (j === 0 || toks[j - 1] === "+" || !/^\d/.test(toks[j - 1]))) { esq.unshift(toks[j]); j--; } } else break; }
      var ini = j + 1; j = p + 1;
      while (j < toks.length) { var w2 = toks[j]; if (w2 === "+") { dir.push(w2); j++; } else if (/^\d+$/.test(w2) && j + 1 < toks.length && ehEsp(toks[j + 1])) { dir.push(w2); j++; } else if (ehEsp(w2)) { dir.push(w2); j++; var fimTok = w2; if (/[,.:;]$/.test(fimTok)) break; } else break; }
      var fim = j;
      var lado = function (arr) {
        var out = [], cur = null;
        for (var q = 0; q < arr.length; q++) {
          var x = arr[q];
          if (x === "+") { if (cur) out.push(cur); cur = null; continue; }
          if (/^\d+$/.test(x)) { cur = { coef: Number(x), f: null }; continue; }
          var fm = limpaFase(x.replace(/[,.:;]+$/, ""));
          if (!cur) cur = { coef: null, f: null };
          // coeficiente colado: "2H2O"
          var m = /^(\d+)([A-Z(\[].*)$/.exec(fm);
          if (m) { cur.coef = Number(m[1]); fm = m[2]; }
          cur.f = fm; out.push(cur); cur = null;
        }
        return out.filter(function (e) { return e.f; });
      };
      var L = lado(esq), Rr = lado(dir);
      if (!L.length || !Rr.length) continue;
      if (toks[p] === "=" || toks[p] === "=>") { if (L.length + Rr.length < 3 || !(esq.indexOf("+") >= 0 || dir.indexOf("+") >= 0)) continue; }
      if (!L.every(function (e) { return formulaValida(e.f); }) || !Rr.every(function (e) { return formulaValida(e.f); })) continue;
      // reconstrói o texto sem a equação (troca por marcador)
      toks.splice(ini, fim - ini, "qeqq");
      return { esq: L, dir: Rr, texto: toks.join(" ").replace(/\s+\+\s+/g, " + ") };
    }
    return null;
  }

  // ---- nomes de substâncias ----
  var EXTRA = { "gas hidrogenio": "H2", "gas oxigenio": "O2", "gas nitrogenio": "N2", "gas cloro": "Cl2", "gas amonia": "NH3", propano: "C3H8", butano: "C4H10", etano: "C2H6", octano: "C8H18",
    eteno: "C2H4", etileno: "C2H4", etino: "C2H2", acetileno: "C2H2", benzeno: "C6H6", metanol: "CH4O", "oxido de calcio": "CaO", "cal virgem": "CaO", "hidroxido de calcio": "Ca(OH)2",
    calcario: "CaCO3", "carbonato de sodio": "Na2CO3", "cloreto de prata": "AgCl", "nitrato de prata": "AgNO3", "sulfato de sodio": "Na2SO4", "peroxido de hidrogenio": "H2O2", "agua oxigenada": "H2O2",
    "dioxido de enxofre": "SO2", "monoxido de carbono": "CO", "hidroxido de potassio": "KOH", "acido fosforico": "H3PO4", "carbonato de magnesio": "MgCO3", "oxido de ferro iii": "Fe2O3",
    "sulfato de magnesio": "MgSO4", "cloreto de magnésio": "MgCl2", "acido bromidrico": "HBr", "acido fluoridrico": "HF", "iodeto de potassio": "KI", "nitrato de sodio": "NaNO3" };
  var ELEM_NOME = { carbono: "C", enxofre: "S", fosforo: "P", sodio: "Na", potassio: "K", calcio: "Ca", magnesio: "Mg", ferro: "Fe", zinco: "Zn", cobre: "Cu", aluminio: "Al", prata: "Ag", ouro: "Au",
    chumbo: "Pb", mercurio: "Hg", litio: "Li", estanho: "Sn", cloro: "Cl2", bromo: "Br2", iodo: "I2", oxigenio: "O2", nitrogenio: "N2", hidrogenio: "H2", helio: "He", "neonio": "Ne", argonio: "Ar" };
  function tabelaNomes() {
    var t = {}, k;
    for (k in ELEM_NOME) t[k] = ELEM_NOME[k];
    for (k in I.NOMES) t[k] = I.NOMES[k];
    for (k in EXTRA) t[semAcento(k)] = EXTRA[k];
    return t;
  }
  var NOMES_ALL = tabelaNomes();
  var NOMES_ORD = Object.keys(NOMES_ALL).sort(function (a, b) { return b.length - a.length; });

  // ---- extração de fatos ----
  function numRE() { return "(?:\\d+(?:\\.\\d{3})+(?:,\\d+)?|\\d+(?:[.,]\\d+)?)"; }
  var P_ESP = [
    // concentração escrita como razão "250 mg/5 mL"
    { dim: "massa/volume", re: new RegExp("(-?" + numRE() + ")\\s*(mg|mcg|ug|g)\\s*\\/\\s*(" + numRE() + ")\\s*(ml|l)\\b", "g"), mk: function (m) { var a = { mg: 1e-3, mcg: 1e-6, ug: 1e-6, g: 1 }[m[2]], b = { ml: 1e-3, l: 1 }[m[4]]; return { v: num(m[1]) * a / (num(m[3]) * b), rot: "mg/mL" }; } },
    // dose por peso (e por tempo)
    { dim: "dosepesot", re: new RegExp("(-?" + numRE() + ")\\s*(mg|mcg|ug|g)\\s*(?:\\/|por)\\s*kg\\s*(?:\\/|por|a cada|ao)\\s*(h|hora|min|dia|d)\\b", "g"), mk: function (m) { var u = { mg: 1e-6, mcg: 1e-9, ug: 1e-9, g: 1e-3 }[m[2]]; var t = { h: 3600, hora: 3600, min: 60, dia: 86400, d: 86400 }[m[3]]; return { v: num(m[1]) * u / t, rot: m[1] + " " + m[2] + "/kg/" + m[3] }; } },
    { dim: "dosepeso", re: new RegExp("(-?" + numRE() + ")\\s*(mg|mcg|ug|g|ui)\\s*(?:\\/|por)\\s*kg\\b", "g"), mk: function (m) { var u = { mg: 1e-6, mcg: 1e-9, ug: 1e-9, g: 1e-3, ui: 1e-3 }[m[2]]; return { v: num(m[1]) * u, rot: m[1] + " " + m[2] + "/kg", ui: m[2] === "ui" }; } },
    // constante de taxa
    { dim: "taxa", re: new RegExp("(-?" + numRE() + ")\\s*(h|min|s|d|dia)\\s*\\^?\\s*-\\s*1\\b", "g"), mk: function (m) { var t = { h: 3600, min: 60, s: 1, d: 86400, dia: 86400 }[m[2]]; return { v: num(m[1]) / t, rot: m[1] + " " + m[2] + "⁻¹" }; } },
    // calor específico
    { dim: "cesp", re: new RegExp("(-?" + numRE() + ")\\s*(cal|j|kcal|kj)\\s*\\/\\s*\\(?\\s*(g|kg)\\s*[.*]?\\s*(?:celsius|kelvin|k|c)\\)?", "g"), mk: function (m) { var e = { cal: 4.184, j: 1, kcal: 4184, kj: 1000 }[m[2]], ms = { g: 1, kg: 1000 }[m[3]]; return { v: num(m[1]) * e / ms, rot: m[1] + " " + m[2] + "/" + m[3] + "·K" }; } },
    // coeficiente de dilatação
    { dim: "alfa", re: new RegExp("(-?" + numRE() + ")(?:\\s*x\\s*10\\s*\\^\\s*(-?\\d+))?\\s*(?:celsius|kelvin|k|c)\\s*\\^\\s*-\\s*1\\b", "g"), mk: function (m) { return { v: num(m[1]) * (m[2] ? Math.pow(10, Number(m[2])) : 1), rot: m[1] + (m[2] ? " × 10^" + m[2] : "") + " °C⁻¹" }; } },
    { dim: "alfa", re: new RegExp("(-?" + numRE() + ")(?:\\s*x\\s*10\\s*\\^\\s*(-?\\d+))?\\s*\\/\\s*(?:celsius|kelvin|k)\\b", "g"), mk: function (m) { return { v: num(m[1]) * (m[2] ? Math.pow(10, Number(m[2])) : 1), rot: m[1] + (m[2] ? " × 10^" + m[2] : "") + " °C⁻¹" }; } }
  ];
  function num(s) { return FC._lerNumero(s); }

  // ---- recorte do que importa depois do número ("30 g de H2O") ----
  function criarQ(texto) {
    var Q = { original: String(texto == null ? "" : texto), fatos: [], especies: [], equacao: null, frases: [], pergunta: "", areas: [], hipoteses: [], faltantes: [], ambiguos: [], validacoes: [], notas: [],
      n: "", grafo: new Grafo(), resultados: [], dadosUsados: [], recipe: null };
    return Q;
  }
  function LB(k) { var r = ""; k = k + 1; while (k > 0) { k--; r = String.fromCharCode(97 + k % 26) + r; k = Math.floor(k / 26); } return r; }
  function DB(l) { var k = 0; for (var i = 0; i < l.length; i++) k = k * 26 + (l.charCodeAt(i) - 96); return k - 1; }
  function restaurar(Q, t) {
    return t.replace(/qfaz([a-z]+)/g, function (_, k) { var e = Q.especies[DB(k)]; return e ? e.f : "?"; }).replace(/qeqq/g, "[equação]");
  }

  function prepararQ(Q) {
    var s = limpar(Q.original);
    // 1) equação (antes de qualquer minúscula/acento)
    var eq = extrairEquacao(s);
    if (eq) { Q.equacao = { esq: eq.esq, dir: eq.dir }; s = eq.texto; }
    // 2) fórmulas escritas no texto -> marcadores qfazN
    function addEsp(f) { for (var q = 0; q < Q.especies.length; q++) if (Q.especies[q].f === f) return q; Q.especies.push({ f: f }); return Q.especies.length - 1; }
    if (Q.equacao) { Q.equacao.esq.concat(Q.equacao.dir).forEach(function (e) { addEsp(e.f); }); }
    var linhas = s.split(/\n/);
    var out = linhas.map(function (ln, li) {
      return ln.replace(/[A-Za-z0-9()\[\]·.]+/g, function (w, off) {
        var m = w;
        var sw = w.replace(/\((?:s|l|g|aq)\)/g, ""), ww = sw.replace(/[.,]+$/, ""), cola = sw.slice(ww.length);
        var antes = ln.slice(0, off), prev = (/([a-zA-ZÀ-ú]+)\s*$/.exec(antes) || [])[1] || "";
        var prevL = semAcento(prev);
        var comeco = /(^|[.?!:]\s*)$/.test(antes);
        var envolta = /^\(([A-Z][A-Za-z0-9]*)\)$/.exec(ww);
        if (envolta && formulaValida(envolta[1]) && (/\d/.test(envolta[1]) || (envolta[1].match(/[A-Z]/g) || []).length >= 2)) return "( qfaz" + LB(addEsp(envolta[1])) + " )" + cola;
        if (!/^[A-Z(\[]/.test(ww) || !formulaValida(ww)) return m;
        var temDig = /\d/.test(ww), grupos = (ww.match(/[A-Z]/g) || []).length;
        if (!temDig && grupos < 2) {
          // símbolo isolado: só depois de "de/do/da/elemento" e fora do começo de frase
          if (comeco || !/^(de|do|da|dos|das|elemento|metal|gas|com)$/.test(prevL) || /^(A|E|O|I|As|No|Se|In|Be|Co|Em)$/.test(ww)) return m;
        } else if (!temDig && grupos >= 2 && /^(Em|Se|No|Na|Ca|Co|As|In|Be|He|Ne|Ar|Si|Al|Mg)$/.test(ww) && comeco) return m;
        if (!temDig && /^(Na|Ca|Co|As|In|Be|He|Ne|Ar|Si|Al|Mg|No|Se)$/.test(ww) && grupos < 2 && comeco) return m;
        var k = addEsp(ww);
        return " qfaz" + LB(k) + " " + cola;
      });
    });
    s = out.join("\n");
    // 3) normaliza em minúsculas sem acento
    var n = semAcento(s).replace(/×/g, " x ").replace(/\s+/g, " ");
    // 4) nomes de substâncias -> marcadores
    NOMES_ORD.forEach(function (nm) {
      if (n.indexOf(nm) < 0) return;
      var re = new RegExp("(^|[^a-z])" + nm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(s?)(?![a-z])", "g");
      n = n.replace(re, function (m, pre) { var k = addEsp(NOMES_ALL[nm]); Q.especies[k].nome = nm; return pre + "qfaz" + LB(k) + " "; });
    });
    n = n.replace(/\bmeia[- ]?vida\b/g, "meiavida").replace(/\bmeia hora\b/g, "0.5 h").replace(/\bmeio litro\b/g, "0.5 l");
    n = n.replace(/\b(?:um|uma)\s+(vez|comprimido|comprimidos|ampola|gota|dose)\b/g, "1 $1");
    n = n.replace(/\b(um|uma|meia|meio)\b/g, function (w) { return "q" + w + "q"; });
    n = I.numerosPorExtenso(n);
    Q.n = n;
    Q.frases = partirFrases(n);
    // 5) fatos por frase
    var pos = 0;
    Q.frases.forEach(function (fr, fi) {
      var cp = fr, fatos = [];
      P_ESP.forEach(function (pe) {
        cp = cp.replace(pe.re, function () {
          var m = Array.prototype.slice.call(arguments, 0, arguments.length - 2), off = arguments[arguments.length - 2];
          var r = pe.mk(m);
          fatos.push({ v: r.v, un: { dim: pe.dim, f: 1, rot: pe.dim === "massa/volume" ? "mg/mL" : r.rot }, dim: pe.dim, ini: off, fim: off + m[0].length, rotulo: pe.dim === "massa/volume" ? m[0].trim() : r.rot, ui: r.ui });
          return new Array(m[0].length + 1).join(" ");
        });
      });
      var gen = I.quantidades(cp);
      gen.forEach(function (q) {
        var dim = q.un ? q.un.dim : null, v = q.v;
        if (dim === "temp") { var t = q.un.t; v = t === "c" ? q.v + T0 : t === "f" ? (q.v - 32) * 5 / 9 + T0 : q.v; }
        else if (q.un) v = q.v * q.un.f;
        fatos.push({ v: v, vOrig: q.v, un: q.un, dim: dim, ini: q.ini, fim: q.fim, tempC: dim === "temp" && q.un.t !== "k", rotulo: q.un ? f6(q.v) + " " + q.un.rot : f6(q.v) });
      });
      fatos.sort(function (a, b) { return a.ini - b.ini; });
      fatos.forEach(function (ft) {
        ft.tx = fr.slice(ft.ini, ft.fim); ft.frase = fi; ft.antes = fr.slice(Math.max(0, ft.ini - 45), ft.ini); ft.dep = fr.slice(ft.fim, ft.fim + 32);
        ft.origem = restaurar(Q, (fr.slice(Math.max(0, ft.ini - 14), ft.ini) + fr.slice(ft.ini, ft.fim) + fr.slice(ft.fim, ft.fim + 16)).trim());
        ft.usado = false; ft.id = Q.fatos.length; Q.fatos.push(ft);
      });
    });
    // 6) pergunta
    var rxPerg = /\b(calcul\w*|determin\w*|qual|quais|quant[oa]s?|encontr\w*|obten\w*|indiqu\w*|ache|descubra|estim\w*|expresse|resolva|derive|integre|diga|deduz\w*)\b/;
    var cands = Q.frases.filter(function (x) { return rxPerg.test(x); });
    Q.pergunta = cands.length ? cands[cands.length - 1] : Q.frases[Q.frases.length - 1] || "";
    var mp = rxPerg.exec(Q.pergunta); Q.pedido = mp ? Q.pergunta.slice(mp.index) : Q.pergunta;
    return Q;
  }

  // ---- seleção de fatos por dimensão e contexto ----
  function candidatos(Q, dim, o) {
    o = o || {};
    return Q.fatos.filter(function (f) {
      if (f.usado && !o.reusar) return false;
      if (dim && f.dim !== dim) return false;
      if (dim === null && f.dim) return false;
      if (o.nao && o.nao.test(f.antes.slice(-25) + "|" + f.dep.slice(0, 22))) return false;
      return true;
    });
  }
  function pontos(f, o) {
    var p = 0, ant = f.antes.slice(-26), dep = f.dep.slice(0, 24);
    if (o.pista) { if (o.pista.test(ant)) p += 2; if (o.pista.test(dep)) p += 1.5; }
    if (o.pistaAntes && o.pistaAntes.test(ant)) p += 2.5;
    if (o.pistaDep && o.pistaDep.test(dep)) p += 2.5;
    if (o.frase !== undefined && f.frase === o.frase) p += 0.5;
    return p;
  }
  // devolve o fato escolhido (marcando-o como usado) ou null; registra ambiguidade se empatar
  function pega(Q, dim, nome, o) {
    o = o || {};
    var c = candidatos(Q, dim, o);
    if (!c.length) return null;
    var pts = c.map(function (f) { return { f: f, p: pontos(f, o) }; }).sort(function (a, b) { return b.p - a.p || (o.ultimo ? b.f.ini - a.f.ini : a.f.ini - b.f.ini) || a.f.id - b.f.id; });
    if (o.exigePista && pts[0].p <= 0) return null;
    if (pts.length > 1 && pts[0].p === pts[1].p && pts[0].p === 0 && !o.ordem && !o.tolerante && Math.abs(pts[0].f.v - pts[1].f.v) > 1e-12) { Q.ambiguos.push(nome); }
    var esc0 = pts[0].f; esc0.usado = true; esc0.papel = nome; return esc0;
  }
  function todos(Q, dim, o) { return candidatos(Q, dim, o); }
  function tem(Q, re) { return re.test(Q.n); }

  // ---- especies mencionadas perto de um fato ----
  function especieDe(Q, fato) {
    var dep = /^\s*(?:de\s+|do\s+|da\s+|dos\s+|das\s+|d\s+)?(?:(?:gas|agua|solucao|solido|puro|pura)\s+)?qfaz([a-z]+)/.exec(fato.dep);
    if (dep) return DB(dep[1]);
    var ant = /qfaz([a-z]+)(?:[^a-z0-9]|\s)*(?:\w+\s+){0,3}$/.exec(fato.antes.slice(-28));
    if (ant && !/\b(reage|reagem|produz|produzi\w*|forma\w*|gera\w*|obt\w*)\b/.test(fato.antes.slice(-14))) return DB(ant[1]);
    return null;
  }

  // ======================= 4. AUXILIARES DAS RECEITAS =======================
  var DIMMAP = { massa: D.massa, volume: D.vol, quantidade: D.mol, tempo: D.tempo, pressao: D.pres, energia: D.ener, temp: D.temp, comprimento: D.comp, "massa/volume": D.cmass,
    "quantidade/volume": D.cmol, "volume/tempo": D.volt, "massa/tempo": D.massat, "massa/quantidade": D.mm, pct: D.adim, gotas: D.adim, "massa/massa": D.adim, taxa: D.taxa, cesp: D.cesp,
    alfa: D.alfa, dosepeso: D.dosepeso, dosepesot: D.dosepesot, farmaceutica: D.adim, "gotas/tempo": D.taxa };
  var UNESP = { dosepeso: "mg/kg", dosepesot: "mg/kg/h", taxa: "h⁻¹", cesp: "cal/g°C", alfa: "°C⁻¹" };
  function dimDe(ft) { return DIMMAP[ft.dim] || D.adim; }
  // registra um fato no grafo como dado de entrada; devolve o id
  function dF(Q, id, rot, ft, un, papel) {
    var u = un || UNESP[ft.dim] || (ft.dim === "temp" ? (ft.tempC ? "C" : "K") : ft.dim === "pct" ? "%" : (ft.un && ft.un.rot) || "");
    var v = ft.dim === "pct" ? ft.v / 100 : ft.v;
    Q.grafo.dado(id, { rot: rot, v: v, dim: dimDe(ft), un: u, papel: papel || "fornecido", orig: ft.origem });
    ft.usado = true; return id;
  }
  function dC(Q, id, rot, v, dim, un, papel, orig) { Q.grafo.dado(id, { rot: rot, v: v, dim: dim, un: un, papel: papel || "referência", orig: orig || "" }); return id; }
  function pedido(Q, lista, motivo) { return { pedido: { faltam: lista, motivo: motivo || "" } }; }
  function hip(Q, t) { if (Q.hipoteses.indexOf(t) < 0) Q.hipoteses.push(t); }
  function massaMolarF(f) { var c = I.parseFormula(f), t = 0; Object.keys(c).forEach(function (k) { t += MA[k] * c[k]; }); return t; }
  function contaAtomos(f) { return I.parseFormula(f); }
  function mdc(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { var t = b; b = a % b; a = t; } return a; }
  function mmc(a, b) { return a === 0 || b === 0 ? 0 : Math.abs(a / mdc(a, b) * b); }
  function fq(ft) { return ft.rotulo || f6(ft.v); }
  function fmtF(f) { return f.replace(/(\d+)/g, function (m) { return m; }); }
  function sub(f) { return String(f).replace(/\d+/g, function (d) { return d.split("").map(function (c) { return "₀₁₂₃₄₅₆₇₈₉"[c]; }).join(""); }); }

  // ---- balanceamento por álgebra de frações (sem aproximações em ponto flutuante) ----
  function fr(n, d) { if (d < 0) { n = -n; d = -d; } var g = mdc(n, d) || 1; return { n: n / g, d: d / g }; }
  function fadd(a, b) { return fr(a.n * b.d + b.n * a.d, a.d * b.d); }
  function fmul(a, b) { return fr(a.n * b.n, a.d * b.d); }
  function fdiv(a, b) { return fr(a.n * b.d, a.d * b.n); }
  function balancear(esq, dir) {
    var esp = esq.concat(dir), comp = esp.map(function (f) { return contaAtomos(f); }), els = [];
    comp.forEach(function (c) { Object.keys(c).forEach(function (k) { if (els.indexOf(k) < 0) els.push(k); }); });
    var nc = esp.length, nl = els.length, M = [];
    els.forEach(function (el) { var row = []; for (var j = 0; j < nc; j++) row.push(fr((comp[j][el] || 0) * (j < esq.length ? 1 : -1), 1)); M.push(row); });
    var piv = [], r = 0, c, i, j;
    for (c = 0; c < nc && r < nl; c++) {
      var p = -1; for (i = r; i < nl; i++) if (M[i][c].n !== 0) { p = i; break; }
      if (p < 0) continue;
      var tmp = M[p]; M[p] = M[r]; M[r] = tmp;
      var pv = M[r][c]; for (j = 0; j < nc; j++) M[r][j] = fdiv(M[r][j], pv);
      for (i = 0; i < nl; i++) if (i !== r && M[i][c].n !== 0) { var fct = M[i][c]; for (j = 0; j < nc; j++) M[i][j] = fadd(M[i][j], fmul(fr(-fct.n, fct.d), M[r][j])); }
      piv.push(c); r++;
    }
    var livres = []; for (c = 0; c < nc; c++) if (piv.indexOf(c) < 0) livres.push(c);
    if (livres.length === 0) return { ok: false, motivo: "Não existe combinação de coeficientes positivos que conserve todos os elementos (a equação, como escrita, não pode ser balanceada)." };
    if (livres.length > 1) return { ok: false, motivo: "A equação tem mais de uma solução de balanceamento independente (provavelmente são várias reações misturadas); preciso que você separe as reações." };
    var x = []; for (c = 0; c < nc; c++) x.push(fr(0, 1));
    x[livres[0]] = fr(1, 1);
    piv.forEach(function (pc, row) { x[pc] = fr(-M[row][livres[0]].n, M[row][livres[0]].d); });
    var L = 1; x.forEach(function (q) { L = mmc(L, q.d); });
    var ints = x.map(function (q) { return q.n * (L / q.d); });
    var g = 0; ints.forEach(function (q) { g = mdc(g, q); }); ints = ints.map(function (q) { return q / (g || 1); });
    var pos = ints.every(function (q) { return q > 0; }), neg = ints.every(function (q) { return q < 0; });
    if (neg) { ints = ints.map(function (q) { return -q; }); pos = true; }
    if (!pos) return { ok: false, motivo: "Os coeficientes que conservam os elementos não são todos positivos: alguma substância listada não participa desta reação como escrita." };
    return { ok: true, coefs: ints };
  }
  function equacaoTexto(esq, dir, c) {
    var L = esq.map(function (f, i) { return (c[i] !== 1 ? c[i] + " " : "") + sub(f); }).join(" + "), Rr = dir.map(function (f, i) { return (c[esq.length + i] !== 1 ? c[esq.length + i] + " " : "") + sub(f); }).join(" + ");
    return L + " → " + Rr;
  }

  // ======================= 5. RECEITAS =======================
  var RECEITAS = [];
  function ehConc(Q, f) {
    if (f.dim === "massa/volume" || f.dim === "quantidade/volume") return true;
    if (f.dim === "pct") return !/\b(rendiment\w*|pureza|puro|pura|impur\w*|eficien\w*|rende)\b/.test(f.antes.slice(-24) + "|" + f.dep.slice(0, 24));
    return false;
  }
  var rxFinalV = /\b(final|total|ate|obter|preparar|resultante|complet\w*|ficar|fique|chegar)\b/, rxInicV = /\b(inicial|retir\w*|alicota\w*|tomad\w*|pipet\w*|dispon\w*|tenho|possui|frasco|estoque|solucao|original|mae)\b/;
  function ctxV(f) { return f.antes.slice(-30) + "|" + f.dep.slice(0, 24); }

  // ---------- 5.1 Soluções: diluição, mistura, preparo, concentração ----------
  RECEITAS.push({
    id: "solucoes", area: "Química analítica · Farmacotécnica", nome: "Soluções e diluições",
    detecta: function (Q) {
      var n = Q.n, cf = Q.fatos.some(function (f) { return ehConc(Q, f); }), vol = Q.fatos.some(function (f) { return f.dim === "volume"; }), ms = Q.fatos.some(function (f) { return f.dim === "massa"; });
      if (/\bdilu\w*/.test(n) && (cf || vol)) return 0.9;
      if (/\bmistur\w*/.test(n) && cf) return 0.85;
      if (/\bprepar\w*/.test(n) && (cf || /\bmolar\w*\b/.test(n)) && vol) return 0.8;
      if (/\b(concentracao|molaridade|molar|ppm)\b/.test(n) && ms && vol) return 0.75;
      return 0;
    },
    resolver: function (Q) {
      if (/\bmistur\w*/.test(Q.n) && Q.fatos.filter(function (f) { return ehConc(Q, f); }).length >= 2) return mistura(Q);
      if (/\bdilu\w*/.test(Q.n)) return diluicao(Q);
      var ncs = Q.fatos.filter(function (f) { return ehConc(Q, f); });
      if (ncs.length >= 2 && ncs[0].dim === ncs[1].dim && /\b(estoque|concentrad\w*|mae)\b/.test(Q.n) && !Q.fatos.some(function (f) { return f.dim === "massa"; })) return diluicao(Q);
      return preparo(Q);
    }
  });

  function diluicao(Q) {
    var G = Q.grafo, cs = Q.fatos.filter(function (f) { return ehConc(Q, f); }), vs = Q.fatos.filter(function (f) { return f.dim === "volume"; });
    if (!cs.length) return pedido(Q, ["concentração da solução (com unidade)"], "Para uma diluição preciso ao menos da concentração inicial.");
    var dimC = cs[0].dim; cs = cs.filter(function (f) { return f.dim === dimC; });
    cs.sort(function (a, b) { return b.v - a.v; });
    var C1 = cs[0], C2 = cs.length >= 2 ? cs[cs.length - 1] : null;
    if (C2) hip(Q, "Em uma diluição a concentração diminui; por isso considerei a maior concentração como a da solução inicial (C₁) e a menor como a final (C₂).");
    // volume de água adicionada
    var vAdd = null, resto = [];
    vs.forEach(function (v) { var c = ctxV(v); if (!vAdd && /\b(adicion\w*|acrescent\w*|junt\w*|coloc\w*)\b/.test(v.antes.slice(-32)) && /\b(agua|solvente|diluente)\b/.test(v.dep.slice(0, 22) + " " + v.antes.slice(-12))) vAdd = v; else resto.push(v); });
    var V1 = null, V2 = null;
    if (resto.length >= 2) {
      var ini = resto.filter(function (v) { return rxInicV.test(ctxV(v)) && !rxFinalV.test(ctxV(v)); }), fim = resto.filter(function (v) { return rxFinalV.test(ctxV(v)); });
      V1 = ini[0] || resto[0]; V2 = fim.filter(function (v) { return v !== V1; })[0] || resto.filter(function (v) { return v !== V1; })[0];
    } else if (resto.length === 1) {
      var v0 = resto[0], c0 = ctxV(v0), pF = rxFinalV.test(c0), pI = rxInicV.test(c0) && !pF;
      if (pF && !pI) V2 = v0; else if (pI) V1 = v0;
      else if (C2 && !vAdd) { if (/\bque volume|qual (?:o )?volume (?:da|de|do) (?:solucao|estoque|concentrad\w*)|quanto (?:da|de|do) (?:solucao|estoque)\b/.test(Q.pedido)) V2 = v0; else V1 = v0; hip(Q, "O enunciado não diz se o volume citado é o inicial ou o final; considerei " + (V2 ? "o final (V₂), pois a pergunta é sobre a solução concentrada." : "o inicial (V₁).")); }
      else V1 = v0;
    }
    if (!C1) return pedido(Q, ["concentração inicial"]);
    dF(Q, "C1", "Concentração inicial C₁", C1);
    if (C2) dF(Q, "C2", "Concentração final C₂", C2);
    if (V1) dF(Q, "V1", "Volume inicial V₁", V1, "mL");
    if (V2) dF(Q, "V2", "Volume final V₂", V2, "mL");
    if (vAdd) dF(Q, "Va", "Volume de solvente adicionado", vAdd, "mL");
    var cd = dimDe(C1), alvos = [];
    function C2de(vi, vf) { return { usa: ["C1", vi, vf], fn: function (a) { return a.C1 * a[vi] / a[vf]; } }; }
    if (V1 && vAdd && !V2) {
      G.calc("V2", { rot: "Volume final V₂", usa: ["V1", "Va"], fn: function (a) { return a.V1 + a.Va; }, dimFn: function (d) { return d.V1; }, dim: D.vol, formula: "V₂ = V₁ + V_solvente", subst: "V₂ = {V1} + {Va}", un: "mL", nota: "volumes considerados aditivos" });
      hip(Q, "Volumes aditivos: V₂ = V₁ + volume de solvente (aproximação usual; misturas reais podem ter contração de volume).");
      V2 = true;
    }
    if (C1 && V1 && V2 && !C2) {
      G.calc("C2", { rot: "Concentração final C₂", usa: ["C1", "V1", "V2"], fn: function (a) { return a.C1 * a.V1 / a.V2; }, dimFn: function (d) { return ddiv(dmul(d.C1, d.V1), d.V2); }, dim: cd, formula: "C₁·V₁ = C₂·V₂  ⇒  C₂ = C₁·V₁ ÷ V₂", subst: "C₂ = {C1} × {V1} ÷ {V2}", un: C1.dim === "pct" ? "%" : C1.un.rot, pos: true });
      alvos = ["C2"];
    } else if (C1 && C2 && V1 && !V2) {
      G.calc("V2", { rot: "Volume final V₂", usa: ["C1", "V1", "C2"], fn: function (a) { return a.C1 * a.V1 / a.C2; }, dimFn: function (d) { return ddiv(dmul(d.C1, d.V1), d.C2); }, dim: D.vol, formula: "V₂ = C₁·V₁ ÷ C₂", subst: "V₂ = {C1} × {V1} ÷ {C2}", un: "mL", pos: true });
      G.calc("Va", { rot: "Volume de solvente a adicionar", usa: ["V2", "V1"], fn: function (a) { return a.V2 - a.V1; }, dimFn: function (d) { return d.V2; }, dim: D.vol, formula: "V_solvente = V₂ − V₁", subst: "V_solvente = {V2} − {V1}", un: "mL", pos: true });
      alvos = ["V2", "Va"];
    } else if (C1 && C2 && V2 && !V1) {
      G.calc("V1", { rot: "Volume da solução concentrada V₁", usa: ["C2", "V2", "C1"], fn: function (a) { return a.C2 * a.V2 / a.C1; }, dimFn: function (d) { return ddiv(dmul(d.C2, d.V2), d.C1); }, dim: D.vol, formula: "V₁ = C₂·V₂ ÷ C₁", subst: "V₁ = {C2} × {V2} ÷ {C1}", un: "mL", pos: true });
      G.calc("Va", { rot: "Volume de solvente a adicionar", usa: ["V2", "V1"], fn: function (a) { return a.V2 - a.V1; }, dimFn: function (d) { return d.V2; }, dim: D.vol, formula: "V_solvente = V₂ − V₁", subst: "V_solvente = {V2} − {V1}", un: "mL", pos: true });
      alvos = ["V1", "Va"];
    } else if (C1 && C2 && V1 && V2) {
      alvos = [];
      Q.validacoes.push({ tipo: "problema", ok: Math.abs(C1.v * V1.v - C2.v * V2.v) <= 1e-6 * Math.abs(C1.v * V1.v), texto: "Os quatro valores foram dados: conferi a conservação do soluto (C₁·V₁ = C₂·V₂)." });
      return pedido(Q, ["o que devo calcular (todos os quatro valores já foram fornecidos)"]);
    } else {
      var f = []; if (!V1 && !V2) f.push("volume (inicial ou final)"); if (!C2 && !(V1 && V2)) f.push("concentração final desejada, ou o volume final"); return pedido(Q, f.length ? f : ["mais um dado da diluição"], "A diluição segue C₁·V₁ = C₂·V₂; faltou informação para fechar a conta.");
    }
    // validação independente: soluto antes = soluto depois
    var cv = function () { return { a: G.val("C1") * G.val("V1"), b: G.val("C2") * G.val("V2") }; };
    G.executar(alvos, Q);
    try { var z = cv(); Q.validacoes.push({ tipo: "química", ok: Math.abs(z.a - z.b) <= 1e-9 * Math.max(Math.abs(z.a), 1e-300), texto: "Conservação do soluto: C₁·V₁ = " + f6(z.a) + " e C₂·V₂ = " + f6(z.b) + " (mesma quantidade de soluto antes e depois, em unidades-base)." }); } catch (_) { /* nó ausente */ }
    return { titulo: "Diluição de solução", areas: ["Química analítica", "Farmacotécnica"], pede: "o valor desconhecido da diluição", conhecimento: "Em uma diluição só se acrescenta solvente: a quantidade de soluto não muda (n = C·V).", formula: "C₁·V₁ = C₂·V₂", justificativa: "Soluto constante antes e depois ⇒ produto concentração × volume se conserva.", alvos: alvos,
      interp: "O soluto é o mesmo; o que mudou foi o volume em que ele está disperso.", limites: ["Considera volumes aditivos e soluto sem reação ou volatilização."] };
  }

  function mistura(Q) {
    var G = Q.grafo, cs = Q.fatos.filter(function (f) { return ehConc(Q, f); }), vs = Q.fatos.filter(function (f) { return f.dim === "volume"; });
    var d0 = cs[0].dim; cs = cs.filter(function (f) { return f.dim === d0; });
    if (cs.length < 2 || vs.length < 2) return pedido(Q, ["as concentrações e os volumes das duas soluções"]);
    cs = cs.slice(0, 2); vs = vs.slice(0, 2);
    hip(Q, "Mesmo soluto nas duas soluções, sem reação química, com volumes aditivos (V = V₁ + V₂).");
    hip(Q, "Associei concentração e volume pela ordem em que aparecem no texto (1ª concentração ↔ 1º volume; 2ª ↔ 2º).");
    dF(Q, "C1", "Concentração da solução 1", cs[0]); dF(Q, "V1", "Volume da solução 1", vs[0], "mL"); dF(Q, "C2", "Concentração da solução 2", cs[1]); dF(Q, "V2", "Volume da solução 2", vs[1], "mL");
    var un = cs[0].dim === "pct" ? "%" : cs[0].dim === "massa/volume" ? "auto:cmass" : "mol/L";
    G.calc("Cf", { rot: "Concentração final da mistura", usa: ["C1", "V1", "C2", "V2"], fn: function (a) { return (a.C1 * a.V1 + a.C2 * a.V2) / (a.V1 + a.V2); }, dimFn: function (d) { return ddiv(dadd(dmul(d.C1, d.V1), dmul(d.C2, d.V2)), dadd(d.V1, d.V2)); }, dim: dimDe(cs[0]), formula: "C_f = (C₁·V₁ + C₂·V₂) ÷ (V₁ + V₂)", subst: "C_f = ({C1} × {V1} + {C2} × {V2}) ÷ ({V1} + {V2})", un: un, pos: true });
    G.executar(["Cf"], Q);
    var a = G.val("C1"), b = G.val("C2"), c = G.val("Cf");
    Q.validacoes.push({ tipo: "química", ok: c >= Math.min(a, b) - 1e-12 && c <= Math.max(a, b) + 1e-12, texto: "A concentração da mistura precisa ficar entre as duas concentrações de partida (média ponderada pelos volumes)." });
    return { titulo: "Mistura de soluções do mesmo soluto", areas: ["Química analítica", "Farmacotécnica"], pede: "a concentração final da mistura", conhecimento: "A quantidade total de soluto é a soma das quantidades de cada solução; o volume total é a soma dos volumes.", formula: "C_f = (C₁V₁ + C₂V₂) ÷ (V₁ + V₂)", justificativa: "Média das concentrações ponderada pelos volumes.", alvos: ["Cf"],
      interp: "A mistura fica entre as concentrações de partida, mais perto da solução de maior volume.", limites: ["Assume volumes aditivos e ausência de reação."] };
  }
  function dadd(a, b) { if (!digual(a, b)) falha("Soma de grandezas com dimensões diferentes."); return a; }

  function preparo(Q) {
    var G = Q.grafo, n = Q.n, cs = Q.fatos.filter(function (f) { return ehConc(Q, f); }), vs = Q.fatos.filter(function (f) { return f.dim === "volume"; }), ms = Q.fatos.filter(function (f) { return f.dim === "massa"; });
    var esp = Q.especies.length ? Q.especies[0] : null;
    var pedeMassa = /\b(quant\w+ (?:de )?(?:g|gramas?|mg|massa|soluto|kg)|massa|quantos (?:g|mg|gramas?|miligramas?))\b/.test(Q.pedido), pedeMolar = /\b(mol\/l|molar|molaridade)\b/.test(Q.pedido), pedePct = /\bporcentagem|percentual|%/.test(Q.pedido) && !cs.length;
    if (cs.length && vs.length && !(ms.length && !pedeMassa)) {
      var C = cs[0], V = vs[0];
      dF(Q, "C", "Concentração desejada", C); dF(Q, "V", "Volume a preparar", V, "mL");
      if (C.dim === "massa/volume") {
        G.calc("m", { rot: "Massa de soluto", usa: ["C", "V"], fn: function (a) { return a.C * a.V; }, dimFn: function (d) { return dmul(d.C, d.V); }, dim: D.massa, formula: "m = C × V", subst: "m = {C} × {V}", un: "auto:massa", pos: true });
        G.executar(["m"], Q);
        return { titulo: "Preparo de solução: massa de soluto", areas: ["Química analítica", "Farmacotécnica"], pede: "a massa de soluto a pesar", conhecimento: "Concentração em massa por volume: C = m ÷ V.", formula: "m = C × V", justificativa: "A concentração e o volume finais fixam a massa de soluto.", alvos: ["m"], interp: "Dissolva essa massa e complete com solvente até o volume final.", limites: ["Considera soluto puro (sem fator de pureza ou de correção)."] };
      }
      if (C.dim === "quantidade/volume") {
        if (!esp) return pedido(Q, ["fórmula ou nome do soluto (para a massa molar)"], "Concentração em mol/L exige a massa molar para chegar à massa.");
        var mm = massaMolarF(esp.f);
        dC(Q, "M", "Massa molar de " + sub(esp.f), mm, D.mm, "g/mol", "referência", "tabela periódica (pacote de elementos)");
        G.calc("n", { rot: "Quantidade de matéria", usa: ["C", "V"], fn: function (a) { return a.C * a.V; }, dimFn: function (d) { return dmul(d.C, d.V); }, dim: D.mol, formula: "n = C × V", subst: "n = {C} × {V}", un: "auto:mol", pos: true });
        G.calc("m", { rot: "Massa de " + sub(esp.f), usa: ["n", "M"], fn: function (a) { return a.n * a.M; }, dimFn: function (d) { return dmul(d.n, d.M); }, dim: D.massa, formula: "m = n × M", subst: "m = {n} × {M}", un: "auto:massa", pos: true });
        G.executar(["n", "m"], Q);
        return { titulo: "Preparo de solução molar", areas: ["Química analítica", "Química geral"], pede: "a massa de " + sub(esp.f) + " necessária", conhecimento: "Molaridade (mol/L) e massa molar (g/mol).", formula: "n = C·V ;  m = n·M", justificativa: "Primeiro a quantidade de matéria que a concentração exige, depois a massa correspondente.", alvos: ["n", "m"], interp: "Pese essa massa, dissolva e complete até o volume final.", limites: ["Considera soluto puro e anidro (sem água de hidratação)."] };
      }
      // percentual: assume m/V
      if (/\b(p\/p|m\/m|em massa|massa\/massa)\b/.test(n)) return pedido(Q, ["densidade da solução (porcentagem em massa precisa dela para chegar à massa de soluto por volume)"]);
      hip(Q, "Interpretei a porcentagem como m/V (g de soluto por 100 mL de solução), a convenção usual em farmácia.");
      dC(Q, "k", "Definição de % m/V (g por 100 mL)", 1000, D.cmass, "g/L", "definição", "1 g/100 mL = 10 g/L por 1 %");
      G.calc("m", { rot: "Massa de soluto", usa: ["C", "V", "k"], fn: function (a) { return a.C * a.V * a.k; }, dimFn: function (d) { return dmul(dmul(d.C, d.V), d.k); }, dim: D.massa, formula: "m = (%/100) × V × 1000 g/L", subst: "m = {C} × {V} × {k}", un: "auto:massa", pos: true });
      G.executar(["m"], Q);
      return { titulo: "Preparo de solução percentual (m/V)", areas: ["Farmacotécnica"], pede: "a massa de soluto", conhecimento: "% m/V = gramas de soluto em 100 mL de solução.", formula: "m = (% ÷ 100) × V(mL)  [em g]", justificativa: "Cada 1 % corresponde a 1 g em 100 mL.", alvos: ["m"], interp: "Dissolva essa massa e complete com solvente até o volume final.", limites: ["Convenção m/V assumida (ver hipóteses)."] };
    }
    if (ms.length && vs.length) {
      var Mx = ms[0], Vx = vs[0];
      dF(Q, "m", "Massa de soluto", Mx); dF(Q, "V", "Volume da solução", Vx, "mL");
      if (pedeMolar || /\bmol\b/.test(Q.pedido)) {
        if (!esp) return pedido(Q, ["fórmula ou nome do soluto (para a massa molar)"]);
        dC(Q, "M", "Massa molar de " + sub(esp.f), massaMolarF(esp.f), D.mm, "g/mol", "referência", "tabela periódica");
        G.calc("n", { rot: "Quantidade de matéria", usa: ["m", "M"], fn: function (a) { return a.m / a.M; }, dimFn: function (d) { return ddiv(d.m, d.M); }, dim: D.mol, formula: "n = m ÷ M", subst: "n = {m} ÷ {M}", un: "auto:mol", pos: true });
        G.calc("C", { rot: "Concentração molar", usa: ["n", "V"], fn: function (a) { return a.n / a.V; }, dimFn: function (d) { return ddiv(d.n, d.V); }, dim: D.cmol, formula: "C = n ÷ V", subst: "C = {n} ÷ {V}", un: "mol/L", pos: true });
        G.executar(["n", "C"], Q);
        return { titulo: "Concentração molar a partir de massa e volume", areas: ["Química analítica"], pede: "a concentração em mol/L", conhecimento: "Molaridade: C = n ÷ V, com n = m ÷ M.", formula: "C = (m ÷ M) ÷ V", justificativa: "Converte a massa em mols e divide pelo volume da solução (não do solvente).", alvos: ["n", "C"], interp: "É a quantidade de matéria de soluto por litro de solução.", limites: ["Considera soluto puro."] };
      }
      G.calc("C", { rot: "Concentração em massa", usa: ["m", "V"], fn: function (a) { return a.m / a.V; }, dimFn: function (d) { return ddiv(d.m, d.V); }, dim: D.cmass, formula: "C = m ÷ V", subst: "C = {m} ÷ {V}", un: "auto:cmass", pos: true });
      G.executar(["C"], Q);
      return { titulo: "Concentração em massa por volume", areas: ["Química analítica", "Farmacotécnica"], pede: "a concentração da solução", conhecimento: "Concentração comum: C = m ÷ V.", formula: "C = m ÷ V", justificativa: "Massa de soluto dividida pelo volume final da solução.", alvos: ["C"], interp: "Quantidade de soluto presente em cada unidade de volume da solução.", limites: ["O volume usado deve ser o da solução, não o do solvente."] };
    }
    return pedido(Q, [cs.length ? "o volume da solução" : "a concentração (com unidade) ou a massa de soluto e o volume"], "Não consegui fechar o preparo com os dados informados.");
  }

  // ---------- 5.2 Estequiometria ----------
  RECEITAS.push({
    id: "estequiometria", area: "Estequiometria · Química geral", nome: "Estequiometria",
    detecta: function (Q) {
      var tem = Q.fatos.some(function (f) { return f.dim === "massa" || f.dim === "quantidade" || f.dim === "volume" || f.dim === "quantidade/volume"; });
      if (Q.equacao && tem) return 0.95;
      if (/\b(combust\w*|queima\w*)\b/.test(Q.n) && Q.especies.length && tem) return 0.9;
      if (/\b(reage\w*|reacao|reacoes|produz\w*|rendimento|limitante|pureza)\b/.test(Q.n) && Q.especies.length >= 1 && tem && !/\bdilu\w*/.test(Q.n)) return 0.6;
      return 0;
    },
    resolver: function (Q) { return estequiometria(Q); }
  });

  function estequiometria(Q) {
    var G = Q.grafo, eq = Q.equacao, esq, dir, i;
    if (eq) { esq = eq.esq.map(function (e) { return e.f; }); dir = eq.dir.map(function (e) { return e.f; }); }
    else if (/\b(combust\w*|queima\w*)\b/.test(Q.n)) {
      var x = Q.especies.filter(function (e) { try { var c = I.parseFormula(e.f); return Object.keys(c).every(function (k) { return "CHO".indexOf(k) >= 0; }) && c.C && c.H && ["CO2", "H2O", "O2"].indexOf(e.f) < 0; } catch (_) { return false; } })[0];
      if (!x) return pedido(Q, ["a equação balanceada, ou a fórmula do combustível (a combustão automática só cobre compostos de C, H e O)"]);
      esq = [x.f, "O2"]; dir = ["CO2", "H2O"];
      hip(Q, "Combustão completa: os produtos são CO₂ e H₂O (equação montada automaticamente).");
    } else return pedido(Q, ["a equação da reação (ou os reagentes e os produtos)"], "Há substâncias e quantidades, mas não vejo a reação.");
    var b = balancear(esq, dir);
    if (!b.ok) return pedido(Q, [], b.motivo);
    var co = b.coefs, nR = esq.length, esp = esq.concat(dir), M = esp.map(massaMolarF);
    if (eq) {
      var dados = eq.esq.concat(eq.dir).map(function (e) { return e.coef; });
      if (dados.some(function (c) { return c != null; }) && dados.some(function (c, k) { return (c == null ? 1 : c) !== co[k]; })) hip(Q, "Os coeficientes escritos no enunciado não balanceavam a equação; usei os coeficientes recalculados.");
    }
    // verificação independente do balanceamento (átomos e massa)
    var okAt = true, els = {};
    esp.forEach(function (f, k) { var c = contaAtomos(f); Object.keys(c).forEach(function (e) { els[e] = (els[e] || 0) + c[e] * co[k] * (k < nR ? 1 : -1); }); });
    Object.keys(els).forEach(function (e) { if (els[e] !== 0) okAt = false; });
    var mR = 0, mP = 0; esp.forEach(function (f, k) { if (k < nR) mR += co[k] * M[k]; else mP += co[k] * M[k]; });
    Q.validacoes.push({ tipo: "química", ok: okAt, texto: "Átomos de cada elemento iguais nos dois lados da equação balanceada." });
    Q.validacoes.push({ tipo: "química", ok: Math.abs(mR - mP) <= 1e-9 * mR, texto: "Lei de Lavoisier: massa dos reagentes (" + f6(mR) + " g/mol de reação) = massa dos produtos (" + f6(mP) + " g/mol de reação)." });
    Q.equacaoBal = equacaoTexto(esq, dir, co);

    // condições para gases
    var pF = Q.fatos.filter(function (f) { return f.dim === "pressao" && !f.usado; })[0], tF = Q.fatos.filter(function (f) { return f.dim === "temp" && !f.usado; })[0], vmId = null;
    function vm() {
      if (vmId) return vmId;
      if (pF && tF) {
        dF(Q, "Pg", "Pressão do gás", pF); dF(Q, "Tg", "Temperatura do gás", tF);
        dC(Q, "R", "Constante dos gases R", R_ATM * 101325, D.R, "L·Pa/(mol·K)", "constante", "CODATA 2018: R = 8,314462618 J/(mol·K)");
        G.calc("Vm", { rot: "Volume molar do gás", usa: ["R", "Tg", "Pg"], fn: function (a) { return a.R * a.Tg / a.Pg; }, dimFn: function (d) { return ddiv(dmul(d.R, d.Tg), d.Pg); }, dim: ddiv(D.vol, D.mol), formula: "V_m = R·T ÷ P", subst: "V_m = R × {Tg} ÷ {Pg}", un: "L/mol", pos: true });
        vmId = "Vm";
      } else if (/\b(cntp|tpn|condicoes normais|c\.n\.t\.p)\b/.test(Q.n)) {
        hip(Q, "CNTP: 273,15 K e 1 atm, o que dá V_m = R·T/P ≈ 22,414 L/mol (alguns livros arredondam para 22,4 L/mol).");
        dC(Q, "R", "Constante dos gases R", R_ATM * 101325, D.R, "L·Pa/(mol·K)", "constante", "CODATA 2018");
        dC(Q, "Tg", "Temperatura (CNTP)", T0, D.temp, "K", "convenção", "CNTP"); dC(Q, "Pg", "Pressão (CNTP)", 101325, D.pres, "atm", "convenção", "CNTP");
        G.calc("Vm", { rot: "Volume molar do gás (CNTP)", usa: ["R", "Tg", "Pg"], fn: function (a) { return a.R * a.Tg / a.Pg; }, dimFn: function (d) { return ddiv(dmul(d.R, d.Tg), d.Pg); }, dim: ddiv(D.vol, D.mol), formula: "V_m = R·T ÷ P", subst: "V_m = R × {Tg} ÷ {Pg}", un: "L/mol", pos: true });
        vmId = "Vm";
      }
      return vmId;
    }
    // quantidades fornecidas por substância
    var dadas = [], purF = null, rendF = null;
    Q.fatos.forEach(function (ft) {
      if (ft.dim === "pct") { var c = ft.antes.slice(-26) + "|" + ft.dep.slice(0, 26); if (/\b(pureza|puro|pura|impur\w*)\b/.test(c)) purF = ft; else if (/\b(rendiment\w*|eficien\w*|rende)\b/.test(c)) rendF = ft; }
    });
    function posDe(ft) { var k = especieDe(Q, ft); if (k == null) return -1; return esp.indexOf(Q.especies[k].f); }
    Q.fatos.forEach(function (ft) {
      if (ft.usado) return;
      if (ft.dim === "massa" || ft.dim === "quantidade" || ft.dim === "volume") { var p = posDe(ft); if (p >= 0) dadas.push({ p: p, ft: ft, tipo: ft.dim }); }
    });
    Q.fatos.filter(function (f) { return f.dim === "quantidade/volume" && !f.usado; }).forEach(function (cf) {
      var p = posDe(cf); if (p < 0) return;
      var vf = Q.fatos.filter(function (v) { return v.dim === "volume" && !v.usado && v.frase === cf.frase && !dadas.some(function (d) { return d.ft === v; }); })[0];
      if (vf) dadas.push({ p: p, ft: cf, vf: vf, tipo: "conc" });
    });
    // volumes de gás já capturados como "volume" de espécie podem ser soluções; sem espécie conhecida ficam de fora
    // alvo
    var ped = Q.pedido, kind = null;
    var outroKind = /\b(molecula\w*|atomos?|particulas|volume|litros?|mols?|quantidade de materia|gramas?|massa|quilos?|kg|mg)\b/.test(ped.replace(/\blimitante\b/g, ""));
    if (/\bsobr\w*|\b(qual|quanto|quantos)\b[^,]*\bexcesso\b/.test(ped) && !/\bconsiderando\b/.test(ped)) kind = "sobra";
    else if (/\blimitante\b/.test(ped) && !outroKind) kind = "limitante";
    else if (/\brendiment\w*/.test(ped) && !rendF) kind = "rend";
    else if (/\b(molecula\w*|atomos?|particulas)\b/.test(ped)) kind = "moleculas";
    else if (/\bvolume\b|\blitros?\b/.test(ped)) kind = "volume";
    else if (/\bmols?\b|quantidade de materia/.test(ped)) kind = "mol";
    else if (/\b(gramas?|massa|quilos?|\bkg\b|\bmg\b)\b|\bg\b/.test(ped)) kind = "massa";
    var ph = []; ped.replace(/\b(?:em )?excesso de qfaz[a-z]+/g, " ").replace(/qfaz([a-z]+)/g, function (_, k) { ph.push(esp.indexOf(Q.especies[DB(k)].f)); return ""; });
    ph = ph.filter(function (p) { return p >= 0; });
    var tgt = -1, givenIdx = dadas.map(function (d) { return d.p; });
    if (ph.length) { var outros = ph.filter(function (p) { return givenIdx.indexOf(p) < 0; }); tgt = (outros.length ? outros : ph)[0]; }
    else if (kind !== "limitante" && dir.length === 1) tgt = nR;
    if (!dadas.length) return pedido(Q, ["a quantidade (massa, mols ou volume) de pelo menos uma substância da reação"], "A reação foi balanceada (" + Q.equacaoBal + "), mas não encontrei quantidades ligadas às substâncias.");
    if (kind === null && tgt >= 0) kind = "massa";
    if (tgt < 0 && kind !== "limitante" && kind !== "rend") return pedido(Q, ["qual substância devo calcular"], "Reação balanceada: " + Q.equacaoBal);
    // pureza
    var purId = null;
    if (purF) { dF(Q, "pur", "Pureza da amostra", purF); purId = "pur"; }
    // quantidade de matéria de cada dado
    var xr = [], xp = [], rotuloEsp = function (p) { return sub(esp[p]); };
    dadas.forEach(function (d, k) {
      var p = d.p, ids = "n" + p, usar = [];
      dC(Q, "M" + p, "Massa molar de " + rotuloEsp(p), M[p], D.mm, "g/mol", "referência", "tabela periódica");
      if (d.tipo === "massa") {
        dF(Q, "m" + p, "Massa de " + rotuloEsp(p), d.ft);
        var comPur = purId && (p < nR) && (posPureza(Q, purF, esp) === p || posPureza(Q, purF, esp) < 0 && dadas.filter(function (z) { return z.tipo === "massa" && z.p < nR; })[0] === d);
        if (comPur) G.calc("mp" + p, { rot: "Massa pura de " + rotuloEsp(p), usa: ["m" + p, "pur"], fn: function (a) { return a["m" + p] * a.pur; }, dimFn: function (dd) { return dmul(dd["m" + p], dd.pur); }, dim: D.massa, formula: "m_pura = m × pureza", subst: "m_pura = {m" + p + "} × {pur}", un: "auto:massa", pos: true });
        var mid = comPur ? "mp" + p : "m" + p;
        G.calc(ids, { rot: "Quantidade de " + rotuloEsp(p), usa: [mid, "M" + p], fn: function (a) { return a[mid] / a["M" + p]; }, dimFn: function (dd) { return ddiv(dd[mid], dd["M" + p]); }, dim: D.mol, formula: "n = m ÷ M", subst: "n = {" + mid + "} ÷ {M" + p + "}", un: "auto:mol", pos: true });
      } else if (d.tipo === "quantidade") {
        Q.grafo.dado(ids, { rot: "Quantidade de " + rotuloEsp(p), v: d.ft.v, dim: D.mol, un: d.ft.un.rot, papel: "fornecido", orig: d.ft.origem }); d.ft.usado = true;
      } else if (d.tipo === "volume") {
        if (!vm()) { d.falta = true; return; }
        dF(Q, "V" + p, "Volume de " + rotuloEsp(p), d.ft);
        G.calc(ids, { rot: "Quantidade de " + rotuloEsp(p), usa: ["V" + p, "Vm"], fn: function (a) { return a["V" + p] / a.Vm; }, dimFn: function (dd) { return ddiv(dd["V" + p], dd.Vm); }, dim: D.mol, formula: "n = V ÷ V_m", subst: "n = {V" + p + "} ÷ {Vm}", un: "auto:mol", pos: true });
      } else if (d.tipo === "conc") {
        dF(Q, "C" + p, "Concentração de " + rotuloEsp(p), d.ft); dF(Q, "Vs" + p, "Volume da solução de " + rotuloEsp(p), d.vf, "mL");
        G.calc(ids, { rot: "Quantidade de " + rotuloEsp(p), usa: ["C" + p, "Vs" + p], fn: function (a) { return a["C" + p] * a["Vs" + p]; }, dimFn: function (dd) { return dmul(dd["C" + p], dd["Vs" + p]); }, dim: D.mol, formula: "n = C × V", subst: "n = {C" + p + "} × {Vs" + p + "}", un: "auto:mol", pos: true });
      }
      G.calc("x" + p, { rot: "n ÷ coeficiente de " + rotuloEsp(p), usa: [ids], fn: function (a) { return a[ids] / co[p]; }, dimFn: function (dd) { return dd[ids]; }, dim: D.mol, formula: "n ÷ coef", subst: "{" + ids + "} ÷ " + co[p], un: "auto:mol", pos: true });
      (p < nR ? xr : xp).push(p);
    });
    if (dadas.some(function (d) { return d.falta; })) return pedido(Q, ["as condições do gás (pressão e temperatura, ou 'CNTP')"], "Para converter volume de gás em quantidade de matéria preciso das condições em que o volume foi medido; não vou presumi-las.");
    var base = xr.length ? xr : xp;
    if (!xr.length && xp.length > 1) hip(Q, "Foram dadas quantidades de mais de um produto sem reagentes; usei a primeira como base.");
    var ref = xr.length ? xr : [xp[0]];
    G.calc("xi", { rot: "Avanço da reação (ξ)", usa: ref.map(function (p) { return "x" + p; }), fn: function (a) { var m = Infinity; Object.keys(a).forEach(function (k) { if (a[k] < m) m = a[k]; }); return m; }, dimFn: function (dd) { return dd["x" + ref[0]]; }, dim: D.mol, formula: ref.length > 1 ? "ξ = menor entre (n ÷ coeficiente) dos reagentes" : "ξ = n ÷ coeficiente", subst: ref.length > 1 ? "ξ = menor de " + ref.map(function (p) { return "{x" + p + "}"; }).join(", ") : "ξ = {x" + ref[0] + "}", un: "auto:mol", pos: true });
    var xiv = G.val("xi"), lim = ref.filter(function (p) { return Math.abs(G.val("x" + p) - xiv) <= 1e-12 * Math.max(1, Math.abs(xiv)); })[0];
    if (ref.length > 1) Q.extras = (Q.extras || []).concat(["Reagente limitante: " + rotuloEsp(lim) + " (menor n ÷ coeficiente). Os demais reagentes dados estão em excesso."]);
    else if (xr.length === 1 && nR > 1) hip(Q, "Só um reagente teve a quantidade informada; considerei os demais em quantidade suficiente (excesso).");
    var alvos = ["xi"], titulo = "Cálculo estequiométrico";
    if (kind === "limitante") { alvos = ["xi"]; }
    else if (kind === "rend") {
      var prod = dadas.filter(function (d) { return d.p >= nR; })[0];
      if (!prod || !xr.length) return pedido(Q, ["a quantidade real obtida do produto e as quantidades dos reagentes"], "Para o rendimento preciso comparar o obtido com o teórico.");
      G.calc("nteo", { rot: "Quantidade teórica do produto", usa: ["xi"], fn: function (a) { return a.xi * co[prod.p]; }, dimFn: function (dd) { return dd.xi; }, dim: D.mol, formula: "n_teórico = ξ × coeficiente", subst: "n_teórico = {xi} × " + co[prod.p], un: "auto:mol", pos: true });
      G.calc("rend", { rot: "Rendimento", usa: ["n" + prod.p, "nteo"], fn: function (a) { return a["n" + prod.p] / a.nteo; }, dimFn: function (dd) { return ddiv(dd["n" + prod.p], dd.nteo); }, dim: D.adim, formula: "η = n_real ÷ n_teórico", subst: "η = {n" + prod.p + "} ÷ {nteo}", un: "%", pos: true });
      alvos = ["rend"]; titulo = "Rendimento de reação";
      Q.validacoes.push({ tipo: "química", ok: G.val("rend") <= 1 + 1e-9, texto: "Rendimento real não pode superar 100 % do teórico (se passar, há dado inconsistente)." });
    } else if (kind === "sobra") {
      var r0 = tgt >= 0 && tgt < nR ? tgt : xr.filter(function (p) { return p !== lim; })[0];
      if (r0 == null || givenIdx.indexOf(r0) < 0) return pedido(Q, ["a quantidade do reagente cujo excesso quero calcular"]);
      G.calc("nsob", { rot: "Quantidade que sobra de " + rotuloEsp(r0), usa: ["n" + r0, "xi"], fn: function (a) { return a["n" + r0] - a.xi * co[r0]; }, dimFn: function (dd) { return dd["n" + r0]; }, dim: D.mol, formula: "n_sobra = n_inicial − ξ × coeficiente", subst: "n_sobra = {n" + r0 + "} − {xi} × " + co[r0], un: "auto:mol", pos: true });
      dC(Q, "Mt", "Massa molar de " + rotuloEsp(r0), M[r0], D.mm, "g/mol", "referência", "tabela periódica");
      G.calc("msob", { rot: "Massa que sobra de " + rotuloEsp(r0), usa: ["nsob", "Mt"], fn: function (a) { return a.nsob * a.Mt; }, dimFn: function (dd) { return dmul(dd.nsob, dd.Mt); }, dim: D.massa, formula: "m = n × M", subst: "m = {nsob} × {Mt}", un: "auto:massa", pos: true });
      alvos = ["nsob", "msob"]; titulo = "Reagente em excesso";
    } else {
      var t = tgt, usaN = "nt";
      G.calc("nt", { rot: "Quantidade de " + rotuloEsp(t) + (t < nR ? " consumida" : " formada"), usa: ["xi"], fn: function (a) { return a.xi * co[t]; }, dimFn: function (dd) { return dd.xi; }, dim: D.mol, formula: "n = ξ × coeficiente", subst: "n = {xi} × " + co[t], un: "auto:mol", pos: true });
      if (rendF && t >= nR) {
        dF(Q, "eta", "Rendimento da reação", rendF);
        G.calc("nr", { rot: "Quantidade real de " + rotuloEsp(t), usa: ["nt", "eta"], fn: function (a) { return a.nt * a.eta; }, dimFn: function (dd) { return dmul(dd.nt, dd.eta); }, dim: D.mol, formula: "n_real = n_teórico × η", subst: "n_real = {nt} × {eta}", un: "auto:mol", pos: true });
        usaN = "nr";
      }
      alvos = [usaN];
      if (kind === "massa") {
        dC(Q, "Mt", "Massa molar de " + rotuloEsp(t), M[t], D.mm, "g/mol", "referência", "tabela periódica");
        G.calc("mt", { rot: "Massa de " + rotuloEsp(t), usa: [usaN, "Mt"], fn: function (a) { return a[usaN] * a.Mt; }, dimFn: function (dd) { return dmul(dd[usaN], dd.Mt); }, dim: D.massa, formula: "m = n × M", subst: "m = {" + usaN + "} × {Mt}", un: "auto:massa", pos: true });
        alvos = [usaN, "mt"];
      } else if (kind === "volume") {
        if (!vm()) return pedido(Q, ["as condições do gás (pressão e temperatura, ou 'CNTP')"], "Para o volume de gás preciso das condições (P e T); não vou presumi-las.");
        G.calc("Vt", { rot: "Volume de " + rotuloEsp(t), usa: [usaN, "Vm"], fn: function (a) { return a[usaN] * a.Vm; }, dimFn: function (dd) { return dmul(dd[usaN], dd.Vm); }, dim: D.vol, formula: "V = n × V_m", subst: "V = {" + usaN + "} × {Vm}", un: "L", pos: true });
        alvos = [usaN, "Vt"]; if (Q.areas.indexOf("Gases") < 0) Q.areas.push("Gases");
      } else if (kind === "moleculas") {
        dC(Q, "NA", "Constante de Avogadro", 6.02214076e23, D.adim, "", "constante", "valor exato (SI 2019)");
        G.calc("Nt", { rot: "Número de entidades", usa: [usaN, "NA"], fn: function (a) { return a[usaN] * a.NA; }, dimFn: function (dd) { return dd[usaN]; }, dim: D.mol, formula: "N = n × N_A", subst: "N = {" + usaN + "} × N_A", un: "mol", pos: true });
        alvos = [usaN, "Nt"];
      }
      // verificação independente por razão de massas (quando só há massa pura envolvida)
      if (kind === "massa" && dadas.length === 1 && dadas[0].tipo === "massa" && !rendF && !purF) {
        var g0 = dadas[0], mg = g0.ft.v, viaRazao = mg * (co[t] * M[t]) / (co[g0.p] * M[g0.p]);
        G.executar(alvos, Q);
        var mt = G.val("mt");
        Q.validacoes.push({ tipo: "problema", ok: Math.abs(mt - viaRazao) <= 1e-9 * Math.max(1, Math.abs(viaRazao)), texto: "Segundo caminho (razão de massas: m × coef·M ÷ coef·M) dá " + f6(viaRazao) + " g, igual ao resultado do grafo." });
      }
    }
    G.executar(alvos, Q);
    Q.areas.unshift("Estequiometria");
    return { titulo: titulo, areas: ["Estequiometria", "Química geral"].concat(Q.areas.slice(1)), pede: kind === "limitante" ? "o reagente limitante" : kind === "rend" ? "o rendimento da reação" : kind === "sobra" ? "quanto sobra do reagente em excesso" : "a " + ({ massa: "massa", mol: "quantidade de matéria", volume: "volume", moleculas: "quantidade de entidades" }[kind] || "quantidade") + " de " + (tgt >= 0 ? rotuloEsp(tgt) : "—"),
      conhecimento: "Lei de Lavoisier (conservação da massa), proporção dos coeficientes e massa molar. Equação balanceada: " + Q.equacaoBal + ".", formula: "n = m ÷ M ;  n₁ ÷ coef₁ = n₂ ÷ coef₂ ;  m = n × M", justificativa: "Os coeficientes dão a proporção em mols; massas e volumes são convertidos por massa molar e volume molar.",
      alvos: alvos, interp: ref.length > 1 ? "O reagente limitante determina o quanto de produto é possível; o outro sobra." : "A proporção em mols da equação balanceada fixa quanto é consumido ou formado.", limites: ["Considera reação completa (a menos de rendimento informado) e comportamento ideal dos gases."] };
  }
  function posPureza(Q, pf, esp) { var c = pf.antes.slice(-28) + "|" + pf.dep.slice(0, 28), m = /qfaz([a-z]+)/.exec(c); if (!m) return -1; return esp.indexOf(Q.especies[DB(m[1])].f); }

  // ---------- 5.3 Gases ----------
  RECEITAS.push({
    id: "gases", area: "Gases · Físico-química", nome: "Gases",
    detecta: function (Q) {
      var np = Q.fatos.filter(function (f) { return f.dim === "pressao"; }).length, nt = Q.fatos.filter(function (f) { return f.dim === "temp"; }).length, nv = Q.fatos.filter(function (f) { return f.dim === "volume"; }).length;
      var palavra = /\b(gas|gases|gasoso|ideal|isotermic\w*|isobaric\w*|isovolum\w*|isocor\w*|boyle|charles|gay lussac|clapeyron|cilindro|balao)\b/.test(Q.n);
      if (palavra && np + nt + nv >= 2) return 0.85;
      if (np >= 1 && nt >= 1 && nv >= 1 && /\bmols?\b/.test(Q.n)) return 0.8;
      return 0;
    },
    resolver: function (Q) { return gases(Q); }
  });
  function gases(Q) {
    var G = Q.grafo, n = Q.n;
    var lim = Q.fatos.filter(function (f) { return f.dim === "pressao" && /\b(suporta\w*|resiste\w*|maxim\w*|limite|ruptura|explod\w*)\b/.test(f.antes.slice(-34) + "|" + f.dep.slice(0, 22)); })[0];
    if (lim) { lim.usado = true; lim.papel = "limite do recipiente"; }
    var Ps = Q.fatos.filter(function (f) { return f.dim === "pressao" && !f.usado; }), Ts = Q.fatos.filter(function (f) { return f.dim === "temp" && !f.usado; }), Vs = Q.fatos.filter(function (f) { return f.dim === "volume" && !f.usado; });
    var fin = /\b(final|apos|depois|novo|nova|passa|atinge|chega|resultante)\b/, ini = /\b(inicial|inicialmente|antes|ocupa|esta|encontra|contem)\b/;
    function ordem(arr) {
      if (arr.length < 2) return arr;
      var a = arr[0], b = arr[1], ca = fin.test(a.antes.slice(-30) + "|" + a.dep.slice(0, 22)), cb = fin.test(b.antes.slice(-30) + "|" + b.dep.slice(0, 22));
      return ca && !cb ? [b, a] : arr;
    }
    Ps = ordem(Ps); Ts = ordem(Ts); Vs = ordem(Vs);
    var constantes = { T: /\b(isotermic\w*|temperatura constante|mesma temperatura|temperatura permanece|constante a temperatura)\b/.test(n), P: /\b(isobaric\w*|pressao constante|mesma pressao|pressao permanece)\b/.test(n), V: /\b(isovolum\w*|isocor\w*|isometric\w*|volume constante|mesmo volume|recipiente rigido|volume permanece|rigido)\b/.test(n) };
    var dois = Ps.length >= 2 || Ts.length >= 2 || Vs.length >= 2 || (Ps.length + Ts.length + Vs.length >= 3 && (constantes.T || constantes.P || constantes.V) && !/\bmols?\b/.test(n));
    function pu(ft) { return ft.un.rot; }
    if (dois) {
      var s = { P1: Ps[0], P2: Ps[1], T1: Ts[0], T2: Ts[1], V1: Vs[0], V2: Vs[1] };
      // constantes: o estado 2 repete o 1
      ["P", "T", "V"].forEach(function (k) { if (constantes[k] && s[k + "1"] && !s[k + "2"]) s[k + "2"] = "=" ; });
      ["P", "T", "V"].forEach(function (k) { if (constantes[k] && !s[k + "1"] && !s[k + "2"]) { G.dado(k + "1", { rot: k, v: 1, dim: { P: D.pres, T: D.temp, V: D.vol }[k], un: "", oculto: true }); G.dado(k + "2", { rot: k, v: 1, dim: { P: D.pres, T: D.temp, V: D.vol }[k], un: "", oculto: true }); s[k + "1"] = s[k + "2"] = "oculto"; } });
      var rotv = { P: "Pressão", T: "Temperatura", V: "Volume" }, faltam = [];
      ["P1", "V1", "T1", "P2", "V2", "T2"].forEach(function (k) { if (!s[k]) faltam.push(k); });
      if (faltam.length > 1) return pedido(Q, faltam.map(function (k) { return rotv[k[0]] + " do estado " + k[1]; }), "A lei geral dos gases (P₁V₁/T₁ = P₂V₂/T₂) precisa de cinco dos seis valores (ou de uma transformação isotérmica/isobárica/isovolumétrica que fixe um deles).");
      if (faltam.length === 0) return pedido(Q, ["o que devo calcular (todos os seis valores já foram informados)"]);
      var alvoK = faltam[0];
      hip(Q, "Mesma quantidade de gás nos dois estados (sem vazamento) e comportamento ideal.");
      if (Ts.concat([]).length && Ts.some(function (t) { return t.tempC; })) hip(Q, "As temperaturas em °C foram convertidas para kelvin (T = θ + 273,15) antes de usar a lei dos gases.");
      var cd = { P: D.pres, T: D.temp, V: D.vol }, uni = { P: "atm", T: "K", V: "L" };
      ["P1", "V1", "T1", "P2", "V2", "T2"].forEach(function (k) {
        var ft = s[k];
        if (!ft || k === alvoK || ft === "oculto") return;
        if (ft === "=") { var o = k[0] + "1"; G.calc(k, { rot: rotv[k[0]] + " do estado 2 (constante)", usa: [o], fn: function (a) { return a[o]; }, dimFn: function (d) { return d[o]; }, dim: cd[k[0]], formula: k + " = " + o, subst: k + " = {" + o + "}", un: k[0] === "T" ? "K" : (G.n[o].un.rot || ""), pos: true }); }
        else dF(Q, k, rotv[k[0]] + " do estado " + k[1], ft, k[0] === "T" ? (ft.tempC ? "C" : "K") : undefined);
      });
      var e = alvoK;
      var K1 = { P: "P1", V: "V1", T: "T1" }, K2 = { P: "P2", V: "V2", T: "T2" }, v = e[0], est = e[1];
      var outros = ["P", "V", "T"].filter(function (x) { return x !== v; });
      // P1·V1/T1 = P2·V2/T2  ⇒ isola v no estado "est"
      var A = est === "1" ? K2 : K1, B = est === "1" ? K1 : K2;   // A = estado conhecido da mesma variável; B = estado do alvo
      var usa = [A[v], A[outros[0]], A[outros[1]], B[outros[0]], B[outros[1]]];
      // v_B = v_A · (x_B/x_A) ... onde P e V são diretamente proporcionais ao produto e T inversamente: escreve a relação P·V/T constante
      var expoente = { P: 1, V: 1, T: -1 }, vv = v;
      var fn = function (a) {
        var ca = Math.pow(a[A.P], expoente.P) * Math.pow(a[A.V], expoente.V) * Math.pow(a[A.T], expoente.T);
        var parcialB = 1; ["P", "V", "T"].forEach(function (x) { if (x !== vv) parcialB *= Math.pow(a[B[x]], expoente[x]); });
        return Math.pow(ca / parcialB, 1 / expoente[vv]);
      };
      var usaIds = [A.P, A.V, A.T, B[outros[0]], B[outros[1]]];
      G.calc(e, { rot: rotv[v] + " do estado " + est, usa: usaIds, fn: fn, dimFn: function (d) { return d[A[v]]; }, dim: cd[v], formula: "P₁·V₁ ÷ T₁ = P₂·V₂ ÷ T₂", subst: "P₁V₁/T₁ = P₂V₂/T₂ ⇒ " + e + " = (razão conservada) isolada", un: v === "T" ? (Ts[0] && Ts[0].tempC ? "C" : "K") : v === "P" ? (Ps[0] ? pu(Ps[0]) : "atm") : (Vs[0] ? pu(Vs[0]) : "L"), pos: true });
      G.executar([e], Q);
      var vals = {}; ["P1", "V1", "T1", "P2", "V2", "T2"].forEach(function (k) { vals[k] = G.n[k] ? G.val(k) : undefined; });
      var c1 = vals.P1 * vals.V1 / vals.T1, c2 = vals.P2 * vals.V2 / vals.T2;
      Q.validacoes.push({ tipo: "física", ok: Math.abs(c1 - c2) <= 1e-9 * Math.max(Math.abs(c1), 1e-300), texto: "Verificação: P₁V₁/T₁ = " + f6(c1) + " e P₂V₂/T₂ = " + f6(c2) + " (iguais, como exige n constante)." });
      if (vals.T1 <= 0 || vals.T2 <= 0) Q.validacoes.push({ tipo: "física", ok: false, texto: "Temperatura absoluta não positiva: incompatível com o modelo de gás ideal." });
      if (lim && v === "P") { var pf = G.val(e), ok = pf <= lim.v; Q.alertas = (Q.alertas || []).concat([ok ? "A pressão final (" + G.txt(e) + ") fica abaixo do limite informado para o recipiente (" + fq(lim) + ")." : "ATENÇÃO: a pressão final (" + G.txt(e) + ") ULTRAPASSA o limite informado para o recipiente (" + fq(lim) + ")."]); }
      else if (!lim && /\b(recipiente|cilindro|botijao|tanque|lata|frasco)\b/.test(n)) Q.alertas = (Q.alertas || []).concat(["O enunciado não informa o limite de pressão do recipiente; por isso não avalio se é seguro."]);
      var nomeL = { P1: "pressão inicial", P2: "pressão final", V1: "volume inicial", V2: "volume final", T1: "temperatura inicial", T2: "temperatura final" };
      return { titulo: "Transformação de gás ideal (lei geral dos gases)", areas: ["Físico-química", "Física (termologia)"], pede: "a " + nomeL[e].replace("volume", "volume").replace(/^a /, ""), conhecimento: "Gás ideal com quantidade fixa: P·V÷T permanece constante (Boyle, Charles e Gay-Lussac combinados). Temperaturas em kelvin.", formula: "P₁V₁ ÷ T₁ = P₂V₂ ÷ T₂", justificativa: "Mesma quantidade de gás em dois estados ⇒ a razão PV/T se conserva.", alvos: [e],
        interp: "O resultado vale se o gás se comportar como ideal e a quantidade for a mesma nos dois estados.", limites: ["Gás real fora de baixas pressões/altas temperaturas pode desviar do modelo ideal."] };
    }
    // estado único: PV = nRT
    var nF = Q.fatos.filter(function (f) { return f.dim === "quantidade" && !f.usado; })[0], mF = Q.fatos.filter(function (f) { return f.dim === "massa" && !f.usado; })[0], esp = Q.especies[0];
    var P = Ps[0], T = Ts[0], V = Vs[0], ids = [];
    dC(Q, "R", "Constante dos gases R", R_ATM * 101325, D.R, "L·Pa/(mol·K)", "constante", "CODATA 2018: R = 8,314462618 J/(mol·K)");
    if (nF) dF(Q, "n", "Quantidade de gás", nF, "mol");
    else if (mF && esp) { dF(Q, "m", "Massa de gás", mF); dC(Q, "M", "Massa molar de " + sub(esp.f), massaMolarF(esp.f), D.mm, "g/mol", "referência", "tabela periódica"); G.calc("n", { rot: "Quantidade de gás", usa: ["m", "M"], fn: function (a) { return a.m / a.M; }, dimFn: function (d) { return ddiv(d.m, d.M); }, dim: D.mol, formula: "n = m ÷ M", subst: "n = {m} ÷ {M}", un: "auto:mol", pos: true }); }
    var falt = [];
    if (P) dF(Q, "P", "Pressão", P); if (T) dF(Q, "T", "Temperatura", T, T.tempC ? "C" : "K"); if (V) dF(Q, "V", "Volume", V);
    var tem = { n: !!G.n.n, P: !!P, V: !!V, T: !!T };
    var ausentes = Object.keys(tem).filter(function (k) { return !tem[k]; });
    if (ausentes.length !== 1) return pedido(Q, ausentes.map(function (k) { return { n: "quantidade de gás (mols, ou massa e substância)", P: "pressão", V: "volume", T: "temperatura" }[k]; }), "PV = nRT precisa de três das quatro grandezas (P, V, T, n) para achar a quarta.");
    var alvo = ausentes[0];
    if (T && T.tempC) hip(Q, "Temperatura em °C convertida para kelvin (T = θ + 273,15).");
    hip(Q, "Comportamento de gás ideal (PV = nRT).");
    var forms = {
      P: { usa: ["n", "R", "T", "V"], fn: function (a) { return a.n * a.R * a.T / a.V; }, dimFn: function (d) { return ddiv(dmul(dmul(d.n, d.R), d.T), d.V); }, dim: D.pres, formula: "P = n·R·T ÷ V", un: "atm" },
      V: { usa: ["n", "R", "T", "P"], fn: function (a) { return a.n * a.R * a.T / a.P; }, dimFn: function (d) { return ddiv(dmul(dmul(d.n, d.R), d.T), d.P); }, dim: D.vol, formula: "V = n·R·T ÷ P", un: "L" },
      T: { usa: ["P", "V", "n", "R"], fn: function (a) { return a.P * a.V / (a.n * a.R); }, dimFn: function (d) { return ddiv(dmul(d.P, d.V), dmul(d.n, d.R)); }, dim: D.temp, formula: "T = P·V ÷ (n·R)", un: "K" },
      n: { usa: ["P", "V", "R", "T"], fn: function (a) { return a.P * a.V / (a.R * a.T); }, dimFn: function (d) { return ddiv(dmul(d.P, d.V), dmul(d.R, d.T)); }, dim: D.mol, formula: "n = P·V ÷ (R·T)", un: "auto:mol" }
    }[alvo];
    G.calc("alvo", { rot: { P: "Pressão", V: "Volume", T: "Temperatura", n: "Quantidade de gás" }[alvo], usa: forms.usa, fn: forms.fn, dimFn: forms.dimFn, dim: forms.dim, formula: forms.formula + "   (R em L·Pa/(mol·K))", subst: forms.formula + " com os valores acima", un: forms.un, pos: true });
    G.executar(["alvo"], Q);
    var r = G.val("alvo"), p = alvo === "P" ? r : G.val("P"), vv2 = alvo === "V" ? r : G.val("V"), tt = alvo === "T" ? r : G.val("T"), nn = alvo === "n" ? r : G.val("n");
    Q.validacoes.push({ tipo: "física", ok: Math.abs(p * vv2 - nn * G.val("R") * tt) <= 1e-9 * Math.max(Math.abs(p * vv2), 1e-300), texto: "Verificação: P·V = " + f6(p * vv2) + " e n·R·T = " + f6(nn * G.val("R") * tt) + " (em L·Pa)." });
    if (lim && alvo === "P") { var okl = r <= lim.v; Q.alertas = (Q.alertas || []).concat([okl ? "A pressão calculada fica abaixo do limite informado (" + fq(lim) + ")." : "ATENÇÃO: a pressão calculada ULTRAPASSA o limite informado do recipiente (" + fq(lim) + ")."]); }
    else if (!lim && /\b(recipiente|cilindro|botijao|tanque)\b/.test(n)) Q.alertas = (Q.alertas || []).concat(["O enunciado não informa o limite de pressão do recipiente; não avalio segurança."]);
    return { titulo: "Equação de estado do gás ideal", areas: ["Físico-química", "Física"], pede: { P: "a pressão", V: "o volume", T: "a temperatura", n: "a quantidade de gás" }[alvo], conhecimento: "Gás ideal: PV = nRT, com T em kelvin.", formula: "P·V = n·R·T", justificativa: "Um estado único com n conhecido ou calculável pede a equação de estado.", alvos: ["alvo"], interp: "Vale para gás ideal; valores extremos de P ou T podem exigir modelo de gás real.", limites: ["Modelo de gás ideal."] };
  }

  // ---------- 5.4 Calorimetria e dilatação térmica ----------
  RECEITAS.push({
    id: "calor", area: "Física (termologia)", nome: "Calorimetria",
    detecta: function (Q) {
      var tem = Q.fatos.some(function (f) { return f.dim === "cesp"; }), pal = /\b(calor especifico|calorimetr\w*|equilibrio termico|temperatura de equilibrio|quantidade de calor|calor sensivel|capacidade termica)\b/.test(Q.n);
      if (pal && Q.fatos.some(function (f) { return f.dim === "temp" || f.dim === "massa" || f.dim === "energia"; })) return 0.85;
      if (tem && Q.fatos.some(function (f) { return f.dim === "massa"; })) return 0.75;
      return 0;
    },
    resolver: function (Q) { return calor(Q); }
  });
  function calor(Q) {
    var G = Q.grafo, ms = Q.fatos.filter(function (f) { return f.dim === "massa"; }), cs = Q.fatos.filter(function (f) { return f.dim === "cesp"; }), ts = Q.fatos.filter(function (f) { return f.dim === "temp"; }), es = Q.fatos.filter(function (f) { return f.dim === "energia"; });
    var cal = cs.some(function (c) { return /cal/.test(c.rotulo); }) || es.some(function (e) { return /cal/.test(e.rotulo); }), ue = cal ? "cal" : "J";
    if (/\bequilibrio termico|mistur\w*|temperatura de equilibrio|temperatura final da mistura\b/.test(Q.n) && ms.length >= 2) {
      if (cs.length < 2 || ts.length < 2) return pedido(Q, [cs.length < 2 ? "calor específico de cada corpo (não vou presumir valores de tabela)" : "temperatura inicial de cada corpo"], "No equilíbrio térmico Q₁ + Q₂ = 0 precisa de m, c e T inicial dos dois corpos.");
      hip(Q, "Sistema isolado, sem mudança de estado e sem perdas de calor para o ambiente.");
      dF(Q, "m1", "Massa do corpo 1", ms[0]); dF(Q, "c1", "Calor específico do corpo 1", cs[0]); dF(Q, "T1", "Temperatura inicial do corpo 1", ts[0], ts[0].tempC ? "C" : "K");
      dF(Q, "m2", "Massa do corpo 2", ms[1]); dF(Q, "c2", "Calor específico do corpo 2", cs[1]); dF(Q, "T2", "Temperatura inicial do corpo 2", ts[1], ts[1].tempC ? "C" : "K");
      G.calc("Teq", { rot: "Temperatura de equilíbrio", usa: ["m1", "c1", "T1", "m2", "c2", "T2"], fn: function (a) { return (a.m1 * a.c1 * a.T1 + a.m2 * a.c2 * a.T2) / (a.m1 * a.c1 + a.m2 * a.c2); }, dimFn: function (d) { return ddiv(dadd(dmul(dmul(d.m1, d.c1), d.T1), dmul(dmul(d.m2, d.c2), d.T2)), dadd(dmul(d.m1, d.c1), dmul(d.m2, d.c2))); }, dim: D.temp, formula: "Q₁ + Q₂ = 0  ⇒  T_eq = (m₁c₁T₁ + m₂c₂T₂) ÷ (m₁c₁ + m₂c₂)", subst: "T_eq = ({m1}·{c1}·{T1} + {m2}·{c2}·{T2}) ÷ ({m1}·{c1} + {m2}·{c2})", un: ts[0].tempC ? "C" : "K", pos: true });
      G.executar(["Teq"], Q);
      var te = G.val("Teq"), lo = Math.min(G.val("T1"), G.val("T2")), hi = Math.max(G.val("T1"), G.val("T2"));
      Q.validacoes.push({ tipo: "física", ok: te >= lo - 1e-9 && te <= hi + 1e-9, texto: "A temperatura de equilíbrio deve ficar entre as duas temperaturas iniciais." });
      var q1 = G.val("m1") * G.val("c1") * (te - G.val("T1")), q2 = G.val("m2") * G.val("c2") * (te - G.val("T2"));
      Q.validacoes.push({ tipo: "física", ok: Math.abs(q1 + q2) <= 1e-9 * Math.max(Math.abs(q1), Math.abs(q2), 1e-300), texto: "Conservação de energia: Q₁ + Q₂ = " + f6((q1 + q2) / (cal ? 4.184 : 1)) + " " + ue + " (≈ 0)." });
      return { titulo: "Equilíbrio térmico entre dois corpos", areas: ["Física (termologia)"], pede: "a temperatura de equilíbrio", conhecimento: "Calor sensível Q = m·c·ΔT e conservação de energia em sistema isolado.", formula: "Q₁ + Q₂ = 0", justificativa: "O calor cedido por um corpo é recebido pelo outro.", alvos: ["Teq"], interp: "O corpo de maior capacidade térmica (m·c) puxa a temperatura final para perto da sua.", limites: ["Sem mudança de fase e sem trocas com o ambiente."] };
    }
    if (!cs.length) return pedido(Q, ["calor específico do material (com unidade, por exemplo cal/g·°C)"], "Q = m·c·ΔT precisa do calor específico; não vou presumir valores de tabela.");
    if (!ms.length && !es.length) return pedido(Q, ["a massa"]);
    var c = cs[0]; dF(Q, "c", "Calor específico", c);
    var pedeQ = /\b(calor|quantidade de calor|energia)\b/.test(Q.pedido) && !/\btemperatura (final|de equilibrio)\b/.test(Q.pedido), pedeTf = /\btemperatura (final|de equilibrio)|quantos graus|qual (sera )?a temperatura\b/.test(Q.pedido);
    if (es.length && ms.length && ts.length >= 1 && (pedeTf || ts.length === 1)) {
      dF(Q, "m", "Massa", ms[0]); dF(Q, "Q", "Calor recebido", es[0], ue);
      var tI = ts[0]; dF(Q, "Ti", "Temperatura inicial", tI, tI.tempC ? "C" : "K");
      G.calc("dT", { rot: "Variação de temperatura", usa: ["Q", "m", "c"], fn: function (a) { return a.Q / (a.m * a.c); }, dimFn: function (d) { return ddiv(d.Q, dmul(d.m, d.c)); }, dim: D.temp, formula: "ΔT = Q ÷ (m·c)", subst: "ΔT = {Q} ÷ ({m} × {c})", un: "dC" });
      G.calc("Tf", { rot: "Temperatura final", usa: ["Ti", "dT"], fn: function (a) { return a.Ti + a.dT; }, dimFn: function (d) { return d.Ti; }, dim: D.temp, formula: "T_f = T_i + ΔT", subst: "T_f = {Ti} + {dT}", un: tI.tempC ? "C" : "K" });
      G.executar(["dT", "Tf"], Q);
      return { titulo: "Temperatura final por calor sensível", areas: ["Física (termologia)"], pede: "a temperatura final", conhecimento: "Q = m·c·ΔT.", formula: "ΔT = Q ÷ (m·c)", justificativa: "Calor recebido, massa e calor específico fixam a variação de temperatura.", alvos: ["dT", "Tf"], interp: "Vale enquanto não houver mudança de estado físico.", limites: ["Sem mudança de fase; c considerado constante na faixa."] };
    }
    if (ms.length && ts.length >= 2) {
      dF(Q, "m", "Massa", ms[0]); dF(Q, "Ti", "Temperatura inicial", ts[0], ts[0].tempC ? "C" : "K"); dF(Q, "Tf", "Temperatura final", ts[1], ts[1].tempC ? "C" : "K");
      G.calc("dT", { rot: "Variação de temperatura", usa: ["Tf", "Ti"], fn: function (a) { return a.Tf - a.Ti; }, dimFn: function (d) { return d.Tf; }, dim: D.temp, formula: "ΔT = T_f − T_i", subst: "ΔT = {Tf} − {Ti}", un: "dC" });
      G.calc("Qc", { rot: "Quantidade de calor", usa: ["m", "c", "dT"], fn: function (a) { return a.m * a.c * a.dT; }, dimFn: function (d) { return dmul(dmul(d.m, d.c), d.dT); }, dim: D.ener, formula: "Q = m·c·ΔT", subst: "Q = {m} × {c} × {dT}", un: ue });
      G.executar(["Qc"], Q);
      return { titulo: "Calor sensível (Q = m·c·ΔT)", areas: ["Física (termologia)"], pede: "a quantidade de calor", conhecimento: "Calor sensível: troca de energia que altera a temperatura sem mudar de fase.", formula: "Q = m·c·ΔT", justificativa: "Há massa, calor específico e duas temperaturas.", alvos: ["Qc"], interp: "Q positivo = calor recebido; negativo = calor cedido.", limites: ["Sem mudança de fase; c constante na faixa."] };
    }
    if (ms.length && es.length && ts.length === 0) {
      dF(Q, "m", "Massa", ms[0]); dF(Q, "Q", "Calor trocado", es[0], ue);
      G.calc("dT", { rot: "Variação de temperatura", usa: ["Q", "m", "c"], fn: function (a) { return a.Q / (a.m * a.c); }, dimFn: function (d) { return ddiv(d.Q, dmul(d.m, d.c)); }, dim: D.temp, formula: "ΔT = Q ÷ (m·c)", subst: "ΔT = {Q} ÷ ({m} × {c})", un: "dC" });
      G.executar(["dT"], Q);
      return { titulo: "Variação de temperatura", areas: ["Física (termologia)"], pede: "a variação de temperatura", conhecimento: "Q = m·c·ΔT.", formula: "ΔT = Q ÷ (m·c)", justificativa: "Isolando ΔT.", alvos: ["dT"], interp: "Sem mudança de fase.", limites: ["c constante."] };
    }
    if (ts.length >= 2 && es.length && !ms.length) {
      dF(Q, "Q", "Calor", es[0], ue); dF(Q, "Ti", "Temperatura inicial", ts[0], ts[0].tempC ? "C" : "K"); dF(Q, "Tf", "Temperatura final", ts[1], ts[1].tempC ? "C" : "K");
      G.calc("dT", { rot: "Variação de temperatura", usa: ["Tf", "Ti"], fn: function (a) { return a.Tf - a.Ti; }, dimFn: function (d) { return d.Tf; }, dim: D.temp, formula: "ΔT = T_f − T_i", subst: "ΔT = {Tf} − {Ti}", un: "dC" });
      G.calc("m", { rot: "Massa", usa: ["Q", "c", "dT"], fn: function (a) { return a.Q / (a.c * a.dT); }, dimFn: function (d) { return ddiv(d.Q, dmul(d.c, d.dT)); }, dim: D.massa, formula: "m = Q ÷ (c·ΔT)", subst: "m = {Q} ÷ ({c} × {dT})", un: "auto:massa", pos: true });
      G.executar(["m"], Q);
      return { titulo: "Massa por calor sensível", areas: ["Física (termologia)"], pede: "a massa", conhecimento: "Q = m·c·ΔT.", formula: "m = Q ÷ (c·ΔT)", justificativa: "Isolando m.", alvos: ["m"], interp: "Sem mudança de fase.", limites: ["c constante."] };
    }
    return pedido(Q, ["massa, temperaturas (inicial e final) ou o calor trocado"], "Faltam dados para Q = m·c·ΔT.");
  }

  RECEITAS.push({
    id: "dilatacao", area: "Física (termologia)", nome: "Dilatação térmica",
    detecta: function (Q) { return /\b(dilata\w*|dilatacao|coeficiente de dilatacao)\b/.test(Q.n) && Q.fatos.length >= 2 ? 0.9 : 0; },
    resolver: function (Q) {
      var G = Q.grafo, n = Q.n, al = Q.fatos.filter(function (f) { return f.dim === "alfa"; })[0], ts = Q.fatos.filter(function (f) { return f.dim === "temp"; }), L = Q.fatos.filter(function (f) { return f.dim === "comprimento"; })[0], Vf = Q.fatos.filter(function (f) { return f.dim === "volume"; })[0];
      var vol = /\b(volumetric\w*|volume|liquido)\b/.test(n) && !L, sup = /\b(superficial|area)\b/.test(n) && !L;
      var coef = vol ? "γ" : sup ? "β" : "α", mult = vol ? 3 : sup ? 2 : 1;
      if (!al) return pedido(Q, ["coeficiente de dilatação do material (com unidade, por exemplo 1,2 × 10^-5 °C⁻¹)"], "Não vou presumir valores de tabela para materiais; informe o coeficiente.");
      var base = vol ? Vf : L;
      if (!base) return pedido(Q, [vol ? "volume inicial" : "comprimento inicial"]);
      if (ts.length < 2) return pedido(Q, ["as duas temperaturas (inicial e final) ou a variação de temperatura"]);
      dF(Q, "a", "Coeficiente de dilatação linear α", al); dF(Q, "X0", vol ? "Volume inicial" : "Comprimento inicial", base, base.un.rot);
      dF(Q, "Ti", "Temperatura inicial", ts[0], ts[0].tempC ? "C" : "K"); dF(Q, "Tf", "Temperatura final", ts[1], ts[1].tempC ? "C" : "K");
      if (vol || sup) hip(Q, "Coeficiente fornecido interpretado como linear (α); " + (vol ? "γ = 3α" : "β = 2α") + " para sólido isotrópico. Se o valor dado já for " + coef + ", use-o diretamente.");
      G.calc("dT", { rot: "Variação de temperatura", usa: ["Tf", "Ti"], fn: function (x) { return x.Tf - x.Ti; }, dimFn: function (d) { return d.Tf; }, dim: D.temp, formula: "ΔT = T_f − T_i", subst: "ΔT = {Tf} − {Ti}", un: "dC" });
      var dimX = vol ? D.vol : D.comp, un0 = base.un.rot;
      G.calc("dX", { rot: vol ? "Variação de volume" : "Variação de comprimento", usa: ["a", "X0", "dT"], fn: function (x) { return mult * x.a * x.X0 * x.dT; }, dimFn: function (d) { return dmul(dmul(d.a, d.X0), d.dT); }, dim: dimX, formula: vol ? "ΔV = 3α·V₀·ΔT" : sup ? "ΔA = 2α·A₀·ΔT" : "ΔL = α·L₀·ΔT", subst: (vol ? "ΔV = 3 × " : sup ? "ΔA = 2 × " : "ΔL = ") + "{a} × {X0} × {dT}", un: un0 });
      G.calc("X", { rot: vol ? "Volume final" : "Comprimento final", usa: ["X0", "dX"], fn: function (x) { return x.X0 + x.dX; }, dimFn: function (d) { return d.X0; }, dim: dimX, formula: "X = X₀ + ΔX", subst: "X = {X0} + {dX}", un: un0 });
      G.executar(["dX", "X"], Q);
      return { titulo: vol ? "Dilatação volumétrica" : "Dilatação linear", areas: ["Física (termologia)"], pede: vol ? "a variação e o volume final" : "a variação e o comprimento final", conhecimento: "Dilatação térmica: a variação de dimensão é proporcional à dimensão inicial, ao coeficiente e à variação de temperatura.", formula: vol ? "ΔV = 3α·V₀·ΔT" : "ΔL = α·L₀·ΔT", justificativa: "O coeficiente foi fornecido; ΔT vem das duas temperaturas.", alvos: ["dX", "X"], interp: "Aquecer aumenta a dimensão; resfriar diminui (ΔT negativo).", limites: ["Coeficiente considerado constante na faixa de temperatura."] };
    }
  });

  // ---------- 5.5 Farmacocinética (modelo de 1 compartimento, bolus IV) ----------
  RECEITAS.push({
    id: "pk", area: "Farmacocinética", nome: "Farmacocinética",
    detecta: function (Q) {
      var pal = /\b(meiavida|biodisponibilid\w*|volume de distribuicao|clearance|depuracao|constante de eliminacao|bolus|concentracao plasmatica|dose de ataque|dose de manutencao|steady state|estado de equilibrio|\bauc\b|area sob a curva|\bvd\b|\bke\b|\bcss\b)\b/.test(Q.n);
      return pal && Q.fatos.length ? 0.88 : 0;
    },
    resolver: function (Q) { return pk(Q); }
  });
  function pk(Q) {
    var G = Q.grafo, n = Q.n, ped = Q.pedido, LN2 = Math.LN2;
    var oral = /\b(via oral|oral|vo)\b/.test(n);
    var peso = null; Q.fatos.forEach(function (f) { if (!peso && f.dim === "massa" && f.un && f.un.rot === "kg" && /\b(peso|pesa|paciente|crianca|adulto|homem|mulher)\b/.test(f.antes.slice(-26) + "|" + f.dep.slice(0, 18))) peso = f; });
    if (peso) peso.usado = true;
    var t12 = pega(Q, "tempo", "t½", { pista: /meiavida|t ?1\/2/, exigePista: true });
    var ke = pega(Q, "taxa", "ke", {});
    var CL = pega(Q, "volume/tempo", "CL", { pista: /clearance|depuracao|\bcl\b/, exigePista: true });
    var Vdf = pega(Q, "volume", "Vd", { pista: /distribui|\bvd\b/, exigePista: true });
    var vdkg = Q.fatos.filter(function (f) { return f.dim === "volume/massa" && !f.usado; })[0];
    var Fp = null; Q.fatos.forEach(function (f) { if (!Fp && f.dim === "pct" && /\b(biodisponibilid\w*|\bf\b)\b/.test(f.antes.slice(-26) + "|" + f.dep.slice(0, 24))) Fp = f; });
    if (Fp) Fp.usado = true;
    var tau = null; Q.fatos.forEach(function (f) { if (!tau && f.dim === "tempo" && !f.usado && /\b(a cada|intervalo|de [\d.,]+ em)\b/.test(f.antes.slice(-14))) tau = f; });
    if (tau) tau.usado = true;
    var cs = Q.fatos.filter(function (f) { return f.dim === "massa/volume" && !f.usado; });
    var cObj = null, c0 = null, ct = null;
    cs.forEach(function (f) { var c = f.antes.slice(-30) + "|" + f.dep.slice(0, 24); if (!cObj && /\b(alvo|desejad\w*|terapeutic\w*|alcanc\w*|atingir|css|steady|estacionari\w*|manter)\b/.test(c)) cObj = f; else if (!c0 && /\b(inicial|pico|c0|imediat\w*|logo apos)\b/.test(c)) c0 = f; });
    var resto = cs.filter(function (f) { return f !== cObj && f !== c0; });
    if (!c0 && resto.length) c0 = resto.shift();
    if (resto.length) ct = resto.shift();
    var doses = Q.fatos.filter(function (f) { return f.dim === "massa" && !f.usado; }), dose = doses[0] || null;
    var ts = Q.fatos.filter(function (f) { return f.dim === "tempo" && !f.usado; }), tel = ts[0] || null;
    hip(Q, "Modelo de 1 compartimento, eliminação de primeira ordem" + (oral ? "" : ", administração intravenosa em bolus") + ".");
    var uC = (c0 || cObj || ct) ? (c0 || cObj || ct).un.rot : "mg/L", uV = Vdf ? Vdf.un.rot : "L";
    dC(Q, "ln2", "ln 2", LN2, D.adim, "", "constante", "logaritmo natural de 2");
    var tem = {};
    function noKe() {
      if (G.n.ke) return true;
      if (ke) { dF(Q, "ke", "Constante de eliminação kₑ", ke); return true; }
      if (t12) { dF(Q, "t12", "Meia-vida t½", t12, t12.un.rot); G.calc("ke", { rot: "Constante de eliminação kₑ", usa: ["ln2", "t12"], fn: function (a) { return a.ln2 / a.t12; }, dimFn: function (d) { return ddiv(d.ln2, d.t12); }, dim: D.taxa, formula: "kₑ = ln 2 ÷ t½", subst: "kₑ = ln 2 ÷ {t12}", un: "h⁻¹", pos: true }); return true; }
      if (CL && (Vdf || vdkg)) { if (!noVd()) return false; dF(Q, "CL", "Clearance CL", CL); G.calc("ke", { rot: "Constante de eliminação kₑ", usa: ["CL", "Vd"], fn: function (a) { return a.CL / a.Vd; }, dimFn: function (d) { return ddiv(d.CL, d.Vd); }, dim: D.taxa, formula: "kₑ = CL ÷ Vd", subst: "kₑ = {CL} ÷ {Vd}", un: "h⁻¹", pos: true }); return true; }
      if (c0 && ct && tel) { dF(Q, "C1", "Concentração 1", c0); dF(Q, "C2", "Concentração 2", ct); dF(Q, "dt", "Intervalo entre as medidas", tel, tel.un.rot); G.calc("ke", { rot: "Constante de eliminação kₑ", usa: ["C1", "C2", "dt"], fn: function (a) { return Math.log(a.C1 / a.C2) / a.dt; }, dimFn: function (d) { return ddiv(d.C1, dmul(d.C2, d.dt)); }, dim: D.taxa, formula: "kₑ = ln(C₁ ÷ C₂) ÷ Δt", subst: "kₑ = ln({C1} ÷ {C2}) ÷ {dt}", un: "h⁻¹", pos: true }); return true; }
      return false;
    }
    function noVd() {
      if (G.n.Vd) return true;
      if (Vdf) { dF(Q, "Vd", "Volume de distribuição Vd", Vdf, uV); return true; }
      if (vdkg && peso) { dF(Q, "vdk", "Vd por kg", vdkg, "L/kg"); G.n.vdk.un = UN("L/kg"); dF(Q, "W", "Peso do paciente", peso, "kg"); G.calc("Vd", { rot: "Volume de distribuição Vd", usa: ["vdk", "W"], fn: function (a) { return a.vdk * a.W; }, dimFn: function (d) { return dmul(d.vdk, d.W); }, dim: D.vol, formula: "Vd = (L/kg) × peso", subst: "Vd = {vdk} × {W}", un: "L", pos: true }); return true; }
      if (dose && c0) { dF(Q, "Dd", "Dose", dose); dF(Q, "Cz", "Concentração inicial C₀", c0); if (Fp) dF(Q, "F", "Biodisponibilidade F", Fp); G.calc("Vd", { rot: "Volume de distribuição Vd", usa: Fp ? ["Dd", "F", "Cz"] : ["Dd", "Cz"], fn: function (a) { return (a.F == null ? 1 : a.F) * a.Dd / a.Cz; }, dimFn: function (d) { return ddiv(d.Dd, d.Cz); }, dim: D.vol, formula: Fp ? "Vd = F·Dose ÷ C₀" : "Vd = Dose ÷ C₀", subst: Fp ? "Vd = {F} × {Dd} ÷ {Cz}" : "Vd = {Dd} ÷ {Cz}", un: "L", pos: true }); return true; }
      return false;
    }
    function noC0() {
      if (G.n.C0) return true;
      if (c0) { dF(Q, "C0", "Concentração inicial C₀", c0, uC); return true; }
      if (dose && noVd()) { if (!G.n.Dd) dF(Q, "Dd", "Dose", dose); G.calc("C0", { rot: "Concentração inicial C₀", usa: ["Dd", "Vd"], fn: function (a) { return a.Dd / a.Vd; }, dimFn: function (d) { return ddiv(d.Dd, d.Vd); }, dim: D.cmass, formula: "C₀ = Dose ÷ Vd", subst: "C₀ = {Dd} ÷ {Vd}", un: uC, pos: true }); return true; }
      return false;
    }
    function noCL() {
      if (G.n.CLn) return true;
      if (CL) { dF(Q, "CLn", "Clearance CL", CL); return true; }
      if (noKe() && noVd()) { G.calc("CLn", { rot: "Clearance CL", usa: ["ke", "Vd"], fn: function (a) { return a.ke * a.Vd; }, dimFn: function (d) { return dmul(d.ke, d.Vd); }, dim: D.volt, formula: "CL = kₑ × Vd", subst: "CL = {ke} × {Vd}", un: "L/h", pos: true }); return true; }
      return false;
    }
    var alvos = [], titulo = "", pede = "", formula = "", interp = "", conhec = "Modelo monocompartimental: C(t) = C₀·e^(−kₑ·t); t½ = ln 2 ÷ kₑ; Vd = Dose ÷ C₀; CL = kₑ·Vd.";
    var falt = [];
    if (/\bdose de ataque\b/.test(ped)) {
      var Cx = cObj || c0; if (!Cx) falt.push("concentração-alvo"); if (!noVd()) falt.push("volume de distribuição (ou Vd/kg e peso)");
      if (falt.length) return pedido(Q, falt);
      if (!G.n.Cz) dF(Q, "Cz", "Concentração desejada", Cx, uC);
      if (Fp && !G.n.F) dF(Q, "F", "Biodisponibilidade F", Fp);
      G.calc("DL", { rot: "Dose de ataque", usa: Fp ? ["Cz", "Vd", "F"] : ["Cz", "Vd"], fn: function (a) { return a.Cz * a.Vd / (a.F == null ? 1 : a.F); }, dimFn: function (d) { return dmul(d.Cz, d.Vd); }, dim: D.massa, formula: Fp ? "Dose de ataque = C·Vd ÷ F" : "Dose de ataque = C·Vd", subst: Fp ? "= {Cz} × {Vd} ÷ {F}" : "= {Cz} × {Vd}", un: "auto:massa", pos: true });
      alvos = ["DL"]; titulo = "Dose de ataque"; pede = "a dose de ataque"; formula = "Dose de ataque = C_alvo·Vd ÷ F"; interp = "Dose única que leva rapidamente a concentração ao alvo; a manutenção a conserva.";
      if (!Fp) hip(Q, "Biodisponibilidade não informada: considerei F = 1 (100 %, típico de via intravenosa).");
    } else if (/\bdose de manutencao|taxa de manutencao\b/.test(ped)) {
      var Cs = cObj || ct || c0; if (!Cs) falt.push("concentração no estado de equilíbrio desejada"); if (!tau) falt.push("intervalo entre doses τ"); if (!noCL()) falt.push("clearance (ou kₑ e Vd)");
      if (falt.length) return pedido(Q, falt);
      dF(Q, "Cs", "Concentração desejada Css", Cs, uC); dF(Q, "tau", "Intervalo τ", tau, tau.un.rot); if (Fp) dF(Q, "F", "Biodisponibilidade F", Fp);
      G.calc("DM", { rot: "Dose de manutenção", usa: Fp ? ["CLn", "Cs", "tau", "F"] : ["CLn", "Cs", "tau"], fn: function (a) { return a.CLn * a.Cs * a.tau / (a.F == null ? 1 : a.F); }, dimFn: function (d) { return dmul(dmul(d.CLn, d.Cs), d.tau); }, dim: D.massa, formula: Fp ? "Dose = CL·Css·τ ÷ F" : "Dose = CL·Css·τ", subst: Fp ? "= {CLn} × {Cs} × {tau} ÷ {F}" : "= {CLn} × {Cs} × {tau}", un: "auto:massa", pos: true });
      alvos = ["DM"]; titulo = "Dose de manutenção"; pede = "a dose de manutenção por intervalo"; formula = "Dose = CL·Css·τ ÷ F"; interp = "No estado de equilíbrio a taxa de entrada iguala a de eliminação.";
      if (!Fp) hip(Q, "Biodisponibilidade não informada: considerei F = 1.");
      conhec = "No estado de equilíbrio: taxa de administração = taxa de eliminação = CL·Css.";
    } else if (/\bquantas meiasvidas|numero de meiasvidas|quantas meias\b/.test(ped) || (/\bmeiavida/.test(ped) === false && false)) {
      // tratado abaixo
    }
    if (!alvos.length) {
      if (/\bquantas? meiasvidas?\b/.test(ped) || /\bnumero de meiasvidas?\b/.test(ped)) {
        if (!t12 || !tel) return pedido(Q, ["a meia-vida e o tempo decorrido"]);
        dF(Q, "t12", "Meia-vida t½", t12, t12.un.rot); dF(Q, "t", "Tempo decorrido", tel, tel.un.rot);
        G.calc("nh", { rot: "Número de meias-vidas", usa: ["t", "t12"], fn: function (a) { return a.t / a.t12; }, dimFn: function (d) { return ddiv(d.t, d.t12); }, dim: D.adim, formula: "N = t ÷ t½", subst: "N = {t} ÷ {t12}", un: "adim", pos: true });
        G.calc("fr", { rot: "Fração remanescente", usa: ["nh"], fn: function (a) { return Math.pow(0.5, a.nh); }, dimFn: function (d) { return d.nh; }, dim: D.adim, formula: "fração = (1/2)^N", subst: "fração = (1/2)^{nh}", un: "%", pos: true });
        alvos = ["nh", "fr"]; titulo = "Meias-vidas decorridas"; pede = "o número de meias-vidas e a fração que resta"; formula = "fração = (1/2)^(t ÷ t½)"; interp = "A cada meia-vida a quantidade cai à metade.";
        Q.validacoes.push({ tipo: "farmacológica", ok: true, texto: "Contagem direta: após N meias-vidas inteiras sobra (1/2)^N; o resultado interpola por exponencial para N fracionário." });
        conhec = "Cinética de primeira ordem: a cada meia-vida a quantidade cai à metade.";
      } else if (/\b(meiavida|meia vida)\b/.test(ped)) {
        if (!noKe()) return pedido(Q, ["kₑ, ou duas concentrações com o intervalo de tempo entre elas, ou clearance e Vd"]);
        G.calc("th", { rot: "Meia-vida t½", usa: ["ln2", "ke"], fn: function (a) { return a.ln2 / a.ke; }, dimFn: function (d) { return ddiv(d.ln2, d.ke); }, dim: D.tempo, formula: "t½ = ln 2 ÷ kₑ", subst: "t½ = ln 2 ÷ {ke}", un: (ke && /min/.test(ke.rotulo) ? "min" : "h"), pos: true });
        alvos = ["ke", "th"]; titulo = "Meia-vida de eliminação"; pede = "a meia-vida"; formula = "t½ = ln 2 ÷ kₑ"; interp = "Tempo para a concentração cair à metade.";
      } else if (/\b(constante de eliminacao|\bke\b)\b/.test(ped)) {
        if (!noKe()) return pedido(Q, ["meia-vida, ou duas concentrações com o intervalo entre elas, ou clearance e Vd"]);
        alvos = ["ke"]; titulo = "Constante de eliminação"; pede = "a constante de eliminação kₑ"; formula = "kₑ = ln 2 ÷ t½"; interp = "Fração eliminada por unidade de tempo (processo de primeira ordem).";
      } else if (/\bvolume de distribuicao|\bvd\b/.test(ped)) {
        if (!dose || !c0) return pedido(Q, [!dose ? "a dose administrada" : "a concentração plasmática inicial C₀"]);
        noVd(); alvos = ["Vd"]; titulo = "Volume de distribuição"; pede = "o volume de distribuição"; formula = "Vd = Dose ÷ C₀"; interp = "Volume aparente em que o fármaco precisaria estar dissolvido para dar C₀; não é um volume anatômico.";
      } else if (/\b(clearance|depuracao)\b/.test(ped)) {
        if (!noCL()) return pedido(Q, ["kₑ (ou meia-vida) e o volume de distribuição"]);
        alvos = ["CLn"]; titulo = "Clearance"; pede = "o clearance"; formula = "CL = kₑ × Vd"; interp = "Volume de plasma depurado do fármaco por unidade de tempo.";
      } else if (/\b(auc|area sob)\b/.test(ped)) {
        if (!noCL() || !dose) return pedido(Q, [!dose ? "a dose" : "clearance (ou kₑ e Vd)"]);
        if (!G.n.Dd) dF(Q, "Dd", "Dose", dose); if (Fp && !G.n.F) dF(Q, "F", "Biodisponibilidade F", Fp);
        G.calc("auc", { rot: "AUC₀–∞", usa: Fp ? ["Dd", "CLn", "F"] : ["Dd", "CLn"], fn: function (a) { return (a.F == null ? 1 : a.F) * a.Dd / a.CLn; }, dimFn: function (d) { return ddiv(d.Dd, d.CLn); }, dim: dmul(D.cmass, D.tempo), formula: Fp ? "AUC = F·Dose ÷ CL" : "AUC = Dose ÷ CL", subst: Fp ? "AUC = {F} × {Dd} ÷ {CLn}" : "AUC = {Dd} ÷ {CLn}", un: "g·s/L", pos: true });
        alvos = ["auc"]; titulo = "Área sob a curva (AUC₀–∞)"; pede = "a AUC"; formula = "AUC = F·Dose ÷ CL"; interp = "Exposição total ao fármaco; unidade massa·tempo/volume.";
      } else if (/\b(quanto tempo|em quanto tempo|tempo (necessario|para))\b/.test(ped)) {
        var Cf = ct || cObj || (c0 && (cObj ? c0 : null)); if (!noKe()) return pedido(Q, ["kₑ ou meia-vida"]); if (!noC0()) return pedido(Q, ["concentração inicial (ou dose e Vd)"]);
        if (!Cf) { Cf = cs.filter(function (f) { return f !== c0; })[0]; }
        if (!Cf) return pedido(Q, ["a concentração final desejada"]);
        dF(Q, "Cf", "Concentração final", Cf, uC);
        G.calc("tq", { rot: "Tempo necessário", usa: ["C0", "Cf", "ke"], fn: function (a) { return Math.log(a.C0 / a.Cf) / a.ke; }, dimFn: function (d) { return ddiv(d.C0, dmul(d.Cf, d.ke)); }, dim: D.tempo, formula: "t = ln(C₀ ÷ C) ÷ kₑ", subst: "t = ln({C0} ÷ {Cf}) ÷ {ke}", un: "h", pos: true });
        alvos = ["tq"]; titulo = "Tempo para atingir uma concentração"; pede = "o tempo"; formula = "t = ln(C₀ ÷ C) ÷ kₑ"; interp = "Considera decaimento exponencial puro desde C₀.";
      } else if (/\bconcentracao\b/.test(ped) || /\b(apos|depois)\b/.test(ped)) {
        if (oral) return pedido(Q, [], "Para via oral a concentração ao longo do tempo depende também da constante de absorção (kₐ); esse modelo não está implementado e não vou aplicar a fórmula do bolus intravenoso.");
        if (!noKe()) return pedido(Q, ["kₑ ou meia-vida"]); if (!noC0()) return pedido(Q, ["concentração inicial (ou dose e Vd)"]);
        var tt = tel; if (!tt) return pedido(Q, ["o tempo decorrido"]);
        dF(Q, "t", "Tempo decorrido", tt, tt.un.rot);
        G.calc("Ct", { rot: "Concentração no tempo t", usa: ["C0", "ke", "t"], fn: function (a) { return a.C0 * Math.exp(-a.ke * a.t); }, dimFn: function (d) { return d.C0; }, dim: D.cmass, formula: "C(t) = C₀·e^(−kₑ·t)", subst: "C(t) = {C0} × e^(−{ke} × {t})", un: uC, pos: true });
        alvos = ["Ct"]; titulo = "Concentração plasmática após um tempo"; pede = "a concentração no tempo pedido"; formula = "C(t) = C₀·e^(−kₑ·t)"; interp = "Decaimento exponencial de primeira ordem.";
        // validação independente: contagem de meias-vidas
        G.executar(["Ct", "ke"], Q);
        var kv = G.val("ke"), hl = Math.LN2 / kv, N = G.val("t") / hl, viaMeia = G.val("C0") * Math.pow(0.5, N);
        Q.validacoes.push({ tipo: "farmacológica", ok: Math.abs(viaMeia - G.val("Ct")) <= 1e-9 * Math.max(Math.abs(viaMeia), 1e-300), texto: "Segundo caminho: " + f6(N) + " meias-vidas ⇒ C₀ × (1/2)^N = " + mostrar(G.n.Ct.un, viaMeia).t + ", igual ao resultado." });
      }
    }
    if (!alvos.length) return null;
    G.executar(alvos, Q);
    if (G.n.ke && G.n.ke.v !== undefined && alvos.indexOf("ke") < 0) { /* ke usado como etapa */ }
    return { titulo: titulo, areas: ["Farmacocinética", "Farmacologia"], pede: pede, conhecimento: conhec, formula: formula, justificativa: "O enunciado envolve eliminação de primeira ordem; o modelo de 1 compartimento (bolus IV) é o mais simples compatível com os dados.", alvos: alvos, interp: interp,
      limites: ["Modelo de 1 compartimento com eliminação linear; fármacos com cinética não linear, múltiplos compartimentos ou absorção lenta exigem outro modelo.", "Resultado é cálculo didático, não prescrição: decisões de dose dependem de avaliação clínica."] };
  }

  // ---------- 5.6 Farmacotécnica / cálculo de doses ----------
  RECEITAS.push({
    id: "dose", area: "Farmacotécnica · Cuidado farmacêutico", nome: "Cálculo de dose e infusão",
    detecta: function (Q) {
      var p = Q.fatos.some(function (f) { return f.dim === "dosepeso" || f.dim === "dosepesot"; }), pal = /\b(prescri\w*|infus\w*|soro|gotas|microgotas|comprimid\w*|ampola|frasco|administr\w*|posologia)\b/.test(Q.n);
      if (p) return 0.9;
      if (pal && Q.fatos.some(function (f) { return f.dim === "massa" || f.dim === "volume"; }) && /\b(quant\w+|calcul\w*|velocidade|vazao)\b/.test(Q.n)) return 0.7;
      return 0;
    },
    resolver: function (Q) { return dose(Q); }
  });
  function dose(Q) {
    var G = Q.grafo, n = Q.n, ped = Q.pedido;
    var dp = Q.fatos.filter(function (f) { return f.dim === "dosepeso" && !f.usado; })[0], dpt = Q.fatos.filter(function (f) { return f.dim === "dosepesot" && !f.usado; })[0];
    var peso = Q.fatos.filter(function (f) { return f.dim === "massa" && f.un && f.un.rot === "kg" && !f.usado; })[0];
    var conc = Q.fatos.filter(function (f) { return f.dim === "massa/volume" && !f.usado; })[0];
    var vol = Q.fatos.filter(function (f) { return f.dim === "volume" && !f.usado; })[0], tmp = Q.fatos.filter(function (f) { return f.dim === "tempo" && !f.usado; })[0];
    var porComp = null; Q.fatos.forEach(function (f) { if (!porComp && f.dim === "massa" && !f.usado && f !== peso && /\bcomprimid\w*|capsul\w*|dragea\w*/.test(f.dep.slice(0, 22) + " " + f.antes.slice(-16)) ) porComp = f; });
    var freq = null, mfreq = /\b(\d+)\s*(?:vezes|x|doses?|tomadas?|administracoes)\s*(?:(?:ao|por|\/)\s*dia|diari\w*)\b/.exec(n) || /\b(?:em|dividid\w+ em)\s*(\d+)\s*(?:doses|tomadas|administracoes)\b/.exec(n), mint = /\ba cada\s*(\d+(?:[.,]\d+)?)\s*h(?:ora)?s?\b|\bde\s*(\d+)\s*em\s*\2\s*h/.exec(n);
    if (mfreq) freq = Number(mfreq[1]); else if (mint) freq = 24 / Number(String(mint[1] || mint[2]).replace(",", "."));
    var alvos = [], titulo = "Cálculo de dose";
    var pedeGotas = /\bgotas?|microgotas?\b/.test(ped), pedeMlh = /\b(ml\/h|velocidade|vazao|infus\w*)\b/.test(ped), pedeComp = /\bcomprimid\w*|capsul\w*\b/.test(ped), pedeVol = /\b(volume|quantos ml|quantos mililitros|ml)\b/.test(ped) && !pedeMlh && !pedeGotas;
    var dosePrimeiro = null;
    var diaria = dpt && /\/(dia|d)$/.test(dpt.rotulo);
    if ((dp || dpt) && peso) {
      dF(Q, "W", "Peso do paciente", peso, "kg");
      if (dp || diaria) {
        if (dp) { dF(Q, "dk", "Dose prescrita por kg", dp);
          G.calc("Dt", { rot: "Dose calculada", usa: ["dk", "W"], fn: function (a) { return a.dk * a.W; }, dimFn: function (d) { return dmul(d.dk, d.W); }, dim: D.massa, formula: "Dose = (dose/kg) × peso", subst: "Dose = {dk} × {W}", un: "auto:massa", pos: true }); }
        else { dF(Q, "dk", "Dose prescrita por kg por dia", dpt, "mg/kg/dia"); dC(Q, "dia", "1 dia", 86400, D.tempo, "s", "definição", "24 h");
          G.calc("Dt", { rot: "Dose diária calculada", usa: ["dk", "W", "dia"], fn: function (a) { return a.dk * a.W * a.dia; }, dimFn: function (d) { return dmul(dmul(d.dk, d.W), d.dia); }, dim: D.massa, formula: "Dose diária = (dose/kg/dia) × peso × 1 dia", subst: "Dose = {dk} × {W} × {dia}", un: "auto:massa", pos: true }); }
        dosePrimeiro = "Dt";
        var porDia = diaria || /\bpor dia|ao dia|diari\w*/.test(n);
        if (porDia && freq && !(pedeVol && false)) {
          dC(Q, "N", "Número de administrações por dia", freq, D.adim, "", "extraído do enunciado", "");
          G.calc("Dd", { rot: "Dose por administração", usa: ["Dt", "N"], fn: function (a) { return a.Dt / a.N; }, dimFn: function (d) { return d.Dt; }, dim: D.massa, formula: "Dose por administração = dose diária ÷ nº de doses", subst: "= {Dt} ÷ {N}", un: "auto:massa", pos: true });
          dosePrimeiro = "Dd";
        } else if (porDia && !freq && (pedeVol || pedeComp)) return pedido(Q, ["quantas administrações por dia (ou o intervalo entre as doses)"], "A prescrição é diária; para a dose de cada administração preciso do número de doses.");
        alvos = [dosePrimeiro];
      } else {
        dF(Q, "dkh", "Taxa prescrita por kg", dpt, "mg/kg/h");
        G.calc("Th", { rot: "Taxa de administração", usa: ["dkh", "W"], fn: function (a) { return a.dkh * a.W; }, dimFn: function (d) { return dmul(d.dkh, d.W); }, dim: D.massat, formula: "Taxa = (dose/kg/h) × peso", subst: "Taxa = {dkh} × {W}", un: "mg/h", pos: true });
        alvos = ["Th"]; dosePrimeiro = "Th"; titulo = "Taxa de infusão por peso";
        if (conc) { dF(Q, "Cc", "Concentração da solução", conc); G.calc("Vh", { rot: "Velocidade de infusão", usa: ["Th", "Cc"], fn: function (a) { return a.Th / a.Cc; }, dimFn: function (d) { return ddiv(d.Th, d.Cc); }, dim: D.volt, formula: "Vazão = taxa ÷ concentração", subst: "Vazão = {Th} ÷ {Cc}", un: "mL/h", pos: true }); alvos = ["Th", "Vh"]; }
      }
      if (conc && dosePrimeiro && dosePrimeiro !== "Th") {
        if (!G.n.Cc) dF(Q, "Cc", "Concentração da apresentação", conc);
        G.calc("Vd", { rot: "Volume a administrar", usa: [dosePrimeiro, "Cc"], fn: function (a) { return a[dosePrimeiro] / a.Cc; }, dimFn: function (d) { return ddiv(d[dosePrimeiro], d.Cc); }, dim: D.vol, formula: "Volume = dose ÷ concentração", subst: "Volume = {" + dosePrimeiro + "} ÷ {Cc}", un: "mL", pos: true });
        alvos = alvos.concat(["Vd"]);
        if ((pedeMlh || pedeGotas) && tmp) { dF(Q, "tI", "Tempo de infusão", tmp, tmp.un.rot); G.calc("Vh", { rot: "Velocidade de infusão", usa: ["Vd", "tI"], fn: function (a) { return a.Vd / a.tI; }, dimFn: function (d) { return ddiv(d.Vd, d.tI); }, dim: D.volt, formula: "Vazão = volume ÷ tempo", subst: "Vazão = {Vd} ÷ {tI}", un: "mL/h", pos: true }); alvos.push("Vh"); }
      }
      if (porComp) { dF(Q, "Mc", "Massa por comprimido", porComp); G.calc("Nc", { rot: "Número de comprimidos", usa: [dosePrimeiro, "Mc"], fn: function (a) { return a[dosePrimeiro] / a.Mc; }, dimFn: function (d) { return ddiv(d[dosePrimeiro], d.Mc); }, dim: D.adim, formula: "Nº = dose ÷ mg por comprimido", subst: "Nº = {" + dosePrimeiro + "} ÷ {Mc}", un: "comprimidos", pos: true }); alvos.push("Nc"); }
    } else if (vol && tmp && (pedeGotas || pedeMlh)) {
      dF(Q, "Vi", "Volume a infundir", vol, "mL"); dF(Q, "tI", "Tempo de infusão", tmp, tmp.un.rot);
      G.calc("Vh", { rot: "Velocidade de infusão", usa: ["Vi", "tI"], fn: function (a) { return a.Vi / a.tI; }, dimFn: function (d) { return ddiv(d.Vi, d.tI); }, dim: D.volt, formula: "Vazão = volume ÷ tempo", subst: "Vazão = {Vi} ÷ {tI}", un: "mL/h", pos: true });
      alvos = ["Vh"]; titulo = "Velocidade de infusão";
    } else if (dp || dpt) return pedido(Q, ["o peso do paciente"], "A prescrição é por kg; preciso do peso para chegar à dose.");
    else return null;
    if (pedeGotas) {
      var tmin = G.n.tI ? "tI" : null;
      if (!G.n.Vh && !(G.n.Vd && tmin)) return pedido(Q, ["volume e tempo de infusão"]);
      var micro = /\bmicrogotas?\b/.test(ped);
      hip(Q, "Convenção clínica usual: 1 mL = 20 gotas (equipo de macrogotas) = 60 microgotas; logo gotas/min = mL/h ÷ 3 (macro) ou = mL/h (micro). Se o equipo for outro, informe o fator.");
      dC(Q, "fg", micro ? "Microgotas por mL (convenção)" : "Gotas por mL (convenção)", micro ? 60000 : 20000, ddiv(D.adim, D.vol), "gotas/mL", "convenção", "equipo padrão");
      G.calc("gm", { rot: micro ? "Microgotas por minuto" : "Gotas por minuto", usa: ["Vh", "fg"], fn: function (a) { return a.Vh * a.fg; }, dimFn: function (d) { return dmul(d.Vh, d.fg); }, dim: D.taxa, formula: micro ? "microgotas/min = mL/h × 60 ÷ 60" : "gotas/min = (mL/h × 20) ÷ 60", subst: "= {Vh} × {fg}", un: "gotas/min", pos: true });
      alvos.push("gm");
    }
    G.executar(alvos, Q);
    // validação: soma de doses não passa de dose diária, quando dividida
    if (G.n.Dd && G.n.Dt && G.n.N) Q.validacoes.push({ tipo: "farmacológica", ok: Math.abs(G.val("Dd") * G.val("N") - G.val("Dt")) <= 1e-9 * Math.abs(G.val("Dt")), texto: "As " + f6(G.val("N")) + " administrações somam a dose diária calculada." });
    var lim = Q.fatos.filter(function (f) { return f.dim === "massa" && !f.usado && /\b(maxim\w*|limite|nao (?:deve|pode) (?:ultrapassar|exceder))\b/.test(f.antes.slice(-30) + "|" + f.dep.slice(0, 22)); })[0];
    if (lim && G.n.Dt) Q.alertas = (Q.alertas || []).concat([G.val("Dt") <= lim.v ? "A dose calculada fica dentro do limite informado no enunciado (" + fq(lim) + ")." : "ATENÇÃO: a dose calculada ULTRAPASSA o limite informado no enunciado (" + fq(lim) + ")."]);
    else Q.alertas = (Q.alertas || []).concat(["O enunciado não informa a dose máxima do medicamento, então não avalio se a dose calculada é segura; confira na bula/protocolo."]);
    if (G.n.Nc) Q.extras = (Q.extras || []).concat(["O número de comprimidos aparece com o valor exato; fracionar ou arredondar é decisão clínica (forma farmacêutica, ranhura, margem terapêutica), por isso não arredondei."]);
    return { titulo: titulo, areas: ["Farmacotécnica", "Cuidado farmacêutico"], pede: "dose, volume ou velocidade de administração", conhecimento: "Dose individualizada por peso, relação entre massa, concentração e volume, e vazão de infusão.", formula: "Dose = (dose/kg) × peso ;  Volume = dose ÷ concentração ;  Vazão = volume ÷ tempo", justificativa: "A prescrição é por peso, então a dose total vem do peso; a concentração da apresentação converte massa em volume.", alvos: alvos,
      interp: "Cálculo didático: confirme sempre com prescrição, bula e protocolo da instituição.", limites: ["Não substitui prescrição nem validação clínica."] };
  }

  // ---------- 5.7 Matemática financeira ----------
  var MESES = { mes: 1, meses: 1, ano: 12, anos: 12, trimestre: 3, trimestres: 3, semestre: 6, semestres: 6, bimestre: 2, bimestres: 2 };
  RECEITAS.push({
    id: "juros", area: "Matemática financeira", nome: "Juros",
    detecta: function (Q) { return /\b(juros?|montante|capital|rendimento|financiamento|investimento|aplic\w+)\b/.test(Q.n) && /\b(mes|meses|ano|anos|a m|a a|trimestre|semestre|dia|dias)\b/.test(Q.n) && Q.fatos.length >= 2 && /\b(juros|montante|capital|taxa)\b/.test(Q.n) ? 0.85 : 0; },
    resolver: function (Q) { return juros(Q); }
  });
  function periodoDe(txt) {
    if (/\b(ao mes|a\.? ?m\b|mensal|por mes)\b/.test(txt)) return "mes";
    if (/\b(ao ano|a\.? ?a\b|anual|por ano)\b/.test(txt)) return "ano";
    if (/\b(ao trimestre|trimestral)\b/.test(txt)) return "trimestre";
    if (/\b(ao semestre|semestral)\b/.test(txt)) return "semestre";
    if (/\b(ao dia|diaria)\b/.test(txt)) return "dia";
    return null;
  }
  function juros(Q) {
    var G = Q.grafo, n = Q.n, ped = Q.pedido;
    var comp = /\bcompost\w*\b/.test(n), simp = /\bsimples\b/.test(n);
    if (!comp && !simp) return pedido(Q, ["regime de juros: simples ou compostos"], "Os dois regimes dão resultados diferentes e o enunciado não diz qual usar; não vou escolher por você.");
    var taxa = Q.fatos.filter(function (f) { return f.dim === "pct"; })[0];
    if (!taxa) return pedido(Q, ["a taxa de juros (em %) e o período a que ela se refere"]);
    var pr = periodoDe(taxa.antes.slice(-14) + " " + taxa.dep.slice(0, 20)) || periodoDe(n);
    if (!pr) return pedido(Q, ["o período da taxa (ao mês, ao ano…)"]);
    var tf = null, tu = null;
    Q.fatos.forEach(function (f) { if (!tf && f.dim === null) { var m = /(mes|meses|ano|anos|trimestres?|semestres?|bimestres?|dias?)\s*$/.exec(f.tx) || /^\s*(mes|meses|ano|anos|trimestres?|semestres?|bimestres?|dias?)\b/.exec(f.dep); if (m) { tf = f; tu = m[1].replace(/s$/, "").replace(/^mese$/, "mes"); if (m[1] === "meses") tu = "mes"; } } });
    var din = Q.fatos.filter(function (f) { return f.dim === null && f !== tf && !f.usado; });
    var cap = null, mont = null, jur = null;
    din.forEach(function (f) { var c = f.antes.slice(-30) + "|" + f.dep.slice(0, 16); if (!mont && /\b(montante|resgat\w*|valor final|total de|retir\w*)\b/.test(c)) mont = f; else if (!jur && /\bjuros? de\b|\brendeu\b|\bde juros\b/.test(c)) jur = f; });
    din.forEach(function (f) { if (!cap && f !== mont && f !== jur) cap = f; });
    var pedeM = /\b(montante|valor final|quanto (?:tera|vai ter|resgat\w*|recebe\w*))\b/.test(ped), pedeJ = /\bjuros\b/.test(ped) && !pedeM, pedeC = /\b(capital|valor (?:presente|inicial)|quanto (?:aplicar|investir|devo aplicar|preciso aplicar))\b/.test(ped), pedeT = /\b(quanto tempo|quantos meses|quantos anos|tempo)\b/.test(ped), pedeI = /\btaxa\b/.test(ped);
    function tEmPeriodo() {
      if (!tf) return null;
      if (tu === "dia" || pr === "dia") { if (tu === pr) return tf.v; return false; }
      return tf.v * MESES[tu + (tu.slice(-1) === "s" ? "" : "")] / MESES[pr];
    }
    if (pedeT) {
      if (!cap || !(mont || jur) || !taxa) return pedido(Q, ["capital, montante (ou juros) e a taxa"]);
      dF(Q, "i", "Taxa de juros por " + pr, taxa); Q.grafo.dado("C", { rot: "Capital", v: cap.v, dim: D.adim, un: "R$", orig: cap.origem }); cap.usado = true;
      if (mont) { Q.grafo.dado("Mn", { rot: "Montante", v: mont.v, dim: D.adim, un: "R$", orig: mont.origem }); mont.usado = true; } else { Q.grafo.dado("Jr", { rot: "Juros", v: jur.v, dim: D.adim, un: "R$", orig: jur.origem }); G.calc("Mn", { rot: "Montante", usa: ["C", "Jr"], fn: function (a) { return a.C + a.Jr; }, dimFn: function (d) { return d.C; }, dim: D.adim, formula: "M = C + J", subst: "M = {C} + {Jr}", un: "R$" }); }
      G.calc("t", { rot: "Tempo (em " + pr + "s)", usa: ["C", "Mn", "i"], fn: function (a) { return comp ? Math.log(a.Mn / a.C) / Math.log(1 + a.i) : (a.Mn / a.C - 1) / a.i; }, dimFn: function (d) { return d.C; }, dim: D.adim, formula: comp ? "t = ln(M ÷ C) ÷ ln(1 + i)" : "t = (M ÷ C − 1) ÷ i", subst: comp ? "t = ln({Mn} ÷ {C}) ÷ ln(1 + {i})" : "t = ({Mn} ÷ {C} − 1) ÷ {i}", un: "adim", pos: true });
      G.executar(["t"], Q);
      return finJuros(Q, comp, ["t"], "o tempo");
    }
    if (pedeI) {
      if (!cap || !mont || !tf) return pedido(Q, ["capital, montante e o tempo"]);
      var tp = tEmPeriodo(); if (tp === false || tp == null) return pedido(Q, ["tempo e taxa em períodos compatíveis (a conversão de dias exige a convenção 30/360 ou 365)"]);
      G.dado("C", { rot: "Capital", v: cap.v, dim: D.adim, un: "R$", orig: cap.origem }); G.dado("Mn", { rot: "Montante", v: mont.v, dim: D.adim, un: "R$", orig: mont.origem }); G.dado("t", { rot: "Tempo (em " + pr + "s)", v: tp, dim: D.adim, un: "adim", orig: tf.origem });
      G.calc("i", { rot: "Taxa por " + pr, usa: ["C", "Mn", "t"], fn: function (a) { return comp ? Math.pow(a.Mn / a.C, 1 / a.t) - 1 : (a.Mn / a.C - 1) / a.t; }, dimFn: function (d) { return d.C; }, dim: D.adim, formula: comp ? "i = (M ÷ C)^(1/t) − 1" : "i = (M ÷ C − 1) ÷ t", subst: comp ? "i = ({Mn} ÷ {C})^(1 ÷ {t}) − 1" : "i = ({Mn} ÷ {C} − 1) ÷ {t}", un: "%", pos: true });
      G.executar(["i"], Q);
      return finJuros(Q, comp, ["i"], "a taxa");
    }
    if (!tf) return pedido(Q, ["o prazo (tempo da aplicação)"]);
    var tt = tEmPeriodo(); if (tt === false || tt == null) return pedido(Q, ["prazo e taxa em períodos compatíveis (dias exigem convenção 30/360 ou 365)"]);
    dF(Q, "i", "Taxa de juros por " + pr, taxa); G.dado("t", { rot: "Prazo (em " + pr + "s)", v: tt, dim: D.adim, un: "adim", orig: tf.origem });
    if (tu && tu !== pr) hip(Q, "O prazo (" + tf.vOrig + " " + tu + (tf.vOrig === 1 ? "" : "s") + ") foi convertido para " + pr + "s para casar com o período da taxa (1 ano = 12 meses).");
    if (pedeC && (mont || jur)) {
      var Mv = mont ? mont : null;
      if (!Mv) return pedido(Q, ["o montante desejado"]);
      G.dado("Mn", { rot: "Montante", v: Mv.v, dim: D.adim, un: "R$", orig: Mv.origem }); Mv.usado = true;
      G.calc("C", { rot: "Capital", usa: ["Mn", "i", "t"], fn: function (a) { return comp ? a.Mn / Math.pow(1 + a.i, a.t) : a.Mn / (1 + a.i * a.t); }, dimFn: function (d) { return d.Mn; }, dim: D.adim, formula: comp ? "C = M ÷ (1 + i)^t" : "C = M ÷ (1 + i·t)", subst: comp ? "C = {Mn} ÷ (1 + {i})^{t}" : "C = {Mn} ÷ (1 + {i} × {t})", un: "R$", pos: true });
      G.executar(["C"], Q); return finJuros(Q, comp, ["C"], "o capital");
    }
    if (!cap) return pedido(Q, ["o capital (valor aplicado)"]);
    G.dado("C", { rot: "Capital", v: cap.v, dim: D.adim, un: "R$", orig: cap.origem }); cap.usado = true;
    G.calc("Mn", { rot: "Montante", usa: ["C", "i", "t"], fn: function (a) { return comp ? a.C * Math.pow(1 + a.i, a.t) : a.C * (1 + a.i * a.t); }, dimFn: function (d) { return d.C; }, dim: D.adim, formula: comp ? "M = C·(1 + i)^t" : "M = C·(1 + i·t)", subst: comp ? "M = {C} × (1 + {i})^{t}" : "M = {C} × (1 + {i} × {t})", un: "R$", pos: true });
    G.calc("J", { rot: "Juros", usa: ["Mn", "C"], fn: function (a) { return a.Mn - a.C; }, dimFn: function (d) { return d.C; }, dim: D.adim, formula: "J = M − C", subst: "J = {Mn} − {C}", un: "R$" });
    G.executar(["Mn", "J"], Q);
    // validação independente: simula período a período
    var C0 = G.val("C"), ii = G.val("i"), tn = G.val("t"), soma = C0;
    if (Math.abs(tn - Math.round(tn)) < 1e-9) { for (var k = 0; k < Math.round(tn); k++) soma = comp ? soma * (1 + ii) : soma + C0 * ii; Q.validacoes.push({ tipo: "matemática", ok: Math.abs(soma - G.val("Mn")) <= 1e-9 * Math.abs(soma), texto: "Simulação período a período (" + Math.round(tn) + " passos) dá " + fmtN(soma, { dec: 2 }) + ", igual à fórmula fechada." }); }
    return finJuros(Q, comp, ["Mn", "J"], pedeJ ? "os juros" : "o montante");
  }
  function finJuros(Q, comp, alvos, pede) {
    Q.extras = (Q.extras || []).concat(["Valores em reais aparecem com 2 casas apenas na exibição (arredondamento só da apresentação); o cálculo interno mantém a precisão completa."]);
    return { titulo: comp ? "Juros compostos" : "Juros simples", areas: ["Matemática financeira"], pede: pede, conhecimento: comp ? "Juros compostos: os juros de cada período incidem sobre o montante acumulado." : "Juros simples: os juros incidem sempre sobre o capital inicial.", formula: comp ? "M = C·(1 + i)^t" : "M = C·(1 + i·t)", justificativa: "O regime foi dito no enunciado; taxa e prazo precisam estar no mesmo período.", alvos: alvos, interp: comp ? "O crescimento é exponencial." : "O crescimento é linear.", limites: ["Não considera impostos, tarifas nem inflação."] };
  }

  // ---------- 5.8 Osmolaridade ----------
  var I_OSM = { NaCl: 2, KCl: 2, CaCl2: 3, MgCl2: 3, MgSO4: 2, NaHCO3: 2, Na2SO4: 3, KNO3: 2, NaNO3: 2, C6H12O6: 1, C12H22O11: 1, CH4N2O: 1 };
  RECEITAS.push({
    id: "osmolaridade", area: "Farmacotécnica · Físico-química", nome: "Osmolaridade",
    detecta: function (Q) { return /\b(osmolaridade|osmol\w*|mosm)\b/.test(Q.n) && Q.fatos.some(function (f) { return f.dim === "massa"; }) && Q.fatos.some(function (f) { return f.dim === "volume"; }) ? 0.9 : 0; },
    resolver: function (Q) {
      var G = Q.grafo, m = Q.fatos.filter(function (f) { return f.dim === "massa"; })[0], v = Q.fatos.filter(function (f) { return f.dim === "volume"; })[0], esp = Q.especies[0];
      if (!esp) return pedido(Q, ["a substância (nome ou fórmula)"]);
      var iv = I_OSM[esp.f];
      if (iv == null) return pedido(Q, ["número de partículas por fórmula (fator i) de " + sub(esp.f)], "Não tenho o grau de dissociação dessa substância na minha tabela; informe o fator i.");
      hip(Q, "Dissociação completa (solução ideal): i = " + iv + " para " + sub(esp.f) + ". A osmolaridade real é um pouco menor (coeficiente osmótico < 1).");
      dF(Q, "m", "Massa de soluto", m); dF(Q, "V", "Volume da solução", v, "mL");
      dC(Q, "M", "Massa molar de " + sub(esp.f), massaMolarF(esp.f), D.mm, "g/mol", "referência", "tabela periódica"); dC(Q, "iv", "Partículas por fórmula (i)", iv, D.adim, "", "referência", "dissociação completa");
      G.calc("n", { rot: "Quantidade de soluto", usa: ["m", "M"], fn: function (a) { return a.m / a.M; }, dimFn: function (d) { return ddiv(d.m, d.M); }, dim: D.mol, formula: "n = m ÷ M", subst: "n = {m} ÷ {M}", un: "auto:mol", pos: true });
      G.calc("os", { rot: "Osmolaridade", usa: ["n", "iv", "V"], fn: function (a) { return a.n * a.iv / a.V; }, dimFn: function (d) { return ddiv(dmul(d.n, d.iv), d.V); }, dim: D.cmol, formula: "Osmolaridade = i·n ÷ V", subst: "= {iv} × {n} ÷ {V}", un: "mOsm/L", pos: true });
      G.executar(["os"], Q);
      return { titulo: "Osmolaridade de solução", areas: ["Farmacotécnica", "Físico-química"], pede: "a osmolaridade", conhecimento: "Osmolaridade = número de partículas osmoticamente ativas por litro de solução (i × molaridade).", formula: "Osm = i · (m ÷ M) ÷ V", justificativa: "A massa é convertida em mols; cada mol de fórmula libera i partículas.", alvos: ["os"], interp: "Valor teórico; compare com a osmolaridade do plasma só se o seu material trouxer a referência.", limites: ["Solução ideal, dissociação completa."] };
    }
  });

  // ---------- 5.9 Cálculo diferencial/integral, limites e estatística básica ----------
  RECEITAS.push({
    id: "calculo", area: "Matemática", nome: "Cálculo e estatística",
    detecta: function (Q) {
      if (/\b(derivad\w*|derive|integral|integre|limite|lim)\b/.test(Q.n) && /x/.test(Q.n)) return 0.85;
      if (/\b(media|mediana|desvio padrao|variancia|amplitude)\b/.test(Q.n) && Q.fatos.filter(function (f) { return f.dim === null; }).length >= 3) return 0.8;
      return 0;
    },
    resolver: function (Q) { return /\b(media|mediana|desvio padrao|variancia)\b/.test(Q.n) && !/\b(derivad\w*|derive|integral|integre|limite)\b/.test(Q.n) ? estatistica(Q) : calculo(Q); }
  });
  function ar(x) { return Number(Number(x).toPrecision(12)); }
  function estatistica(Q) {
    var xs = Q.fatos.filter(function (f) { return f.dim === null; }).map(function (f) { f.usado = true; return f.v; });
    if (xs.length < 2) return pedido(Q, ["a lista de valores (ao menos 2)"]);
    var nn = xs.length, s = 0; xs.forEach(function (x) { s += x; }); var m = s / nn;
    var ss = 0; xs.forEach(function (x) { ss += (x - m) * (x - m); });
    var srt = xs.slice().sort(function (a, b) { return a - b; }), med = nn % 2 ? srt[(nn - 1) / 2] : (srt[nn / 2 - 1] + srt[nn / 2]) / 2;
    var vp = ss / nn, va = ss / (nn - 1), ped = Q.pedido, passos = [], res = [];
    passos.push("n = " + nn + ";  Σx = " + f6(s) + ";  média = Σx ÷ n = " + f6(m));
    passos.push("Σ(x − média)² = " + f6(ss));
    if (/\bmediana\b/.test(ped)) res.push("Mediana = " + f6(med));
    if (/\bmedia\b/.test(ped) || !res.length) res.push("Média = " + f6(m));
    if (/\b(desvio|variancia)\b/.test(ped)) {
      var pop = /\bpopulacion\w*|populacao\b/.test(Q.n), amo = /\bamostra\w*\b/.test(Q.n);
      if (/\bvariancia\b/.test(ped)) { if (!pop || amo) res.push("Variância amostral (÷ n−1) = " + f6(va)); if (pop || !amo) res.push("Variância populacional (÷ n) = " + f6(vp)); }
      if (/\bdesvio\b/.test(ped)) { if (!pop || amo) res.push("Desvio padrão amostral (÷ n−1) = " + f6(Math.sqrt(va))); if (pop || !amo) res.push("Desvio padrão populacional (÷ n) = " + f6(Math.sqrt(vp))); }
      if (!pop && !amo) hip(Q, "O enunciado não diz se os dados são amostra ou população; mostrei as duas versões (amostral usa n−1, populacional usa n).");
    }
    Q.validacoes.push({ tipo: "matemática", ok: Math.abs(xs.reduce(function (a, x) { return a + (x - m); }, 0)) <= 1e-9 * Math.max(1, Math.abs(s)), texto: "Soma dos desvios em relação à média = 0 (propriedade da média)." });
    return { titulo: "Estatística descritiva", areas: ["Matemática (estatística)"], pede: "as medidas pedidas", conhecimento: "Média, mediana e dispersão (desvio padrão = raiz da variância).", formula: "x̄ = Σx ÷ n ;  s² = Σ(x−x̄)² ÷ (n−1)", justificativa: "Há uma lista de valores sem unidade.", passos: passos, resultados: res, dados: ["Valores (" + nn + "): " + xs.map(f6).join("; ")], interp: "Com poucos dados o desvio amostral é a estimativa não viciada da variância populacional.", limites: ["Nenhuma suposição sobre a distribuição dos dados."] };
  }
  // polinômios em x: { expoente: coeficiente }
  function polinomio(e) {
    var s = String(e).replace(/\s+/g, "").replace(/\*\*/g, "^").replace(/,/g, "."); if (!s) return null;
    if (/[^0-9x+\-*^.()]/.test(s) || /[()]/.test(s)) return null;
    var termos = s.replace(/^\+/, "").split(/(?=[+-])/), p = {};
    for (var i = 0; i < termos.length; i++) {
      var m = /^([+-]?)(\d*\.?\d*)\*?(x(?:\^(-?\d+))?)?$/.exec(termos[i]);
      if (!m || (m[2] === "" && !m[3])) return null;
      var c = m[2] === "" ? 1 : Number(m[2]), ex = m[3] ? (m[4] != null ? Number(m[4]) : 1) : 0;
      if (m[1] === "-") c = -c; p[ex] = (p[ex] || 0) + c;
    }
    return p;
  }
  function polTexto(p) {
    var ks = Object.keys(p).map(Number).sort(function (a, b) { return b - a; }), t = [];
    ks.forEach(function (k) { var c = p[k]; if (c === 0) return; var cs = f6(Math.abs(c)), corpo = k === 0 ? cs : (Math.abs(c) === 1 ? "" : cs + "·") + "x" + (k !== 1 ? "^" + k : ""); t.push((c < 0 ? "−" : (t.length ? "+" : "")) + (t.length || c < 0 ? " " : "") + corpo); });
    return t.length ? t.join(" ").replace(/^\s+/, "").replace(/ − /g, " − ").replace(/^− /, "−") : "0";
  }
  function polAval(p, x) { var s = 0; Object.keys(p).forEach(function (k) { s += p[k] * Math.pow(x, Number(k)); }); return s; }
  function polDeriv(p) { var d = {}; Object.keys(p).forEach(function (k) { k = Number(k); if (k !== 0) d[k - 1] = (d[k - 1] || 0) + p[k] * k; }); return d; }
  function polInt(p) { var d = {}; Object.keys(p).forEach(function (k) { k = Number(k); if (k === -1) throw new ErroP("A primitiva de 1/x é ln|x|; só trato polinômios de forma simbólica."); d[k + 1] = (d[k + 1] || 0) + p[k] / (k + 1); }); return d; }
  function exprAval(e, x) {
    var s = String(e).replace(/(\d)\s*x/g, "$1*x").replace(/x\s*(\d)/g, "x*$1").replace(/\)\s*(\(|x|\d)/g, ")*$1").replace(/x\s*\(/g, "x*(").replace(/(\d)\s*\(/g, "$1*(").replace(/\^\s*-\s*(\d)/g, "^(-$1)").replace(/\be\s*\^/g, "exp(1)^").replace(/(\d)(sin|cos|tan|ln|log|sqrt|exp)/g, "$1*$2").replace(/x(sin|cos|tan|ln|log|sqrt|exp)/g, "x*$1");
    s = s.replace(/\bexp\(1\)\^\(?([^)]*)\)?/g, function (_, a) { return "exp(" + a + ")"; });
    return FC.avaliar(s, { x: x });
  }
  function calculo(Q) {
    var n = Q.n, tipo = /\b(derivad\w*|derive)\b/.test(n) ? "d" : /\b(integral|integre)\b/.test(n) ? "i" : /\b(limite|lim)\b/.test(n) ? "l" : null;
    if (!tipo) return null;
    var m = /(?:derivad\w*|derive|integral|integre|limite|lim)\s+(?:indefinida\s+|definida\s+)?(?:de\s+|da\s+funcao\s+|da\s+)?(?:f\(x\)\s*=\s*|y\s*=\s*)?(.+?)(?=\s+(?:em|no ponto|quando|para|de\s+-?[\d.,]+\s+(?:a|ate)|entre|no intervalo|x\s*=)\b|$)/.exec(Q.pedido + " " + (Q.pedido === Q.n ? "" : ""));
    var alvoTxt = m ? m[1] : null;
    if (!alvoTxt) { var m2 = /(?:derivad\w*|derive|integral|integre|limite|lim)\s+(?:indefinida\s+|definida\s+)?(?:de\s+)?(.+)$/.exec(Q.n); alvoTxt = m2 ? m2[1] : null; }
    if (!alvoTxt) return pedido(Q, ["a função f(x)"]);
    alvoTxt = alvoTxt.replace(/^f\(x\)\s*=\s*/, "").replace(/[?]+$/, "").replace(/\s+(?:no|em)\s*$/, "").trim();
    var pt = /(?:\bem\b|\bno ponto\b|\bpara\b|\bquando\b)\s*x\s*(?:=|tende a|tendendo a)?\s*(-?\d+(?:[.,]\d+)?)/.exec(Q.n), ptv = pt ? FC._lerNumero(pt[1]) : null;
    var inter = /\bde\s*(-?\d+(?:[.,]\d+)?)\s*(?:a|ate)\s*(-?\d+(?:[.,]\d+)?)/.exec(Q.n) || /\bentre\s*(-?\d+(?:[.,]\d+)?)\s*e\s*(-?\d+(?:[.,]\d+)?)/.exec(Q.n);
    var pol = polinomio(alvoTxt), passos = [], res = [], dados = ["f(x) = " + alvoTxt];
    var interp = "", validOK = true;
    if (tipo === "d") {
      if (pol) {
        var dp = polDeriv(pol); passos.push("Regra da potência: (c·xⁿ)′ = c·n·xⁿ⁻¹, termo a termo."); res.push("f′(x) = " + polTexto(dp));
        if (ptv != null) { var v = polAval(dp, ptv); passos.push("f′(" + f6(ptv) + ") = " + f6(v)); res.push("f′(" + f6(ptv) + ") = " + f6(v));
          var h = 1e-5 * Math.max(1, Math.abs(ptv)), num = (exprAval(alvoTxt, ptv + h) - exprAval(alvoTxt, ptv - h)) / (2 * h);
          Q.validacoes.push({ tipo: "matemática", ok: Math.abs(num - v) <= 1e-5 * Math.max(1, Math.abs(v)), texto: "Verificação numérica (diferença central, h = " + f6(h) + "): " + f6(num) + " ≈ " + f6(v) + "." }); }
      } else {
        if (ptv == null) return pedido(Q, [], "Derivada simbólica só para polinômios; para outras funções consigo o valor numérico da derivada em um ponto (diga \"em x = ...\").");
        var h2 = 1e-5 * Math.max(1, Math.abs(ptv)), d1 = (exprAval(alvoTxt, ptv + h2) - exprAval(alvoTxt, ptv - h2)) / (2 * h2), h3 = h2 / 2, d2 = (exprAval(alvoTxt, ptv + h3) - exprAval(alvoTxt, ptv - h3)) / (2 * h3);
        passos.push("Derivada numérica por diferença central: [f(a+h) − f(a−h)] ÷ 2h, com h = " + f6(h2) + " e h = " + f6(h3) + ".");
        res.push("f′(" + f6(ptv) + ") ≈ " + f6(d2) + " (valor numérico aproximado)");
        Q.validacoes.push({ tipo: "matemática", ok: Math.abs(d1 - d2) <= 1e-5 * Math.max(1, Math.abs(d2)), texto: "Os dois passos h e h/2 concordam: " + f6(d1) + " e " + f6(d2) + "." });
        hip(Q, "Função não polinomial: resultado numérico aproximado, não simbólico.");
      }
    } else if (tipo === "i") {
      if (inter) {
        var a = FC._lerNumero(inter[1]), b = FC._lerNumero(inter[2]);
        var N = 2000, hh = (b - a) / N, S = exprAval(alvoTxt, a) + exprAval(alvoTxt, b), k;
        for (k = 1; k < N; k++) S += (k % 2 ? 4 : 2) * exprAval(alvoTxt, a + k * hh);
        var simp = S * hh / 3;
        if (pol) { var P = polInt(pol), ex = polAval(P, b) - polAval(P, a); passos.push("Primitiva F(x) = " + polTexto(P) + " (+ C);  integral = F(b) − F(a)."); passos.push("F(" + f6(b) + ") − F(" + f6(a) + ") = " + f6(ex)); res.push("∫ de " + f6(a) + " a " + f6(b) + " = " + f6(ex));
          Q.validacoes.push({ tipo: "matemática", ok: Math.abs(simp - ex) <= 1e-7 * Math.max(1, Math.abs(ex)), texto: "Verificação por integração numérica (Simpson, 2000 subintervalos): " + f6(simp) + "." }); }
        else { var N2 = 1000, h2b = (b - a) / N2, S2 = exprAval(alvoTxt, a) + exprAval(alvoTxt, b); for (k = 1; k < N2; k++) S2 += (k % 2 ? 4 : 2) * exprAval(alvoTxt, a + k * h2b);
          var s2 = S2 * h2b / 3; res.push("∫ de " + f6(a) + " a " + f6(b) + " ≈ " + f6(simp) + " (numérico)"); passos.push("Regra de Simpson com 1000 e 2000 subintervalos.");
          Q.validacoes.push({ tipo: "matemática", ok: Math.abs(simp - s2) <= 1e-6 * Math.max(1, Math.abs(simp)), texto: "Os dois refinamentos concordam: " + f6(s2) + " e " + f6(simp) + "." }); hip(Q, "Função não polinomial: integral definida calculada numericamente (aproximada)."); }
      } else if (pol) { var P2 = polInt(pol); passos.push("Regra da potência: ∫c·xⁿ dx = c·xⁿ⁺¹ ÷ (n+1)."); res.push("∫ f(x) dx = " + polTexto(P2) + " + C"); }
      else return pedido(Q, [], "Integral indefinida simbólica só para polinômios; para outras funções informe os limites (\"de a até b\") e calculo o valor numérico.");
    } else {
      var lim = /(?:tende|tendendo)\s*a\s*(-?\d+(?:[.,]\d+)?|\+?infinito|-infinito)/.exec(n) || (pt ? [null, pt[1]] : null);
      if (!lim) return pedido(Q, ["o ponto para o qual x tende"]);
      var alvo = lim[1], inf = /infinito/.test(alvo);
      if (inf) { var sg = /^-/.test(alvo) ? -1 : 1, v1 = exprAval(alvoTxt, sg * 1e6), v2 = exprAval(alvoTxt, sg * 1e9); passos.push("Avaliação em |x| muito grande: x = " + f6(sg * 1e6) + " e x = " + f6(sg * 1e9) + "."); if (Math.abs(v1 - v2) <= 1e-5 * Math.max(1, Math.abs(v2))) res.push("limite ≈ " + f6(v2) + " (numérico)"); else res.push("Os valores não estabilizam (" + f6(v1) + " e " + f6(v2) + "): o limite pode divergir; numericamente não consigo afirmar.");
      } else {
        var a0 = FC._lerNumero(alvo), hs = [1e-6, 1e-8], L = [], R = [];
        hs.forEach(function (hz) { try { L.push(exprAval(alvoTxt, a0 - hz)); } catch (_) { L.push(NaN); } try { R.push(exprAval(alvoTxt, a0 + hz)); } catch (_) { R.push(NaN); } });
        passos.push("Valores à esquerda de " + f6(a0) + ": " + L.map(f6).join(", ") + ";  à direita: " + R.map(f6).join(", ") + ".");
        var okE = isFinite(L[1]) && Math.abs(L[0] - L[1]) <= 1e-4 * Math.max(1, Math.abs(L[1])), okD = isFinite(R[1]) && Math.abs(R[0] - R[1]) <= 1e-4 * Math.max(1, Math.abs(R[1]));
        if (okE && okD && Math.abs(L[1] - R[1]) <= 1e-4 * Math.max(1, Math.abs(L[1]))) { var vl = (L[1] + R[1]) / 2; res.push("limite ≈ " + f6(Math.round(vl * 1e6) / 1e6 === Math.round(vl) ? Math.round(vl) : vl) + " (valor numérico aproximado)"); }
        else if (okE && okD) res.push("Os limites laterais são diferentes (" + f6(L[1]) + " e " + f6(R[1]) + "): o limite não existe."); else res.push("Os valores crescem sem estabilizar: o limite é infinito ou não existe (conclusão numérica, não simbólica).");
        Q.validacoes.push({ tipo: "matemática", ok: true, texto: "Aproximação pelos dois lados com h = 10⁻⁶ e 10⁻⁸ para checar estabilidade." });
        hip(Q, "Limite avaliado numericamente (aproximado). Indeterminações como 0/0 aparecem como o valor para o qual os lados convergem.");
      }
    }
    return { titulo: tipo === "d" ? "Derivada" : tipo === "i" ? "Integral" : "Limite", areas: ["Matemática (cálculo)"], pede: tipo === "d" ? "a derivada" : tipo === "i" ? "a integral" : "o limite", conhecimento: tipo === "d" ? "Derivada: taxa de variação instantânea; para polinômios, regra da potência." : tipo === "i" ? "Integral: acúmulo; para polinômios, a primitiva pela regra da potência." : "Limite: valor de que f(x) se aproxima quando x tende a um ponto.", formula: tipo === "d" ? "(c·xⁿ)′ = c·n·xⁿ⁻¹" : tipo === "i" ? "∫c·xⁿ dx = c·xⁿ⁺¹ ÷ (n+1)" : "lim f(x), x → a", justificativa: pol ? "A função é polinomial: há solução simbólica exata." : "A função não é polinomial: uso aproximação numérica controlada.", dados: dados, passos: passos, resultados: res, interp: interp || "Resultado simbólico quando exibido como expressão; numérico aproximado quando marcado.", limites: ["Simbólico apenas para polinômios; demais funções recebem valor numérico aproximado."] };
  }

  // ======================= 6. RENDERIZAÇÃO =======================
  function li(arr, tag) { return "<" + tag + ">" + arr.map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</" + tag + ">"; }
  function P(t) { return "<p>" + t + "</p>"; }
  function secao(num, tit) { return "<p><strong>" + num + ". " + esc(tit) + "</strong></p>"; }
  function dadosHTML(Q) {
    var G = Q.grafo, forn = [], ref = [];
    Object.keys(G.n).forEach(function (id) {
      var n = G.n[id]; if (n.tipo !== "dado" || n.oculto) return;
      var t = esc(n.rot) + " = " + esc(mostrar(n.un, n.v).t);
      if (n.papel === "fornecido") forn.push(t + (n.orig ? ' <span class="farma-source">«' + esc(n.orig) + "»</span>" : ""));
      else ref.push(t + " <span class=\"farma-source\">(" + esc(n.papel) + (n.orig ? ": " + esc(n.orig) : "") + ")</span>");
    });
    return { forn: forn, ref: ref };
  }
  function renderizar(Q, d) {
    var G = Q.grafo, h = "", nCalc = 0, passos = [];
    if (d.passos) passos = d.passos.map(esc);
    else G.ord.forEach(function (id) { var n = G.n[id]; if (n.tipo !== "calc") return; nCalc++; passos.push("<strong>" + esc(n.rot) + "</strong>: " + esc(n.formula) + (n.subst && n.subst !== n.formula ? " → " + esc(G.sub(id)) : "") + " = <strong>" + esc(G.txt(id)) + "</strong>" + (n.nota ? ' <span class="farma-source">(' + esc(n.nota) + ")</span>" : "")); });
    var compacto = (d.passos ? d.passos.length : nCalc) <= 2;
    var invalido = Q.validacoes.filter(function (v) { return v.ok === false; });
    var areas = []; (d.areas || []).concat(Q.areas || []).forEach(function (a) { if (areas.indexOf(a) < 0) areas.push(a); });
    h += secao(1, "Identificação do problema") + P("<strong>" + esc(d.titulo) + "</strong> — " + esc(areas.join(" · ")));
    var dh = dadosHTML(Q), dadosX = (d.dados || []).map(esc);
    h += secao(2, "Dados");
    var lstD = dh.forn.concat(dadosX); h += lstD.length ? li(lstD, "ul") : P("Dados numéricos presentes no enunciado.");
    if (dh.ref.length) h += P("Constantes e referências usadas:") + li(dh.ref, "ul");
    h += secao(3, "O que se pede") + P(esc(d.pede));
    if (compacto) h += secao("4–6", "Conhecimento, método e justificativa") + P(esc(d.conhecimento) + " Método: <em>" + esc(d.formula) + "</em>. " + esc(d.justificativa));
    else h += secao(4, "Conhecimento científico envolvido") + P(esc(d.conhecimento)) + secao(5, "Fórmula ou método") + P("<em>" + esc(d.formula) + "</em>") + secao(6, "Justificativa da escolha") + P(esc(d.justificativa));
    h += secao("7–8", "Substituição e desenvolvimento") + li(passos, "ol");
    h += secao(9, "Validação");
    var vals = Q.validacoes.map(function (v) { return (v.ok ? "✔ " : "✘ ") + "<em>" + esc(v.tipo) + ":</em> " + esc(v.texto); });
    h += vals.length ? li(vals, "ul") : P("Sem verificações adicionais para este tipo de problema.");
    if (Q.equacaoBal) h += P("Equação balanceada: <strong>" + esc(Q.equacaoBal) + "</strong>");
    (Q.alertas || []).forEach(function (a) { h += P("⚠ " + esc(a)); });
    h += secao(10, "Resultado final");
    if (invalido.length) h += P("<strong>Não vou apresentar um resultado final:</strong> a validação encontrou inconsistência (acima). Revise os dados do enunciado.");
    else {
      var rs = d.resultados ? d.resultados.map(esc) : d.alvos.filter(function (id, k, arr) { return arr.indexOf(id) === k; }).map(function (id) { return esc(G.n[id].rot) + " = <strong>" + esc(G.txt(id)) + "</strong>"; });
      (Q.extras || []).filter(function (e) { return /^Reagente limitante/.test(e); }).forEach(function (e) { rs.push(esc(e)); });
      h += rs.length > 1 ? li(rs, "ul") : P(rs[0] || "—");
    }
    h += secao(11, "Interpretação e limites") + P(esc(d.interp));
    var notas = (Q.extras || []).filter(function (e) { return !/^Reagente limitante/.test(e); }).concat(d.limites || []);
    if (Q.hipoteses.length) h += P("<em>Hipóteses assumidas</em> (diferentes de dados fornecidos):") + li(Q.hipoteses.map(esc), "ul");
    if (notas.length) h += '<p class="farma-source">' + esc(notas.join(" ")) + "</p>";
    return h;
  }
  function renderPedido(Q, ped) {
    var h = "<p><strong>Entendi o problema, mas ainda não dá para resolver com segurança.</strong></p>";
    if (ped.motivo) h += P(esc(ped.motivo));
    if (ped.faltam && ped.faltam.length) h += P("Preciso de:") + li(ped.faltam.map(esc), "ul");
    var dh = dadosHTML(Q), ident = [];
    Q.fatos.forEach(function (f) { if (f.dim || /\d/.test(f.rotulo)) ident.push(esc(f.rotulo) + (f.origem ? ' <span class="farma-source">«' + esc(f.origem) + "»</span>" : "")); });
    if (ident.length) h += P("O que consegui extrair do enunciado:") + li(ident.slice(0, 12), "ul");
    if (Q.hipoteses.length) h += '<p class="farma-source">' + esc(Q.hipoteses.join(" ")) + "</p>";
    h += '<p class="farma-source">Não invento dados nem condições que o enunciado não traz.</p>';
    return h;
  }

  // ======================= 7. ORQUESTRAÇÃO =======================
  function limparTentativa(Q) {
    Q.grafo = new Grafo(); Q.hipoteses = []; Q.validacoes = []; Q.ambiguos = []; Q.areas = []; Q.extras = []; Q.alertas = []; Q.equacaoBal = null;
    Q.fatos.forEach(function (f) { f.usado = false; f.papel = null; });
  }
  function analisar(texto) {
    var Q = criarQ(texto);
    try { prepararQ(Q); } catch (e) { Q.erro = e; return Q; }
    var cand = [];
    RECEITAS.forEach(function (r) { var s = 0; try { s = r.detecta(Q) || 0; } catch (_) { s = 0; } if (s >= 0.5) cand.push({ r: r, s: s }); });
    cand.sort(function (a, b) { return b.s - a.s; });
    Q.candidatas = cand.map(function (c) { return c.r.id + ":" + c.s; });
    Q.cand = cand;
    return Q;
  }
  function resolverQ(Q) {
    var primeiroPedido = null;
    for (var k = 0; k < Q.cand.length; k++) {
      var rc = Q.cand[k]; limparTentativa(Q);
      var r = null;
      try { r = rc.r.resolver(Q); } catch (e) { if (e instanceof ErroP || (e && e.codigo)) r = { pedido: { faltam: [], motivo: e.message } }; else { r = null; if (root.console && root.FarmaProblemas && root.FarmaProblemas.depurar) root.console.warn("FarmaProblemas:", e); } }
      if (!r) continue;
      if (r.pedido) { if (!primeiroPedido) primeiroPedido = { rc: rc, ped: r.pedido, snap: snapshot(Q) }; continue; }
      Q.recipe = rc.r.id; Q.desc = r; return { ok: true };
    }
    if (primeiroPedido) { Q.recipe = primeiroPedido.rc.r.id; limparTentativa(Q); Q.pedidoDados = primeiroPedido.ped; return { ped: primeiroPedido.ped, score: primeiroPedido.rc.s }; }
    return null;
  }
  function snapshot(Q) { return null; }

  // itens a), b), c) ... com enunciado-base compartilhado
  function dividirItens(t) {
    var re = /(?:^|\n|\s)(?:\(?[a-eA-E]\)|\(?[ivIV]{1,3}\)|[1-5][.)])\s+/g, idx = [], m;
    while ((m = re.exec(t))) idx.push({ i: m.index, fim: re.lastIndex });
    if (idx.length < 2) return null;
    var base = t.slice(0, idx[0].i).trim(), itens = [];
    for (var k = 0; k < idx.length; k++) itens.push(t.slice(idx[k].fim, k + 1 < idx.length ? idx[k + 1].i : t.length).trim());
    if (!base || itens.some(function (x) { return x.length < 4; })) return null;
    return { base: base, itens: itens };
  }

  function tentarUm(texto, ehLongo) {
    var Q = analisar(texto);
    if (!Q.cand || !Q.cand.length) return null;
    if (!Q.fatos.length && !Q.equacao) return null;
    var r = resolverQ(Q); if (!r) return null;
    if (r.ped) { if (r.score < 0.7 && !ehLongo) return null; return { Q: Q, html: renderPedido(Q, r.ped), tipo: "pedido" }; }
    var d = Q.desc;
    return { Q: Q, html: renderizar(Q, d), tipo: "resultado", ok: !Q.validacoes.some(function (v) { return v.ok === false; }), desc: d };
  }
  function resumo(res, rot) {
    var Q = res.Q, d = res.desc, G = Q.grafo, h = "<p><strong>" + esc(rot) + "</strong> — " + esc(d.titulo) + "</p>";
    if (res.tipo === "pedido") return h + renderPedido(Q, Q.pedidoDados);
    var rs = d.resultados ? d.resultados.map(esc) : d.alvos.filter(function (id, k, arr) { return arr.indexOf(id) === k; }).map(function (id) { return esc(G.n[id].rot) + " = <strong>" + esc(G.txt(id)) + "</strong>"; });
    h += res.ok ? li(rs, "ul") : P("<strong>Inconsistência detectada na validação; sem resultado final.</strong>");
    h += '<p class="farma-source">Validação: ' + Q.validacoes.filter(function (v) { return v.ok; }).length + " de " + Q.validacoes.length + " verificações ok" + (Q.hipoteses.length ? "; hipóteses: " + esc(Q.hipoteses.join(" ")) : "") + "</p>";
    (Q.alertas || []).forEach(function (a) { h += P("⚠ " + esc(a)); });
    return h;
  }

  function tentar(texto) {
    try {
      var t = String(texto == null ? "" : texto);
      if (!/\d/.test(t) && !/\b(um|uma|dois|duas|tres|quatro|cinco|meio|meia|dez|vinte|cem)\b/i.test(t)) return null;
      var palavras = t.trim().split(/\s+/).length, longo = palavras >= 14 || /\n/.test(t);
      var it = dividirItens(t);
      if (it) {
        var parts = [], algum = false, rotulos = ["a", "b", "c", "d", "e"];
        for (var k = 0; k < it.itens.length; k++) {
          var r1 = tentarUm(it.base + ". " + it.itens[k], true);
          if (r1) { algum = true; parts.push(resumo(r1, "Item " + rotulos[k] + ")")); }
          else parts.push("<p><strong>Item " + rotulos[k] + ")</strong> — não consegui identificar um método para este item; reescreva-o com os dados e a pergunta.</p>");
        }
        if (algum) return { id: "problema", html: "<p>Resolvi item por item, cada um com sua própria memória de dados (um item não contamina o outro):</p>" + parts.join(""), chips: [] };
      }
      var r = tentarUm(t, longo);
      if (!r) return null;
      return { id: "problema", html: r.html, chips: [], tipo: r.tipo, recipe: r.Q.recipe };
    } catch (e) { return null; }
  }

  function registrar(rc) {
    if (!rc || !rc.id || typeof rc.detecta !== "function" || typeof rc.resolver !== "function") return false;
    for (var i = 0; i < RECEITAS.length; i++) if (RECEITAS[i].id === rc.id) { RECEITAS[i] = rc; return true; }
    RECEITAS.push(rc); return true;
  }

  function representar(Q) {
    var topo = Q.cand && Q.cand.length ? Q.cand[0] : null;
    var pergunta = String(Q.pergunta || "").toLowerCase();
    var objetivo = /\b(balancear|balanceie|balanceamento)\b/.test(pergunta) ? "balancear_equacao" :
      /\b(deriv|derive)\w*/.test(pergunta) ? "derivar" :
      /\b(integr|integre)\w*/.test(pergunta) ? "integrar" :
      /\blimite\b/.test(pergunta) ? "limite" :
      /\b(grafico|grafique|plote)\b/.test(pergunta) ? "grafico" :
      /\b(media|media ponderada)\b/.test(pergunta) ? "media" :
      /\b(conver|transform)\w*/.test(pergunta) ? "converter" :
      /\b(qual porcentagem|qual percentual|que porcentagem)\b/.test(pergunta) ? "porcentagem" :
      (Q.equacao && /\b(massa|volume|mol|rendimento|reagente)\b/.test(Q.n)) ? "estequiometria" :
      /\b(desconto|acrescimo|preco final|quanto pagou)\b/.test(Q.n) ? "calcular_valor_com_percentual" :
      /\b(resolva|resolver)\w*.*\b(equacao|sistema)\b/.test(pergunta) ? "resolver_equacao" :
      /\b(qual|quanto|quantos|calcule|determinar|determine|encontrar|encontre|obter|obtenha)\b/.test(pergunta) ? "calcular" : "nao_identificado";
    return {
      versao: 1,
      original: Q.original,
      normalizado: Q.n,
      objetivo: objetivo,
      pergunta: Q.pergunta,
      dados: Q.fatos.map(function (f) { return { valor: f.v, valorOriginal: f.vOrig, unidade: f.un && f.un.rot || "", dimensao: f.dim || null, rotulo: f.rotulo, origem: f.origem }; }),
      unidades: Q.fatos.filter(function (f) { return f.un && f.un.rot; }).map(function (f) { return f.un.rot; }),
      variaveis: [],
      incognitas: Q.pedidoDados && Q.pedidoDados.faltam ? Q.pedidoDados.faltam.slice() : [],
      condicoes: Q.hipoteses.slice(),
      restricoes: Q.ambiguos.slice(),
      subproblemas: Q.frases.slice(),
      metodo: Q.recipe || (topo && topo.r.id) || null,
      metodosCandidatos: (Q.cand || []).map(function (c) { return { id: c.r.id, scoreHeuristico: c.s }; }),
      scoreHeuristico: topo ? topo.s : null,
      confianca: null,
      informacoesAusentes: Q.pedidoDados && Q.pedidoDados.faltam ? Q.pedidoDados.faltam.slice() : [],
      ambiguidades: Q.ambiguos.slice()
    };
  }

  root.FarmaProblemas = {
    versao: "1.1.0", tentar: tentar, analisar: function (t) { var Q = analisar(t); try { resolverQ(Q); } catch (_) { /* inspeção apenas */ } Q.representacao = representar(Q); return Q; }, representar: function (t) { return representar(analisar(t)); }, registrar: registrar,
    receitas: function () { return RECEITAS.map(function (r) { return { id: r.id, nome: r.nome, area: r.area }; }); },
    _interno: { balancear: balancear, polinomio: polinomio, Grafo: Grafo, limpar: limpar, extrairEquacao: extrairEquacao }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = root.FarmaProblemas;
})(typeof window !== "undefined" ? window : globalThis);
