/* FarmácIA — Rotas do Rio: tempo estimado, opções de caminho, localização e coordenadas das estações.
 * A rede (linhas, paradas, integrações, horários) vem de farmacia-transporte-fichas.js; aqui nada dela é alterado.
 * Coordenadas: camadas da Prefeitura do Rio (metrô, trem, VLT) e OpenStreetMap (BRT), guardadas no aparelho.
 * A posição do usuário é comparada com as estações no próprio aparelho; as coordenadas não são enviadas.
 * O mapa pede ao OpenStreetMap os blocos da área mostrada, e um endereço digitado vai para o Nominatim.
 * Os tempos são ESTIMATIVAS (distância e velocidade média): não há horário de partida nem posição de veículo ao vivo.
 */
(function (root) {
  'use strict';
  var T = root.FarmaTransporteLinhas || (typeof require === 'function' ? require('./farmacia-transporte-fichas.js') : null);
  if (!T || !T.motor) return;
  var M = T.motor;

  var VEL = { metro: 32, trem: 38, vlt: 13, brt: 24 };      // km/h médios em viagem
  var SEM_COORD = { metro: 2.2, trem: 3.6, vlt: 2.3, brt: 2.3 }; // min por parada sem coordenada
  var ESPERA = { metro: 4, trem: 10, vlt: 7, brt: 6 };       // min de espera ao embarcar
  var SALTO_MAX = { metro: 7, trem: 12, vlt: 2.5, brt: 15 }; // km: acima disso o ponto está errado
  var BALDEACAO = 3, PASSO = 75, DESVIO = 1.3;               // min; m/min a pé; rua não é linha reta
  var RIO = { sul: -23.10, oeste: -43.80, norte: -22.45, leste: -43.05 };

  var coords = {};   // chaveNo -> [lat, lon]

  function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function km(a, b) {
    var r = Math.PI / 180, dy = (b[0] - a[0]) * r, dx = (b[1] - a[1]) * r;
    var h = Math.pow(Math.sin(dy / 2), 2) + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.pow(Math.sin(dx / 2), 2);
    return 12742 * Math.asin(Math.sqrt(h));
  }
  function minutosAPe(a, b) { return Math.max(1, Math.round(km(a, b) * 1000 * DESVIO / PASSO)); }

  // ---------- Estações da nossa rede ----------
  var estacoesCache = null;
  function estacoes() {
    if (estacoesCache) return estacoesCache;
    var vistas = {}, lista = [];
    M.rede(false).forEach(function (L) {
      L.p.forEach(function (nome) {
        var k = M.chaveNo(L.modo, nome);
        if (!vistas[k]) { vistas[k] = true; lista.push({ k: k, modo: L.modo, nome: nome }); }
      });
    });
    return (estacoesCache = lista);
  }
  function limpar(s) {
    return norm(s).replace(/\(.*?\)/g, ' ').replace(/\b(estacao|parada|terminal|brt|vlt|metro|metroviaria|ferroviaria|supervia|trem)\b/g, ' ')
      .replace(/[^a-z0-9]+/g, ' ').trim();
  }
  // Formas pelas quais um nome pode aparecer numa base externa ("Mangueira/Jamelão" -> também "Mangueira").
  function formas(modo, nome) {
    var out = [];
    String(nome).split('/').concat(nome).forEach(function (parte) {
      var f = limpar(modo === 'brt' ? M.brtKey(parte.replace(/^\s*(esta[cç][aã]o|brt)\s+/i, '')) : parte);
      if (f && out.indexOf(f) < 0) out.push(f);
    });
    return out;
  }
  // pontos: [{modo, nome, lat, lon}] — modo nulo = base que não diz o modal (só vale se não houver ambiguidade).
  function casar(pontos) {
    var porForma = {};
    pontos.forEach(function (p) {
      if (!(p.lat >= RIO.sul - .4 && p.lat <= RIO.norte + .4 && p.lon >= RIO.oeste - .2 && p.lon <= RIO.leste + .2)) return;
      formas(p.modo || 'brt', p.nome).forEach(function (f) { var k = (p.modo || '*') + ':' + f; (porForma[k] || (porForma[k] = [])).push([p.lat, p.lon]); });
    });
    // Só aceita se todos os candidatos forem o mesmo lugar (até 500 m); nomes repetidos pela cidade ficam sem ponto.
    function unico(lista) {
      if (!lista || !lista.every(function (c) { return km(c, lista[0]) <= .5; })) return null;
      return [0, 1].map(function (i) { return lista.reduce(function (s, c) { return s + c[i]; }, 0) / lista.length; });
    }
    var out = {};
    estacoes().forEach(function (e) {
      var tentativas = [e.modo, '*'];
      for (var t = 0; t < tentativas.length && !out[e.k]; t++) {
        var fs = formas(e.modo, e.nome);
        for (var i = 0; i < fs.length && !out[e.k]; i++) { var c = unico(porForma[tentativas[t] + ':' + fs[i]]); if (c) out[e.k] = c; }
      }
    });
    return out;
  }

  // ---------- Fontes e cache ----------
  var CHAVE = 'planejador_movit_coords_v1', VALIDADE = 30 * 864e5;
  var CAMADAS = 'https://pgeo3.rio.rj.gov.br/arcgis/rest/services/Transporte_Trafego/Transporte_publico/MapServer/';
  var FONTES = { metro: 19, trem: 16, vlt: 9 };
  var OVERPASS = 'https://overpass-api.de/api/interpreter';
  var CONSULTA = '[out:json][timeout:40];(nwr["public_transport"="station"](B);nwr["amenity"="bus_station"](B);' +
    'nwr["railway"~"^(station|halt|tram_stop)$"](B);node["highway"="bus_stop"]["network"~"BRT",i](B);' +
    'node["public_transport"="stop_position"]["bus"="yes"](B););out center tags;';

  function pegar(url, opcoes, ms) {
    var c = typeof AbortController === 'function' ? new AbortController() : null;
    var t = c && setTimeout(function () { c.abort(); }, ms || 20000);
    return fetch(url, Object.assign({ signal: c ? c.signal : undefined }, opcoes || {}))
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .finally(function () { if (t) clearTimeout(t); });
  }
  function daPrefeitura(modo) {
    var url = CAMADAS + FONTES[modo] + '/query?where=1%3D1&outFields=*&returnGeometry=true&outSR=4326&f=geojson';
    return pegar(url).then(function (g) { return lerGeoJson(g, modo); });
  }
  function lerGeoJson(g, modo) {
    return ((g && g.features) || []).map(function (f) {
      var p = f.properties || {}, c = f.geometry && f.geometry.coordinates;
      var campo = Object.keys(p).find(function (k) { return /^nome/i.test(k); });
      return c && campo && p[campo] ? { modo: modo, nome: String(p[campo]), lat: c[1], lon: c[0] } : null;
    }).filter(Boolean);
  }
  function lerOverpass(d) {
    return ((d && d.elements) || []).map(function (el) {
      var tags = el.tags || {}, c = el.center || el;
      if (!tags.name || c.lat == null) return null;
      var modo = tags.station === 'subway' || tags.subway === 'yes' ? 'metro' : tags.railway === 'tram_stop' ? 'vlt'
        : tags.amenity === 'bus_station' || tags.highway === 'bus_stop' || tags.bus === 'yes' ? 'brt'
        : tags.railway === 'station' || tags.railway === 'halt' ? 'trem' : null;
      return { modo: modo, nome: tags.name, lat: c.lat, lon: c.lon };
    }).filter(Boolean);
  }
  function doOsm() {
    var caixa = [RIO.sul, RIO.oeste, RIO.norte, RIO.leste].join(',');
    return pegar(OVERPASS, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(CONSULTA.split('(B)').join('(' + caixa + ')')) }, 45000)
      .then(lerOverpass);
  }
  function guardado() { try { return JSON.parse(root.localStorage.getItem(CHAVE)) || null; } catch (_) { return null; } }
  var carregando = null;
  // Resolve com {total, com}: quantas estações da rede têm ponto no mapa. Sem internet, usa o que já estava guardado.
  function carregarCoordenadas() {
    if (carregando) return carregando;
    var salvo = guardado();
    if (salvo && salvo.pontos) coords = salvo.pontos;
    function resumo() { return { total: estacoes().length, com: estacoes().filter(function (e) { return coords[e.k]; }).length }; }
    if (salvo && salvo.completo && Date.now() - salvo.em < VALIDADE) return Promise.resolve(resumo());
    var fontes = [daPrefeitura('metro'), daPrefeitura('trem'), daPrefeitura('vlt'), doOsm()];
    carregando = Promise.allSettled(fontes).then(function (rs) {
      // Prefeitura primeiro; o OpenStreetMap só preenche o que faltar.
      var oficiais = [], osm = [];
      rs.forEach(function (r, i) { if (r.status === 'fulfilled') (i < 3 ? oficiais : osm).push.apply(i < 3 ? oficiais : osm, r.value); });
      var novo = Object.assign({}, coords, casar(osm), casar(oficiais));
      if (Object.keys(novo).length) {
        coords = novo;
        try { root.localStorage.setItem(CHAVE, JSON.stringify({ em: Date.now(), completo: rs.every(function (r) { return r.status === 'fulfilled'; }), pontos: coords })); } catch (_) {}
      }
      carregando = null;
      return resumo();
    });
    return carregando;
  }

  // ---------- Lugares ----------
  function comoEstacao(e) { var m = {}; m[e.modo] = [e.nome]; return { modo: e.modo, nome: e.nome, k: e.k }; }
  // Lista de pontos de embarque de um lugar: {nome, ponto, acessos:[{modo, nome, min}]}.
  function deEstacao(a) {
    var acessos = [];
    Object.keys(a.modos).forEach(function (m) { a.modos[m].forEach(function (n) { acessos.push({ modo: m, nome: n, min: 0 }); }); });
    var com = acessos.map(function (x) { return coords[M.chaveNo(x.modo, x.nome)]; }).find(Boolean);
    return { nome: a.nome, ponto: com || null, acessos: acessos, estacao: true };
  }
  function maisProximas(ponto, quantas, raio) {
    var todas = estacoes().filter(function (e) { return coords[e.k]; })
      .map(function (e) { return { e: e, km: km(ponto, coords[e.k]) }; })
      .sort(function (a, b) { return a.km - b.km; });
    var perto = todas.filter(function (x) { return x.km <= (raio || 1.8); });
    return (perto.length ? perto : todas.slice(0, 1)).slice(0, quantas || 5)
      .map(function (x) { var c = comoEstacao(x.e); c.km = x.km; c.min = minutosAPe(ponto, coords[x.e.k]); return c; });
  }
  function dePonto(ponto, nome) {
    var perto = maisProximas(ponto, 5);
    if (!perto.length) return { erro: 'Ainda não tenho a posição das estações. Conecte-se à internet uma vez para eu baixar o mapa.' };
    if (perto[0].km > 6) return { erro: 'Esse ponto está a ' + Math.round(perto[0].km) + ' km da estação mais próxima que conheço, fora da área que cubro.' };
    return { nome: nome, ponto: ponto, acessos: perto, estacao: false };
  }
  // Endereço → ponto, só quando o usuário manda calcular (política de uso do Nominatim: sem autocompletar).
  var geoCache = {}, ultimaGeo = 0, geoLido = false, CHAVE_GEO = 'farmacia_enderecos';
  function geocodificar(texto) {
    var k = norm(texto).trim();
    if (!geoLido) { geoLido = true; try { geoCache = JSON.parse(root.localStorage.getItem(CHAVE_GEO)) || {}; } catch (_) {} }
    if (geoCache[k]) return Promise.resolve(geoCache[k]);
    var espera = Math.max(0, ultimaGeo + 1100 - Date.now());
    return new Promise(function (r) { setTimeout(r, espera); }).then(function () {
      ultimaGeo = Date.now();
      var url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&accept-language=pt-BR&bounded=1&viewbox=' +
        [RIO.oeste, RIO.norte, RIO.leste, RIO.sul].join(',') + '&q=' + encodeURIComponent(texto);
      return pegar(url, null, 12000);
    }).then(function (r) {
      if (!r || !r.length) return null;
      var partes = String(r[0].display_name).split(',');
      geoCache[k] = { ponto: [Number(r[0].lat), Number(r[0].lon)], nome: partes.slice(0, 2).join(','), completo: partes.slice(0, 4).join(',') };
      var chaves = Object.keys(geoCache); if (chaves.length > 60) delete geoCache[chaves[0]];
      try { root.localStorage.setItem(CHAVE_GEO, JSON.stringify(geoCache)); } catch (_) {}
      return geoCache[k];
    });
  }
  function resolver(texto) {
    var a = M.lugar(texto);
    if (a) return Promise.resolve(deEstacao(a.e));
    return geocodificar(texto).then(function (g) {
      return g ? dePonto(g.ponto, g.nome) : { erro: 'Não encontrei “' + texto + '”. Tente o nome de uma estação ou um endereço com o bairro.' };
    }, function () { return { erro: 'Não consegui procurar esse endereço agora. Sem internet, use o nome de uma estação.' }; });
  }

  // ---------- Cálculo ----------
  // Linha expressa pula estações: cada parada dela fica mais longe da seguinte (tipo de serviço vem do catálogo).
  function expressa(L) {
    return L.modo === 'brt' && (T.linhas || []).some(function (l) { return l.id === L.id && /^(Expresso|Semidireto)/.test(l.servico); });
  }
  function tempoEntre(L, a, b) {
    var pa = coords[M.chaveNo(L.modo, L.p[a])], pb = coords[M.chaveNo(L.modo, L.p[b])];
    if (pa && pb) { var d = km(pa, pb); if (d > .08 && d < SALTO_MAX[L.modo]) return d * 1.15 / VEL[L.modo] * 60 + .5; }
    // Sem lista de paradas intermediárias, o trecho é a linha inteira.
    return L.semLista ? 30 : SEM_COORD[L.modo] * (expressa(L) ? 1.6 : 1);
  }
  function buscar(de, para, linhas, pesoTroca) {
    var paradasNo = {};
    linhas.forEach(function (L, i) { L.p.forEach(function (n, j) { var k = M.chaveNo(L.modo, n); (paradasNo[k] || (paradasNo[k] = [])).push({ i: i, j: j }); }); });
    function chaves(x) { return [M.chaveNo(x.modo, x.nome)].concat(M.vizinhosHub(x.modo, x.nome)); }
    var alvo = {};
    para.acessos.forEach(function (x) { chaves(x).forEach(function (k) { if (alvo[k] == null || alvo[k] > x.min) alvo[k] = x.min; }); });
    var fila = [], melhor = {};
    function por(n) { var k = n.i + ':' + n.j + ':' + (n.andou ? 1 : 0); if (melhor[k] != null && melhor[k] <= n.c) return; melhor[k] = n.c; fila.push(n); }
    de.acessos.forEach(function (x) {
      chaves(x).forEach(function (k) {
        (paradasNo[k] || []).forEach(function (s) {
          var t = x.min + ESPERA[linhas[s.i].modo];
          por({ i: s.i, j: s.j, t: t, c: t, trocas: 0, andou: false, ant: null, acesso: x });
        });
      });
    });
    var fim = null;
    while (fila.length) {
      var m = 0; for (var q = 1; q < fila.length; q++) if (fila[q].c < fila[m].c) m = q;
      var n = fila.splice(m, 1)[0];
      if (fim && n.c >= fim.c) break;
      if (melhor[n.i + ':' + n.j + ':' + (n.andou ? 1 : 0)] < n.c) continue;
      var L = linhas[n.i], k = M.chaveNo(L.modo, L.p[n.j]);
      if (n.andou && alvo[k] != null) {
        var total = n.c + alvo[k];
        if (!fim || total < fim.c) fim = { c: total, t: n.t + alvo[k], no: n, saida: alvo[k] };
      }
      [n.j - 1, n.j + 1].forEach(function (j) {
        if (j < 0 || j >= L.p.length) return;
        var dt = tempoEntre(L, n.j, j);
        por({ i: n.i, j: j, t: n.t + dt, c: n.c + dt, trocas: n.trocas, andou: true, ant: n, acesso: n.acesso });
      });
      if (n.andou) [k].concat(M.vizinhosHub(L.modo, L.p[n.j])).forEach(function (v) {
        (paradasNo[v] || []).forEach(function (s) {
          if (s.i === n.i) return;
          var dt = BALDEACAO + ESPERA[linhas[s.i].modo];
          por({ i: s.i, j: s.j, t: n.t + dt, c: n.c + dt + pesoTroca, trocas: n.trocas + 1, andou: false, ant: n, acesso: n.acesso });
        });
      });
    }
    if (!fim) return null;
    var passos = []; for (var y = fim.no; y; y = y.ant) passos.unshift(y);
    var legs = M.trechos(passos, linhas);
    if (!legs.length) return null;
    var primeiro = fim.no.acesso, ultimo = legs[legs.length - 1];
    return {
      legs: legs, minutos: Math.round(fim.t), trocas: legs.length - 1,
      andarIni: primeiro.min, andarFim: fim.saida,
      assinatura: legs.map(function (l) { return l.linha.modo + l.linha.id + l.seg[0] + l.seg[l.seg.length - 1]; }).join('|'),
      descida: ultimo.seg[ultimo.seg.length - 1]
    };
  }
  // Recomendado = menos integrações (e, entre iguais, menos tempo). "Mais rápido" só aparece se ganhar 4 min ou mais.
  function calcular(de, para) {
    if (de.erro || para.erro) return { erro: de.erro || para.erro };
    if (de.ponto && para.ponto && km(de.ponto, para.ponto) < .9)
      return { aPe: minutosAPe(de.ponto, para.ponto), de: de, para: para, opcoes: [], avisos: [] };
    var avisos = [], linhas = M.rede(true), rec = buscar(de, para, linhas, 1000), rapida = buscar(de, para, linhas, 0);
    if (!rec) {
      linhas = M.rede(false); rec = buscar(de, para, linhas, 1000); rapida = buscar(de, para, linhas, 0);
      if (rec) avisos.push('Agora não há caminho completo dentro do horário cadastrado. Confira o funcionamento antes de sair.');
    }
    if (!rec) return { erro: 'Não encontrei um caminho de ' + de.nome + ' até ' + para.nome + ' com os trajetos cadastrados. Ônibus comuns ainda não estão na minha base.' };
    var opcoes = [Object.assign({ rotulo: rec.trocas ? 'Menos trocas' : 'Direto' }, rec)];
    if (rapida && rapida.assinatura !== rec.assinatura && rec.minutos - rapida.minutos >= 4) opcoes.push(Object.assign({ rotulo: 'Mais rápido' }, rapida));
    var pontas = [];
    opcoes[0].legs.forEach(function (l) { if (l.modo === 'brt') pontas.push(l.seg[0], l.seg[l.seg.length - 1]); });
    var fechadas = M.fechadasAgora(pontas);
    if (fechadas.length) avisos.push('Fechadas agora (abrem às 04h): ' + fechadas.join(', ') + '.');
    return { de: de, para: para, opcoes: opcoes, avisos: avisos };
  }

  // ---------- Conversa ----------
  function botao(rotulo, de, para, gps) {
    return '<button type="button" class="mv-abrir" data-movit data-movit-de="' + esc(de || '') + '" data-movit-para="' + esc(para || '') + '"' + (gps ? ' data-movit-gps' : '') + '>' + esc(rotulo) + '</button>';
  }
  function resposta(texto, b) { return { id: 'topic', html: '<p>' + texto + '</p>' + b, chips: [] }; }
  // "cadê o ônibus 474", "brt 50 ao vivo", "onde está o 415 agora" → botão do mapa ao vivo.
  function pedidoAoVivo(n) {
    if (n.split(' ').length > 14) return null;
    var veiculo = /\b(onibus|brt|busao)\b/.test(n);
    var aoVivo = /\b(ao vivo|em tempo real|tempo real)\b/.test(n) && (veiculo || /\b(linha|veiculos?)\b/.test(n));
    var cade = veiculo && /\b(cade|onde (?:esta|estao|ta|tao|anda|andam)|localizacao|localizar|rastrear|posicao)\b/.test(n) && !/\b(ponto|estacao|terminal|parada|rodoviaria)\b/.test(n);
    if (!aoVivo && !cade) return null;
    var m = /\b(?:linha|onibus|brt|busao|o|a)\s+((?:sv|sp|sn|sr|lecd)?\d{1,4}[a-z]?)\b/.exec(n);
    return { linha: m ? m[1].toUpperCase() : '', modo: /\bbrt\b/.test(n) ? 'brt' : /\b(onibus|busao)\b/.test(n) ? 'onibus' : '' };
  }
  function responder(raw) {
    var n = norm(raw).replace(/[?!.]+/g, ' ').replace(/\s+/g, ' ').trim();
    var vivo = pedidoAoVivo(n);
    if (vivo) return resposta('Mostro no mapa as posições enviadas pelos veículos, atualizadas a cada 30 segundos. Precisa de internet.',
      '<button type="button" class="mv-abrir" data-aovivo data-aovivo-linha="' + esc(vivo.linha) + '" data-aovivo-modo="' + vivo.modo + '">' + (vivo.linha ? 'Ver a linha ' + esc(vivo.linha) + ' ao vivo' : 'Abrir mapa ao vivo') + '</button>');
    if (/^(?:(?:abrir|abre|ver|mostrar?|quero|me mostra) )?(?:(?:o|a|as) )?(?:movit|rotas?|mapa (?:de |das )?(?:rotas?|transporte|linhas|estacoes)|mapa do transporte|planejador de rotas?|calculadora de rotas?|calcular (?:uma )?rota)(?: (?:de transporte|do rio))?$/.test(n))
      return resposta('Escolha de onde você sai e para onde vai.', botao('Abrir Rotas'));
    if (/\b(estac\w*|brt|metro|trem|vlt)\b.*\b(perto de mim|proxim[ao]s? (?:de mim|daqui)|mais perto daqui|perto daqui)\b/.test(n))
      return resposta('Uso sua localização só no aparelho, para achar as estações mais próximas.', botao('Ver estações perto de mim', '', '', true));
    var daqui = /^(?:como (?:eu )?(?:chego|chegar|vou|ir)|rota|quero ir) (?:daqui|da minha localizacao|de onde estou) (?:ate|para|pro|pra|ao?|no|na|em) (.+)$/.exec(n) ||
      /^(?:como (?:eu )?(?:chego|chegar|vou|ir)|rota|quero ir) (?:ate|para|pro|pra|ao?|no|na|em) (.+?),? (?:daqui|da minha localizacao|de onde estou)$/.exec(n);
    if (daqui) return resposta('Posso calcular a partir de onde você está.', botao('Calcular a partir daqui', '', daqui[1], true));
    return null;
  }
  // ---------- Linhas de ônibus, tarifas e endereços (farmacia-onibus.js, carregado sob demanda) ----------
  var cargaOnibus = null;
  function onibus() {
    if (root.FarmaOnibus) return Promise.resolve(root.FarmaOnibus);
    return cargaOnibus || (cargaOnibus = new Promise(function (ok, erro) {
      var s = root.document.createElement('script'); s.src = 'farmacia-onibus.js';
      s.onload = function () { ok(root.FarmaOnibus); }; s.onerror = function () { cargaOnibus = null; s.remove(); erro(new Error('sem rede')); };
      root.document.body.appendChild(s);
    }));
  }
  function depois(f) {
    return { id: 'topic', html: '', chips: [], assincrono: function () {
      return onibus().then(f).then(null, function () { return resposta('Preciso de internet para carregar essa parte. Tente de novo quando conectar.', ''); });
    } };
  }
  var pendente = null, gps = null;   // destino aguardando a saída; localização tocada no botão
  var ENDERECO = /\b(rua|r|avenida|av|estrada|travessa|alameda|largo|praca|praia|rodovia|shopping|hospital|ufrj|uerj|campus|universidade|faculdade|escola|colegio|aeroporto|rodoviaria|parque|igreja|estadio|museu|mercado|clinica|condominio|bairro|numero)\b|\d/;
  var NAO_E_LUGAR = /^(?:o |a |meu |minha )?(casa|cama|banheiro|aula|trabalho|proximo periodo|periodo|frente|final|fim|inicio|ai|la|aqui|embora|dormir|estudar|la fora)\b/;
  function destinoDe(n) {
    var m = /^(?:me leva|me leve|leva eu|como (?:eu )?(?:chego|chegar|vou|ir)|rota|trajeto|caminho)(?: (?:ate|para|pro|pra|ao?|no|na|em))+ (.+)$/.exec(n);
    var r = m ? { para: m[1] } : M.pedidoDeRota(n);
    if (r && r.para) {
      r.para = r.para.replace(/^(?:o|a|os|as) /, ''); if (r.de) r.de = r.de.replace(/^(?:o|a|os|as) /, '');
      if (NAO_E_LUGAR.test(r.para)) return null;
    }
    return r;
  }
  function estacaoCerta(t) { var a = M.lugar(t); return a && !a.corrigido ? a : null; }
  function perguntarSaida(para) {
    pendente = para;
    return resposta('Certo, destino: <b>' + esc(para) + '</b>. De onde você sai? Escreva o endereço (ex.: “estou na Rua do Catete 200”) ou uma estação.',
      '<button type="button" class="mv-abrir" data-chat-gps="' + esc(para) + '">Usar minha localização</button>');
  }
  function conversaRota(n) {
    var espera = pendente; pendente = null;
    if (gps && /^rota da minha localizacao ate /.test(n)) { var ll = gps.ll, alvo = gps.para; gps = null; return depois(function (O) { return O.rota('', alvo, ll); }); }
    if (n.split(' ').length > 24 || /\b(passageiro|gratuidade|pagante)\w*/.test(n)) return null;
    var r = destinoDe(n);
    if (r) {
      var cp = estacaoCerta(r.para), cd = r.de ? estacaoCerta(r.de) : null;
      if (r.de && cp && cd) return null;                      // estação a estação: cartão de sempre
      if (r.de) return depois(function (O) { return O.rota(r.de, r.para); });
      if (!cp && (ENDERECO.test(r.para) || r.para.split(' ').length <= 7)) return perguntarSaida(r.para);
      if (cp) pendente = r.para;                              // o cartão de sempre pergunta a estação
      return null;
    }
    if (espera) {
      var dito = /^(?:eu )?(?:estou|to|saindo|partindo)(?: (?:no|na|em|do|da|de))? (.+)$/.exec(n);
      var de = dito ? dito[1] : ENDERECO.test(n) ? n : null;
      if (de && !(estacaoCerta(de) && estacaoCerta(espera))) return depois(function (O) { return O.rota(de, espera); });
    }
    return null;
  }
  function conversaLinha(n, r) {
    if (n.split(' ').length > 18 || /\b(passageiro|gratuidade|pagante|empresa|consorcio|quantos onibus)\w*/.test(n)) return null;
    var fichaDe = /^(?:(?:a )?ficha(?: tecnica)? (?:da|do|de) (?:(?:linha|onibus) )?)?((?:sv|sp|sn|sr|lecd)?\d{3,4})$/.exec(n);
    var m = fichaDe || /\bficha(?: tecnica)? (?:da |do |de )?((?:sv|sp|sn|sr|lecd)?\d{2,4})\b/.exec(n) || /\b(?:linha|onibus|busao|brt)\s+((?:sv|sp|sn|sr|lecd)?\d{1,4}[a-z]?)\b/.exec(n) || (/\b(quanto em quanto|frequencia|intervalo|passa\w*|que horas?|tarifa|passagem)\b/.test(n) && /\b(?:a|o|da|do) ((?:sv|sp|sn|sr|lecd)?\d{3,4})\b(?!\s*(?:h\b|horas?))/.exec(n)) ||
      (/\b(quanto|frequencia|intervalo|passa\w*|que horas?)\b/.test(n) && /\b(?:a|o|da|do) (\d{2})\b(?!\s*(?:h\b|horas?|min))/.exec(n));
    if (!m) return null;
    var pede = /\b(de quanto em quanto|frequencia|intervalo|quanto tempo|demora)\b/.test(n) ? 'intervalo'
      : /\b(quanto (?:e|custa|ta|sai)|preco|tarifa|passagem|valor|jae|riocard)\b/.test(n) ? 'tarifa'
      : /\b(para de|parar de|termina|ultim[oa]|acaba)\b/.test(n) ? 'fim' : /\b(comeca|primeir[oa])\b/.test(n) ? 'inicio'
      : /\b(na pista|passando|rodando|circulando)\b/.test(n) ? 'agora' : null;
    var explicito = !!fichaDe || /\b(linha|onibus|busao|ficha)\b/.test(n);
    // O que as fichas já respondem (BRT, metrô, VLT) continua com elas; só entram frequência, tarifa e ônibus comum.
    if (r && !r.semLinha && pede !== 'intervalo' && pede !== 'tarifa') return null;
    if (!r && !pede && !explicito) return null;
    if (r && !r.semLinha && !/\b(brt|onibus|linha|\d{2,})\b/.test(n)) return null;
    var num = m[1].toUpperCase(), dia = /\bdomingo\b/.test(n) ? 'domingo' : /\bsabado\b/.test(n) ? 'sabado' : '';
    if (/^[1-4]$/.test(num)) return null;                     // metrô e VLT
    return depois(function (O) { return O.carregar().then(function () { return O.textoLinha(num, pede, dia); }); });
  }
  function conversaTarifa(n) {
    if (n.split(' ').length > 16 || /\b(passageiro|gratuidade|pagante|arrecad|quantos)\w*/.test(n)) return null;
    var preco = /\b(quanto (?:e|custa|ta|sai|esta|fica)|preco|tarifa|valor)\b/.test(n), modo = /\b(metro|trem|brt|vlt|onibus|busao)\b/.exec(n);
    var bui = /\b(tarifa social|bilhete unico|bui)\b/.test(n), cartao = /\b(jae|riocard|aceita\w*)\b/.test(n) && (modo || /\b(jae|riocard)\b/.test(n));
    if (bui) return resposta('<b>Bilhete Único Intermunicipal (BUI)</b>: para quem mora no estado do Rio, tem CPF regular, idade de 5 a 64 anos e renda mensal individual de até R$ 3.205,20 (contam todos os rendimentos, inclusive vale-transporte e alimentação). Com o RioCard Mais no seu CPF, declare a renda e habilite. ' +
      'Dá <b>Tarifa Social de R$ 5,00</b> no metrô e no trem e <b>metrô + trem por R$ 9,40</b>. ',
      '<p><a href="https://site.riobilheteunico.com.br/bilhete-unico-intermunicipal" target="_blank" rel="noopener">Portal do Bilhete Único Intermunicipal</a></p>');
    if (!(preco && (modo || /\bpassagem\b/.test(n))) && !cartao) return null;
    var tabela = { brt: 'BRT: <b>R$ 5,00</b>. Jaé; RioCard só com BUI. Desde 17/11/2026 também débito por aproximação, sem integração.',
      vlt: 'VLT: <b>R$ 5,00</b>. Jaé; RioCard só com BUI. Desde 17/11/2026 também débito por aproximação, sem integração.',
      metro: 'Metrô: <b>R$ 7,90</b> (Tarifa Social R$ 5,00). Cartões de transporte: RioCard ou Jaé.',
      trem: 'Trem: <b>R$ 7,60</b> (Tarifa Social R$ 5,00). Cartão de transporte: só RioCard.',
      onibus: 'Ônibus municipal: <b>R$ 5,00</b> (executivos custam mais). Jaé; RioCard só com BUI.' };
    var k = modo ? (modo[1] === 'busao' ? 'onibus' : modo[1]) : null;
    var linhas = k ? [tabela[k]] : ['metro', 'trem', 'brt', 'vlt', 'onibus'].map(function (x) { return tabela[x]; });
    return resposta(linhas.join('<br>') + '<br>Metrô + trem: <b>R$ 9,40</b> com BUI no RioCard.', '');
  }

  // Fica na frente das fichas: trata o que é de mapa/localização e acrescenta "Ver no mapa" nas rotas que elas já montam.
  var anterior = T.responderCedo;
  T.responderCedo = function (raw) {
    var nr = norm(raw).replace(/[?!.,]+/g, ' ').replace(/\s+/g, ' ').trim();
    // A saída pela localização vem antes do pedido genérico "daqui", que só abriria a tela de Rotas.
    var meu = (/^rota da minha localizacao ate /.test(nr) && gps ? conversaRota(nr) : null) || responder(raw) || conversaRota(nr); if (meu) return meu;
    var temNumero = /\d/.test(nr);
    var r = temNumero ? null : conversaTarifa(nr); if (r) return r;
    r = anterior.call(T, raw);
    var linha = conversaLinha(nr, r); if (linha) return linha;
    if (r) {
      var m = /class="ft-ficha-card ft-quadro ft-estacao ft-rota"[^>]*aria-label="Rota de ([^"]*?) até ([^"]*)"/.exec(r.html);
      if (m) { var d = function (s) { return s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&'); }; return { id: r.id, html: r.html + botao('Ver no mapa e comparar tempos', d(m[1]), d(m[2])), chips: r.chips }; }
      return r;
    }
    return null;
  };

  var api = {
    carregarCoordenadas: carregarCoordenadas, definirCoordenadas: function (c) { coords = c; }, coordenada: function (modo, nome) { return coords[M.chaveNo(modo, nome)] || null; },
    estacoes: estacoes, casar: casar, lerOverpass: lerOverpass, lerGeoJson: lerGeoJson, resolver: resolver, deEstacao: deEstacao, dePonto: dePonto,
    maisProximas: maisProximas, geocodificar: geocodificar, onibus: onibus, localizado: function (ll, para) { gps = { ll: ll, para: para }; }, calcular: calcular, responder: responder, km: km
  };
  root.FarmaMovit = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
