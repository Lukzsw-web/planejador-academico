/* comunicados-reacoes.js — curtir (coração) e não curtir (coração partido) em cada comunicado.
 * Usa as funções do banco registrar_reacao_comunicado / obter_reacoes_comunicado (acesso anônimo).
 * Cada aparelho tem um identificador anônimo (uuid) guardado só aqui; o banco guarda uma reação por comunicado e identificador.
 * Tocar de novo na reação já marcada a remove (o banco faz o mesmo); tocar na outra troca a reação. */
(function () {
  'use strict';
  var C = function () { return window.Comunicados || null; };
  var ANON_KEY = 'planejador_anon_v1', MINE_KEY = 'planejador_com_reacoes_v1', CNT_KEY = 'planejador_com_contagens_v1';
  var counts = {}, mine = {}, fetchedAt = {}, busy = {}, queue = [], running = 0, anonId = '';
  function jget(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v && typeof v === 'object' ? v : d; } catch (_) { return d; } }
  function jset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} }
  counts = jget(CNT_KEY, {}); mine = jget(MINE_KEY, {});
  function validUuid(v) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v || ''); }
  function cookieGet(name) {
    try {
      var parts = document.cookie ? document.cookie.split(';') : [];
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i].trim();
        if (p.indexOf(name + '=') === 0) return decodeURIComponent(p.slice(name.length + 1));
      }
    } catch (_) {}
    return '';
  }
  function persistAnon(v) {
    try { localStorage.setItem(ANON_KEY, v); } catch (_) {}
    try { document.cookie = ANON_KEY + '=' + encodeURIComponent(v) + '; Max-Age=315360000; Path=/; SameSite=Lax; Secure'; } catch (_) {}
  }
  function anon() {
    if (validUuid(anonId)) return anonId;
    var v = '';
    try { v = localStorage.getItem(ANON_KEY) || ''; } catch (_) {}
    if (!validUuid(v)) v = cookieGet(ANON_KEY);
    if (!validUuid(v)) {
      v = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (ch) { var r = Math.random() * 16 | 0; return (ch === 'x' ? r : (r & 3 | 8)).toString(16); });
    }
    anonId = v;
    persistAnon(v);
    return anonId;
  }
  var NS = 'http://www.w3.org/2000/svg';
  function s(tag, attrs, kids) { var n = document.createElementNS(NS, tag); for (var k in attrs) n.setAttribute(k, attrs[k]); (kids || []).forEach(function (c) { n.appendChild(c); }); return n; }
  var HEART = 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z';
  var CRACK = '12 2 10.9 7.6 13.1 11 10.9 14.4 12.3 17.6 12 23';   // a rachadura em zigue-zague, de cima a baixo
  var uid = 0;
  function heartSvg() { return s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', 'class': 'rx-ico' }, [s('path', { d: HEART })]); }
  function brokenSvg() {
    var n = ++uid, L = 'rx-l' + n, R = 'rx-r' + n;
    var defs = s('defs', {}, [
      s('clipPath', { id: L }, [s('polygon', { points: '0 0 ' + CRACK + ' 0 24' })]),
      s('clipPath', { id: R }, [s('polygon', { points: '24 0 ' + CRACK + ' 24 24' })])
    ]);
    function half(cls, id) { return s('g', { 'class': 'rx-half ' + cls }, [s('path', { d: HEART, 'clip-path': 'url(#' + id + ')' }), s('polyline', { points: CRACK, 'clip-path': 'url(#' + id + ')', 'class': 'rx-crack' })]); }
    return s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', 'class': 'rx-ico rx-ico-broken' }, [defs, half('rx-hl', L), half('rx-hr', R)]);
  }
  function compact(n) { n = +n || 0; return n >= 1000 ? (n >= 10000 ? Math.round(n / 1000) : (Math.round(n / 100) / 10).toString().replace('.', ',')) + ' mil' : String(n); }
  function tr(t) { return typeof window.tr === 'function' ? window.tr(t) : t; }
  function reduced() { return document.documentElement.classList.contains('no-anim') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }

  // Animações originais: o coração pulsa/solta partículas; o coração partido se separa.
  function burst(btn, kind) {
    if (reduced() || !btn) return;
    var ico = btn.querySelector('.rx-ico'), old = btn.querySelector('.rx-burst');
    if (!ico) return;
    if (old) old.remove();
    ico.classList.remove('rx-go');
    void ico.getBoundingClientRect();
    ico.classList.add('rx-go');
    if (kind === 'like') {
      var b = document.createElement('span');
      b.className = 'rx-burst';
      b.setAttribute('aria-hidden', 'true');
      for (var i = 0; i < 8; i++) {
        var d = document.createElement('i');
        d.style.setProperty('--a', (i * 45 + 22) + 'deg');
        b.appendChild(d);
      }
      btn.appendChild(b);
      setTimeout(function () { if (b.parentNode) b.remove(); }, 520);
    }
    setTimeout(function () { if (ico.isConnected) ico.classList.remove('rx-go'); }, 520);
  }

  function paintRow(row, id) {
    var c = counts[id] || { likes: 0, dislikes: 0 }, m = mine[id] || '';
    [['like', c.likes, 'Curtir'], ['dislike', c.dislikes, 'Não curtir']].forEach(function (x) {
      var b = row.querySelector('[data-rx="' + x[0] + '"]'); if (!b) return;
      b.setAttribute('aria-pressed', m === x[0] ? 'true' : 'false');
      var n = b.querySelector('.rx-n'); n.textContent = x[1] > 0 ? compact(x[1]) : '';
      b.setAttribute('aria-label', tr(x[2]) + (x[1] > 0 ? ' (' + x[1] + ')' : ''));
    });
  }
  function paint(id) {
    document.querySelectorAll('.cp-acoes[data-cid="' + id + '"]').forEach(function (row) { paintRow(row, id); });
  }
  function rpc(name, body) {
    var cfg = C() && C().cfg; if (!cfg) return Promise.reject(new Error('sem cfg'));
    var ctl = typeof AbortController === 'function' ? new AbortController() : null, t = ctl ? setTimeout(function () { ctl.abort(); }, 10000) : 0;
    return fetch(cfg.url + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: cfg.key, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined, cache: 'no-store' })
      .then(function (r) { if (t) clearTimeout(t); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) { var row = Array.isArray(d) ? d[0] : d; if (!row) throw new Error('vazio'); return { likes: +row.likes || 0, dislikes: +row.dislikes || 0, minha_reacao: typeof row.minha_reacao === 'string' ? row.minha_reacao : undefined }; });
  }
  function setCounts(id, v) { counts[id] = { likes: v.likes, dislikes: v.dislikes }; jset(CNT_KEY, counts); if (typeof v.minha_reacao === 'string') { if (v.minha_reacao === 'like' || v.minha_reacao === 'dislike') mine[id] = v.minha_reacao; else delete mine[id]; jset(MINE_KEY, mine); } paint(id); }
  // contagens: no máximo 3 pedidos ao mesmo tempo e um por comunicado a cada 60 s
  function pump() {
    while (running < 3 && queue.length) {
      var id = queue.shift(); running++;
      rpc('obter_reacoes_comunicado', { p_comunicado_id: id, p_identificador_anonimo: anon() }).then(function (v) { if (!busy[this.id]) setCounts(this.id, v); }.bind({ id: id }), function () { fetchedAt[id] = 0; }).then(function () { running--; pump(); });
    }
  }
  function want(id) { var now = Date.now(); if (now - (fetchedAt[id] || 0) < 60000 || queue.indexOf(id) >= 0) return; fetchedAt[id] = now; queue.push(id); pump(); }

  // As ações de um mesmo comunicado são serializadas: evita que dois toggles
  // simultâneos cheguem ao Postgres fora de ordem.
  var reactionQueue = {}, reactionRunning = {};
  function processReactionQueue(id) {
    var q = reactionQueue[id];
    if (reactionRunning[id] || !q || !q.length) return;
    reactionRunning[id] = true;
    var item = q[0];
    rpc('registrar_reacao_comunicado', { p_comunicado_id: id, p_identificador_anonimo: anon(), p_reacao: item.kind }).then(function (v) {
      q.shift();
      reactionRunning[id] = false;
      if (q.length) {
        processReactionQueue(id);
      } else {
        delete reactionQueue[id];
        delete reactionRunning[id];
        // O servidor confirma as contagens; a reação individual permanece no estado local.
        counts[id] = { likes: v.likes, dislikes: v.dislikes };
        jset(CNT_KEY, counts);
        paint(id);
      }
    }, function () {
      // Se uma operação falhar, consulta o estado real antes de aceitar novos toggles.
      delete reactionQueue[id];
      delete reactionRunning[id];
      fetchedAt[id] = 0;
      rpc('obter_reacoes_comunicado', { p_comunicado_id: id, p_identificador_anonimo: anon() }).then(function (v) {
        setCounts(id, v);
      }, function () {
        if (typeof showToast === 'function') showToast({ text: tr('Não foi possível enviar sua reação. Tente de novo.'), mode: 'error' });
      });
    });
  }
  function react(id, kind, btn) {
    var prev = mine[id] || '';
    var cur = prev === kind ? '' : kind;
    var c = counts[id] || { likes: 0, dislikes: 0 };
    counts[id] = {
      likes: Math.max(0, c.likes + (cur === 'like' ? 1 : 0) - (prev === 'like' ? 1 : 0)),
      dislikes: Math.max(0, c.dislikes + (cur === 'dislike' ? 1 : 0) - (prev === 'dislike' ? 1 : 0))
    };
    if (cur) mine[id] = cur; else delete mine[id];
    jset(MINE_KEY, mine);
    jset(CNT_KEY, counts);
    paint(id);
    if (cur) burst(btn, kind);
    if (!reactionQueue[id]) reactionQueue[id] = [];
    reactionQueue[id].push({ kind: kind });
    processReactionQueue(id);
  }
  function button(kind, label) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'rx-btn rx-' + kind; b.dataset.rx = kind; b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', tr(label));
    b.appendChild(kind === 'like' ? heartSvg() : brokenSvg());
    var n = document.createElement('span'); n.className = 'rx-n'; b.appendChild(n); return b;
  }
  function montar(id) {
    var row = document.createElement('div'); row.className = 'cp-acoes'; row.dataset.cid = id; row.setAttribute('role', 'group'); row.setAttribute('aria-label', tr('Reagir ao comunicado'));
    var like = button('like', 'Curtir'), dis = button('dislike', 'Não curtir');
    row.appendChild(like); row.appendChild(dis);
    // Sem foco ao tocar: o botão não fica "selecionado" (o foco do teclado continua funcionando).
    row.addEventListener('mousedown', function (e) { if (e.target.closest('.rx-btn')) e.preventDefault(); });
    row.addEventListener('click', function (e) { var b = e.target.closest('.rx-btn'); if (!b || !row.contains(b)) return; e.stopPropagation(); react(id, b.dataset.rx, b); if (e.detail > 0) b.blur(); });
    // Desenha na própria linha: ela ainda não está na página, então paint(id) não a encontraria (as reações "sumiam" ao voltar para a aba).
    paintRow(row, id); want(id); return row;
  }
  window.ComunicadosReacoes = { montar: montar, anon: anon, _estado: function () { return { counts: counts, mine: mine }; } };
})();
