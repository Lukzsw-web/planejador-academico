/* FarmácIA — tela "Rotas": formulário, opções de caminho e mapa (blocos do OpenStreetMap, sem biblioteca). */
(function (root) {
  'use strict';
  var doc = root.document, MV = root.FarmaMovit;
  if (!doc || !MV) return;
  var M = root.FarmaTransporteLinhas.motor;

  function el(html) { var d = doc.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  // ---------- Mapa ----------
  function criarMapa(caixa, opcoes) {
    var z = 11, cx, cy, dados = { trechos: [], pontos: [] }, blocos = {};
    var camadaBlocos = el('<div class="mv-blocos"></div>');
    var svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    caixa.appendChild(camadaBlocos); caixa.appendChild(svg);
    function mundo(p, zz) {
      var t = 256 * Math.pow(2, zz), s = Math.sin(p[0] * Math.PI / 180);
      return [(p[1] + 180) / 360 * t, (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * t];
    }
    function centrar(p, zz) { z = zz; var m = mundo(p, z); cx = m[0]; cy = m[1]; desenhar(); }
    function desenhar() {
      var w = caixa.clientWidth, h = caixa.clientHeight; if (!w || cx == null) return;
      var x0 = cx - w / 2, y0 = cy - h / 2, n = Math.pow(2, z), vivos = {};
      for (var tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + w) / 256); tx++)
        for (var ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + h) / 256); ty++) {
          if (ty < 0 || ty >= n) continue;
          var k = z + '/' + ((tx % n) + n) % n + '/' + ty; vivos[k] = true;
          var img = blocos[k];
          if (!img) {
            img = blocos[k] = new Image(); img.alt = ''; img.draggable = false; img.referrerPolicy = 'strict-origin-when-cross-origin';
            img.onerror = function () { this.style.visibility = 'hidden'; };
            img.src = 'https://tile.openstreetmap.org/' + k + '.png'; camadaBlocos.appendChild(img);
          }
          img.style.transform = 'translate(' + Math.round(tx * 256 - x0) + 'px,' + Math.round(ty * 256 - y0) + 'px)';
        }
      Object.keys(blocos).forEach(function (k) { if (!vivos[k]) { blocos[k].remove(); delete blocos[k]; } });
      function tela(p) { var m = mundo(p, z); return (m[0] - x0).toFixed(1) + ',' + (m[1] - y0).toFixed(1); }
      svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      svg.innerHTML = dados.trechos.map(function (t) {
        var d = t.pontos.map(tela).join(' ');
        return t.aPe ? '<polyline class="mv-ape" points="' + d + '"/>' : '<polyline class="mv-borda" points="' + d + '"/><polyline class="mv-linha" stroke="' + t.cor + '" points="' + d + '"/>';
      }).join('') + dados.pontos.map(function (p) {
        var xy = tela(p.ponto).split(',');
        return '<circle class="mv-no mv-' + p.tipo + '" cx="' + xy[0] + '" cy="' + xy[1] + '" r="' + (p.tipo === 'parada' ? 3.5 : 7) + '"><title>' + esc(p.nome) + '</title></circle>';
      }).join('');
      if (opcoes && opcoes.aoDesenhar) opcoes.aoDesenhar({ z: z, tela: function (p) { var m = mundo(p, z); return [m[0] - x0, m[1] - y0]; } });
    }
    function enquadrar(pts) {
      if (!pts.length) return centrar([-22.91, -43.30], 11);
      var w = caixa.clientWidth || 340, h = caixa.clientHeight || 260;
      for (var zz = 16; zz > 9; zz--) {
        var ms = pts.map(function (p) { return mundo(p, zz); });
        var xs = ms.map(function (m) { return m[0]; }), ys = ms.map(function (m) { return m[1]; });
        var dx = Math.max.apply(null, xs) - Math.min.apply(null, xs), dy = Math.max.apply(null, ys) - Math.min.apply(null, ys);
        if (dx <= w - 56 && dy <= h - 56 || zz === 10) {
          z = zz; cx = Math.min.apply(null, xs) + dx / 2; cy = Math.min.apply(null, ys) + dy / 2; return desenhar();
        }
      }
    }
    function zoom(delta, fx, fy) {
      var nz = Math.max(10, Math.min(18, z + delta)); if (nz === z || cx == null) return;
      var w = caixa.clientWidth, h = caixa.clientHeight; if (fx == null) { fx = w / 2; fy = h / 2; }
      var f = Math.pow(2, nz - z), px = cx - w / 2 + fx, py = cy - h / 2 + fy;
      cx = px * f - fx + w / 2; cy = py * f - fy + h / 2; z = nz; desenhar();
    }
    // Arrastar com um dedo; pinça com dois.
    var dedos = {}, pinca = 0;
    caixa.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button,a')) return;
      dedos[e.pointerId] = [e.clientX, e.clientY]; caixa.setPointerCapture(e.pointerId);
    });
    caixa.addEventListener('pointermove', function (e) {
      var a = dedos[e.pointerId]; if (!a) return;
      var ids = Object.keys(dedos);
      if (ids.length === 1) { cx -= e.clientX - a[0]; cy -= e.clientY - a[1]; }
      dedos[e.pointerId] = [e.clientX, e.clientY];
      if (ids.length === 2) {
        var p = dedos[ids[0]], q = dedos[ids[1]], d = Math.hypot(p[0] - q[0], p[1] - q[1]), r = caixa.getBoundingClientRect();
        if (!pinca) pinca = d;
        else if (d / pinca > 1.6 || d / pinca < .62) { zoom(d > pinca ? 1 : -1, (p[0] + q[0]) / 2 - r.left, (p[1] + q[1]) / 2 - r.top); pinca = d; }
      }
      desenhar();
    });
    ['pointerup', 'pointercancel'].forEach(function (t) { caixa.addEventListener(t, function (e) { delete dedos[e.pointerId]; pinca = 0; }); });
    caixa.addEventListener('wheel', function (e) { e.preventDefault(); var r = caixa.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1 : -1, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    if (root.ResizeObserver) new ResizeObserver(desenhar).observe(caixa);
    return { centrar: centrar, mostrar: function (d, extras) { dados = d; var pts = (extras || []).slice(); d.trechos.forEach(function (t) { pts = pts.concat(t.pontos); }); d.pontos.forEach(function (p) { pts.push(p.ponto); }); enquadrar(pts); }, zoom: zoom };
  }

  // ---------- Tela ----------
  var tela, mapa, inDe, inPara, saida, estado, posicao = null, resultado = null, voltarPara = null, pedido = 0;
  var MARCA_POS = 'Minha localização';

  function montar() {
    tela = el('<div id="movit-tela" class="mv-tela" role="dialog" aria-modal="true" aria-label="Rotas" data-no-tab-swipe="true" hidden>' +
      '<header class="mv-topo"><button type="button" class="mv-voltar" aria-label="Voltar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><h2>Rotas</h2><button type="button" class="mv-vivo" data-aovivo>Ônibus ao vivo</button></header>' +
      '<div class="mv-corpo"><div class="mv-painel">' +
      '<form class="mv-form" novalidate><div class="mv-campos">' +
      '<label><span>De</span><input id="mv-de" list="mv-estacoes" autocomplete="off" placeholder="Estação ou endereço"></label>' +
      '<label><span>Para</span><input id="mv-para" list="mv-estacoes" autocomplete="off" placeholder="Estação ou endereço"></label>' +
      '</div><button type="button" class="mv-inverter" aria-label="Inverter origem e destino"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v15M4.5 15.5L8 19l3.5-3.5M16 20V5M12.5 8.5L16 5l3.5 3.5"/></svg></button>' +
      '<div class="mv-acoes"><button type="button" class="mv-gps">Minha localização</button><button type="submit" class="mv-calcular">Calcular rota</button></div></form>' +
      '<datalist id="mv-estacoes"></datalist>' +
      '<p class="mv-estado" role="status"></p><div class="mv-saida"></div></div>' +
      '<div class="mv-mapa" aria-label="Mapa da rota"><div class="mv-zoom"><button type="button" data-z="1" aria-label="Aproximar">+</button><button type="button" data-z="-1" aria-label="Afastar">−</button></div>' +
      '<a class="mv-credito" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a></div></div></div>');
    doc.body.appendChild(tela);
    inDe = tela.querySelector('#mv-de'); inPara = tela.querySelector('#mv-para');
    saida = tela.querySelector('.mv-saida'); estado = tela.querySelector('.mv-estado');
    mapa = criarMapa(tela.querySelector('.mv-mapa'));
    var nomes = [];
    MV.estacoes().forEach(function (e) { if (nomes.indexOf(e.nome) < 0) nomes.push(e.nome); });
    tela.querySelector('#mv-estacoes').innerHTML = nomes.sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); }).map(function (n) { return '<option value="' + esc(n) + '">'; }).join('');
    tela.querySelector('.mv-voltar').addEventListener('click', fechar);
    tela.querySelector('.mv-form').addEventListener('submit', function (e) { e.preventDefault(); calcular(); });
    tela.querySelector('.mv-gps').addEventListener('click', localizar);
    tela.querySelector('.mv-inverter').addEventListener('click', function () { var v = inDe.value; inDe.value = inPara.value; inPara.value = v; if (inDe.value && inPara.value) calcular(); });
    tela.querySelector('.mv-zoom').addEventListener('click', function (e) { var b = e.target.closest('[data-z]'); if (b) mapa.zoom(Number(b.dataset.z)); });
    saida.addEventListener('click', function (e) {
      var o = e.target.closest('[data-opcao]'); if (o) { mostrarOpcao(Number(o.dataset.opcao)); return; }
      var p = e.target.closest('[data-perto]'); if (p) { inDe.value = p.dataset.perto; inPara.focus(); if (inPara.value) calcular(); }
    });
    tela.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } });
  }

  function dizer(t) { estado.textContent = t || ''; }
  function carregar() {
    dizer('Carregando o mapa das estações…');
    return MV.carregarCoordenadas().then(function (r) {
      dizer(!r.com ? 'Sem o mapa das estações (sem internet ou fonte fora do ar). Rotas entre estações continuam funcionando.' : '');
      return r;
    });
  }

  function abrir(op) {
    op = op || {};
    if (!tela) montar();
    voltarPara = doc.activeElement;
    var jaAberta = !tela.hidden;
    tela.hidden = false; doc.documentElement.classList.add('mv-aberta');
    if (!jaAberta) try { root.history.pushState({ movit: true }, ''); } catch (_) {}
    if (op.de != null) inDe.value = op.de;
    if (op.para != null) inPara.value = op.para;
    saida.innerHTML = ''; resultado = null;
    mapa.mostrar({ trechos: [], pontos: [] });
    tela.querySelector('.mv-voltar').focus({ preventScroll: true });
    carregar().then(function () {
      if (op.gps) localizar();
      else if (inDe.value && inPara.value) calcular();
    });
  }
  function esconder() {
    if (!tela || tela.hidden || (root.history.state && root.history.state.movit)) return;
    tela.hidden = true; doc.documentElement.classList.remove('mv-aberta'); pedido++;
    if (voltarPara && voltarPara.focus) voltarPara.focus({ preventScroll: true });
  }
  function fechar() { if (root.history.state && root.history.state.movit) root.history.back(); else esconder(); }
  root.addEventListener('popstate', esconder);   // botão "voltar" do Android fecha a tela

  function localizar() {
    if (!root.navigator.geolocation) return dizer('Este navegador não informa a localização. Digite a estação ou o endereço.');
    var meu = ++pedido; dizer('Procurando sua localização…');
    root.navigator.geolocation.getCurrentPosition(function (p) {
      if (meu !== pedido) return;
      posicao = [p.coords.latitude, p.coords.longitude]; inDe.value = MARCA_POS;
      carregar().then(function () {
        if (inPara.value) return calcular();
        var perto = MV.maisProximas(posicao, 6, 2.5);
        if (!perto.length) return;
        var rotulo = { brt: 'BRT', metro: 'Metrô', trem: 'Trem', vlt: 'VLT' };
        saida.innerHTML = '<h3 class="mv-titulo">Perto de você</h3><ul class="mv-perto">' + perto.map(function (x) {
          return '<li><button type="button" data-perto="' + esc(x.nome) + '"><strong>' + esc(x.nome) + '</strong><span>' + rotulo[x.modo] + ' · ' + x.min + ' min a pé</span></button></li>';
        }).join('') + '</ul>';
        mapa.mostrar({ trechos: [], pontos: [{ ponto: posicao, nome: MARCA_POS, tipo: 'voce' }].concat(perto.map(function (x) { return { ponto: MV.coordenada(x.modo, x.nome), nome: x.nome, tipo: 'ponta' }; })) });
      });
    }, function (err) {
      if (meu !== pedido) return;
      dizer(err.code === 1 ? 'Sem permissão de localização. Libere nas permissões do site ou digite a origem.' : 'Não consegui obter sua localização. Digite a estação ou o endereço.');
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  }

  function calcular() {
    var de = inDe.value.trim(), para = inPara.value.trim();
    if (!de || !para) return dizer('Preencha a origem e o destino.');
    var meu = ++pedido; dizer('Calculando…'); saida.innerHTML = '';
    var origem = de === MARCA_POS && posicao ? Promise.resolve(MV.dePonto(posicao, MARCA_POS)) : MV.resolver(de);
    // Com as linhas de ônibus disponíveis, o cálculo é porta a porta; sem elas, só a rede de estações.
    MV.onibus().then(function (O) {
      var ll = de === MARCA_POS && posicao ? posicao : null;
      return O.carregar().then(carregar).then(function () {
        return Promise.all([ll ? { nome: MARCA_POS, ponto: ll, achado: null } : O.resolver(de), O.resolver(para)]);
      }).then(function (r) {
        if (meu !== pedido) return;
        var erro = r[0].erro || r[1].erro;
        if (erro) return dizer(erro);
        mostrarPorta(O, O.calcular(r[0], r[1]));
      });
    }).then(null, function () { if (meu === pedido) somenteEstacoes(meu, de, para, origem); });
  }
  function somenteEstacoes(meu, de, para, origem) {
    Promise.all([origem, MV.resolver(para)]).then(function (r) {
      if (meu !== pedido) return;
      resultado = MV.calcular(r[0], r[1]);
      if (resultado.erro) return dizer(resultado.erro);
      dizer('');
      if (resultado.aPe) {
        saida.innerHTML = '<p class="mv-ape-texto">São cerca de <strong>' + resultado.aPe + ' min a pé</strong>. Não compensa pegar transporte.</p>';
        return mapa.mostrar({ trechos: [{ aPe: true, pontos: [r[0].ponto, r[1].ponto] }], pontos: [{ ponto: r[0].ponto, nome: r[0].nome, tipo: 'voce' }, { ponto: r[1].ponto, nome: r[1].nome, tipo: 'destino' }] });
      }
      mostrarOpcao(0);
    });
  }

  function mostrarPorta(O, r, i) {
    if (r.erro) return dizer(r.erro);
    dizer(''); i = i || 0;
    var de = r.de, para = r.para, pontos = [{ ponto: de.ponto, nome: de.nome, tipo: 'voce' }, { ponto: para.ponto, nome: para.nome, tipo: 'destino' }];
    if (r.aPe) {
      saida.innerHTML = O.achados(r) + '<p class="mv-ape-texto">São cerca de <strong>' + r.aPe + ' min a pé</strong>. Não compensa pegar transporte.</p>';
      return mapa.mostrar({ trechos: [{ aPe: true, pontos: [de.ponto, para.ponto] }], pontos: pontos });
    }
    var op = r.opcoes[i];
    saida.innerHTML = O.achados(r) + '<div class="mv-opcoes" role="group" aria-label="Opções de caminho">' + r.opcoes.map(function (o, k) {
      return '<button type="button" data-porta="' + k + '" aria-pressed="' + (k === i) + '"><strong>' + o.minutos + ' <small>min</small></strong><span>' + o.rotulo + (o.trocas ? ' · ' + o.trocas + (o.trocas === 1 ? ' troca' : ' trocas') : '') + '</span></button>';
    }).join('') + '</div><p class="mv-aviso">' + esc(r.avisos.join(' ')) + '</p>' + O.linhaDoTempo(op) + O.blocoTarifa(op) +
      '<p class="mv-nota">Estimativa pela programação, sem trânsito nem posição ao vivo. O desenho liga as paradas em linha reta. Dados: SMTR, Prefeitura do Rio e OpenStreetMap.</p>';
    Array.prototype.forEach.call(saida.querySelectorAll('[data-porta]'), function (b) { b.onclick = function () { mostrarPorta(O, r, Number(b.getAttribute('data-porta'))); }; });
    var trechos = [];
    op.legs.forEach(function (l) {
      trechos.push({ cor: l.cor, pontos: l.pontos });
      l.pontos.forEach(function (c, k) { pontos.push({ ponto: c, nome: l.paradas[k], tipo: k === 0 || k === l.pontos.length - 1 ? 'ponta' : 'parada' }); });
    });
    trechos.unshift({ aPe: true, pontos: [de.ponto, trechos[0].pontos[0]] });
    var u = trechos[trechos.length - 1].pontos; trechos.push({ aPe: true, pontos: [u[u.length - 1], para.ponto] });
    mapa.mostrar({ trechos: trechos, pontos: pontos });
  }

  function linhaDoTempo(op) {
    var passos = '';
    if (op.andarIni) passos += '<li class="mv-caminhada">' + op.andarIni + ' min a pé até <strong>' + esc(op.legs[0].seg[0]) + '</strong></li>';
    op.legs.forEach(function (t, i) {
      var sentidos = t.opcoes.map(function (o) { return o.sentido.replace(/^Terminal /, ''); }).filter(function (x, k, a) { return a.indexOf(x) === k; });
      var meio = t.seg.slice(1, -1), sobe = t.seg[0], desce = t.seg[t.seg.length - 1];
      if (i) { var antes = op.legs[i - 1].seg[op.legs[i - 1].seg.length - 1]; if (antes !== sobe) passos += '<li class="mv-caminhada">Integração a pé até <strong>' + esc(sobe) + '</strong></li>'; }
      var duas = M.duasCores(t);
      passos += '<li class="mv-perna' + (duas ? ' mv-duas" style="--mv-cor:' + duas[0] + ';--mv-fim:' + duas[1] : '" style="--mv-cor:' + M.corDaPerna(t)) + '"><p class="mv-pegue">' + esc(M.nomeOpcoes(t)) + '</p><p class="mv-sentido">Sentido ' + esc(sentidos.join(' ou ')) + '</p>' +
        '<p class="mv-parada">' + esc(sobe) + '</p>' +
        (meio.length ? '<details><summary>' + meio.length + (meio.length === 1 ? ' parada' : ' paradas') + ' no caminho</summary><ul>' + meio.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul></details>' : '<p class="mv-sentido">' + (t.linha.semLista ? 'Paradas intermediárias não cadastradas' : 'Próxima parada') + '</p>') +
        '<p class="mv-parada">' + esc(desce) + '</p></li>';
    });
    if (op.andarFim) passos += '<li class="mv-caminhada">' + op.andarFim + ' min a pé até o destino</li>';
    return '<ol class="mv-tempo">' + passos + '</ol>';
  }

  function mostrarOpcao(i) {
    var op = resultado.opcoes[i], de = resultado.de, para = resultado.para;
    saida.innerHTML = '<div class="mv-opcoes" role="group" aria-label="Opções de caminho">' + resultado.opcoes.map(function (o, k) {
      return '<button type="button" data-opcao="' + k + '" aria-pressed="' + (k === i) + '"><strong>' + o.minutos + ' <small>min</small></strong><span>' + o.rotulo + (o.trocas ? ' · ' + o.trocas + (o.trocas === 1 ? ' troca' : ' trocas') : '') + '</span></button>';
    }).join('') + '</div>' +
      (resultado.avisos.length ? '<p class="mv-aviso">' + esc(resultado.avisos.join(' ')) + '</p>' : '') + linhaDoTempo(op) +
      '<p class="mv-nota">Tempo estimado por distância e velocidade média, com espera. Sem posição ao vivo nem feriados. Ônibus comuns não entram no cálculo. Dados: Prefeitura do Rio e OpenStreetMap.</p>';
    var trechos = [], pontos = [], faltou = false;
    op.legs.forEach(function (t) {
      var pts = t.seg.map(function (n) { var c = MV.coordenada(t.linha.modo, n); if (!c) faltou = true; else pontos.push({ ponto: c, nome: n, tipo: 'parada' }); return c; }).filter(Boolean);
      var duas = M.duasCores(t), meio = t.seg.indexOf('General Osório'), virada = duas ? MV.coordenada(t.linha.modo, 'General Osório') : null;
      var corte = virada ? pts.findIndex(function (c) { return c[0] === virada[0] && c[1] === virada[1]; }) : -1;
      if (meio > 0 && corte >= 0) trechos.push({ cor: duas[0], pontos: pts.slice(0, corte + 1) }, { cor: duas[1], pontos: pts.slice(corte) });
      else if (pts.length > 1) trechos.push({ cor: M.corDaPerna(t), pontos: pts });
      if (pts.length) pontos.push({ ponto: pts[0], nome: t.seg[0], tipo: 'ponta' }, { ponto: pts[pts.length - 1], nome: t.seg[t.seg.length - 1], tipo: 'ponta' });
    });
    if (!de.estacao && de.ponto && trechos.length) trechos.unshift({ aPe: true, pontos: [de.ponto, trechos[0].pontos[0]] });
    if (!para.estacao && para.ponto && trechos.length) { var u = trechos[trechos.length - 1].pontos; trechos.push({ aPe: true, pontos: [u[u.length - 1], para.ponto] }); }
    if (de.ponto) pontos.push({ ponto: de.ponto, nome: de.nome, tipo: 'voce' });
    if (para.ponto) pontos.push({ ponto: para.ponto, nome: para.nome, tipo: 'destino' });
    mapa.mostrar({ trechos: trechos, pontos: pontos });
    if (faltou) dizer('Algumas paradas ainda não têm posição no mapa; o desenho pode pular trechos.');
  }

  doc.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-movit]');
    if (!b) return;
    e.preventDefault();
    abrir({ de: b.getAttribute('data-movit-de') || '', para: b.getAttribute('data-movit-para') || '', gps: b.hasAttribute('data-movit-gps') });
  }, true); // na captura: a tela da FarmácIA não deixa o clique chegar ao documento
  // Fichas de ônibus: as listas de pontos são preenchidas quando entram na tela (resposta nova ou conversa reaberta).
  var VAZIA = 'details[data-mv-linha]:not([data-mv-pronta])';
  function preencherFichas() {
    var vazias = doc.querySelectorAll(VAZIA);
    if (!vazias.length) return;
    Array.prototype.forEach.call(vazias, function (d) { d.setAttribute('data-mv-pronta', ''); });
    function liberar() { Array.prototype.forEach.call(vazias, function (d) { if (!d.querySelector('ol')) d.removeAttribute('data-mv-pronta'); }); }
    MV.onibus().then(function (O) {
      return O.carregar().then(function () { return MV.carregarCoordenadas().then(null, function () {}); })
        .then(function () { Array.prototype.forEach.call(vazias, O.preencher); });
    }).then(null, liberar);
  }
  if (root.MutationObserver) {
    new root.MutationObserver(function (lista) {
      if (lista.some(function (m) { return Array.prototype.some.call(m.addedNodes, function (no) { return no.nodeType === 1 && (no.matches(VAZIA) || no.querySelector(VAZIA)); }); })) preencherFichas();
    }).observe(doc.body || doc.documentElement, { childList: true, subtree: true });
  }
  // Toque no nome de um ponto de embarque ou desembarque: mapa logo abaixo do nome.
  doc.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-mv-ponto]');
    if (!b) return;
    e.preventDefault();
    var casa = b.closest('li') || b.parentNode, nome = b.textContent;
    // Nas rotas há dois pontos por trecho: o mapa fica junto do nome tocado.
    var alvo = b.closest('.mv-perna') ? b.parentNode : casa;
    var aberto = alvo.nextElementSibling && alvo.tagName === 'P' ? alvo.nextElementSibling : alvo.querySelector('.mv-mapinha');
    if (aberto && aberto.classList.contains('mv-mapinha')) { aberto.remove(); b.setAttribute('aria-expanded', 'false'); if (casa.tagName === 'LI' && !casa.querySelector('.mv-mapinha')) casa.classList.remove('tem-mapa'); return; }
    var caixa = doc.createElement('div');
    caixa.className = 'mv-mapa mv-mapinha';
    caixa.setAttribute('aria-label', 'Mapa do ponto ' + nome);
    if (alvo.tagName === 'P') alvo.parentNode.insertBefore(caixa, alvo.nextSibling); else alvo.appendChild(caixa);
    b.setAttribute('aria-expanded', 'true');
    if (casa.tagName === 'LI') casa.classList.add('tem-mapa');
    var ll = b.getAttribute('data-mv-ponto').split(',').map(Number);
    criarMapa(caixa).mostrar({ trechos: [], pontos: [{ ponto: ll, nome: nome, tipo: 'destino' }] });
  }, true);
  // "Usar minha localização" no chat: pega a posição e devolve a pergunta à conversa.
  doc.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-chat-gps]');
    if (!b) return;
    e.preventDefault();
    var para = b.getAttribute('data-chat-gps');
    function falhou() { b.textContent = 'Não consegui sua localização. Escreva o endereço.'; }
    if (!root.navigator.geolocation) return falhou();
    b.textContent = 'Procurando sua localização…';
    root.navigator.geolocation.getCurrentPosition(function (pos) {
      b.textContent = 'Usar minha localização';
      MV.localizado([pos.coords.latitude, pos.coords.longitude], para);
      if (root.FarmacIA) root.FarmacIA.ask('rota da minha localização até ' + para, 'Usar minha localização');
    }, falhou, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  }, true);
  // A tela ao vivo só é baixada quando alguém a abre; não pesa na abertura do app.
  var carga = null;
  function carregarAoVivo() {
    if (root.FarmaAoVivo) return Promise.resolve();
    return carga || (carga = new Promise(function (ok, erro) {
      if (!doc.querySelector('link[href="farmacia-aovivo.css"]')) { var l = doc.createElement('link'); l.rel = 'stylesheet'; l.href = 'farmacia-aovivo.css'; doc.head.appendChild(l); }
      var s = doc.createElement('script'); s.src = 'farmacia-aovivo.js';
      s.onload = function () { ok(); }; s.onerror = function () { carga = null; s.remove(); erro(new Error('sem rede')); };
      doc.body.appendChild(s);
    }));
  }
  doc.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-aovivo]');
    if (!b) return;
    e.preventDefault();
    var op = { linha: b.getAttribute('data-aovivo-linha') || '', modo: b.getAttribute('data-aovivo-modo') || '' };
    carregarAoVivo().then(function () { root.FarmaAoVivo.abrir(op); }, function () { b.textContent = 'Sem internet para abrir o ao vivo'; });
  }, true);
  MV.abrir = abrir; MV.fechar = fechar; MV.criarMapa = criarMapa;
})(window);
