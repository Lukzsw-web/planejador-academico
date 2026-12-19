/* comunicados-reacoes.js — curtir (coração) e não curtir (tomate) em cada comunicado.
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
  var uid = 0;
  function heartSvg() { return s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', 'class': 'rx-ico' }, [s('path', { d: HEART })]); }
  // Não curtir = tomate. Só o contorno em repouso (mesmo tamanho do coração); ao tocar, é arremessado "de frente" contra a parede (vem grande, perto da câmera, e encolhe ao se afastar), estoura, respinga e escorre.
  function tomateSvg() {
    var halo = s('polygon', { points: '12 1.4 16.5 3.8 21.6 5.4 22.4 10.6 23.3 15.6 20.3 19.5 17.5 23.4 12 22.4 6.6 23.3 3.6 19.6 .7 15.8 1.8 10.7 2.5 5.6 7.4 3.6', 'class': 'tm-halo' });
    var drops = s('g', { 'class': 'tm-drops' }, [
      s('circle', { cx: '23.2', cy: '3.2', r: '1', 'class': 'tm-drop' }), s('circle', { cx: '.9', cy: '6.6', r: '.9', 'class': 'tm-drop' }),
      s('circle', { cx: '1.2', cy: '19.6', r: '.8', 'class': 'tm-drop' }), s('circle', { cx: '23.4', cy: '19.8', r: '.9', 'class': 'tm-drop' })
    ]);
    var drips = s('g', { 'class': 'tm-drips' }, [
      s('path', { d: 'M7.4 19.4v3.1', 'class': 'tm-drip' }), s('path', { d: 'M16.2 19.8v4.2', 'class': 'tm-drip' })
    ]);
    var body = s('path', { d: 'M12 5C6.4 5 2 8.9 2 13.6 2 18 6.2 21 12 21s10-3 10-7.4C22 8.9 17.6 5 12 5z', 'class': 'tm-body' });
    var leaf = s('g', { 'class': 'tm-leaf' }, [
      s('path', { d: 'M12 7.4 9.7 5.2l1.4 2-3-.1 2.3 1.5-1.6 1.9 2.6-.8L12 11.4l.6-1.8 2.6.8-1.6-1.9 2.3-1.5-3 .1 1.4-2z' }),
      s('path', { d: 'M12 6.9 12.4 3.6', 'class': 'tm-stem' })
    ]);
    return s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', 'class': 'rx-ico rx-ico-tomate' }, [halo, drops, drips, body, leaf]);
  }
  function compact(n) { n = +n || 0; return n >= 1000 ? (n >= 10000 ? Math.round(n / 1000) : (Math.round(n / 100) / 10).toString().replace('.', ',')) + ' mil' : String(n); }
  function tr(t) { return typeof window.tr === 'function' ? window.tr(t) : t; }
  function reduced() { return document.documentElement.classList.contains('no-anim') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }

  // Animações originais: o coração pulsa/solta partículas; o tomate é arremessado na parede e estoura.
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
  var reactionQueue = {}, reactionRunning = {}, snapshot = {};   // snapshot: estado de antes do 1º toque da fila, para desfazer se o servidor não responder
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
        delete snapshot[id];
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
        // Sem conexão: a reação não chegou ao servidor, então volta ao estado anterior (senão a tela mostraria algo que ninguém registrou).
        var sn = snapshot[id]; delete snapshot[id];
        if (sn) {
          if (sn.m) mine[id] = sn.m; else delete mine[id];
          if (sn.c) counts[id] = sn.c; else delete counts[id];
          jset(MINE_KEY, mine); jset(CNT_KEY, counts); paint(id);
        }
        if (typeof showToast === 'function') showToast({ text: tr('Não foi possível enviar sua reação. Tente de novo.'), mode: 'error' });
      });
    });
  }
  function react(id, kind, btn) {
    var prev = mine[id] || '';
    var cur = prev === kind ? '' : kind;
    var c = counts[id] || { likes: 0, dislikes: 0 };
    if (!reactionQueue[id]) snapshot[id] = { m: prev, c: counts[id] ? { likes: counts[id].likes, dislikes: counts[id].dislikes } : null };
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
    b.appendChild(kind === 'like' ? heartSvg() : tomateSvg());
    var n = document.createElement('span'); n.className = 'rx-n'; b.appendChild(n); return b;
  }
  function montar(id) {
    var row = document.createElement('div'); row.className = 'cp-acoes'; row.dataset.cid = id; row.setAttribute('role', 'group'); row.setAttribute('aria-label', tr('Ações do comunicado'));
    var like = button('like', 'Curtir'), dis = button('dislike', 'Não curtir');
    // Reutiliza o próprio botão e o SVG de #pcard-share (aba "O que puxar?").
    // Só troca a identidade visual/semântica necessária para a linha de reações.
    var modeloShare = document.getElementById('pcard-share');
    var share = modeloShare ? modeloShare.cloneNode(true) : document.createElement('button');
    share.removeAttribute('id');
    share.type = 'button';
    share.className = 'rx-btn rx-share';
    share.setAttribute('aria-label', tr('Compartilhar comunicado'));
    share.title = tr('Compartilhar comunicado');
    share.setAttribute('aria-haspopup', 'dialog');
    if (!share.querySelector('svg')) {
      var shareSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      shareSvg.setAttribute('viewBox', '0 0 24 24'); shareSvg.setAttribute('fill', 'none');
      shareSvg.setAttribute('stroke', 'currentColor'); shareSvg.setAttribute('stroke-width', '2.2');
      shareSvg.setAttribute('stroke-linecap', 'round'); shareSvg.setAttribute('stroke-linejoin', 'round');
      shareSvg.setAttribute('aria-hidden', 'true');
      ['M18 7.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2', 'M6 14.6a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2', 'M18 21.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2', 'M8.3 10.7l7.4-4.4M8.3 13.3l7.4 4.4'].forEach(function (d) {
        var p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); shareSvg.appendChild(p);
      });
      share.appendChild(shareSvg);
    }
    var shareIcon = share.querySelector('svg');
    if (shareIcon) shareIcon.classList.add('rx-ico');
    row.appendChild(like); row.appendChild(dis); row.appendChild(share);
    // Sem foco ao tocar: o botão não fica "selecionado" (o foco do teclado continua funcionando).
    row.addEventListener('mousedown', function (e) { if (e.target.closest('.rx-btn')) e.preventDefault(); });
    // Segurar o dedo (ou o botão do mouse) por ~0,5 s num botão mostra o balão com o que ele significa; soltar depois disso não reage.
    var seg = 0, seguro = false, x0 = 0, y0 = 0;
    function soltar() { if (seg) { clearTimeout(seg); seg = 0; } if (seguro) setTimeout(function () { seguro = false; }, 450); }
    row.addEventListener('pointerdown', function (e) {
      var b = e.target.closest('.rx-btn'); if (!b || b.classList.contains('rx-share') || (e.pointerType === 'mouse' && e.button !== 0)) return;
      seguro = false; x0 = e.clientX; y0 = e.clientY; clearTimeout(seg);
      seg = setTimeout(function () { seg = 0; seguro = true; if (typeof showToast === 'function') showToast({ text: tr(b.dataset.rx === 'like' ? 'Gostei' : 'Não gostei') }); }, 500);
    });
    row.addEventListener('pointermove', function (e) { if (seg && Math.abs(e.clientX - x0) + Math.abs(e.clientY - y0) > 10) { clearTimeout(seg); seg = 0; } });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { row.addEventListener(n, soltar); });
    row.addEventListener('contextmenu', function (e) { if (e.target.closest('.rx-btn')) e.preventDefault(); });
    row.addEventListener('click', function (e) {
      var b = e.target.closest('.rx-btn'); if (!b || !row.contains(b)) return;
      e.stopPropagation();
      if (seguro) { seguro = false; return; }
      if (b.classList.contains('rx-share')) {
        // Feedback visual discreto; também fica visível na imagem gerada.
        b.classList.remove('is-sharing');
        void b.getBoundingClientRect();
        b.classList.add('is-sharing');
        window.setTimeout(function () { if (b.isConnected) b.classList.remove('is-sharing'); }, 900);
        var api = C();
        if (api && typeof api.compartilhar === 'function') api.compartilhar(id, row.closest('.cp-card'));
      } else react(id, b.dataset.rx, b);
      if (e.detail > 0) b.blur();
    });
    // Desenha na própria linha: ela ainda não está na página, então paint(id) não a encontraria (as reações "sumiam" ao voltar para a aba).
    paintRow(row, id); want(id); return row;
  }
  window.ComunicadosReacoes = { montar: montar, anon: anon, _estado: function () { return { counts: counts, mine: mine }; } };
})();
