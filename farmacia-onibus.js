/* FarmácIA — ônibus comuns, frequências, tarifas por trajeto e rota porta a porta.
 * Carregado só quando alguém pergunta de uma linha ou de um endereço. Os dados vêm de transporte-onibus.json,
 * gerado do GTFS da SMTR por .github/scripts/gerar-onibus.py. BRT, metrô, trem e VLT continuam vindo do
 * cadastro do app (farmacia-transporte-fichas.js); aqui nada dele é alterado.
 * Tempos são estimativas pela programação: não há posição ao vivo, trânsito nem traçado de rua.
 */
(function (root) {
  'use strict';
  var node = typeof require === 'function' && typeof window === 'undefined';
  var MV = root.FarmaMovit || (node ? require('./farmacia-movit.js') : null);
  var T = root.FarmaTransporteLinhas || (node ? require('./farmacia-transporte-fichas.js') : null);
  if (!MV || !T || !T.motor) return;
  var M = T.motor;

  var PASSO = 75, DESVIO = 1.3, RAIO_A_PE = 0.3, EMBARQUES = 4;
  var ESPERA = { brt: 6, metro: 4, trem: 10, vlt: 7 }, VEL = { brt: 24, metro: 32, trem: 38, vlt: 13 };
  var ROTULO = { brt: 'BRT', metro: 'Metrô', trem: 'Trem', vlt: 'VLT', onibus: 'Ônibus' };
  var COR_ONIBUS = '#5b4b8a', COR_EXECUTIVO = '#35546b';

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function p(h, c) { return '<p' + (c ? ' class="' + c + '"' : '') + '>' + h + '</p>'; }
  function reais(v) { return 'R$ ' + v.toFixed(2).replace('.', ','); }
  function hm(min) { var h = Math.floor(min / 60) % 24, m = Math.round(min % 60); return (h < 10 ? '0' : '') + h + 'h' + (m ? (m < 10 ? '0' : '') + m : ''); }

  // ---------- Dados ----------
  var dados = null, carga = null, porNumero = {}, redeCache = null;
  function usar(d) {
    dados = d; porNumero = {}; redeCache = null;
    d.linhas.forEach(function (l) { porNumero[l.n.toUpperCase()] = l; });
    return d;
  }
  function carregar() {
    if (dados) return Promise.resolve(dados);
    return carga || (carga = root.fetch('transporte-onibus.json').then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(usar, function (e) { carga = null; throw e; }));
  }
  function achar(num) {
    var n = String(num || '').toUpperCase().replace(/\s+/g, '');
    return porNumero[n] || porNumero[n.replace(/^0+/, '')] || porNumero['00' + n] || porNumero['0' + n] || null;
  }

  // ---------- Dia e horário (Rio) ----------
  function momento() {
    var t = M.agoraRio(), data = '';
    try { data = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()).replace(/-/g, ''); } catch (_) {}
    var feriado = !!(dados && dados.feriados.indexOf(data) >= 0);
    return { min: t.min, dia: t.dia, servico: feriado || t.dia === 0 ? 2 : t.dia === 6 ? 1 : 0, feriado: feriado, nome: feriado ? 'feriado' : t.nome, hora: t.hora };
  }
  // Intervalo em vigor no sentido `d`, ou null se não há partida agora. Vale a madrugada do dia anterior.
  function intervaloAgora(d, t) {
    var ontem = (t.dia + 6) % 7, so = ontem === 0 ? 2 : ontem === 6 ? 1 : 0, achou = null;
    [[t.servico, t.min], [so, t.min + 1440]].some(function (par) {
      return d.f[par[0]].some(function (j) {
        if (j[2] > 0 && par[1] >= j[0] - 10 && par[1] < j[1]) { achou = j[2]; return true; }
        if (j[2] === 0 && j[0] >= par[1] && j[0] - par[1] <= 40) { achou = Math.max(1, (j[0] - par[1]) * 2); return true; }
        return false;
      });
    });
    return achou;
  }

  // ---------- Linha ----------
  function resumoDia(janelas) {
    if (!janelas.length) return null;
    var ini = Math.min.apply(null, janelas.map(function (j) { return j[0]; }));
    var fim = Math.max.apply(null, janelas.map(function (j) { return j[1]; }));
    var iv = janelas.filter(function (j) { return j[2] > 0; }).map(function (j) { return j[2]; });
    return { ini: ini, fim: fim, min: iv.length ? Math.min.apply(null, iv) : 0, max: iv.length ? Math.max.apply(null, iv) : 0, partidas: janelas.length };
  }
  function textoIntervalo(r) { return r.min ? 'a cada ' + (r.min === r.max ? r.min : r.min + ' a ' + r.max) + ' min' : r.partidas + (r.partidas === 1 ? ' partida' : ' partidas'); }
  function tarifaLinha(l) { return l.t != null ? l.t : 5; }
  function botaoVivo(l) {
    return '<button type="button" class="mv-abrir" data-aovivo data-aovivo-linha="' + esc(l.n) + '" data-aovivo-modo="' + (l.c === 'b' ? 'brt' : 'onibus') + '">Ver a linha ' + esc(l.n) + ' ao vivo</button>';
  }
  function validade() { var v = dados.validade && dados.validade[1]; return v ? v.slice(6) + '/' + v.slice(4, 6) + '/' + v.slice(0, 4) : ''; }
  // "Ponto Final: Jacaré :: Álvaro Seixas" vira "Jacaré · Álvaro Seixas" na tela.
  function nomePonto(n) { return String(n).replace(/^Ponto Final:\s*/i, '').replace(/\s*::\s*/g, ' · '); }
  // ---------- Ficha da linha (mesmo desenho das fichas de BRT, trem, metrô e VLT) ----------
  var TIPOS_DIA = ['Seg–sex', 'Sábado', 'Dom e feriados'];
  function ficha(l) {
    var exec = l.c === 'e', cor = exec ? COR_EXECUTIVO : COR_ONIBUS;
    var sentidos = l.d.map(function (d, k) {
      var outro = l.d.length > 1 ? l.d[1 - k].h : null, titulo = outro ? outro + ' x ' + d.h : 'Circular · ' + d.h;
      var itens = TIPOS_DIA.map(function (nome, s) {
        var r = resumoDia(d.f[s]);
        return '<li><b>' + nome + ':</b> ' + (r ? hm(r.ini) + '–' + hm(r.fim) + ' · ' + textoIntervalo(r) : 'não roda') + '</li>';
      }).join('');
      return '<section class="ft-ficha-direction" aria-label="' + esc(titulo) + '"><h3>' + esc(titulo) + '</h3><p class="ft-ficha-ref">Sai de ' + esc(nomePonto(dados.paradas[d.p[0]][0])) + '</p><ul>' + itens + '</ul></section>';
    }).join('');
    var sanfonas = l.d.map(function (d, k) {
      return '<details class="ft-ficha-stops" data-mv-linha="' + esc(l.n) + '" data-mv-sentido="' + k + '"><summary><span>Pontos para ' + esc(d.h) + '</span><b>' + d.p.length + '</b></summary></details>';
    }).join('');
    return '<article class="ft-ficha-card ft-trilho ft-onibus" data-ft-cor="' + cor.slice(1).toUpperCase() + '" style="--ficha-accent:' + cor + ';--ficha-number-ink:#fff;--ficha-orange:' + cor + '" aria-label="' + esc('Ônibus, linha ' + l.n) + '">' +
      '<header class="ft-ficha-top"><div class="ft-ficha-heading"><span>FUNCIONAMENTO</span></div></header>' +
      '<div class="ft-ficha-corridor">' + esc(l.l) + '</div>' +
      '<div class="ft-ficha-layout"><div class="ft-ficha-number"><span>' + (exec ? 'Executivo' : 'Linha') + '</span><strong' + (l.n.length > 4 ? ' class="is-longo"' : '') + '>' + esc(l.n) + '</strong><span>' + esc(l.o || '') + '</span></div>' +
      '<div class="ft-ficha-directions">' + sentidos + '</div></div>' +
      '<p class="ft-ficha-sub">Tarifa ' + reais(tarifaLinha(l)) + '. ' + esc(pagamento('onibus')) + '</p>' + sanfonas +
      '<p class="ft-ficha-sub">Programação da SMTR válida até ' + validade() + '. Toque em um ponto para ver no mapa.</p></article>';
  }
  // Outros transportes a até 250 m do ponto.
  function vizinhanca(rede, ll) {
    var vistos = {};
    perto(rede, ll, 0.25).forEach(function (x) { var m = rede.nos[x.i].modo; if (m) vistos[ROTULO[m]] = true; });
    return Object.keys(vistos);
  }
  // As listas de pontos são montadas quando a ficha entra na tela: a conversa guardada fica leve.
  function preencher(det) {
    var l = achar(det.getAttribute('data-mv-linha')), d = l && l.d[Number(det.getAttribute('data-mv-sentido'))];
    if (!d || det.querySelector('ol')) return;
    var rede = montarRede();
    var itens = d.p.map(function (i, k) {
      var x = dados.paradas[i], ints = vizinhanca(rede, [x[1], x[2]]);
      return '<li' + (k === 0 || k === d.p.length - 1 ? ' class="is-end"' : '') + '>' + botaoPonto(x[0], [x[1], x[2]], 'ft-parada') +
        (ints.length ? '<span class="ft-int"><span class="ft-sr">Integração: </span>' + ints.map(function (n) { return '<span class="ft-int-texto">' + n + '</span>'; }).join('') + '</span>' : '') + '</li>';
    }).join('');
    det.insertAdjacentHTML('beforeend', '<p class="ft-ficha-stops-dir">' + esc(nomePonto(dados.paradas[d.p[0]][0])) + ' → ' + esc(nomePonto(dados.paradas[d.p[d.p.length - 1]][0])) + '</p><ol>' + itens + '</ol>');
  }
  function botaoPonto(nome, ll, classe) {
    return '<button type="button" class="' + classe + '" data-mv-ponto="' + ll[0].toFixed(5) + ',' + ll[1].toFixed(5) + '" aria-expanded="false">' + esc(nomePonto(nome)) + '</button>';
  }

  // pede: 'fim' | 'inicio' | 'agora' | 'intervalo' | 'tarifa' | null (ficha)
  function textoLinha(num, pede, dia) {
    var l = achar(num);
    if (!l) return { id: 'topic', html: p('Não encontrei a linha <b>' + esc(num) + '</b> na programação de ônibus e BRT do município.'), chips: [] };
    var t = momento(), servico = dia === 'domingo' ? 2 : dia === 'sabado' ? 1 : t.servico;
    var nomeDia = ['dia útil', 'sábado', 'domingo ou feriado'][servico];
    if (!pede && l.c !== 'b') return { id: 'topic', html: ficha(l) + botaoVivo(l), chips: [] };
    var cab = p('<b>Linha ' + esc(l.n) + '</b> · ' + (l.c === 'b' ? 'BRT' : l.c === 'e' ? 'Executivo' : 'Ônibus') + ' · ' + reais(tarifaLinha(l))) + p(esc(l.l), 'mv-sentido');
    if (pede === 'tarifa') return { id: 'topic', html: cab + p(pagamento(l.c === 'b' ? 'brt' : 'onibus')), chips: [] };
    var corpo = l.d.map(function (d) {
      var r = resumoDia(d.f[servico]), de = nomePonto(dados.paradas[d.p[0]][0]), txt;
      if (pede === 'agora') { var iv = intervaloAgora(d, t); txt = iv ? '<b>na pista</b>' + (d.f[t.servico].some(function (j) { return j[2]; }) ? ', a cada ' + iv + ' min' : '') : '<b>fora do horário</b>'; }
      else if (!r) txt = 'não roda em ' + nomeDia;
      else if (pede === 'fim') txt = 'última saída ' + (r.min ? 'até <b>' + hm(r.fim) + '</b>' : 'às <b>' + hm(r.fim) + '</b>');
      else if (pede === 'inicio') txt = 'primeira saída às <b>' + hm(r.ini) + '</b>';
      else if (pede === 'intervalo') txt = '<b>' + textoIntervalo(r) + '</b>';
      else txt = hm(r.ini) + '–' + hm(r.fim) + ', <b>' + textoIntervalo(r) + '</b>';
      return p('Para ' + esc(d.h) + ' <span class="mv-sentido">(sai de ' + esc(de) + ')</span>: ' + txt + '.');
    }).join('');
    var quando = pede === 'agora' ? 'Agora (' + t.hora + ', ' + t.nome + '), pela programação:' : 'Em ' + nomeDia + ':';
    var paradas = !pede ? l.d.map(function (d) {
      return '<details><summary>' + d.p.length + ' paradas para ' + esc(d.h) + '</summary>' + p(d.p.map(function (i) { return esc(nomePonto(dados.paradas[i][0])); }).join('; '), 'mv-sentido') + '</details>';
    }).join('') : '';
    return { id: 'topic', html: cab + p(quando) + corpo + paradas + p('Programação da SMTR válida até ' + validade() + '.', 'mv-nota') + botaoVivo(l), chips: [] };
  }

  // ---------- Pagamento e tarifa ----------
  function pagamento(tipo) {
    if (tipo === 'trem') return 'Trem: cartão RioCard (não aceita Jaé).';
    if (tipo === 'metro') return 'Metrô: RioCard ou Jaé.';
    return (tipo === 'onibus' ? 'Ônibus' : tipo === 'vlt' ? 'VLT' : 'BRT') + ': Jaé; RioCard só com Bilhete Único Intermunicipal ativo.';
  }
  // legs: [{tipo, tarifa}] -> {cheio, comBeneficio, notas}
  function tarifaDe(legs) {
    var metro = 0, trem = 0, municipais = [], exec = 0, temBrt = false;
    legs.forEach(function (l, i) {
      var ant = legs[i - 1];
      if (l.tipo === 'metro') { if (!ant || ant.tipo !== 'metro') metro++; }
      else if (l.tipo === 'trem') { if (!ant || ant.tipo !== 'trem') trem++; }
      else if (l.executivo) exec += l.tarifa;
      // Trocar de BRT dentro da estação não paga de novo.
      else if (!(l.tipo === 'brt' && ant && ant.tipo === 'brt')) { municipais.push(l); if (l.tipo === 'brt') temBrt = true; }
    });
    var soma = municipais.reduce(function (a, l) { return a + l.tarifa; }, 0);
    var cheio = metro * 7.9 + trem * 7.6 + soma + exec, desconto = cheio, notas = [];
    if (municipais.length > 1) {
      var porBilhete = temBrt ? 3 : 2;
      desconto -= soma - Math.ceil(municipais.length / porBilhete) * 5;
      notas.push('Ônibus, BRT e VLT: integração do Bilhete Único Carioca (Jaé preto ou QR Code), em até 3 h.');
    }
    if (metro && trem) { desconto -= 15.5 - 9.4; notas.push('Metrô + trem por R$ 9,40 só no RioCard com Bilhete Único Intermunicipal.'); }
    if (metro || trem) notas.push('Tarifa Social (R$ 5,00 no metrô e no trem) só para quem tem o benefício ativo no RioCard Mais.');
    return { cheio: Math.round(cheio * 100) / 100, comBeneficio: Math.round(desconto * 100) / 100, notas: notas };
  }

  // ---------- Rede porta a porta ----------
  function km(a, b) { return MV.km(a, b); }
  function aPe(d) { return Math.max(1, Math.round(d * 1000 * DESVIO / PASSO)); }
  function celula(ll) { return Math.floor(ll[0] / 0.004) + ':' + Math.floor(ll[1] / 0.004); }
  function perto(rede, ll, raio) {
    var n = Math.ceil(raio / 0.4), cy = Math.floor(ll[0] / 0.004), cx = Math.floor(ll[1] / 0.004), out = [];
    for (var y = -n; y <= n; y++) for (var x = -n; x <= n; x++) (rede.grade[(cy + y) + ':' + (cx + x)] || []).forEach(function (i) {
      var d = km(ll, rede.nos[i].ll); if (d <= raio) out.push({ i: i, d: d });
    });
    return out;
  }
  // Os nomes da programação trazem plataforma, sentido e algarismo romano ("Penha I", "Alvorada :: Plataforma B3").
  function chaveNome(s) {
    return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/::.*$| - plataforma.*$|\(.*?\)/g, ' ')
      .replace(/\bii\b/g, '2').replace(/\bi\b/g, '1').replace(/\b(terminal|estacao|brt)\b/g, ' ').replace(/[^a-z0-9]/g, '');
  }
  function montarRede() {
    var coordsOk = MV.estacoes().filter(function (e) { return MV.coordenada(e.modo, e.nome); }).length;
    if (redeCache && redeCache.coordsOk === coordsOk) return redeCache;
    var nos = dados.paradas.map(function (x) { return { nome: x[0], ll: [x[1], x[2]] }; }), linhas = [], estacao = {};
    // Ponto do BRT sem coordenada baixada: usa a da própria programação, pelo nome.
    var brtGtfs = {};
    var doBrt = {};
    dados.linhas.forEach(function (l) { if (l.c === 'b') l.d.forEach(function (d) { d.p.forEach(function (i) { doBrt[i] = true; var k = chaveNome(dados.paradas[i][0]); if (!brtGtfs[k]) brtGtfs[k] = [dados.paradas[i][1], dados.paradas[i][2]]; }); }); });
    function noDe(modo, nome) {
      var k = M.chaveNo(modo, nome);
      if (estacao[k] != null) return estacao[k];
      var ll = MV.coordenada(modo, nome) || (modo === 'brt' ? brtGtfs[chaveNome(nome)] : null);
      if (!ll) return -1;
      nos.push({ nome: nome, ll: ll, modo: modo, k: k });
      return (estacao[k] = nos.length - 1);
    }
    M.rede(false).forEach(function (L) {
      [L.p, L.p.slice().reverse()].forEach(function (seq) {
        var ids = [], m = [], total = 0, ant = null;
        seq.forEach(function (nome) {
          var i = noDe(L.modo, nome); if (i < 0) return;
          if (ant != null) total += Math.max(1, km(nos[ant].ll, nos[i].ll) * 1.15 / VEL[L.modo] * 60 + .5);
          ids.push(i); m.push(total); ant = i;
        });
        if (ids.length > 1) linhas.push({ tipo: L.modo, id: L.id, L: L, p: ids, m: m, h: seq[seq.length - 1], tarifa: L.modo === 'metro' ? 7.9 : L.modo === 'trem' ? 7.6 : 5 });
      });
    });
    dados.linhas.forEach(function (l) {
      if (l.c === 'b') return;   // o BRT do trajeto é o do cadastro do app
      l.d.forEach(function (d) { linhas.push({ tipo: 'onibus', id: l.n, d: d, p: d.p, m: d.m, h: d.h, tarifa: tarifaLinha(l), executivo: l.c === 'e' }); });
    });
    var grade = {}, porNo = [];
    nos.forEach(function (n, i) { (grade[celula(n.ll)] || (grade[celula(n.ll)] = [])).push(i); porNo.push([]); });
    linhas.forEach(function (L, li) { L.p.forEach(function (i, j) { porNo[i].push([li, j]); }); });
    return (redeCache = { nos: nos, linhas: linhas, grade: grade, porNo: porNo, estacao: estacao, coordsOk: coordsOk, pe: [], brt: doBrt });
  }
  function vizinhos(rede, i) {
    if (rede.pe[i]) return rede.pe[i];
    var n = rede.nos[i], out = {};
    perto(rede, n.ll, RAIO_A_PE).forEach(function (x) { if (x.i !== i) out[x.i] = aPe(x.d); });
    if (n.modo) M.vizinhosHub(n.modo, n.nome).forEach(function (k) { var j = rede.estacao[k]; if (j != null && j !== i) out[j] = Math.min(out[j] || 99, 3); });
    return (rede.pe[i] = Object.keys(out).map(function (j) { return [Number(j), out[j]]; }));
  }
  function ativa(L, t) {
    if (L.d) { var iv = intervaloAgora(L.d, t); return iv == null ? null : Math.min(30, Math.max(2, iv / 2)); }
    return M.rede(true).some(function (o) { return o.modo === L.tipo && o.id === L.id; }) ? ESPERA[L.tipo] : null;
  }
  // Busca por rodadas: a rodada k guarda a chegada mais cedo com k embarques.
  function buscar(rede, origem, destino, t, todas, comExecutivo) {
    function pontas(ll) {
      var a = perto(rede, ll, 0.9);
      if (a.length < 3) a = perto(rede, ll, 2).sort(function (x, y) { return x.d - y.d; }).slice(0, 8);
      return a;
    }
    var saida = pontas(origem), chegada = pontas(destino);
    if (!saida.length || !chegada.length) return [];
    var melhor = {}, anterior = {}, marcadas = [], esperas = {};
    saida.forEach(function (x) { var v = aPe(x.d); anterior[x.i] = { t: v, pai: null, andar: v }; melhor[x.i] = v; marcadas.push(x.i); });
    var rodadas = [anterior], opcoes = [], topo = Infinity;
    for (var k = 1; k <= EMBARQUES && marcadas.length; k++) {
      var fila = {}, atual = {}, novas = {};
      marcadas.forEach(function (i) { rede.porNo[i].forEach(function (x) { if (fila[x[0]] == null || x[1] < fila[x[0]]) fila[x[0]] = x[1]; }); });
      Object.keys(fila).forEach(function (li) {
        var L = rede.linhas[li], esp = esperas[li];
        if (esp === undefined) esp = esperas[li] = L.executivo && !comExecutivo ? null : todas ? (L.d ? 15 : ESPERA[L.tipo]) : ativa(L, t);
        if (esp == null) return;
        var sobe = -1, base = 0;
        for (var j = fila[li]; j < L.p.length; j++) {
          var i = L.p[j];
          if (sobe >= 0) {
            var chega = base + L.m[j];
            if (chega < (melhor[i] == null ? Infinity : melhor[i]) && chega < topo) { melhor[i] = chega; atual[i] = { t: chega, pai: L.p[sobe], li: +li, de: sobe, ate: j, k: k }; novas[i] = true; }
          }
          var a = anterior[i];
          if (a) { var cand = a.t + esp + (k > 1 ? 2 : 0) - L.m[j]; if (sobe < 0 || cand < base) { sobe = j; base = cand; } }
        }
      });
      Object.keys(novas).map(Number).forEach(function (i) {
        var a = atual[i];
        if (a.pai === null || a.li === undefined) return;
        vizinhos(rede, i).forEach(function (v) {
          var chega = a.t + v[1];
          if (chega < (melhor[v[0]] == null ? Infinity : melhor[v[0]]) && chega < topo) { melhor[v[0]] = chega; atual[v[0]] = { t: chega, pai: i, andar: v[1], k: k }; novas[v[0]] = true; }
        });
      });
      rodadas.push(atual);
      var fim = null;
      chegada.forEach(function (x) { var a = atual[x.i]; if (a) { var tt = a.t + aPe(x.d); if (!fim || tt < fim.t) fim = { t: tt, i: x.i, andar: aPe(x.d) }; } });
      if (fim && fim.t < topo - 1) { topo = fim.t; opcoes.push(montar(rede, rodadas, k, fim)); }
      anterior = atual; marcadas = Object.keys(novas).map(Number);
    }
    return opcoes;
  }
  function montar(rede, rodadas, k, fim) {
    var legs = [], i = fim.i, r = k, andarIni = 0;
    while (true) {
      var a = rodadas[r][i];
      if (r === 0) { andarIni = a.andar; break; }
      if (a.li === undefined) { i = a.pai; continue; }   // trecho a pé entre paradas
      var L = rede.linhas[a.li], ids = L.p.slice(a.de, a.ate + 1);
      legs.unshift({
        tipo: L.tipo, id: L.id, sentido: L.h, tarifa: L.tarifa, executivo: !!L.executivo,
        nome: L.tipo === 'onibus' ? 'Ônibus ' + L.id : M.nomeOpcoes({ modo: L.tipo, linha: L.L, seg: ids.map(function (x) { return rede.nos[x].nome; }), opcoes: [{ id: L.L.id, l: L.L.l }] }),
        cor: L.tipo === 'onibus' ? (L.executivo ? COR_EXECUTIVO : COR_ONIBUS) : M.corDaPerna({ modo: L.tipo, linha: L.L, seg: ids.map(function (x) { return rede.nos[x].nome; }) }),
        paradas: ids.map(function (x) { return rede.nos[x].nome; }), pontos: ids.map(function (x) { return rede.nos[x].ll; })
      });
      i = a.pai; r--;
    }
    var f = tarifaDe(legs);
    return { legs: legs, minutos: Math.round(fim.t), trocas: legs.length - 1, andarIni: andarIni, andarFim: fim.andar, tarifa: f };
  }
  // de, para: {nome, ponto, achado} -> {opcoes, avisos} | {aPe} | {erro}
  function calcular(de, para) {
    if (km(de.ponto, para.ponto) < .9) return { de: de, para: para, aPe: aPe(km(de.ponto, para.ponto)), opcoes: [], avisos: [] };
    var rede = montarRede(), t = momento(), avisos = [], todas = false, o = buscar(rede, de.ponto, para.ponto, t, todas);
    if (!o.length) { todas = true; o = buscar(rede, de.ponto, para.ponto, t, todas); if (o.length) avisos.push('Agora não há caminho completo dentro da programação. Confira o horário antes de sair.'); }
    // Executivo (tarifa bem mais cara) só quando não há outro jeito ou quando economiza meia hora.
    var exec = buscar(rede, de.ponto, para.ponto, t, todas, true).pop(), barato = o[o.length - 1];
    if (exec && !exec.legs.some(function (l) { return l.executivo; })) exec = null;
    if (!o.length && exec) o = [exec];
    if (!o.length) return { erro: 'Não encontrei um caminho de ' + de.nome + ' até ' + para.nome + ' com as linhas cadastradas.' };
    var menor = o[o.length - 1].minutos;
    var rec = o.filter(function (x) { return x.minutos <= menor + 15; })[0], rapida = o[o.length - 1];
    rec.rotulo = rec.trocas ? 'Menos trocas' : 'Direto';
    var opcoes = [rec];
    if (rapida !== rec && rec.minutos - rapida.minutos >= 8) { rapida.rotulo = 'Mais rápido'; opcoes.push(rapida); }
    if (exec && exec !== rec && menor - exec.minutos >= 30) { exec.rotulo = 'Executivo'; opcoes.push(exec); }
    avisos.push('Calculado às ' + t.hora + ' (' + t.nome + ').');
    if (!MV.estacoes().some(function (e) { return e.modo === 'metro' && MV.coordenada(e.modo, e.nome); })) avisos.push('Metrô, trem e VLT ficaram de fora: ainda não baixei a posição das estações.');
    return { de: de, para: para, opcoes: opcoes, avisos: avisos };
  }

  // ---------- Endereços ----------
  // Texto -> {nome, ponto, achado}: estação do cadastro ou endereço no OpenStreetMap (só quando o usuário envia).
  function resolver(texto) {
    var a = M.lugar(texto);
    if (a && !a.corrigido) {
      var e = MV.deEstacao(a.e);
      if (!e.ponto) {   // sem a posição oficial baixada, vale a do ponto de BRT da programação
        var rede = montarRede(), alvo = e.acessos.map(function (x) { return rede.estacao[M.chaveNo(x.modo, x.nome)]; }).filter(function (i) { return i != null; })[0];
        if (alvo != null) e.ponto = rede.nos[alvo].ll;
        else {   // estação de trem com o mesmo nome de um ponto do BRT ao lado ("Penha" / "Penha I")
          var k = chaveNome(a.e.nome);
          var par = dados.paradas.filter(function (x, i) { return rede.brt[i] && (chaveNome(x[0]) === k || chaveNome(x[0]) === k + '1'); })[0];
          if (par) e.ponto = [par[1], par[2]];
        }
      }
      if (e.ponto) return Promise.resolve({ nome: e.nome, ponto: e.ponto, achado: null });
    }
    return MV.geocodificar(texto).then(function (g) {
      if (!g) return { erro: 'Não encontrei “' + texto + '”. Tente o endereço com o número e o bairro.' };
      return { nome: g.nome, ponto: g.ponto, achado: g.completo || g.nome, texto: texto };
    }, function () { return { erro: 'Não consegui procurar o endereço agora. Confira a internet e tente de novo.' }; });
  }

  // ---------- Cartão ----------
  function linhaDoTempo(op) {
    var h = op.andarIni ? '<li class="mv-caminhada">' + op.andarIni + ' min a pé até <strong>' + esc(op.legs[0].paradas[0]) + '</strong></li>' : '';
    op.legs.forEach(function (l, i) {
      var sobe = l.paradas[0], desce = l.paradas[l.paradas.length - 1], meio = l.paradas.length - 2;
      if (i) { var antes = op.legs[i - 1].paradas; if (antes[antes.length - 1] !== sobe) h += '<li class="mv-caminhada">A pé até <strong>' + esc(sobe) + '</strong></li>'; }
      h += '<li class="mv-perna" style="--mv-cor:' + l.cor + '"><p class="mv-pegue">' + esc(l.nome) + '</p><p class="mv-sentido">Sentido ' + esc(String(l.sentido).replace(/^Terminal /, '')) + '</p><p class="mv-parada">' + botaoPonto(sobe, l.pontos[0], 'mv-pt') + '</p>' +
        '<p class="mv-sentido">' + (meio > 0 ? meio + (meio === 1 ? ' parada' : ' paradas') + ' no caminho' : 'Próxima parada') + '</p><p class="mv-parada">' + botaoPonto(desce, l.pontos[l.pontos.length - 1], 'mv-pt') + '</p></li>';
    });
    if (op.andarFim) h += '<li class="mv-caminhada">' + op.andarFim + ' min a pé até o destino</li>';
    return '<ol class="mv-tempo">' + h + '</ol>';
  }
  function blocoTarifa(op) {
    var f = op.tarifa, tipos = op.legs.map(function (l) { return l.tipo; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
    return '<div class="mv-tarifa">' + p('<strong>' + reais(f.cheio) + '</strong>' + (f.comBeneficio < f.cheio ? ' · ' + reais(f.comBeneficio) + ' com benefício' : '')) +
      f.notas.concat(tipos.map(pagamento)).map(function (n) { return p(esc(n), 'mv-sentido'); }).join('') + '</div>';
  }
  function achados(r) {
    return [['Saída', r.de], ['Destino', r.para]].filter(function (x) { return x[1].achado; }).map(function (x) {
      return p(x[0] + (x[0] === 'Saída' ? ' encontrada' : ' encontrado') + ' no mapa: <b>' + esc(x[1].achado) + '</b>', 'mv-achado');
    }).join('');
  }
  // de/para como o usuário escreveu; `gps` = [lat, lon] quando a saída é a localização dele.
  function rota(deTexto, paraTexto, gps) {
    return carregar().then(function () {
      return MV.carregarCoordenadas().then(null, function () {});
    }).then(function () {
      return Promise.all([gps ? { nome: 'Minha localização', ponto: gps, achado: null } : resolver(deTexto), resolver(paraTexto)]);
    }).then(function (x) {
      var erro = x[0].erro || x[1].erro;
      if (erro) return { id: 'topic', html: p(esc(erro)), chips: [] };
      var r = calcular(x[0], x[1]);
      if (r.erro) return { id: 'topic', html: achados({ de: x[0], para: x[1] }) + p(esc(r.erro)), chips: [] };
      var botao = '<button type="button" class="mv-abrir" data-movit data-movit-de="' + esc(gps ? '' : deTexto) + '" data-movit-para="' + esc(paraTexto) + '"' + (gps ? ' data-movit-gps' : '') + '>Ver no mapa</button>';
      var titulo = p('<b>' + esc(r.de.nome) + ' → ' + esc(r.para.nome) + '</b>') + achados(r);
      if (r.aPe) return { id: 'topic', html: titulo + p('São cerca de <b>' + r.aPe + ' min a pé</b>. Não compensa pegar transporte.') + botao, chips: [] };
      var op = r.opcoes[0];
      return { id: 'topic', html: titulo + p('<b>' + op.minutos + ' min</b> · ' + (op.trocas ? op.trocas + (op.trocas === 1 ? ' troca' : ' trocas') : 'direto')) + linhaDoTempo(op) + blocoTarifa(op) +
        p(esc(r.avisos.join(' ')) + ' Estimativa pela programação, sem trânsito.', 'mv-nota') + botao, chips: [] };
    }, function () { return { id: 'topic', html: p('Não consegui carregar as linhas de ônibus. Abra o app com internet uma vez e tente de novo.'), chips: [] }; });
  }

  var api = { preencher: preencher, ficha: function (n) { var l = achar(n); return l ? ficha(l) : null; }, usar: usar, carregar: carregar, achar: achar, textoLinha: textoLinha, tarifaDe: tarifaDe, calcular: calcular, resolver: resolver, rota: rota, linhaDoTempo: linhaDoTempo, blocoTarifa: blocoTarifa, achados: achados, pagamento: pagamento };
  root.FarmaOnibus = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : global);
