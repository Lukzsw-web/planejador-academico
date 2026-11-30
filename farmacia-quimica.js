/*
 * FarmácIA — Camada química (RDKit.js + base local)
 * FarmaQuimica v1.1.0
 *
 * Carregar depois de farmacia-quimica-base.js, farmacia-elementos.js, farmacia-substancias-simples.js e
 * farmacia-cartoes.js, e antes de farmacia.js.
 *
 * Resolução do pedido (nesta ordem): elemento/átomo → substância simples → composto da base → SMILES do usuário.
 * Elementos e substâncias NÃO moleculares (boro, ferro, grafite...) nunca passam pelo RDKit e nunca ganham molécula
 * inventada; átomos isolados são desenhados por um SVG próprio, sem carregar o RDKit.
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

  var VERSAO = '1.1.0';
  var MAX_SMILES = 300;        // caracteres
  var MAX_ATOMOS = 120;        // átomos pesados: acima disso o desenho fica ilegível e pesado no celular
  var MAX_CACHE_SVG = 24;
  var TEMPO_MOTOR_MS = 60000;  // WebAssembly de 7 MB em aparelho lento + rede ruim

  var doc = typeof document !== 'undefined' ? document : null;
  var BASE = root.FarmaQuimicaBase || (typeof require === 'function' ? require('./farmacia-quimica-base.js') : { entradas: [] });
  var ENTRADAS = BASE.entradas || [];
  var EL = root.FarmaElementos || (typeof require === 'function' ? require('./farmacia-elementos.js') : { lista: [], buscar: function () { return null; }, porNumero: function () { return null; }, porNome: function () { return null; }, porSimbolo: function () { return null; } });
  var SSB = root.FarmaSubstanciasSimples || (typeof require === 'function' ? require('./farmacia-substancias-simples.js') : { lista: [] });
  var CT = root.FarmaCartoes || (typeof require === 'function' ? require('./farmacia-cartoes.js') : null);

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

  // Contagem de átomos por elemento (incluindo hidrogênios implícitos), prótons, elétrons e carga, lidos do próprio
  // grafo validado pelo RDKit (get_json). Elétrons = prótons − carga líquida.
  function composicaoDe(m) {
    var j, d, cont = {}, h = 0, carga = 0;
    try { j = JSON.parse(m.get_json()); } catch (e) { return null; }
    var mol = j && j.molecules && j.molecules[0]; if (!mol) return null;
    d = (j.defaults && j.defaults.atom) || { z: 6, impHs: 0, chg: 0 };
    mol.atoms.forEach(function (a) {
      var z = a.z != null ? a.z : d.z;
      cont[z] = (cont[z] || 0) + 1;
      h += a.impHs != null ? a.impHs : (d.impHs || 0);
      carga += a.chg != null ? a.chg : (d.chg || 0);
    });
    if (h) cont[1] = (cont[1] || 0) + h;
    var itens = [], total = 0, prot = 0;
    Object.keys(cont).forEach(function (z) {
      var el = EL.porNumero(parseInt(z, 10)); var q = cont[z];
      itens.push({ z: +z, s: el ? el.s : '?', n: el ? el.n : '', q: q });
      total += q; prot += (+z) * q;
    });
    // ordem de Hill: C, H e depois alfabética (sem carbono: tudo em ordem alfabética)
    var temC = !!cont[6];
    itens.sort(function (a, b) {
      if (temC) { if (a.s === 'C') return -1; if (b.s === 'C') return 1; if (a.s === 'H') return -1; if (b.s === 'H') return 1; }
      return a.s < b.s ? -1 : a.s > b.s ? 1 : 0;
    });
    return { itens: itens, total: total, protons: prot, eletrons: prot - carga, carga: carga,
      formula: itens.map(function (i) { return i.s + (i.q > 1 ? i.q : ''); }).join('') + (carga ? '^' + (Math.abs(carga) > 1 ? Math.abs(carga) : '') + (carga > 0 ? '+' : '-') : '') };
  }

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
      var comp = composicaoDe(m);
      try { canon = m.get_smiles(); } catch (e3) { canon = s; }
      try { inchi = m.get_inchi(); key = motor.get_inchikey_for_inchi(inchi); } catch (e4) { inchi = ''; key = ''; }
      return {
        valido: true,
        smiles: s,
        canonico: canon,
        formula: inchi ? inchi.split('/')[1] || '' : '',
        massa: typeof desc.amw === 'number' ? desc.amw : null,
        atomos: desc.NumHeavyAtoms || 0,
        inchikey: key,
        composicao: comp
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

  // Ampliar: sobreposição própria (fora do balão), fecha com toque, botão ou Esc e devolve o foco.
  function ampliar(fig, origem) {
    var svg = fig.querySelector('svg'); if (!svg || !doc) return;
    var nome = fig.getAttribute('data-nome') || 'molécula';
    var ov = doc.createElement('div'); ov.className = 'fc-zoom'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-label', 'Estrutura ampliada de ' + nome);
    var x = doc.createElement('button'); x.type = 'button'; x.className = 'fc-zoom-x'; x.setAttribute('aria-label', 'Fechar'); x.textContent = '×';
    var q = doc.createElement('div'); q.className = 'fc-zoom-q'; q.appendChild(svg.cloneNode(true));
    var leg = doc.createElement('div'); leg.className = 'fc-zoom-leg'; leg.textContent = nome;
    ov.appendChild(x); ov.appendChild(q); ov.appendChild(leg); doc.body.appendChild(ov);
    function fechar() { doc.removeEventListener('keydown', tecla, true); if (ov.parentNode) ov.parentNode.removeChild(ov); try { if (origem) origem.focus(); } catch (e) { /* sem foco */ } }
    function tecla(ev) { if (ev.key === 'Escape') { ev.stopPropagation(); fechar(); } }
    ov.addEventListener('click', fechar); doc.addEventListener('keydown', tecla, true);
    try { x.focus(); } catch (e2) { /* sem foco */ }
  }
  if (doc && !root.__farmaQuimZoom) {
    root.__farmaQuimZoom = true;
    doc.addEventListener('click', function (ev) {
      var t = ev.target; if (!t || !t.closest) return;
      var fig = t.closest('figure.farma-mol.is-pronta'); if (!fig) return;
      ampliar(fig, t.closest('.farma-mol-zoom') || null);
    }, true);   // fase de captura: independe de outros ouvintes que interrompam a propagação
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
        if (svg) {
          inserirSvg(quadro, svg, 'Estrutura química 2D de ' + nome); fig.classList.add('is-pronta');
          if (!fig.querySelector('.farma-mol-zoom')) {
            var bt = doc.createElement('button'); bt.type = 'button'; bt.className = 'farma-mol-zoom';
            bt.setAttribute('aria-label', 'Ampliar a estrutura de ' + nome);
            quadro.appendChild(bt);
          }
        }
        else falhaFigura(fig, quadro, 'Estrutura não validada pelo RDKit: não foi desenhada.');
      }, function () {
        falhaFigura(fig, quadro, 'Desenho indisponível agora: o motor químico ainda não foi baixado neste aparelho. Conecte-se uma vez para baixá-lo (≈ 7 MB); depois funciona offline.');
      });
    });
  }

  // ------------------------------------------------------------------ elementos, substâncias simples e átomos
  var SUBS = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉' };
  function desubscrever(t) {   // H₂O → H2O (antes de qualquer comparação)
    return String(t).replace(/[₀-₉]/g, function (c) { return String(c.charCodeAt(0) - 0x2080); });
  }

  var porNomeSS = Object.create(null);
  (function () {
    SSB.lista.forEach(function (r) {
      [r.nome].concat(r.sin || []).forEach(function (n) {
        var k = chave(desubscrever(n));
        if (!k) return;
        // gases nobres: o nome simples ("hélio") é o do ELEMENTO; só as formas "gás hélio" apontam para a substância
        if (r.tipo === 'monoatomica' && EL.porNome(k) && k === chave(r.nome)) return;
        if (!porNomeSS[k]) porNomeSS[k] = r;
      });
    });
  })();
  function ssPorId(id) { for (var i = 0; i < SSB.lista.length; i++) if (SSB.lista[i].id === id) return SSB.lista[i]; return null; }
  function molecularesDe(simbolo) { return SSB.lista.filter(function (r) { return r.tipo === 'molecular' && r.elementos.length === 1 && r.elementos[0] === simbolo; }); }
  function naoMolecularesDe(simbolo) { return SSB.lista.filter(function (r) { return (r.tipo === 'rede-covalente' || r.tipo === 'metalica') && r.elementos[0] === simbolo; }); }

  function numeroBR(n, casas) { return Number(n).toFixed(casas).replace('.', ','); }
  function massaElemento(e) { return e.r ? '[' + Math.round(e.m) + ']' : numeroBR(e.m, 3); }

  // Átomo isolado: esquema próprio (núcleo + órbitas), só tags aceitas pelo sanitizador do histórico. Sem escala.
  function atomoSvg(e) {
    var orb = '', k, i, ang, rot, pts, x, y, cx = 80, cy = 60;
    for (k = 0; k < 3; k++) {
      rot = k * Math.PI / 3; pts = [];
      for (i = 0; i <= 48; i++) {
        ang = i / 48 * 2 * Math.PI;
        x = 62 * Math.cos(ang); y = 21 * Math.sin(ang);
        pts.push((i ? 'L' : 'M') + (cx + x * Math.cos(rot) - y * Math.sin(rot)).toFixed(1) + ' ' + (cy + x * Math.sin(rot) + y * Math.cos(rot)).toFixed(1));
      }
      orb += '<path class="fc-orb" d="' + pts.join('') + 'Z"/>';
    }
    return '<svg viewBox="0 0 160 120" role="img" aria-label="Átomo isolado de ' + esc(e.n) + ' (' + esc(e.s) + ')" focusable="false">' + orb +
      '<circle class="fc-nuc" cx="80" cy="60" r="25"/><text class="fc-nuc-z" x="80" y="45">' + e.z + '</text><text class="fc-nuc-s" x="80" y="68">' + esc(e.s) + '</text></svg>';
  }

  function tag(t) { return '<span class="fc-tag">' + esc(t) + '</span>'; }
  function cabeca(nome, rotulo) { return '<div class="fc-cab"><h4 class="fc-nome">' + esc(nome) + '</h4>' + (rotulo ? tag(rotulo) : '') + '</div>'; }

  function fichaElemento(e, o) {
    o = o || {};
    var mol = molecularesDe(e.s), nm = naoMolecularesDe(e.s), partes = [];
    partes.push(CT.diagrama(atomoSvg(e), 'Átomo isolado (esquema, sem escala)', 'Átomo isolado de ' + e.n));
    partes.push(CT.statRow([
      CT.statCard('Símbolo', '<span class="fc-sim">' + esc(e.s) + '</span>'),
      CT.statCard('Número atômico', String(e.z), 'propriedade do elemento'),
      CT.statCard('Massa atômica', massaElemento(e) + ' <small>u</small>', e.r ? 'sem massa padrão: número de massa de um isótopo' : '')
    ]));
    partes.push(CT.destaque('Átomo neutro: <strong>' + e.z + '</strong> ' + (e.z === 1 ? 'próton' : 'prótons') + ' · <strong>' + e.z + '</strong> ' + (e.z === 1 ? 'elétron' : 'elétrons')));
    var txt = 'O elemento químico ' + e.n + ' reúne todos os átomos com número atômico ' + e.z + '. Aqui você vê um átomo isolado; a substância simples pode ter outra forma.';
    if (o.monoatomica) txt = e.n + ' é um gás nobre monoatômico: a substância simples é formada por átomos ' + e.s + ' isolados, sem ligações entre eles.';
    partes.push(CT.explicacao(txt));
    var chips = [];
    if (mol.length) {
      partes.push(CT.aviso('A forma elementar de ' + e.n + ' não é um átomo solto: existe como ' + mol.map(function (r) { return r.formula; }).join(' e ') + ' (substância' + (mol.length > 1 ? 's' : '') + ' simples molecular' + (mol.length > 1 ? 'es' : '') + '). Veja abaixo.'));
      mol.forEach(function (r) { chips.push({ label: r.nome + ' (' + r.formula.replace(/(\d)/g, function (d) { return SUBS[d]; }) + ')', q: 'desenhe ' + r.nome }); });
    }
    if (nm.length) partes.push(CT.aviso(nm.map(function (r) { return r.nome + '. ' + r.obs; }).join(' ')));
    return { html: '<div class="fc-ficha fc-ficha-el">' + p('Aqui está o elemento <strong>' + esc(e.n) + '</strong>.') + cabeca(e.n, 'Elemento químico · átomo isolado') + partes.join('') + '</div>', chips: chips };
  }

  function fichaNaoMolecular(r) {
    var el = EL.porNome(r.elementos[0]) || EL.porSimbolo(r.elementos[0]);
    var tipo = r.tipo === 'metalica' ? 'Substância simples · metálica' : 'Substância simples · rede covalente';
    var partes = [CT.aviso('Não há molécula para desenhar: ' + r.obs)];
    partes.push(CT.statRow([
      CT.statCard('Elemento', '<span class="fc-sim">' + esc(r.elementos[0]) + '</span>', el ? el.n : ''),
      CT.statCard('Fórmula', CT.formula(r.formula), 'fórmula mínima, não molecular'),
      el ? CT.statCard('Número atômico', String(el.z), 'propriedade do elemento') : ''
    ].filter(Boolean)));
    return { html: '<div class="fc-ficha">' + p('<strong>' + esc(r.nome) + '</strong>: não é uma substância molecular.') + cabeca(r.nome, tipo) + partes.join('') + '</div>', chips: el ? [{ label: 'Átomo de ' + el.n, q: 'desenhe o átomo de ' + el.n }] : [] };
  }

  function perguntaAmbigua(e) {
    var mol = molecularesDe(e.s);
    var opcoes = ['o átomo <strong>' + esc(e.s) + '</strong>'].concat(mol.map(function (r) { return 'a substância <strong>' + CT.formula(r.formula) + '</strong> (' + esc(r.nome.toLowerCase()) + ')'; }));
    var chips = [{ label: 'Átomo ' + e.s, q: 'desenhe o átomo de ' + e.n }].concat(mol.map(function (r) { return { label: r.formula.replace(/(\d)/g, function (d) { return SUBS[d]; }) + ' · ' + r.nome, q: 'desenhe ' + r.nome }; }));
    return { html: '<div class="fc-ficha">' + p('«' + esc(e.n) + '» pode ser ' + opcoes.join(' ou ') + '. Qual você quer ver? O elemento é uma categoria de átomos; a substância simples é o que existe de fato como material.') + '</div>', chips: chips.slice(0, 5) };
  }

  // ------------------------------------------------------------------ fichas de moléculas (RDKit)
  function dadosFicha(v, tit) {
    var c = v.composicao;
    var itens = c ? c.itens.map(function (i) { return { s: i.s, n: i.n, q: i.q }; }) : [];
    return { c: c, itens: itens };
  }

  function montarFicha(o) {
    // o: { nome, rotulo, smiles, formula, massa, comp, resumo, nota, avisos[] }
    var partes = [];
    partes.push('<figure class="farma-mol" data-smiles="' + esc(o.smiles) + '" data-nome="' + esc(o.nome) + '" role="group" aria-label="Estrutura química de ' + esc(o.nome) + '"><div class="farma-mol-quadro"><span class="farma-mol-carregando">Desenhando…</span></div></figure>');
    var stats = [CT.statCard('Fórmula molecular', CT.formula(o.formula))];
    if (o.massa != null) stats.push(CT.statCard('Massa molar', numeroBR(o.massa, 2) + ' <small>g/mol</small>'));
    partes.push(CT.statRow(stats));
    if (o.comp && o.comp.itens.length) {
      partes.push(CT.composicao('Composição atômica', o.comp.itens));
      var c = o.comp;
      partes.push(CT.destaque('<strong>' + c.total + '</strong> ' + (c.total === 1 ? 'átomo' : 'átomos') + ' · <strong>' + c.protons + '</strong> prótons · <strong>' + c.eletrons + '</strong> elétrons' +
        (c.carga ? ' · carga <strong>' + (c.carga > 0 ? '+' : '−') + Math.abs(c.carga) + '</strong>' : '')));
    }
    if (o.resumo) partes.push(CT.explicacao(o.resumo));
    (o.avisos || []).forEach(function (a) { partes.push(CT.aviso(a)); });
    if (o.nota) partes.push(CT.aviso(o.nota));
    return '<div class="fc-ficha">' + (o.intro ? p(o.intro) : '') + cabeca(o.nome, o.rotulo) + partes.join('') + '</div>';
  }

  function respostaEntrada(e) {
    return carregar().then(function () {
      var v = validar(e.smiles);
      if (!v.valido) return { html: p('Encontrei <strong>' + esc(e.nome) + '</strong> na minha base, mas a estrutura gravada não passou na validação; por isso não vou desenhá-la.'), chips: [] };
      return {
        html: montarFicha({ intro: 'Aqui está a ficha de <strong>' + esc(e.nome) + '</strong>.', nome: e.nome, rotulo: e.classe, smiles: e.smiles, formula: e.formula, massa: v.massa, comp: v.composicao, resumo: e.resumo, nota: e.nota }),
        chips: []
      };
    }, function () { return semMotor(e.nome, e.formula, e.classe); });
  }

  function semMotor(nome, formula, classe) {
    return {
      html: '<div class="fc-ficha">' + p('Encontrei <strong>' + esc(nome) + '</strong>, mas o desenho químico não está disponível agora: o motor de estruturas ainda não foi baixado neste aparelho (≈ 7 MB, uma vez só). Depois disso funciona offline.') +
        cabeca(nome, classe) + CT.statRow([CT.statCard('Fórmula molecular', CT.formula(formula))]) + '</div>', chips: []
    };
  }

  function respostaSimples(r) {
    return carregar().then(function () {
      var v = validar(r.smiles);
      if (!v.valido) return { html: p('A estrutura gravada para <strong>' + esc(r.nome) + '</strong> não passou na validação; não vou desenhá-la.'), chips: [] };
      var el = EL.porSimbolo(r.elementos[0]);
      var resumo = r.obs + (el ? ' O número atômico (' + el.z + ') é do elemento ' + el.n + ', não da molécula.' : '');
      return { html: montarFicha({ intro: 'Aqui está a substância simples <strong>' + esc(r.nome) + '</strong>.', nome: r.nome, rotulo: 'Substância simples · molecular', smiles: r.smiles, formula: r.formula, massa: v.massa, comp: v.composicao, resumo: resumo }), chips: [] };
    }, function () { return semMotor(r.nome, r.formula, 'Substância simples · molecular'); });
  }

  function motivoInvalido(v) {
    if (v.motivo === 'longo') return 'O texto passa de ' + MAX_SMILES + ' caracteres, mais do que consigo desenhar com segurança no celular.';
    if (v.motivo === 'grande') return 'A estrutura tem ' + v.atomos + ' átomos pesados (limite: ' + MAX_ATOMOS + '); seria ilegível e pesada de desenhar aqui.';
    if (v.motivo === 'caracteres') return 'O texto tem caracteres que não existem em SMILES.';
    return 'Confira parênteses, anéis que não fecham, valências impossíveis e símbolos de elementos.';
  }

  function respostaSmiles(smiles) {
    return carregar().then(function () {
      var v = validar(smiles);
      if (!v.valido) {
        return { html: '<div class="fc-ficha">' + p('Não desenhei nada: <code>' + esc(String(smiles).slice(0, 80)) + '</code> não é uma estrutura química válida.') + CT.aviso(motivoInvalido(v)) + '</div>', chips: [] };
      }
      var id = identificar(v), nome = 'Estrutura informada', rotulo = null, resumo = null, aviso = [];
      if (id && id.tipo === 'igual') { nome = id.entrada.nome; rotulo = id.entrada.classe; resumo = id.entrada.resumo; }
      else if (id && id.tipo === 'constituicao') aviso.push('Tem a mesma constituição de ' + id.entrada.nome + ', mas a estereoquímica não é a mesma (ou não está especificada).');
      else aviso.push('Essa estrutura é válida, mas não está na minha base; por isso não vou sugerir um nome.');
      return { html: montarFicha({ intro: 'Estrutura reconhecida. Aqui está a ficha:', nome: nome, rotulo: rotulo, smiles: v.smiles, formula: (v.composicao && v.composicao.formula) || v.formula, massa: v.massa, comp: v.composicao, resumo: resumo, avisos: aviso }), chips: [] };
    }, function () {
      return { html: p('Não consegui carregar o motor de desenho químico agora, então não tenho como validar esse SMILES. Ele é baixado uma vez (≈ 7 MB) e depois funciona offline.'), chips: [] };
    });
  }

  function respostaComparacao(a, b) {   // a, b: { nome, smiles, formula?, classe? }
    return carregar().then(function () {
      var va = validar(a.smiles), vb = validar(b.smiles);
      if (!va.valido || !vb.valido) return { html: p('Não consegui validar uma das estruturas, então não vou compará-las.'), chips: [] };
      var ca = va.composicao, cb = vb.composicao;
      var fig = function (x) { return '<figure class="farma-mol" data-smiles="' + esc(x.smiles) + '" data-nome="' + esc(x.nome) + '" role="group" aria-label="Estrutura química de ' + esc(x.nome) + '"><div class="farma-mol-quadro"><span class="farma-mol-carregando">Desenhando…</span></div><figcaption class="farma-mol-legenda">' + esc(x.nome) + '</figcaption></figure>'; };
      var linhas = [
        ['Fórmula', CT.formula(a.formula || ca.formula), CT.formula(b.formula || cb.formula)],
        ['Massa molar', numeroBR(va.massa, 2) + ' g/mol', numeroBR(vb.massa, 2) + ' g/mol'],
        ['Átomos', String(ca.total), String(cb.total)],
        ['Prótons', String(ca.protons), String(cb.protons)],
        ['Elétrons', String(ca.eletrons), String(cb.eletrons)]
      ];
      if (a.classe || b.classe) linhas.push(['Classe', CT.esc(a.classe || '—'), CT.esc(b.classe || '—')]);
      var igual = (a.formula || ca.formula) === (b.formula || cb.formula);
      var nota = igual ? CT.aviso('Mesma fórmula, estruturas diferentes: são isômeros (ou formas diferentes da mesma substância).') : '';
      return { html: '<div class="fc-ficha">' + p('Comparação entre <strong>' + esc(a.nome) + '</strong> e <strong>' + esc(b.nome) + '</strong>:') + CT.grupo([fig(a), fig(b)], 'fc-par') + CT.comparacao([a.nome, b.nome], linhas) + nota + '</div>', chips: [] };
    }, function () { return { html: p('O motor de desenho químico não está disponível agora, então não consigo montar a comparação.'), chips: [] }; });
  }

  function respostaNaoAchou(termo) {
    return {
      html: '<div class="fc-ficha">' + p('Não consegui identificar essa molécula' + (termo ? ' («' + esc(termo) + '»)' : '') + ' na minha base química, então não vou chutar uma estrutura.') +
        p('Se você tiver o SMILES, mande assim: <code>desenhe o SMILES CCO</code>. Eu confiro se a estrutura é válida antes de desenhar.') + '</div>',
      chips: []
    };
  }

  // ------------------------------------------------------------------ pedidos no chat
  var STOP = {};
  ('me pode poderia por favor pfv pf quero queria gostaria preciso ver veja mostre mostra mostrar desenhe desenha desenhar desenho ' +
   'faca faz fazer gere gerar exiba exibir qual quais como e eh eu em no na nos nas num numa pra para mim ai aqui so ' +
   'estrutura estruturas moleculas molecula quimica quimico 2d formula estrutural esqueleto representacao grafica ' +
   'composto substancia smiles inchi que isso essa esse dessa desse ou elemento ficha simbolo numero atomico massa').split(' ').forEach(function (w) { STOP[w] = 1; });

  var RE_GATILHO = /(estrutura|desenh|molecula|formula estrutural|esqueleto|representacao|smiles|inchi)/;
  var RE_ELEM = /(elemento|numero atomico|simbolo|atomo|ficha|massa atomica|protons|eletrons)/;
  var RE_QUIMICO = /(molecula|smiles|formula estrutural|composto|substancia|quimic|inchi|esqueleto|estrutura molecular)/;
  var RE_NAO_QUIM = /(curricular|grade|disciplina|dados|dado|organizacional|periodo|nota|prerequisito|credito)/;
  var RE_ATOMO = /\b(atomo|atomos|isolado|atomica|atomico)\b/;
  var RE_MOLEC = /\b(molecular|gasoso|gasosa|gas|diatomico|molecula|substancia simples|alotropo)\b/;
  var RE_COMPARA = /(compar|diferenca entre|diferencas entre|versus|\bvs\b)/;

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

  // Todas as correspondências possíveis do pedido: { tipo:'composto'|'simples'|'elemento', n:nº de palavras, ... }.
  // A maior sequência de palavras vence ("cloreto de sódio" é o composto, não o elemento sódio); empate → substância
  // simples, depois composto, depois elemento. Nenhuma correspondência é aproximada: erro de digitação vira só sugestão.
  function candidatos(q, tokens, contextoElemento) {
    var out = [], n, i, tr, k;
    for (n = Math.min(tokens.length, 6); n >= 1; n--) {
      for (i = 0; i + n <= tokens.length; i++) {
        tr = tokens.slice(i, i + n).join(' '); k = chave(tr);
        if (!k) continue;
        if (porNomeSS[k]) out.push({ tipo: 'simples', n: n, item: porNomeSS[k], termo: tr, prio: 3 });
        if (porNome[k]) out.push({ tipo: 'composto', n: n, item: porNome[k], termo: tr, prio: 2 });
        var el = n <= 2 ? EL.porNome(k) : null;
        if (el) out.push({ tipo: 'elemento', n: n, item: el, termo: tr, prio: 1 });
      }
    }
    // símbolo escrito com a capitalização oficial (Co, Bh, B): só com contexto de elemento ou como único assunto
    var brutos = desubscrever(String(q)).split(/[^A-Za-z0-9]+/).filter(Boolean);
    brutos.forEach(function (b) {
      var s = EL.porSimbolo(b);
      if (s && (contextoElemento || (tokens.length === 0 && brutos.length === 1) || brutos.filter(function (x) { return !STOP[semAcento(x.toLowerCase())] && !PARTICULAS[x.toLowerCase()]; }).length === 1)) {
        out.push({ tipo: 'elemento', n: 1, item: s, termo: b, prio: 1, simbolo: true });
      }
      if (/^(?:[A-Z][a-z]?\d*){2,}$/.test(b) && porFormula[b] && !porNomeSS[chave(b)]) out.push({ tipo: 'composto-formula', n: 1, itens: porFormula[b].slice(), termo: b, prio: 0 });
    });
    out.sort(function (a, b) { return b.n - a.n || b.prio - a.prio; });
    return out;
  }

  function chipEstrutura(e) { return { label: 'Estrutura: ' + e.nome, q: 'estrutura da molécula ' + e.nome }; }

  function sugestao(tokens) {
    if (!tokens.length) return null;
    var s = buscar(tokens.join(' '));
    if (s.tipo === 'sugestao') { s.termo = tokens.join(' '); return s; }
    if (tokens.length > 1) {
      for (var i = 0; i < tokens.length; i++) { var s2 = buscar(tokens[i]); if (s2.tipo === 'sugestao') { s2.termo = tokens[i]; return s2; } }
    }
    return null;
  }

  function emPromessa(promessa) { return { id: 'quimica', html: '', chips: [], promessa: promessa }; }
  function pronta(r) { return { id: 'quimica', html: r.html, chips: r.chips || [] }; }

  function paraMolecula(c) {   // candidato → { nome, smiles, formula, classe } ou null
    if (c.tipo === 'composto') return { nome: c.item.nome, smiles: c.item.smiles, formula: c.item.formula, classe: c.item.classe };
    if (c.tipo === 'simples' && c.item.tipo === 'molecular') return { nome: c.item.nome, smiles: c.item.smiles, formula: c.item.formula, classe: 'Substância simples' };
    return null;
  }

  // Ponto de entrada do chat. Devolve null quando a mensagem não é um pedido químico (o chat segue o fluxo normal).
  function tentar(texto) {
    var q = desubscrever(String(texto == null ? '' : texto)).trim();
    if (!q || q.length > 600 || !CT) return null;
    var t = semAcento(q.toLowerCase());
    var sm = /smiles|`/.test(t) ? extrairSmiles(q) : null;
    if (sm && (RE_GATILHO.test(t) || /`/.test(q))) return emPromessa(respostaSmiles(sm));
    var gatEl = RE_ELEM.test(t), gatMol = RE_GATILHO.test(t), compara = RE_COMPARA.test(t);
    if (!gatEl && !gatMol && !compara) return null;
    if (RE_NAO_QUIM.test(t) && !/molecula|smiles|quimic|elemento|atomo/.test(t)) return null;
    var tokens = subtokens(q), quim = RE_QUIMICO.test(t) || gatEl;
    var cands = candidatos(q, tokens, gatEl);

    // comparação: duas moléculas diferentes no mesmo pedido
    if (compara) {
      var mols = [], vistos = {};
      cands.forEach(function (c) { var m = paraMolecula(c); if (m && !vistos[m.smiles]) { vistos[m.smiles] = 1; mols.push(m); } });
      if (mols.length >= 2) return emPromessa(respostaComparacao(mols[0], mols[1]));
      if (!gatMol && !gatEl) return null;
    }
    if (!gatEl && !gatMol) return null;

    var c = cands[0];
    if (c && c.tipo === 'composto-formula') {
      if (c.itens.length === 1) return emPromessa(respostaEntrada(c.itens[0]));
      return { id: 'quimica', html: '<div class="fc-ficha">' + p('Mais de uma molécula da base tem a fórmula <strong>' + CT.formula(c.termo) + '</strong>: ' + c.itens.map(function (e) { return esc(e.nome); }).join(', ') + '. Escolha qual você quer ver.') + '</div>', chips: c.itens.slice(0, 4).map(chipEstrutura) };
    }
    if (c) {
      var atomo = RE_ATOMO.test(t), molec = RE_MOLEC.test(t) && !atomo;
      if (c.tipo === 'composto') return emPromessa(respostaEntrada(c.item));
      if (c.tipo === 'simples') {
        var r = c.item;
        if (r.tipo === 'molecular') {
          if (atomo) { var e0 = EL.porSimbolo(r.elementos[0]); return pronta(fichaElemento(e0)); }
          return emPromessa(respostaSimples(r));
        }
        if (r.tipo === 'monoatomica') return pronta(fichaElemento(EL.porSimbolo(r.elementos[0]), { monoatomica: true }));
        return pronta(fichaNaoMolecular(r));
      }
      if (c.tipo === 'elemento') {
        var el = c.item, mol = molecularesDe(el.s);
        if (c.simbolo || atomo) return pronta(fichaElemento(el));
        if (molec && mol.length === 1) return emPromessa(respostaSimples(mol[0]));
        if (molec && mol.length > 1) return pronta(perguntaAmbigua(el));
        if (molec) { var nm = naoMolecularesDe(el.s); if (nm.length === 1) return pronta(fichaNaoMolecular(nm[0])); return pronta(fichaElemento(el)); }
        if (mol.length && !gatEl) return pronta(perguntaAmbigua(el));       // "desenhe o oxigênio": pergunta
        if (mol.length && /(desenh|estrutura|molecula)/.test(t)) return pronta(perguntaAmbigua(el));
        var nm2 = naoMolecularesDe(el.s);
        return pronta(fichaElemento(el, { monoatomica: !!(SSB.lista.filter(function (r) { return r.tipo === 'monoatomica' && r.elementos[0] === el.s; })[0]) && !nm2.length }));
      }
    }
    // "CO" e semelhantes: símbolo com capitalização errada não vira elemento
    var maiusc = desubscrever(q).split(/[^A-Za-z0-9]+/).filter(function (b) { return /^[A-Z]{2}$/.test(b) && EL.porSimbolo(b.charAt(0) + b.charAt(1).toLowerCase()) && !EL.porSimbolo(b); })[0];
    var s = sugestao(tokens);
    if (s) {
      return { id: 'quimica', html: '<div class="fc-ficha">' + p('Não encontrei «' + esc(s.termo) + '» na base química. Você quis dizer <strong>' + s.itens.map(function (e) { return esc(e.nome); }).join('</strong> ou <strong>') + '</strong>? Só desenho depois que você confirmar.') + '</div>', chips: s.itens.map(chipEstrutura) };
    }
    if (maiusc) {
      return { id: 'quimica', html: '<div class="fc-ficha">' + p('«' + esc(maiusc) + '» não é símbolo de elemento: símbolos têm só a primeira letra maiúscula (<strong>' + esc(maiusc.charAt(0) + maiusc.charAt(1).toLowerCase()) + '</strong> é ' + esc(EL.porSimbolo(maiusc.charAt(0) + maiusc.charAt(1).toLowerCase()).n.toLowerCase()) + '). Também pode ser uma fórmula de composto, que não está na minha base. Diga o nome da substância ou o SMILES.') + '</div>', chips: [] };
    }
    if (!quim || !tokens.length) return null;
    return pronta(respostaNaoAchou(tokens.join(' ')));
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
    atomoSvg: atomoSvg,
    base: ENTRADAS,
    limites: { smiles: MAX_SMILES, atomos: MAX_ATOMOS }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = root.FarmaQuimica;
})(typeof window !== 'undefined' ? window : globalThis);
