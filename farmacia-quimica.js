/*
 * FarmácIA — Camada química (RDKit.js + base local)
 * FarmaQuimica v1.0.0
 *
 * Carregar depois de farmacia-quimica-base.js e antes de farmacia.js.
 *
 * O que faz
 * - Carrega o RDKit.js (RDKit_minimal.js + RDKit_minimal.wasm, ambos na raiz do site) SOB DEMANDA, uma única vez
 *   por sessão (a Promise é reaproveitada), sem CDN. O .wasm é localizado por `locateFile`.
 * - Valida SMILES com o próprio RDKit; só desenha o que o RDKit aceitou como estrutura válida.
 * - Gera o desenho 2D em SVG no aparelho do usuário (nada é enviado a servidor).
 * - Consulta a base local (farmacia-quimica-base.js) por nome, sinônimo, id, fórmula e InChIKey.
 *   O RDKit NÃO sabe nomes de substâncias: o nome só chega à estrutura pela base. Se a substância não estiver
 *   lá, a resposta diz que não foi identificada — nunca se inventa um SMILES.
 * - No chat: `tentar(texto)` reconhece pedidos de estrutura e devolve { html, chips, promessa }.
 *   A mensagem guarda só um marcador <figure class="farma-mol" data-smiles>; `hidratar(elemento)` valida e
 *   desenha. Assim o histórico fica leve e o desenho é refeito a partir do SMILES ao reabrir a conversa.
 *
 * Desempenho (celulares modestos): nada é baixado nem compilado até o primeiro pedido químico; o motor fica na
 * memória depois disso; os SVGs já gerados ficam num cache pequeno (LRU); objetos do RDKit são sempre liberados
 * com delete(); há limite de tamanho do SMILES e de átomos pesados.
 *
 * Offline: o Service Worker guarda os dois arquivos do motor na primeira vez que são pedidos (cache primeiro).
 * Sem rede e sem essa primeira carga, a FarmácIA ainda mostra nome, fórmula e SMILES da base, e avisa que o
 * desenho não está disponível no momento.
 */
(function (root) {
  'use strict';

  var VERSAO = '1.0.0';
  var MAX_SMILES = 300;        // caracteres
  var MAX_ATOMOS = 120;        // átomos pesados: acima disso o desenho fica ilegível e pesado no celular
  var MAX_CACHE_SVG = 24;
  var TEMPO_MOTOR_MS = 60000;  // WebAssembly de 7 MB em aparelho lento + rede ruim

  var doc = typeof document !== 'undefined' ? document : null;
  var BASE = root.FarmaQuimicaBase || (typeof require === 'function' ? require('./farmacia-quimica-base.js') : { entradas: [] });
  var ENTRADAS = BASE.entradas || [];

  // Pasta de onde o próprio script foi carregado (RDKit_minimal.* ficam ao lado dele, na raiz).
  var DIR = './';
  try {
    if (doc && doc.currentScript && doc.currentScript.src) DIR = doc.currentScript.src.replace(/[^\/]*$/, '');
  } catch (e) { /* mantém './' */ }

  var cfg = { dir: null, init: null };   // usados nos testes em Node
  var motor = null, promessaMotor = null;

  // ------------------------------------------------------------------ utilidades
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function semAcento(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  var PARTICULAS = { de: 1, do: 1, da: 1, dos: 1, das: 1, o: 1, a: 1, os: 1, as: 1, um: 1, uma: 1 };
  // chave de comparação: minúsculas, sem acento, sem pontuação, sem artigos/preposições
  function chave(s) {
    var t = semAcento(String(s).toLowerCase()).replace(/[^a-z0-9]+/g, ' ').trim();
    if (!t) return '';
    return t.split(' ').filter(function (w) { return !PARTICULAS[w]; }).join(' ');
  }
  function fmtFormula(f) { return esc(f).replace(/(\d+)/g, '<sub>$1</sub>'); }
  function fmtNum(n, casas) { return Number(n).toFixed(casas).replace('.', ','); }
  function p(h) { return '<p>' + h + '</p>'; }

  // ------------------------------------------------------------------ índice da base
  var porNome = Object.create(null), porFormula = Object.create(null), porKey = Object.create(null), porId = Object.create(null);
  var chavesNome = [];   // [chave, entrada] para a busca aproximada
  (function indexar() {
    ENTRADAS.forEach(function (e) {
      porId[e.id] = e;
      porKey[e.inchikey] = e;
      (porFormula[e.formula] = porFormula[e.formula] || []).push(e);
      [e.nome, e.id.replace(/-/g, ' ')].concat(e.sin || []).forEach(function (n) {
        var k = chave(n);
        if (!k) return;
        if (!porNome[k]) { porNome[k] = e; chavesNome.push([k, e]); }
      });
    });
  })();

  function distancia(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      var minLinha = i;
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
        if (cur[j] < minLinha) minLinha = cur[j];
      }
      if (minLinha > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }

  // Busca na base. Devolve { tipo: 'exato'|'formula'|'sugestao'|'nenhum', itens: [entradas] }.
  // 'exato'     → nome/sinônimo/id (ou InChIKey) reconhecido; 'formula' → fórmula molecular (pode haver várias);
  // 'sugestao'  → nada exato, mas há nome parecido (erro de digitação): NÃO é resposta, só pergunta "quis dizer?".
  function buscar(consulta) {
    var bruto = String(consulta == null ? '' : consulta).trim();
    if (!bruto) return { tipo: 'nenhum', itens: [] };
    if (/^[A-Z]{14}-[A-Z]{10}-[A-Z]$/.test(bruto) && porKey[bruto]) return { tipo: 'exato', itens: [porKey[bruto]] };
    var k = chave(bruto);
    if (k && porNome[k]) return { tipo: 'exato', itens: [porNome[k]] };
    if (/^[A-Za-z0-9]+$/.test(bruto) && porFormula[bruto]) return { tipo: 'formula', itens: porFormula[bruto].slice() };
    if (k && k.length >= 4) {
      var max = k.length >= 9 ? 2 : 1, melhor = [], md = max + 1;
      chavesNome.forEach(function (par) {
        if (par[0].length < 4) return;
        var d = distancia(k, par[0], max);
        if (d <= max) {
          if (d < md) { md = d; melhor = [par[1]]; }
          else if (d === md && melhor.indexOf(par[1]) < 0) melhor.push(par[1]);
        }
      });
      if (melhor.length) return { tipo: 'sugestao', itens: melhor.slice(0, 3) };
    }
    return { tipo: 'nenhum', itens: [] };
  }

  // ------------------------------------------------------------------ motor RDKit
  function configurar(o) {
    o = o || {};
    if (o.dir != null) cfg.dir = o.dir;
    if (o.init) cfg.init = o.init;
  }
  function pasta() { return cfg.dir != null ? cfg.dir : DIR; }

  // Carrega o RDKit uma única vez. Falhas liberam a Promise para que uma nova tentativa (ex.: voltou a rede) funcione.
  function carregar() {
    if (motor) return Promise.resolve(motor);
    if (promessaMotor) return promessaMotor;
    promessaMotor = new Promise(function (resolve, reject) {
      var fim = false;
      var timer = setTimeout(function () { if (!fim) { fim = true; reject(new Error('motor-timeout')); } }, TEMPO_MOTOR_MS);
      function ok(m) { if (fim) return; fim = true; clearTimeout(timer); motor = m; resolve(m); }
      function falha(e) { if (fim) return; fim = true; clearTimeout(timer); reject(e instanceof Error ? e : new Error('motor-indisponivel')); }
      function iniciar() {
        var init = cfg.init || root.initRDKitModule;
        if (typeof init !== 'function') return falha(new Error('motor-sem-init'));
        try {
          // locateFile: diz ao Emscripten onde está o .wasm (ao lado de RDKit_minimal.js, na raiz do site)
          init({ locateFile: function (arq) { return pasta() + arq; } }).then(ok, falha);
        } catch (e) { falha(e); }
      }
      if (cfg.init || typeof root.initRDKitModule === 'function') return iniciar();
      if (!doc) return falha(new Error('motor-sem-dom'));
      var s = doc.createElement('script');
      s.src = pasta() + 'RDKit_minimal.js';
      s.async = true;
      s.onload = iniciar;
      s.onerror = function () { falha(new Error('motor-indisponivel')); };
      doc.head.appendChild(s);
    }).catch(function (e) { promessaMotor = null; throw e; });
    return promessaMotor;
  }
  function pronto() { return !!motor; }

  // ------------------------------------------------------------------ validação e desenho
  var SMILES_OK = /^[A-Za-z0-9@+\-\[\]()=#$:\/\\.%*]+$/;

  // Valida um SMILES com o RDKit. Nada é desenhado a partir de uma estrutura que não passe aqui.
  function validar(smiles) {
    var s = String(smiles == null ? '' : smiles).trim();
    if (!s) return { valido: false, motivo: 'vazio' };
    if (s.length > MAX_SMILES) return { valido: false, motivo: 'longo' };
    if (!SMILES_OK.test(s)) return { valido: false, motivo: 'caracteres' };
    if (!motor) return { valido: false, motivo: 'motor' };
    var m = null;
    try {
      try { m = motor.get_mol(s); } catch (e1) { m = null; }
      if (!m || !m.is_valid()) return { valido: false, motivo: 'invalido' };
      var desc = {}, inchi = '', key = '', canon = '';
      try { desc = JSON.parse(m.get_descriptors()); } catch (e2) { desc = {}; }
      if (desc.NumHeavyAtoms > MAX_ATOMOS) return { valido: false, motivo: 'grande', atomos: desc.NumHeavyAtoms };
      try { canon = m.get_smiles(); } catch (e3) { canon = s; }
      try { inchi = m.get_inchi(); key = motor.get_inchikey_for_inchi(inchi); } catch (e4) { inchi = ''; key = ''; }
      return {
        valido: true,
        smiles: s,
        canonico: canon,
        formula: inchi ? inchi.split('/')[1] || '' : '',
        massa: typeof desc.amw === 'number' ? desc.amw : null,
        atomos: desc.NumHeavyAtoms || 0,
        inchikey: key
      };
    } catch (e) {
      return { valido: false, motivo: 'invalido' };
    } finally {
      if (m) { try { m.delete(); } catch (e5) { /* já liberado */ } }
    }
  }

  var PALETA = { '6': [0.12, 0.12, 0.12], '7': [0.10, 0.30, 0.80], '8': [0.80, 0.10, 0.10], '16': [0.62, 0.45, 0.00], '17': [0.05, 0.55, 0.20], '15': [0.70, 0.35, 0.00], '9': [0.05, 0.55, 0.20], '35': [0.55, 0.20, 0.10] };
  var cacheSvg = [];   // LRU simples: [{k, svg}]

  function tamanho(atomos) { return atomos <= 12 ? [280, 200] : atomos <= 32 ? [360, 260] : [440, 320]; }

  function limparSvg(svg) {
    var i = svg.indexOf('<svg');
    if (i < 0) return null;
    svg = svg.slice(i).replace(/<!--[\s\S]*?-->/g, '');
    // largura/altura em px viram 100% (o CSS manda no tamanho); o viewBox preserva a proporção
    svg = svg.replace(/(<svg\b[^>]*?)\swidth=['"][^'"]*['"]/, '$1').replace(/(<svg\b[^>]*?)\sheight=['"][^'"]*['"]/, '$1');
    svg = svg.replace('<svg ', '<svg width="100%" ');
    return svg;
  }

  // SVG da estrutura (string) ou null se o SMILES não for válido. Só existe desenho de estrutura validada.
  function desenhar(smiles) {
    var s = String(smiles == null ? '' : smiles).trim();
    for (var i = 0; i < cacheSvg.length; i++) {
      if (cacheSvg[i].k === s) { var hit = cacheSvg.splice(i, 1)[0]; cacheSvg.push(hit); return hit.svg; }
    }
    var v = validar(s);
    if (!v.valido) return null;
    var m = null, svg = null, dim = tamanho(v.atomos);
    try {
      m = motor.get_mol(s);
      if (!m || !m.is_valid()) return null;
      svg = m.get_svg_with_highlights(JSON.stringify({
        width: dim[0], height: dim[1], padding: 0.12, bondLineWidth: 2, clearBackground: false,
        addStereoAnnotation: false, atomColourPalette: PALETA, fixedBondLength: 36
      }));
    } catch (e) {
      svg = null;
    } finally {
      if (m) { try { m.delete(); } catch (e2) { /* já liberado */ } }
    }
    svg = svg ? limparSvg(svg) : null;
    if (!svg || svg.indexOf('<path') < 0) return null;
    cacheSvg.push({ k: s, svg: svg });
    if (cacheSvg.length > MAX_CACHE_SVG) cacheSvg.shift();
    return svg;
  }

  // Compara uma estrutura válida com a base: mesma molécula (InChIKey completo) ou mesma constituição (1º bloco).
  function identificar(v) {
    if (!v || !v.valido || !v.inchikey) return null;
    if (porKey[v.inchikey]) return { tipo: 'igual', entrada: porKey[v.inchikey] };
    var b1 = v.inchikey.split('-')[0];
    for (var i = 0; i < ENTRADAS.length; i++) {
      if (ENTRADAS[i].inchikey.split('-')[0] === b1) return { tipo: 'constituicao', entrada: ENTRADAS[i] };
    }
    return null;
  }

  // ------------------------------------------------------------------ hidratação (DOM)
  function inserirSvg(quadro, svg, rotulo) {
    var limpo = svg;
    try {
      if (root.DOMPurify) limpo = root.DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true } });
    } catch (e) { limpo = svg; }
    quadro.innerHTML = limpo;
    var el = quadro.querySelector('svg');
    if (el) { el.setAttribute('role', 'img'); el.setAttribute('aria-label', rotulo); el.setAttribute('focusable', 'false'); }
  }
  function falhaFigura(fig, quadro, texto) {
    fig.classList.add('is-erro');
    quadro.innerHTML = '<span class="farma-mol-aviso">' + esc(texto) + '</span>';
  }

  // Desenha as figuras químicas dentro de um balão. Chamada pelo chat ao exibir/restaurar mensagens.
  function hidratar(raiz) {
    if (!raiz || !raiz.querySelectorAll) return;
    var figs = raiz.querySelectorAll('figure.farma-mol[data-smiles]');
    Array.prototype.forEach.call(figs, function (fig) {
      if (fig.getAttribute('data-ok')) return;
      fig.setAttribute('data-ok', '1');
      var quadro = fig.querySelector('.farma-mol-quadro');
      if (!quadro) { quadro = doc.createElement('div'); quadro.className = 'farma-mol-quadro'; fig.insertBefore(quadro, fig.firstChild); }
      var smiles = fig.getAttribute('data-smiles') || '', nome = fig.getAttribute('data-nome') || 'molécula';
      quadro.innerHTML = '<span class="farma-mol-carregando">Desenhando…</span>';
      carregar().then(function () {
        var svg = desenhar(smiles);
        if (svg) { inserirSvg(quadro, svg, 'Estrutura química 2D de ' + nome); fig.classList.add('is-pronta'); }
        else falhaFigura(fig, quadro, 'Estrutura não validada pelo RDKit: não foi desenhada.');
      }, function () {
        falhaFigura(fig, quadro, 'Desenho indisponível agora: o motor químico ainda não foi baixado neste aparelho. Conecte-se uma vez para baixá-lo (≈ 7 MB); depois funciona offline.');
      });
    });
  }

  // ------------------------------------------------------------------ pedidos no chat
  var STOP = {};
  ('me pode poderia por favor pfv pf quero queria gostaria preciso ver veja mostre mostra mostrar desenhe desenha desenhar desenho ' +
   'faca faz fazer gere gerar exiba exibir qual quais como e eh eu em no na nos nas num numa pra para mim ai aqui so ' +
   'estrutura estruturas molecular moleculas molecula quimica quimico 2d formula estrutural esqueleto representacao grafica ' +
   'composto substancia smiles inchi que isso essa esse dessa desse ou').split(' ').forEach(function (w) { STOP[w] = 1; });

  var RE_GATILHO = /(estrutura|desenh|molecula|formula estrutural|esqueleto|representacao|smiles|inchi)/;
  var RE_QUIMICO = /(molecula|smiles|formula estrutural|composto|substancia|quimic|inchi|esqueleto|estrutura molecular)/;
  var RE_NAO_QUIM = /(curricular|grade|disciplina|dados|dado|organizacional|periodo|nota|prerequisito|credito)/;

  function extrairSmiles(q) {
    var m = /`([^`]{1,300})`/.exec(q);
    if (m && SMILES_OK.test(m[1].trim())) return m[1].trim();
    m = /smiles\b\s*(?:de|do|da|é|e|=|:)?\s*[:=]?\s*([^\s,;?!]+)/i.exec(q);
    if (m && m[1]) return m[1].replace(/^[("'“]+|[)"'”.]+$/g, '').replace(/^`|`$/g, '');
    return null;
  }

  function subtokens(q) {
    var t = semAcento(String(q).toLowerCase()).replace(/[^a-z0-9,\- ]+/g, ' ');
    return t.split(/\s+/).filter(function (w) { return w && !STOP[w] && !PARTICULAS[w]; });
  }

  // Procura o assunto do pedido na base: maior sequência de palavras primeiro (ex.: "cadeia aberta glicose").
  function acharAssunto(q, tokens) {
    var n, i, j, tr;
    for (n = Math.min(tokens.length, 6); n >= 1; n--) {
      for (i = 0; i + n <= tokens.length; i++) {
        tr = tokens.slice(i, i + n).join(' ');
        var k = chave(tr);
        if (k && porNome[k]) return { tipo: 'exato', itens: [porNome[k]], termo: tr };
      }
    }
    // fórmula molecular escrita como no original (C6H12O6): distingue maiúsculas e minúsculas
    var brutos = String(q).split(/[^A-Za-z0-9]+/);
    for (j = 0; j < brutos.length; j++) {
      if (/^(?:[A-Z][a-z]?\d*){2,}$/.test(brutos[j]) && porFormula[brutos[j]]) return { tipo: 'formula', itens: porFormula[brutos[j]].slice(), termo: brutos[j] };
    }
    if (tokens.length) {
      var s = buscar(tokens.join(' '));
      if (s.tipo === 'sugestao') { s.termo = tokens.join(' '); return s; }
      // erro de digitação em uma só palavra dentro de frase maior
      if (tokens.length > 1) {
        for (i = 0; i < tokens.length; i++) {
          var s2 = buscar(tokens[i]);
          if (s2.tipo === 'sugestao') { s2.termo = tokens[i]; return s2; }
        }
      }
    }
    return { tipo: 'nenhum', itens: [], termo: tokens.join(' ') };
  }

  function chipEstrutura(e) { return { label: 'Estrutura: ' + e.nome, q: 'estrutura da molécula ' + e.nome }; }

  function fonteBase() {
    return '<p class="farma-source">Estrutura 2D gerada no seu aparelho pelo RDKit, a partir de um SMILES validado. Dados da base química local da FarmácIA (conferidos com RDKit e OPSIN); sem identificadores do PubChem.</p>';
  }

  function figuraHtml(smiles, nome) {
    return '<figure class="farma-mol" data-smiles="' + esc(smiles) + '" data-nome="' + esc(nome) + '" role="group" aria-label="Estrutura química de ' + esc(nome) + '">' +
      '<div class="farma-mol-quadro"><span class="farma-mol-carregando">Desenhando…</span></div>' +
      '<figcaption class="farma-mol-legenda">' + esc(nome) + '</figcaption></figure>';
  }

  function motivoInvalido(v) {
    if (v.motivo === 'longo') return 'O SMILES passa de ' + MAX_SMILES + ' caracteres, mais do que consigo desenhar com segurança no celular.';
    if (v.motivo === 'grande') return 'A estrutura tem ' + v.atomos + ' átomos pesados (limite: ' + MAX_ATOMOS + '); seria ilegível e pesada de desenhar aqui.';
    if (v.motivo === 'caracteres') return 'O texto tem caracteres que não existem em SMILES.';
    return 'O RDKit não reconheceu isso como estrutura química válida (confira parênteses, anéis abertos, valências e símbolos de elementos).';
  }

  // Monta a resposta de uma entrada da base (assíncrona: precisa do motor para validar e calcular a massa).
  function respostaEntrada(e) {
    return carregar().then(function () {
      var v = validar(e.smiles);
      if (!v.valido) {   // não deve acontecer (a base é testada), mas, se acontecer, não desenha nada
        return { html: p('Encontrei <strong>' + esc(e.nome) + '</strong> na base, mas a estrutura gravada não passou na validação do RDKit; por isso não vou desenhá-la.'), chips: [] };
      }
      var linhas = '<p class="farma-mol-meta"><span>Fórmula molecular <strong>' + fmtFormula(e.formula) + '</strong></span>' +
        (v.massa != null ? ' · <span>' + fmtNum(v.massa, 2) + ' g/mol</span>' : '') + '</p>' +
        '<p class="farma-mol-meta">SMILES <code>' + esc(e.smiles) + '</code></p>' +
        '<p class="farma-mol-meta">InChIKey <code>' + esc(e.inchikey) + '</code></p>';
      var nota = e.nota ? '<p class="farma-mol-nota">' + esc(e.nota) + '</p>' : '';
      return {
        html: '<div class="farma-quim">' + p('Aqui está a estrutura de <strong>' + esc(e.nome) + '</strong>.') + figuraHtml(e.smiles, e.nome) + linhas + nota + fonteBase() + '</div>',
        chips: []
      };
    }, function () {   // sem motor (offline sem cache): dá os dados da base e é honesto sobre o desenho
      return {
        html: '<div class="farma-quim">' + p('Encontrei <strong>' + esc(e.nome) + '</strong> na base, mas o motor de desenho químico (RDKit) não está disponível agora. Ele é baixado uma vez (≈ 7 MB) e depois funciona offline.') +
          '<p class="farma-mol-meta">Fórmula molecular <strong>' + fmtFormula(e.formula) + '</strong></p><p class="farma-mol-meta">SMILES <code>' + esc(e.smiles) + '</code></p></div>',
        chips: []
      };
    });
  }

  function respostaSmiles(smiles) {
    return carregar().then(function () {
      var v = validar(smiles);
      if (!v.valido) {
        return { html: '<div class="farma-quim">' + p('Não desenhei nada: <code>' + esc(String(smiles).slice(0, 80)) + '</code> não é uma estrutura válida.') + p(esc(motivoInvalido(v))) + '</div>', chips: [] };
      }
      var id = identificar(v), quem = '';
      if (id && id.tipo === 'igual') quem = p('Na base local, essa estrutura corresponde a <strong>' + esc(id.entrada.nome) + '</strong>.');
      else if (id && id.tipo === 'constituicao') quem = p('Tem a mesma constituição de <strong>' + esc(id.entrada.nome) + '</strong> na base local, mas a estereoquímica não é a mesma (ou não está especificada).');
      else quem = p('Essa estrutura é válida, mas não está na minha base local; por isso não vou sugerir um nome.');
      var linhas = '<p class="farma-mol-meta">' + (v.formula ? '<span>Fórmula molecular <strong>' + fmtFormula(v.formula) + '</strong></span>' : '') +
        (v.massa != null ? ' · <span>' + fmtNum(v.massa, 2) + ' g/mol</span>' : '') + '</p>' +
        '<p class="farma-mol-meta">SMILES canônico <code>' + esc(v.canonico) + '</code></p>';
      return {
        html: '<div class="farma-quim">' + p('SMILES validado pelo RDKit. Aqui está a estrutura:') + figuraHtml(v.smiles, id && id.tipo === 'igual' ? id.entrada.nome : 'SMILES informado') + quem + linhas +
          '<p class="farma-source">Estrutura 2D gerada no seu aparelho pelo RDKit.</p></div>',
        chips: []
      };
    }, function () {
      return { html: p('Não consegui carregar o motor de desenho químico (RDKit) agora, então não tenho como validar esse SMILES. Ele é baixado uma vez (≈ 7 MB) e depois funciona offline.'), chips: [] };
    });
  }

  function respostaNaoAchou(termo) {
    return {
      html: '<div class="farma-quim">' + p('Não consegui identificar essa molécula' + (termo ? ' («' + esc(termo) + '»)' : '') + ' na minha base química local, então não vou chutar uma estrutura.') +
        p('Se você tiver o SMILES, mande assim: <code>desenhe o SMILES CCO</code>. O RDKit valida e desenha.') + '</div>',
      chips: []
    };
  }

  // Ponto de entrada do chat. Devolve null quando a mensagem não é um pedido de estrutura (o chat segue o fluxo normal).
  function tentar(texto) {
    var q = String(texto == null ? '' : texto).trim();
    if (!q || q.length > 600) return null;
    var t = semAcento(q.toLowerCase());
    var sm = /smiles|`/.test(t) ? extrairSmiles(q) : null;
    if (sm && (RE_GATILHO.test(t) || /`/.test(q))) return { id: 'quimica', html: '', chips: [], promessa: respostaSmiles(sm) };
    if (!RE_GATILHO.test(t)) return null;
    if (RE_NAO_QUIM.test(t) && !/molecula|smiles|quimic/.test(t)) return null;
    var tokens = subtokens(q), r = acharAssunto(q, tokens), quim = RE_QUIMICO.test(t);

    if (r.tipo === 'exato') return { id: 'quimica', html: '', chips: [], promessa: respostaEntrada(r.itens[0]) };
    if (r.tipo === 'formula') {
      if (r.itens.length === 1) return { id: 'quimica', html: '', chips: [], promessa: respostaEntrada(r.itens[0]) };
      return {
        id: 'quimica',
        html: '<div class="farma-quim">' + p('Mais de uma molécula da base tem a fórmula <strong>' + fmtFormula(r.termo) + '</strong>: ' + r.itens.map(function (e) { return esc(e.nome); }).join(', ') + '. Escolha qual você quer ver.') + '</div>',
        chips: r.itens.slice(0, 4).map(chipEstrutura)
      };
    }
    if (r.tipo === 'sugestao') {
      return {
        id: 'quimica',
        html: '<div class="farma-quim">' + p('Não encontrei «' + esc(r.termo) + '» na base química. Você quis dizer <strong>' + r.itens.map(function (e) { return esc(e.nome); }).join('</strong> ou <strong>') + '</strong>? Só desenho depois que você confirmar.') + '</div>',
        chips: r.itens.map(chipEstrutura)
      };
    }
    // sem correspondência: só assume a conversa se o pedido é claramente químico (evita sequestrar "estrutura da grade")
    if (!quim || !tokens.length) return null;
    var nao = respostaNaoAchou(r.termo);
    return { id: 'quimica', html: nao.html, chips: nao.chips };
  }

  // Baixa o motor em segundo plano (o Service Worker o guarda para uso offline). Não é chamada automaticamente.
  function preparar() { return carregar().then(function () { return true; }, function () { return false; }); }

  root.FarmaQuimica = {
    versao: VERSAO,
    configurar: configurar,
    carregar: carregar,
    preparar: preparar,
    pronto: pronto,
    validar: validar,
    desenhar: desenhar,
    identificar: identificar,
    buscar: buscar,
    tentar: tentar,
    hidratar: hidratar,
    base: ENTRADAS,
    limites: { smiles: MAX_SMILES, atomos: MAX_ATOMOS }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = root.FarmaQuimica;
})(typeof window !== 'undefined' ? window : globalThis);
