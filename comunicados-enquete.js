/* comunicados-enquete.js — enquete dentro do comunicado (voto anônimo, um por aparelho, definitivo).
 * Usa as funções do banco obter_enquete_comunicado / votar_enquete_comunicado (acesso anônimo) e o mesmo identificador anônimo das reações.
 * O banco recusa voto depois do encerramento; aqui o app só reflete isso (mostra o resultado e tira os botões). */
(function () {
  'use strict';
  var KEY = 'planejador_com_enquetes_v1';
  var cache = {};   // id do comunicado -> { votos:{opcaoId:n}, meu:opcaoId|null, encerra:ms|null, em:ms }
  var mine = {};
  try { var j = JSON.parse(localStorage.getItem(KEY)); if (j && typeof j === 'object') mine = j; } catch (_) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(mine)); } catch (_) {} }
  var tr = function (s, p) { return typeof T === 'function' ? T(s, p) : s; };
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
  function cfg() { return window.Comunicados && window.Comunicados.cfg; }
  function anon() { var R = window.ComunicadosReacoes; return R && R.anon ? R.anon() : ''; }
  function rpc(nome, corpo) {
    var c = cfg(); if (!c) return Promise.reject(new Error('sem config'));
    var ctl = typeof AbortController === 'function' ? new AbortController() : null, t = ctl ? setTimeout(function () { ctl.abort(); }, 10000) : 0;
    return fetch(c.url + '/rest/v1/rpc/' + nome, { method: 'POST', headers: { apikey: c.key, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(corpo), signal: ctl ? ctl.signal : undefined, cache: 'no-store' })
      .then(function (r) { if (t) clearTimeout(t); if (!r.ok) return r.json().catch(function () { return {}; }).then(function (e) { var er = new Error((e && e.message) || 'erro'); er.status = r.status; throw er; }); return r.json(); });
  }
  function aplicar(id, linhas) {
    var votos = {}, meu = null, encerra = null;
    (linhas || []).forEach(function (l) { votos[l.opcao_id] = Number(l.votos) || 0; if (l.meu_voto) meu = l.opcao_id; if (l.encerra_em) encerra = Date.parse(l.encerra_em) || encerra; });
    cache[id] = { votos: votos, meu: meu || (mine[id] || null), encerra: encerra, em: Date.now() };
    if (meu) { mine[id] = meu; save(); }
  }
  function restante(ms) {
    var m = Math.max(0, Math.ceil(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mi = m % 60;
    if (d) return d + (d === 1 ? ' dia' : ' dias') + (h ? ' ' + h + ' h' : '');
    if (h) return h + ' h' + (mi ? ' ' + mi + ' min' : '');
    return Math.max(1, mi) + ' min';
  }
  function previsto(c) {   // fallback antes de o banco responder: início + duração
    var ini = Date.parse(c.publicado_em || c.publicar_em || c.criado_em);
    return c.enquete && ini ? ini + c.enquete.duracao_seg * 1000 : null;
  }

  function montar(c, opts) {
    opts = opts || {};
    var enq = c.enquete; if (!enq || !enq.opcoes || enq.opcoes.length < 2) return null;
    var box = el('div', 'pq-enq'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', tr('Enquete'));
    var busy = false;
    function pintar() {
      var st = cache[c.id] || { votos: {}, meu: mine[c.id] || null, encerra: null }, enc = st.encerra || previsto(c);
      var fechada = !!enc && Date.now() >= enc, mostra = !!st.meu || fechada || opts.preview === 'resultado';
      var total = 0; enq.opcoes.forEach(function (o) { total += st.votos[o.id] || 0; });
      box.textContent = ''; box.classList.toggle('is-result', mostra);
      enq.opcoes.forEach(function (o) {
        var n = st.votos[o.id] || 0, pct = total ? Math.round(n * 100 / total) : 0;
        var b = el(mostra || opts.preview ? 'div' : 'button', 'pq-opt' + (st.meu === o.id ? ' is-mine' : '') + (mostra ? ' is-res' : ''));
        if (b.tagName === 'BUTTON') { b.type = 'button'; b.addEventListener('click', function () { votar(o.id); }); }
        if (mostra) { var bar = el('span', 'pq-bar'); bar.style.setProperty('--w', pct + '%'); b.appendChild(bar); }
        if (o.imagem_url) { var im = document.createElement('img'); im.className = 'pq-thumb'; im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.src = o.imagem_url; im.addEventListener('error', function () { im.remove(); }); b.appendChild(im); }
        b.appendChild(el('span', 'pq-txt', o.texto));
        if (st.meu === o.id) { var ck = el('span', 'pq-check'); ck.setAttribute('aria-label', tr('Seu voto')); ck.textContent = '✓'; b.appendChild(ck); }
        if (mostra) b.appendChild(el('span', 'pq-pct', pct + '%'));
        box.appendChild(b);
      });
      var info = el('p', 'pq-info'); info.setAttribute('role', 'status');
      var partes = [total + (total === 1 ? ' voto' : ' votos')];
      partes.push(fechada ? tr('Enquete encerrada') : (enc ? tr('Encerra em') + ' ' + restante(enc - Date.now()) : ''));
      info.textContent = partes.filter(Boolean).join(' · '); box.appendChild(info);
    }
    function votar(opcao) {
      if (busy) return; busy = true;
      var st = cache[c.id] || (cache[c.id] = { votos: {}, meu: null, encerra: null, em: 0 });
      st.votos[opcao] = (st.votos[opcao] || 0) + 1; st.meu = opcao; mine[c.id] = opcao; save(); pintar();   // otimista
      rpc('votar_enquete_comunicado', { p_comunicado_id: c.id, p_opcao_id: opcao, p_identificador_anonimo: anon() })
        .then(function (l) { aplicar(c.id, l); }, function (e) {
          delete mine[c.id]; save(); cache[c.id] = null;
          return rpc('obter_enquete_comunicado', { p_comunicado_id: c.id, p_identificador_anonimo: anon() }).then(function (l) { aplicar(c.id, l); }, function () { cache[c.id] = { votos: {}, meu: null, encerra: null, em: 0 }; });
        }).then(function () { busy = false; pintar(); });
    }
    if (mine[c.id] && !cache[c.id]) cache[c.id] = { votos: {}, meu: mine[c.id], encerra: null, em: 0 };
    pintar();
    if (!opts.preview && c.id !== 'previa') {
      var fresco = cache[c.id] && cache[c.id].em && Date.now() - cache[c.id].em < 15000;
      if (!fresco) rpc('obter_enquete_comunicado', { p_comunicado_id: c.id, p_identificador_anonimo: anon() }).then(function (l) { aplicar(c.id, l); pintar(); }, function () {});
    }
    return box;
  }
  window.ComunicadosEnquete = { montar: montar, _cache: cache };
})();
