
/*
 * FarmácIA — Interpretador linguístico complementar
 * FarmaGírias v3.0.0
 *
 * Carregar depois de farmacia-ia.js.
 *
 * Complementa o interpretador principal:
 * - entende abreviações e gírias;
 * - reduz letras repetidas;
 * - corrige erros de digitação conhecidos;
 * - reconhece diferentes formas de pedir a mesma coisa;
 * - identifica intenção e modificadores pedagógicos;
 * - aproveita o contexto da conversa.
 *
 * Não substitui nem altera o classificador de segurança,
 * a extração de medicamentos, doses, unidades ou entidades.
 */

(function (root) {
  "use strict";

  var M = root.FarmaMod = root.FarmaMod || {};

  if (root.FarmaGirias && root.FarmaGirias.versao === "3.0.0") return;

  // =========================================================
  // 1. ABREVIAÇÕES E GÍRIAS
  // =========================================================

  var ABREV = {
    oq: "o que",
    oque: "o que",
    pq: "por que",
    pqe: "por que",
    vc: "voce",
    vcs: "voces",
    tb: "tambem",
    tbm: "tambem",
    tmb: "tambem",
    td: "tudo",
    tds: "todos",
    mt: "muito",
    mto: "muito",
    mta: "muita",
    pra: "para",
    pro: "para o",
    qnt: "quanto",
    qto: "quanto",
    qnto: "quanto",
    qts: "quantos",
    dps: "depois",
    hj: "hoje",
    amnh: "amanha",
    agr: "agora",
    msm: "mesmo",
    n: "nao",
    nn: "nao",
    nd: "nada",
    cmg: "comigo",
    pfv: "por favor",
    pf: "por favor",
    pfvr: "por favor",
    blz: "beleza",
    vlw: "valeu",
    obg: "obrigado",
    obgd: "obrigado",
    flw: "falou",
    ta: "esta",
    tao: "estao",
    cm: "como",
    qdo: "quando",
    qd: "quando",
    sbr: "sobre",
    vdd: "verdade",
    dnv: "de novo",
    fzr: "fazer",
    fz: "faz",
    ngm: "ninguem",
    mds: "meu deus",
    mn: "mano",
    ss: "sim",
    explik: "explica",
    xplica: "explica",
    cmo: "como",
    dif: "diferenca",
    difs: "diferencas",
    resumao: "resumo",
    rem: "remedio",
    remedios: "remedio",
    medic: "medicamento",
    ab: "antibiotico",

    // Gírias informadas pelo usuário.
    ko: "cao",
    ox: "oxe",
    oxi: "oxe",
    oxe: "oxe",
    nss: "nossa",
    divei: "arrasei",
    divou: "arrasou",
    plmds: "pelo amor de deus",
    plmdds: "pelo amor de deus",
    tmlc: "ta maluco",
    clr: "claro",
    pdp: "pode pa",
    pdc: "pode crer",
    btf: "boto fe",
    pse: "pois e",
    dmr: "demorou",
    qria: "queria",
    vms: "vamos",
    aq: "aqui",
    aki: "aqui",
    gnt: "gente",
    glr: "galera",
    sla: "sei la",
    sdds: "saudades",
    ctz: "certeza",
    naum: "nao",

    // "Old" costuma significar "claro que sim".
    old: "claro que sim",

    // "slk": exclamação informal de espanto ("sem palavras"); o sentido final depende do contexto da frase.
    slk: "sem palavras",
    kd: "cade"
  };

  /*
   * Classe de cada expressão do cadastro. O cadastro (ABREV) continua sendo a fonte da tradução;
   * a classe só diz que papel social ela tem, para separar "reação + pedido" ("MDS, quanto é 3^3?").
   */
  var INTERJ = { mds: 1, slk: 1, nss: 1, oxe: 1, ox: 1, oxi: 1, plmds: 1, plmdds: 1, pqp: 1, putz: 1, puts: 1, eita: 1, vish: 1, vixe: 1,
    caraca: 1, caramba: 1, poxa: 1, uai: 1, nossa: 1, credo: 1, aff: 1, ixi: 1, uau: 1, ai: 1, gente: 1, mano: 1, mn: 1, cara: 1, vei: 1, veio: 1,
    parceiro: 1, brother: 1, bro: 1 };
  var AGRADECE = { vlw: 1, valeu: 1, obg: 1, obgd: 1, obrigado: 1, obrigada: 1, brigado: 1, brigada: 1, flw: 1, falou: 1, blz: 1, beleza: 1, ok: 1, okay: 1, certo: 1, pronto: 1 };
  var LIGACAO = { agora: 1, entao: 1, bom: 1, tipo: 1, bora: 1, vamos: 1, ei: 1, oi: 1, ola: 1, opa: 1, e: 1 };
  var FRASES_INTERJ = /^(ai )?(meu deus|nossa senhora|pelo amor de deus|que isso|sem palavras)\b/;

  /*
   * "smt" não é convertido em uma instrução literal.
   * É preservado como expressão informal de reprovação.
   */

  // =========================================================
  // 2. CORREÇÃO DE ERROS DE ESCRITA
  // =========================================================

  var CORRECOES = {
    awui: "aqui",
    naum: "nao",
    farmacolojia: "farmacologia",
    interassao: "interacao",
    explicaa: "explica",
    medicamentoo: "medicamento",
    difernca: "diferenca"
  };

  function minusculo(texto) {
    return String(texto == null ? "" : texto)
      .toLocaleLowerCase("pt-BR");
  }

  function semAcento(texto) {
    return minusculo(texto)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  // =========================================================
  // 3. REPETIÇÃO DE LETRAS E RISADAS
  // =========================================================

  function reduzirRepeticoes(texto) {
    var s = minusculo(texto);

    /*
     * Risadas são preservadas como um sinal semântico.
     * Assim, "kkkkkk" não vira apenas "k".
     */
    s = s.replace(
      /\b(?:k{3,}|(?:ha){2,}h?a*|(?:ks){2,}|(?:rs){2,}|ahah{1,})\b/gi,
      " risada "
    );

    /*
     * Reduz sequências de três ou mais letras iguais.
     *
     * ooooooi   -> oi
     * naaaaaada -> nada
     * boooom    -> bom
     * siiiiiim  -> sim
     * nãããão    -> não
     *
     * Repetições ortográficas normais de duas letras
     * continuam preservadas: massa, carro, assar.
     */
    s = s.replace(/([a-zà-ú])\1{2,}/giu, "$1");

    return s;
  }

  // =========================================================
  // 4. NORMALIZAÇÃO DE EXPRESSÕES
  // =========================================================

  var FRASES = [
    [/\bqual (e )?(a )?utilidade (de|do|da)\b/g, "para que serve"],
    [/\bserve (pra|para) que\b/g, "para que serve"],
    [/\bpra que serve\b/g, "para que serve"],
    [/\bqual (e )?a funcao (de|do|da)\b/g, "funcao"],
    [/\bo que que e\b/g, "o que e"],
    [/\bme fala sobre\b/g, "explique"],
    [/\bme conta sobre\b/g, "explique"],
    [/\bna pratica\b/g, "exemplo"],
    [/\bno dia a dia\b/g, "exemplo"],
    [/\bcomo eu vejo isso na pratica\b/g, "exemplo"],
    [/\bfaz um resumao\b/g, "resumo"],
    [/\bresume pra mim\b/g, "resumo"],
    [/\bresume isso\b/g, "resumo"],
    [/\bnao entendi nada\b/g, "nao entendi"],
    [/\bn entendi nd\b/g, "nao entendi nada"],
    [/\bexplica como se eu fosse iniciante\b/g, "explica de forma simples"],
    [/\bcomo se eu fosse leigo\b/g, "explica de forma simples"],
    [/\bcompara os dois\b/g, "compare"],
    [/\bqual a diferenca entre eles\b/g, "diferenca"],
    [/\be o outro\b/g, "continuacao outro"],
    [/\be depois\b/g, "continuacao depois"],
    [/\be ai\b/g, "continuacao depois"]
  ];

  function normalizarFrases(texto) {
    var s = semAcento(texto);

    FRASES.forEach(function (regra) {
      s = s.replace(regra[0], regra[1]);
    });

    return s.replace(/\s+/g, " ").trim();
  }

  function chaveCadastro(k) { return Object.prototype.hasOwnProperty.call(ABREV, k); }

  /*
   * Consulta o cadastro (ABREV) para um token já em minúsculas e sem acento:
   * exato -> sem letras repetidas ("mdss", "blzzz") -> letras vizinhas trocadas ("vwl").
   * Só aceita variações para chaves com 3+ letras, para não transformar palavras comuns.
   */
  function chaveDe(tok) {
    if (chaveCadastro(tok)) return tok;
    if (tok.length < 3 || tok.length > 8) return "";
    var sem = tok.replace(/(.)\1+/g, "$1");
    if (sem !== tok && sem.length >= 3 && chaveCadastro(sem)) return sem;
    if (tok.length <= 4) {
      for (var i = 0; i < tok.length - 1; i++) {
        var t = tok.slice(0, i) + tok.charAt(i + 1) + tok.charAt(i) + tok.slice(i + 2);
        if (t !== tok && t.length >= 3 && chaveCadastro(t)) return t;
      }
    }
    return "";
  }
  function resolverToken(tok) { var k = chaveDe(tok); return k ? ABREV[k] : tok; }

  // aplica o cadastro a todas as palavras do texto (mantém números, símbolos e pontuação)
  function expandirCadastro(s) {
    return s.replace(/[a-z]+/g, function (w) { return resolverToken(w); });
  }

  function normalizar(texto) {
    return expandirCadastro(normalizarFrases(reduzirRepeticoes(texto))).replace(/\s+/g, " ").trim();
  }

  function limparToken(w) { return semAcento(w).replace(/[^a-z]/g, ""); }
  function ehReacao(w) {
    var t = limparToken(w);
    if (!t) return "";
    if (/^(?:k{2,}|(?:ha)+h?|(?:he)+|(?:rs)+|(?:ks)+)$/.test(t) || t === "risada") return "risada";
    var c = t.replace(/([a-z])\1{2,}/g, "$1"), k = chaveDe(c);
    if (INTERJ[c] || (k && INTERJ[k])) return "interjeicao";
    if (AGRADECE[c] || (k && AGRADECE[k])) return "agradece";
    return "";
  }

  /*
   * Separa reações iniciais/finais ("MDS,", "slk", "kkkk", "mano") do pedido que vem junto.
   * Trabalha sobre o texto ORIGINAL: assim "MDS quanto é 3³?" entrega "quanto é 3³?" ao motor de cálculo,
   * com símbolos e números intactos.  { corpo, reacoes:[{tipo,texto,pos}] }
   */
  function separar(texto) {
    var orig = String(texto == null ? "" : texto), toks = [], re = /\S+/g, m;
    while ((m = re.exec(orig))) toks.push({ t: m[0], i: m.index });
    var ini = 0, fim = toks.length, reacoes = [];
    for (;;) {
      if (ini >= fim) break;
      var rest = semAcento(toks.slice(ini, fim).map(function (x) { return x.t; }).join(" "));
      var mf = FRASES_INTERJ.exec(rest.replace(/^[^a-z]+/, ""));
      if (mf) { var nTok = mf[0].split(" ").length; reacoes.push({ tipo: "interjeicao", texto: toks.slice(ini, ini + nTok).map(function (x) { return x.t; }).join(" "), pos: "ini" }); ini += nTok; continue; }
      var tp = ehReacao(toks[ini].t);
      if (!tp && reacoes.length && LIGACAO[limparToken(toks[ini].t)] && ini + 1 < fim) tp = "ligacao";   // "vlw, agora quanto é…": só depois de uma reação
      if (tp) { reacoes.push({ tipo: tp, texto: toks[ini].t, pos: "ini" }); ini++; continue; }
      break;
    }
    while (fim > ini) {
      var tf = ehReacao(toks[fim - 1].t);
      if (!tf) break;
      reacoes.push({ tipo: tf, texto: toks[fim - 1].t, pos: "fim" }); fim--;
    }
    var corpo = ini < fim ? orig.slice(toks[ini].i, toks[fim - 1].i + toks[fim - 1].t.length) : "";
    corpo = corpo.replace(/^[\s,;:!.\-–—]+/, "").trim();
    return { corpo: corpo, reacoes: reacoes };
  }

  // registro de novas expressões em tempo de execução (mesmo cadastro usado por todos os módulos)
  function registrar(chave, valor, classe) {
    chave = limparToken(chave); if (!chave || !valor) return false;
    ABREV[chave] = semAcento(valor).trim();
    if (classe === "interjeicao") INTERJ[chave] = 1;
    try { if (M.norma && M.norma.ABREV) M.norma.ABREV[chave] = ABREV[chave]; } catch (_) { /* opcional */ }
    return true;
  }

  // =========================================================
  // 5. CORREÇÃO APROXIMADA CONTROLADA
  // =========================================================

  function corrigirToken(token) {
    if (CORRECOES[token]) return CORRECOES[token];

    if (!token || token.length < 5 || /\d/.test(token)) {
      return token;
    }

    if (!M.busca || typeof M.busca.editDistance !== "function") {
      return token;
    }

    /*
     * A correção aproximada só utiliza palavras-pista
     * do interpretador, nunca o catálogo de medicamentos.
     */
    var pistas = M.norma && M.norma.PISTAS
      ? M.norma.PISTAS
      : [];

    var melhor = null;
    var menorDistancia = 2;
    var empate = false;

    pistas.forEach(function (candidato) {
      if (candidato.charAt(0) !== token.charAt(0)) return;

      if (Math.abs(candidato.length - token.length) > 1) {
        return;
      }

      var distancia = M.busca.editDistance(token, candidato);

      if (distancia < menorDistancia) {
        menorDistancia = distancia;
        melhor = candidato;
        empate = false;
      } else if (
        distancia === menorDistancia &&
        candidato !== melhor
      ) {
        empate = true;
      }
    });

    return melhor && !empate ? melhor : token;
  }

  // =========================================================
  // 6. INTEGRAÇÃO COM O NORMALIZADOR PRINCIPAL
  // =========================================================

  function instalarNormalizador() {
    if (
      !M.norma ||
      typeof M.norma.analisar !== "function" ||
      M.norma.analisar._farmaV3
    ) {
      return false;
    }

    var analisarOriginal = M.norma.analisar;

    if (M.norma.ABREV) {
      Object.keys(ABREV).forEach(function (chave) {
        M.norma.ABREV[chave] = ABREV[chave];
      });
    }

    function analisar(raw) {
      var original = String(raw == null ? "" : raw);

      var preparado = normalizar(original);

      // Mantém o analisador original como base.
      var resultado = analisarOriginal(preparado);

      if (!resultado || !Array.isArray(resultado.tokens)) {
        return resultado;
      }

      var tokens = [];
      var corrigidas = (resultado.corrigidas || []).slice();

      resultado.tokens.forEach(function (token) {
        var corrigido = corrigirToken(token);

        if (corrigido !== token) {
          corrigidas.push({
            de: token,
            para: corrigido,
            origem: "FarmaGírias"
          });
        }

        tokens.push(corrigido);
      });

      resultado.original = original;
      resultado.tokens = tokens;
      resultado.n = tokens.join(" ");
      resultado.corrigidas = corrigidas;
      resultado.risada = /\brisada\b/.test(resultado.n);

      return resultado;
    }

    analisar._farmaV3 = true;
    M.norma.analisar = analisar;

    return true;
  }

  // =========================================================
  // 7. IDENTIFICAÇÃO DA INTENÇÃO DO USUÁRIO
  // =========================================================

  function detectar(texto) {
    var n = normalizar(texto);

    return {
      exemplo: /\b(exemplo|exemplos|na pratica|caso pratico|dia a dia)\b/.test(n),

      resumo: /\b(resumo|resumir|resumao|sintese|em topicos)\b/.test(n),

      exercicio: /\b(questoes|questao|exercicios?|quiz|simulado|flashcards?|me testa|me teste|me pergunta)\b/.test(n),

      comparar: /\b(compar\w*|diferenca|versus|\bvs\b|qual e melhor|qual a diferenca)\b/.test(n),

      reformular: /\b(nao entendi|explica de novo|de outro jeito|de outra forma|mais simples|mais facil|linguagem simples|iniciante|leigo)\b/.test(n),

      aprofundar: /\b(aprofund\w*|mais detalhes|detalha|detalhe|explica melhor|mais a fundo)\b/.test(n),

      explicar: /\b(explica\w*|explique\w*|como funciona|como ocorre|por que|para que serve|funcao)\b/.test(n),

      definir: /\b(o que e|significa|significado|definicao|conceito)\b/.test(n),

      continuar:
        /\b(isso|disso|nisso|aquilo|esse|essa|ele|ela|eles|elas|deles|delas|o outro|a outra|continuacao|depois|mais)\b/.test(n) ||
        /^(e |mais |continua|continue|e agora|e ai|como assim)/.test(n),

      risada: /\brisada\b/.test(n),

      reprovacao: /\bsmt\b/.test(n)
    };
  }

  function contextoAtivo() {
    try {
      return !!(
        M.contexto &&
        M.contexto.topico &&
        M.contexto.topico()
      );
    } catch (e) {
      return false;
    }
  }

  // =========================================================
  // 8. INTEGRAÇÃO COM O INTERPRETADOR PRINCIPAL
  // =========================================================

  function instalarInterpretador() {
    if (
      !M.interpretador ||
      typeof M.interpretador.interpretar !== "function" ||
      M.interpretador.interpretar._farmaV3
    ) {
      return false;
    }

    var interpretarOriginal = M.interpretador.interpretar;

    function interpretar(raw) {
      var resultado = interpretarOriginal(raw);

      if (!resultado || typeof resultado !== "object") {
        return resultado;
      }

      var sinais = detectar(raw);
      var temContexto = contextoAtivo();

      resultado.compreensao = {
        versao: "3.0.0",
        sinais: sinais,
        contextoDisponivel: temContexto,
        textoAnalisado: normalizar(raw)
      };

      /*
       * REGRA DE SEGURANÇA:
       * Se o motor principal sinalizar risco, esta camada não
       * altera intenção, ação, risco ou classificação.
       */
      var v3 = resultado.v3 || {};

      var protegido =
        v3.acao === "seguranca" ||
        v3.risco === "pessoal" ||
        v3.risco === "intoxicacao" ||
        v3.risco === "urgencia" ||
        v3.nivelSeguranca === "critico";

      if (protegido) return resultado;

      resultado.modificadores = resultado.modificadores || {};

      // O usuário quer exemplos ou aplicação prática.
      if (sinais.exemplo) {
        resultado.modificadores.exemplo = true;

        if (!resultado.intencao) {
          resultado.intencao = "exemplo";
        }
      }

      // O usuário quer um resumo.
      if (sinais.resumo) {
        resultado.modificadores.resumo = true;
        resultado.intencao = "resumo";
      }

      // O usuário quer exercícios ou perguntas.
      if (sinais.exercicio) {
        resultado.intencao = "exercicio";
      }

      // O usuário quer comparar assuntos.
      if (sinais.comparar) {
        var conceitos = resultado.conceitos || [];
        var farmacos = resultado.farmacos || [];

        if (
          conceitos.length >= 2 ||
          farmacos.length >= 2 ||
          temContexto
        ) {
          resultado.intencao = "comparar";
        }
      }

      // O usuário não entendeu e quer outra explicação.
      if (sinais.reformular) {
        resultado.intencao = "reformular";
      }

      // O usuário quer aprofundamento.
      if (sinais.aprofundar) {
        resultado.intencao = "aprofundar";
      }

      // Definição ou explicação.
      if (sinais.definir && !resultado.intencao) {
        resultado.intencao = "definir";
      }

      if (sinais.explicar && !resultado.intencao) {
        resultado.intencao = "explicar";
      }

      /*
       * REFERÊNCIAS AO CONTEXTO:
       * "me explica isso", "e na prática?", "e o outro?",
       * "continua", "mais exemplos", "e depois?".
       */
      if (sinais.continuar && temContexto) {
        resultado.seguimento = true;
        resultado.anafora = true;

        if (!resultado.intencao && !sinais.risada) {
          resultado.intencao = "explicar";
        }
      }

      /*
       * Sem assunto anterior, não inventa o referente
       * de "isso", "ele", "o outro" ou "aquilo".
       */
      if (
        sinais.continuar &&
        !temContexto &&
        !(resultado.conceitos || []).length &&
        !(resultado.farmacos || []).length
      ) {
        resultado.faltaContexto = true;
      }

      // Risada isolada é uma interação social.
      if (
        sinais.risada &&
        normalizar(raw).replace(/\brisada\b/g, "").trim() === ""
      ) {
        resultado.intencao = "social";
        resultado.pedagogica = false;
      }

      // Pedido de cálculo (farmacia-calculo.js): o interpretador só sinaliza; quem resolve é o motor local.
      try {
        var corpoCalc = separar(raw).corpo || raw;
        if (root.FarmaCalculo && root.FarmaCalculo.reconhecer(corpoCalc)) {
          resultado.intencao = "calculo";
          resultado.modificadores.calculo = true;
          resultado.pedagogica = false;
          return resultado;
        }
      } catch (_) { /* o motor é opcional */ }

      if (resultado.intencao) {
        resultado.pedagogica = true;
      }

      return resultado;
    }

    interpretar._farmaV3 = true;
    M.interpretador.interpretar = interpretar;

    return true;
  }

  // =========================================================
  // 9. INTEGRAÇÃO AUTOMÁTICA
  // =========================================================

  function integrar() {
    return {
      normalizador: instalarNormalizador(),
      interpretador: instalarInterpretador()
    };
  }

  // =========================================================
  // 10. API PÚBLICA
  // =========================================================

  root.FarmaGirias = {
    versao: "3.0.0",

    integrar: integrar,

    normalizar: normalizar,

    ABREV: ABREV,
    expandir: normalizar,
    separar: separar,
    registrar: registrar,
    resolverToken: resolverToken,

    normalizarRepeticoes: reduzirRepeticoes,

    corrigirToken: corrigirToken,

    detectar: detectar,

    interpretar: function (texto) {
      return {
        original: String(texto == null ? "" : texto),
        normalizado: normalizar(texto),
        sinais: detectar(texto),
        integrado: !!(
          M.interpretador &&
          M.interpretador.interpretar
        )
      };
    }
  };

  // A integração acontece automaticamente ao carregar o arquivo.
  integrar();

  if (typeof module !== "undefined" && module.exports) module.exports = root.FarmaGirias;

})(typeof window !== "undefined" ? window : globalThis);