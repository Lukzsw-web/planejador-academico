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


  /* ---------- carinha de "seu voto": nerd ajeitando os óculos (inspirada no emoji 🤓 + ☝️) ---------- */
  var NERD_MS = 2400, nerdT0 = 0, nerdId = null;
  var NERD_SVG = '<svg viewBox="0 0 72 58" width="40" height="32" aria-hidden="true" focusable="false">' +
    '<g class="nr-face"><circle cx="24" cy="31" r="21" fill="#FFC930"/>' +
    '<g fill="#E8872B"><circle cx="9.5" cy="36" r="1.2"/><circle cx="12" cy="41" r="1.2"/><circle cx="38" cy="40" r="1.2"/><circle cx="40" cy="35" r="1.2"/></g>' +
    '<path class="nr-brow" d="M10 17.5q5-3.5 11-1M27 16.5q6-2.5 11 1" fill="none" stroke="#7A4A14" stroke-width="2" stroke-linecap="round"/>' +
    '<g class="nr-gl"><rect x="6" y="20" width="16.5" height="14" rx="5.5" fill="#fff" fill-opacity=".92" stroke="#5B3A1A" stroke-width="3"/>' +
    '<rect x="25.5" y="20" width="16.5" height="14" rx="5.5" fill="#fff" fill-opacity=".92" stroke="#5B3A1A" stroke-width="3"/>' +
    '<path d="M22.5 25q1.5-1.8 3 0M6 24l-3.5-2M42 24l3.5-2" fill="none" stroke="#5B3A1A" stroke-width="3" stroke-linecap="round"/>' +
    '<circle cx="14.3" cy="27.5" r="3.6" fill="#4A2E12"/><circle cx="33.7" cy="27.5" r="3.6" fill="#4A2E12"/>' +
    '<circle cx="15.6" cy="26.2" r="1.1" fill="#fff"/><circle cx="35" cy="26.2" r="1.1" fill="#fff"/></g>' +
    '<path d="M16 41q8 3.4 16 0" fill="none" stroke="#7A4A14" stroke-width="1.7" stroke-linecap="round"/>' +
    '<rect x="20.2" y="42" width="3.8" height="5.2" rx="1" fill="#fff" stroke="#C99A2A" stroke-width=".8"/><rect x="24" y="42" width="3.8" height="5.2" rx="1" fill="#fff" stroke="#C99A2A" stroke-width=".8"/></g>' +
    '<g class="nr-hand"><rect x="52.6" y="20" width="7.4" height="26" rx="3.7" fill="#FFC930" stroke="#D9981A" stroke-width="1.2"/>' +
    '<rect x="47" y="37" width="20" height="19" rx="7" fill="#FFC930" stroke="#D9981A" stroke-width="1.2"/>' +
    '<ellipse cx="47.5" cy="45.5" rx="4" ry="3.2" fill="#FFC930" stroke="#D9981A" stroke-width="1.2"/>' +
    '<path d="M52.8 44.5h12M52.8 49.5h12" stroke="#D9981A" stroke-width="1.1" stroke-linecap="round" fill="none"/></g></svg>';
  function carinha(id) {
    var s = el('span', 'pq-check'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', tr('Seu voto')); s.innerHTML = NERD_SVG;
    var gasto = nerdT0 && nerdId === id ? Date.now() - nerdT0 : NERD_MS;
    if (gasto < NERD_MS) { s.classList.add('is-anim'); s.style.setProperty('--nt', '-' + gasto + 'ms'); }   // refaz o quadro certo se a lista for redesenhada no meio da animação
    return s;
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
        if (o.imagem_url) {
          var ph = el('span', 'pq-ph'), im = document.createElement('img'); im.className = 'pq-thumb'; im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.referrerPolicy = 'no-referrer'; im.src = o.imagem_url;
          im.addEventListener('error', function () { ph.remove(); b.classList.remove('has-thumb'); });
          ph.appendChild(im); ph.insertAdjacentHTML('beforeend', '<svg class="pq-zm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>');
          b.appendChild(ph); b.classList.add('has-thumb');
          // tocar na foto abre em tela cheia (não vota); lá dentro há o botão "Votar nesta opção"
          if (window.Comunicados && window.Comunicados.tornarAmpliavel) {
            ph.setAttribute('aria-hidden', 'true');
            window.Comunicados.tornarAmpliavel(ph, o.imagem_url, o.texto, b.tagName === 'BUTTON' ? { texto: tr('Votar nesta opção'), fazer: (function (id) { return function () { votar(id); }; })(o.id) } : null);
          }
        }
        b.appendChild(el('span', 'pq-txt', o.texto));
        if (st.meu === o.id) { b.appendChild(carinha(c.id)); }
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
      st.votos[opcao] = (st.votos[opcao] || 0) + 1; st.meu = opcao; mine[c.id] = opcao; save(); nerdT0 = Date.now(); nerdId = c.id; pintar();   // otimista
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
