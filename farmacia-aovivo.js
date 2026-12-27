/* FarmácIA — ônibus e BRT ao vivo no mapa (posições da SMTR pela função veiculos-aovivo). Carregado só quando aberto. */
(function (root) {
  'use strict';
  var INTERVALO = 30000, VELHA_S = 120, SUMIR_S = 600, FEED_PARADO_S = 120, LISTA_MAX = 40;

  function idade(ts, agoraS) { return Math.max(0, Math.round(agoraS - ts)); }
  function haQuanto(s) { return s < 60 ? 'há ' + s + ' s' : 'há ' + Math.floor(s / 60) + ' min'; }
  function hora(ts) { return new Date(ts * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'America/Sao_Paulo' }); }

  // Converte a resposta em objetos. A idade é recalculada a cada desenho, nunca guardada.
  function ler(d) {
    if (!d || !Array.isArray(d.veiculos) || !Array.isArray(d.linhas)) throw new Error('resposta inesperada');
    return d.veiculos.map(function (a) {
      var l = d.linhas[a[2]];
      return { id: String(a[0]), brt: a[1] === 1, linha: l ? String(l[0]) : '', nome: l ? String(l[1] || '') : '', ponto: [a[3], a[4]], vel: a[5], ts: a[6], destino: String(a[7] || '') };
    });
  }
  function visiveis(lista, agoraS, modo, linha) {
    var alvo = String(linha || '').trim().toUpperCase();
    return lista.filter(function (v) {
      return idade(v.ts, agoraS) <= SUMIR_S && (!modo || (modo === 'brt') === v.brt) && (!alvo || v.linha.toUpperCase() === alvo);
    });
  }
  // Frases de aviso, da mais grave para a menos grave. Vazio = tudo em dia.
  function avisos(d, agoraS, falha, modo) {
    var out = [];
    if (falha) out.push(falha + (d ? ' Mostrando as últimas posições recebidas, de ' + hora(d.agora) + '.' : ''));
    if (!d) return out;
    ['brt', 'onibus'].forEach(function (m) {
      if (modo && modo !== m) return;
      var f = (d.feeds || {})[m] || {}, nome = m === 'brt' ? 'BRT' : 'ônibus';
      if (!f.horario) out.push('Sem dados de ' + nome + ' agora: a fonte da Prefeitura não respondeu.');
      else if (idade(f.horario, agoraS) > FEED_PARADO_S) out.push('Posições de ' + nome + ' desatualizadas: a fonte parou em ' + hora(f.horario) + '.');
    });
    if (d.gtfs === 'carregando') out.push('Ainda identificando as linhas. Os números aparecem na próxima atualização.');
    else if (d.gtfs === 'indisponivel') out.push('O cadastro de linhas está indisponível; os veículos aparecem sem número.');
    return out;
  }

  // A última resposta só responde pelo filtro atual se foi pedida com um filtro igual ou mais amplo.
  function cobre(pedida, modo, linha) { return !!pedida && (!pedida.modo || pedida.modo === modo) && (!pedida.linha || pedida.linha === linha); }

  var puro = { cobre: cobre, ler: ler, visiveis: visiveis, avisos: avisos, idade: idade, haQuanto: haQuanto };
  if (typeof module !== 'undefined' && module.exports) module.exports = puro;
  var doc = root.document, MV = root.FarmaMovit;
  if (!doc || !MV || !MV.criarMapa) return;

  function el(html) { var d = doc.createElement('div'); d.innerHTML = html; return d.firstChild; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function endereco() {
    var c = root.Comunicados && root.Comunicados.cfg;
    return c && c.url && c.key ? { url: String(c.url).replace(/\/+$/, '') + '/functions/v1/veiculos-aovivo', key: String(c.key) } : null;
  }

  var tela, mapa, canvas, projetar = null, dados = null, lista = [], falha = '', modo = '', linha = '', escolhido = '';
  var pedida = null, timer = null, relogio = null, pedido = 0, desvio = 0, desenhados = [], voltarPara = null;
  function agoraS() { return Date.now() / 1000 + desvio; }

  function montar() {
    tela = el('<div id="aovivo-tela" class="mv-tela av-tela" role="dialog" aria-modal="true" aria-label="Ônibus ao vivo" data-no-tab-swipe="true" hidden>' +
      '<header class="mv-topo"><button type="button" class="mv-voltar" aria-label="Voltar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><h2>Ao vivo</h2></header>' +
      '<div class="av-filtros"><div class="av-modos" role="group" aria-label="Modalidade">' +
      '<button type="button" data-modo="" aria-pressed="true">Todos</button>' +
      '<button type="button" data-modo="onibus" aria-pressed="false"><i class="av-s av-onibus"></i>Ônibus</button>' +
      '<button type="button" data-modo="brt" aria-pressed="false"><i class="av-s av-brt"></i>BRT</button></div>' +
      '<form class="av-linha" role="search"><input id="av-linha" list="av-linhas" autocomplete="off" enterkeyhint="search" aria-label="Filtrar por linha" placeholder="Linha"><button type="button" class="av-limpar" aria-label="Limpar linha" hidden>×</button></form>' +
      '<datalist id="av-linhas"></datalist></div>' +
      '<p class="av-aviso" role="status"></p>' +
      '<div class="av-corpo"><div class="mv-mapa av-mapa" aria-label="Mapa dos veículos"><div class="mv-zoom"><button type="button" data-z="1" aria-label="Aproximar">+</button><button type="button" data-z="-1" aria-label="Afastar">−</button></div>' +
      '<a class="mv-credito" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a></div>' +
      '<div class="av-painel"><div class="av-ficha" aria-live="polite"></div><p class="av-conta"></p><ul class="av-lista"></ul>' +
      '<p class="mv-nota">Posições: SMTR / Prefeitura do Rio (data.rio, CC BY 4.0). Não é previsão de chegada.</p></div></div></div>');
    doc.body.appendChild(tela);
    var caixa = tela.querySelector('.av-mapa');
    mapa = MV.criarMapa(caixa, { aoDesenhar: function (p) { projetar = p; pintar(); } });
    canvas = doc.createElement('canvas'); canvas.className = 'av-canvas'; canvas.setAttribute('aria-hidden', 'true'); caixa.appendChild(canvas);

    tela.querySelector('.mv-voltar').addEventListener('click', fechar);
    tela.querySelector('.mv-zoom').addEventListener('click', function (e) { var b = e.target.closest('[data-z]'); if (b) mapa.zoom(Number(b.dataset.z)); });
    tela.querySelector('.av-modos').addEventListener('click', function (e) {
      var b = e.target.closest('[data-modo]'); if (!b) return;
      definirModo(b.dataset.modo); atualizar();
    });
    var campo = tela.querySelector('#av-linha');
    function filtrar() { var v = campo.value.trim().toUpperCase(); if (v === linha) return; definirLinha(v); atualizar(true); }
    campo.addEventListener('change', filtrar);
    tela.querySelector('.av-linha').addEventListener('submit', function (e) { e.preventDefault(); filtrar(); campo.blur(); });
    tela.querySelector('.av-limpar').addEventListener('click', function () { definirLinha(''); atualizar(); });
    tela.querySelector('.av-lista').addEventListener('click', function (e) { var b = e.target.closest('[data-id]'); if (b) escolher(b.dataset.id, true); });
    tela.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } });

    // Toque curto no mapa escolhe o veículo mais próximo (arrastar não conta).
    var ini = null;
    caixa.addEventListener('pointerdown', function (e) { ini = e.target.closest('button,a') ? null : [e.clientX, e.clientY]; });
    caixa.addEventListener('pointerup', function (e) {
      if (!ini || Math.hypot(e.clientX - ini[0], e.clientY - ini[1]) > 8) return;
      var r = caixa.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, melhor = null, d = 24;
      desenhados.forEach(function (p) { var k = Math.hypot(p.x - x, p.y - y); if (k < d) { d = k; melhor = p.v.id; } });
      escolher(melhor || '', false);
    });
  }

  function definirModo(m) {
    modo = m === 'brt' || m === 'onibus' ? m : '';
    tela.querySelectorAll('[data-modo]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.modo === modo)); });
    if (dados) mostrar();
  }
  function definirLinha(v) {
    linha = v; escolhido = '';
    tela.querySelector('#av-linha').value = v; tela.querySelector('.av-limpar').hidden = !v;
    if (dados) mostrar();
  }

  // Ônibus: ponto redondo. BRT: cápsula. Posição velha: contorno tracejado, sem preenchimento.
  function pintar() {
    if (!canvas || !projetar) return;
    var caixa = canvas.parentNode, w = caixa.clientWidth, h = caixa.clientHeight, dpr = root.devicePixelRatio || 1;
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) { canvas.width = w * dpr; canvas.height = h * dpr; }
    var c = canvas.getContext('2d'), css = root.getComputedStyle(tela), agora = agoraS();
    var cor = { onibus: css.getPropertyValue('--pa-primary').trim() || '#0f5f55', brt: css.getPropertyValue('--pa-ink').trim() || '#111', fundo: css.getPropertyValue('--pa-surface').trim() || '#fff', velho: css.getPropertyValue('--pa-muted').trim() || '#777' };
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    desenhados = [];
    var marcado = null;
    visiveis(lista, agora, modo, linha).forEach(function (v) {
      var p = projetar.tela(v.ponto);
      if (p[0] < -20 || p[1] < -20 || p[0] > w + 20 || p[1] > h + 20) return;
      var item = { v: v, x: p[0], y: p[1] };
      if (v.id === escolhido) marcado = item; else desenhados.push(item);
    });
    if (marcado) desenhados.push(marcado);
    var rotular = projetar.z >= 14 || (!!linha && projetar.z >= 11);
    desenhados.forEach(function (item) {
      var v = item.v, velho = idade(v.ts, agora) > VELHA_S, sel = v.id === escolhido;
      var texto = (rotular || sel) && v.linha ? v.linha : '';
      c.font = '800 11px Inter, sans-serif';
      var tw = texto ? Math.ceil(c.measureText(texto).width) + 10 : 0;
      var lw = v.brt ? Math.max(tw, projetar.z < 13 ? 12 : 20) : Math.max(tw, projetar.z < 13 ? 7 : 12);
      var lh = texto ? 18 : v.brt ? (projetar.z < 13 ? 7 : 11) : lw;
      var raio = v.brt ? 3 : lh / 2;
      function forma(folga) {
        var x = item.x - lw / 2 - folga, y = item.y - lh / 2 - folga, a = lw + 2 * folga, b = lh + 2 * folga, r = Math.min(raio + folga, b / 2);
        c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + a, y, x + a, y + b, r); c.arcTo(x + a, y + b, x, y + b, r); c.arcTo(x, y + b, x, y, r); c.arcTo(x, y, x + a, y, r); c.closePath();
      }
      c.setLineDash(velho ? [2, 2] : []);
      forma(0); c.fillStyle = velho ? cor.fundo : v.brt ? cor.brt : cor.onibus; c.fill();
      c.lineWidth = 1.5; c.strokeStyle = velho ? cor.velho : cor.fundo; c.stroke(); c.setLineDash([]);
      if (sel) { forma(4); c.lineWidth = 2.5; c.strokeStyle = cor.brt; c.stroke(); }
      if (texto) { c.fillStyle = velho ? cor.velho : cor.fundo; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(texto, item.x, item.y + .5); }
    });
  }

  function ficha(agora) {
    var alvo = tela.querySelector('.av-ficha'), v = lista.find(function (x) { return x.id === escolhido; });
    if (!v || idade(v.ts, agora) > SUMIR_S) { alvo.innerHTML = ''; return; }
    var s = idade(v.ts, agora), velho = s > VELHA_S;
    var html = '<div class="av-cartao' + (velho ? ' av-velho' : '') + '"><p class="av-topo-cartao"><strong>' + (v.linha ? esc(v.linha) : 'Linha não identificada') + '</strong><span>' + (v.brt ? 'BRT' : 'Ônibus') + ' ' + esc(v.id) + '</span></p>' +
      (v.destino ? '<p>Sentido ' + esc(v.destino) + '</p>' : v.nome ? '<p>' + esc(v.nome) + '</p>' : '') +
      '<p class="av-quando">' + (velho ? '<b>Posição desatualizada</b> · ' : '') + 'Vista às ' + hora(v.ts) + ' (' + haQuanto(s) + ')' + (v.vel != null && !velho ? ' · ' + v.vel + ' km/h' : '') + '</p></div>';
    if (alvo.innerHTML !== html) alvo.innerHTML = html;
  }

  function mostrar() {
    var agora = agoraS(), v = visiveis(lista, agora, modo, linha);
    var coberto = cobre(pedida, modo, linha);
    var texto = avisos(coberto ? dados : null, agora, falha, modo).join(' ');
    var p = tela.querySelector('.av-aviso'); if (p.textContent !== texto) p.textContent = texto;
    var velhos = v.filter(function (x) { return idade(x.ts, agora) > VELHA_S; }).length;
    tela.querySelector('.av-conta').textContent = !coberto ? (falha ? 'Sem posições para este filtro: a consulta não respondeu.' : 'Consultando…') : !v.length ? (linha ? 'Nenhum veículo da linha ' + linha + ' com posição recente.' : 'Nenhum veículo com posição recente.')
      : v.length + (v.length === 1 ? ' veículo' : ' veículos') + (velhos ? ' · ' + velhos + ' com posição antiga' : '') + (!linha && v.length > LISTA_MAX ? ' · escolha uma linha para ver a lista' : '');
    tela.querySelector('.av-lista').innerHTML = linha || v.length <= LISTA_MAX ? v.slice().sort(function (a, b) { return b.ts - a.ts; }).slice(0, LISTA_MAX).map(function (x) {
      var s = idade(x.ts, agora);
      return '<li><button type="button" data-id="' + esc(x.id) + '" aria-pressed="' + (x.id === escolhido) + '"><i class="av-s ' + (x.brt ? 'av-brt' : 'av-onibus') + '"></i><strong>' + esc(x.linha || '—') + '</strong><span>' + esc(x.id) + '</span><em>' + (s > VELHA_S ? 'antiga, ' : '') + haQuanto(s) + '</em></button></li>';
    }).join('') : '';
    ficha(agora); pintar();
  }

  function escolher(id, centrar) {
    escolhido = id;
    var v = lista.find(function (x) { return x.id === id; });
    if (v && centrar) { mapa.centrar(v.ponto, 15); tela.querySelector('.av-mapa').scrollIntoView({ block: 'nearest' }); }
    mostrar();
  }

  // Enquadra os veículos da linha escolhida; sem linha, mantém onde a pessoa está olhando.
  function enquadrar() {
    var v = visiveis(lista, agoraS(), modo, linha);
    if (linha && v.length) mapa.mostrar({ trechos: [], pontos: [] }, v.map(function (x) { return x.ponto; }));
  }

  function agendar(ms) { clearTimeout(timer); timer = setTimeout(atualizar, ms); }
  function atualizar(ajustar) {
    clearTimeout(timer);
    if (!tela || tela.hidden || doc.visibilityState === 'hidden') return;
    var cfg = endereco(), meu = ++pedido, filtro = { modo: modo, linha: linha };
    if (!cfg) { falha = 'Serviço de localização não configurado.'; return mostrar(); }
    if (root.navigator.onLine === false) { falha = 'Sem internet: a localização ao vivo não funciona offline.'; mostrar(); return agendar(INTERVALO); }
    var corte = typeof AbortController === 'function' ? new AbortController() : null;
    var limite = corte && setTimeout(function () { corte.abort(); }, 20000);
    var q = '?modo=' + encodeURIComponent(modo) + '&linha=' + encodeURIComponent(linha);
    var espera = INTERVALO;
    fetch(cfg.url + q, { headers: { apikey: cfg.key }, cache: 'no-store', signal: corte ? corte.signal : undefined })
      .then(function (r) {
        if (r.status === 429) { espera = 60000; throw new Error('limite'); }
        return r.json().then(function (d) { if (!r.ok && !d.feeds) throw new Error('HTTP ' + r.status); return d; });
      })
      .then(function (d) {
        if (meu !== pedido) return;
        var novos = ler(d), semDados = !(d.feeds.brt || {}).horario && !(d.feeds.onibus || {}).horario;
        if (semDados && lista.length) { falha = 'A fonte da Prefeitura está fora do ar.'; return; }
        dados = d; lista = novos; pedida = filtro; falha = ''; desvio = d.agora - Date.now() / 1000;
        tela.querySelector('#av-linhas').innerHTML = (d.catalogo || []).map(function (l) { return '<option value="' + esc(l[0]) + '">' + (l[1] === 'brt' ? 'BRT' : 'Ônibus') + ' · ' + Number(l[2]) + ' na rua</option>'; }).join('');
        if (d.gtfs === 'carregando') espera = 10000;
        if (ajustar === true) enquadrar();
      })
      .catch(function (e) {
        if (meu !== pedido) return;
        falha = e.message === 'limite' ? 'Muitas consultas seguidas; aguardando um minuto.' : 'Não consegui atualizar as posições.';
      })
      .then(function () {
        if (limite) clearTimeout(limite);
        if (meu !== pedido) return;
        mostrar(); agendar(espera);
      });
  }

  function parar() { pedido++; clearTimeout(timer); clearInterval(relogio); }
  function ligar() { parar(); relogio = setInterval(function () { if (dados || falha) mostrar(); }, 5000); atualizar(true); }

  function abrir(op) {
    op = op || {};
    if (!tela) montar();
    voltarPara = doc.activeElement;
    var jaAberta = !tela.hidden;
    tela.hidden = false; doc.documentElement.classList.add('mv-aberta');
    if (!jaAberta) try { root.history.pushState({ aovivo: true }, ''); } catch (_) {}
    definirModo(op.modo || ''); definirLinha(String(op.linha || '').toUpperCase());
    if (!projetar) mapa.centrar([-22.91, -43.35], 11);
    tela.querySelector('.mv-voltar').focus({ preventScroll: true });
    ligar();
  }
  function esconder() {
    if (!tela || tela.hidden || (root.history.state && root.history.state.aovivo)) return;
    tela.hidden = true; parar();
    var rotas = doc.getElementById('movit-tela');
    if (!rotas || rotas.hidden) doc.documentElement.classList.remove('mv-aberta');
    if (voltarPara && voltarPara.focus) voltarPara.focus({ preventScroll: true });
  }
  function fechar() { if (root.history.state && root.history.state.aovivo) root.history.back(); else esconder(); }
  root.addEventListener('popstate', esconder);
  doc.addEventListener('visibilitychange', function () { if (!tela || tela.hidden) return; if (doc.visibilityState === 'hidden') parar(); else ligar(); });
  root.addEventListener('online', function () { if (tela && !tela.hidden) ligar(); });

  root.FarmaAoVivo = { abrir: abrir, fechar: fechar };
})(typeof window !== 'undefined' ? window : globalThis);
