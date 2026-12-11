/* comunicados-menu.js — preferências locais da aba Comunicados: Favoritar (até 3, sobem ao topo), Ocultar, Salvar e a tela "Itens salvos".
 * Tudo fica só neste aparelho (localStorage); nada é enviado ao banco. O menu ⋮ é uma folha que sobe de baixo da tela e desce ao tocar
 * fora, arrastar para baixo ou pressionar Esc.
 * Chaves: planejador_com_fav_v1 (ids), planejador_com_ocultos_v1 (ids), planejador_com_salvos_v1 (cópias dos comunicados salvos,
 * para continuarem disponíveis mesmo depois que a coordenação os retirar do ar ou sem conexão). */
(function () {
  'use strict';
  var win = window, doc = document;
  var K_FAV = 'planejador_com_fav_v1', K_OCU = 'planejador_com_ocultos_v1', K_SAL = 'planejador_com_salvos_v1';
  var MAX_FAV = 3, MAX_OCU = 300, MAX_SAL = 100;

  function tr(s, p) { try { return typeof T === 'function' ? T(s, p) : s; } catch (_) { return s; } }
  function ler(k) { try { var v = JSON.parse(win.localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch (_) { return []; } }
  function gravar(k, v) { try { if (v.length) win.localStorage.setItem(k, JSON.stringify(v)); else win.localStorage.removeItem(k); } catch (_) {} }
  function mk(tag, cls, txt) { var e = doc.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function C() { return win.Comunicados || {}; }
  function semAnim() {
    try { if (typeof animationsOff === 'function' && animationsOff()) return true; } catch (_) {}
    try { return !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (_) { return false; }
  }
  function toast(t, erro) { try { showToast(erro ? { text: t, mode: 'error' } : { text: t }); } catch (_) {} }
  function ids(k) { return ler(k).filter(function (x) { return typeof x === 'string' && x.length <= 64; }); }

  /* ---------- dados ---------- */
  var fav = ids(K_FAV).slice(0, MAX_FAV), ocu = ids(K_OCU).slice(0, MAX_OCU), sal = lerSalvos();
  function lerSalvos() {
    var cl = C().clean; var out = [];
    ler(K_SAL).forEach(function (o) { var c = cl ? cl(o) : null; if (c && !out.some(function (x) { return x.id === c.id; })) out.push(c); });
    return out.slice(0, MAX_SAL);
  }
  function salvarSalvos() {
    gravar(K_SAL, sal.map(function (c) {
      return { id: c.id, titulo: c.titulo, mensagem: c.mensagem, categoria: c.categoria, prioridade: c.prioridade, status: c.status, fixado: c.fixado,
        link_url: c.link_url, autor_nome: c.autor_nome, origem: c.origem, criado_em: c.criado_em, atualizado_em: c.atualizado_em, publicar_em: c.publicar_em, publicado_em: c.publicado_em, validade: c.validade };
    }));
  }
  function isFav(id) { return fav.indexOf(id) >= 0; }
  function isOcu(id) { return ocu.indexOf(id) >= 0; }
  function isSal(id) { return sal.some(function (c) { return c.id === id; }); }
  function achar(id) { var c = C().find && C().find(id); if (c) return c; for (var i = 0; i < sal.length; i++) if (sal[i].id === id) return sal[i]; return null; }

  function arrange(lista) {
    var vis = lista.filter(function (c) { return !isOcu(c.id); });
    var topo = [];
    fav.forEach(function (id) { var c = vis.filter(function (x) { return x.id === id; })[0]; if (c) topo.push(c); });
    return topo.concat(vis.filter(function (c) { return topo.indexOf(c) < 0; }));
  }

  function alternarFav(id) {
    if (isFav(id)) { fav = fav.filter(function (x) { return x !== id; }); gravar(K_FAV, fav); toast(tr('Removido dos favoritos.')); }
    else {
      if (fav.length >= MAX_FAV) { toast(tr('Você pode favoritar até 3 comunicados. Remova um para favoritar outro.'), true); return; }
      fav.unshift(id); gravar(K_FAV, fav); toast(tr('Favoritado: ele fica no topo da lista.'));
    }
    refazer();
  }
  function ocultar(id) {
    if (!isOcu(id)) { ocu.unshift(id); ocu = ocu.slice(0, MAX_OCU); gravar(K_OCU, ocu); }
    if (isFav(id)) { fav = fav.filter(function (x) { return x !== id; }); gravar(K_FAV, fav); }
    toast(tr('Comunicado oculto. Para vê-lo de novo, use "Mostrar ocultos".'));
    refazer();
  }
  function alternarSalvo(id) {
    var c = achar(id); if (!c) return;
    if (isSal(id)) { sal = sal.filter(function (x) { return x.id !== id; }); toast(tr('Removido dos itens salvos.')); }
    else { if (sal.length >= MAX_SAL) { toast(tr('Limite de itens salvos atingido.'), true); return; } sal.unshift(c); toast(tr('Salvo em "Itens salvos".')); }
    salvarSalvos(); refazer();
  }
  function mostrarOcultos() { ocu = []; gravar(K_OCU, ocu); toast(tr('Comunicados ocultos voltaram à lista.')); refazer(); }
  function refazer() { if (C().rerender) C().rerender(); if (telaSalvos && !telaSalvos.hidden) pintarSalvos(); }

  /* ---------- botão "N ocultos" na barra de status ---------- */
  function afterRender() {
    var bar = doc.querySelector('#modal-comunicados .comunicados-bar'); if (!bar) return;
    var n = ocu.filter(function (id) { return !!(C().find && C().find(id)); }).length;
    var b = doc.getElementById('com-ocultos');
    if (!n) { if (b) b.remove(); return; }
    if (!b) {
      b = mk('button', 'com-ocultos'); b.type = 'button'; b.id = 'com-ocultos'; b.addEventListener('click', mostrarOcultos);
      var ref = doc.getElementById('comunicados-refresh'); bar.insertBefore(b, ref);
    }
    b.textContent = tr(n === 1 ? '{n} oculto · Mostrar' : '{n} ocultos · Mostrar', { n: n });
  }

  /* ---------- ícones ---------- */
  var NS = 'http://www.w3.org/2000/svg';
  function ico(paths) {
    var s = doc.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '1.9'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
    paths.forEach(function (d) { var p = doc.createElementNS(NS, 'path'); p.setAttribute('d', d); s.appendChild(p); }); return s;
  }
  var I = {
    star: ['M12 3.4l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.8 6.8 19.6l1-5.9L3.5 9.6l5.9-.8z'],
    eyeoff: ['M3 3l18 18', 'M10.6 6.2A9.6 9.6 0 0 1 12 6c5 0 8.5 4.2 9.5 6-.5 1-1.6 2.5-3.2 3.8M6.5 7.7C4.5 9 3.1 10.9 2.5 12c1 1.8 4.5 6 9.5 6 1.5 0 2.8-.4 4-.9', 'M9.9 9.9a3 3 0 0 0 4.2 4.2'],
    mark: ['M6.5 3.5h11v17l-5.5-4-5.5 4z'],
    saved: ['M4.5 4h8.5M4.5 8.5H11M4.5 13h5', 'M14.5 7h5v13l-2.5-1.9L14.5 20z'],
    back: ['M15 5l-7 7 7 7'], x: ['M6 6l12 12M18 6 6 18']
  };

  /* ---------- folha de opções (sobe de baixo; desce ao tocar fora / arrastar) ---------- */
  var folha = null, fundo = null, alvoId = null, gatilho = null, fechando = 0;
  function montarFolha() {
    if (folha) return;
    fundo = mk('div', 'cs-backdrop'); fundo.hidden = true;
    folha = mk('div', 'cs-sheet'); folha.hidden = true; folha.setAttribute('role', 'dialog'); folha.setAttribute('aria-modal', 'true'); folha.setAttribute('aria-label', tr('Opções do comunicado'));
    folha.appendChild(mk('div', 'cs-grip'));
    var lista = mk('div', 'cs-list'); lista.id = 'cs-list'; folha.appendChild(lista);
    doc.body.appendChild(fundo); doc.body.appendChild(folha);
    fundo.addEventListener('click', fecharFolha);
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && folha && !folha.hidden) { e.stopPropagation(); fecharFolha(); } }, true);
    // arrastar para baixo
    var g = null;
    folha.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      g = { id: e.pointerId, y: e.clientY, t: e.timeStamp, dy: 0, on: false };
    });
    folha.addEventListener('pointermove', function (e) {
      if (!g || e.pointerId !== g.id) return;
      var dy = e.clientY - g.y;
      if (!g.on) { if (dy > 8) { g.on = true; try { folha.setPointerCapture(e.pointerId); } catch (_) {} folha.style.transition = 'none'; } else return; }
      g.dy = Math.max(0, dy); folha.style.transform = 'translate3d(0,' + g.dy + 'px,0)';
      fundo.style.opacity = String(Math.max(0, 1 - g.dy / (folha.offsetHeight * 1.1)));
    });
    function soltar(e) {
      if (!g || e.pointerId !== g.id) return; var s = g; g = null;
      if (!s.on) return;
      try { folha.releasePointerCapture(e.pointerId); } catch (_) {}
      folha.style.transition = ''; fundo.style.opacity = '';
      var v = s.dy / Math.max(1, e.timeStamp - s.t);
      if (e.type !== 'pointercancel' && (s.dy > 90 || (v > 0.5 && s.dy > 24))) fecharFolha(); else folha.style.transform = '';
      // o clique que o navegador gera ao soltar o arrasto não deve acionar um botão
      folha.addEventListener('click', function b(ev) { ev.stopPropagation(); ev.preventDefault(); }, { capture: true, once: true });
      win.setTimeout(function () { }, 0);
    }
    folha.addEventListener('pointerup', soltar); folha.addEventListener('pointercancel', soltar);
  }
  function item(rotulo, icone, fn, extra) {
    var b = mk('button', 'cs-item'); b.type = 'button';
    var i = mk('span', 'cs-ico'); i.appendChild(ico(icone)); b.appendChild(i);
    b.appendChild(mk('span', 'cs-lab', rotulo));
    if (extra) b.appendChild(mk('span', 'cs-extra', extra));
    b.addEventListener('click', function () { var id = alvoId; fecharFolha(); win.setTimeout(function () { fn(id); }, semAnim() ? 0 : 120); });
    return b;
  }
  function abrirFolha(id, botao) {
    montarFolha(); alvoId = id; gatilho = botao || null; fechando++;
    var l = doc.getElementById('cs-list'); l.textContent = '';
    l.appendChild(item(isFav(id) ? tr('Remover dos favoritos') : tr('Favoritar'), I.star, alternarFav));
    l.appendChild(item(tr('Ocultar'), I.eyeoff, ocultar));
    l.appendChild(item(isSal(id) ? tr('Remover dos salvos') : tr('Salvar'), I.mark, alternarSalvo));
    l.appendChild(item(tr('Ver salvos'), I.saved, function () { abrirSalvos(); }, sal.length ? String(sal.length) : ''));
    folha.style.transform = ''; folha.style.transition = ''; fundo.style.opacity = '';
    fundo.hidden = false; folha.hidden = false; void folha.offsetHeight;
    fundo.classList.add('is-open'); folha.classList.add('is-open');
    win.setTimeout(function () { var p = l.querySelector('.cs-item'); if (p) try { p.focus({ preventScroll: true }); } catch (_) {} }, semAnim() ? 0 : 200);
  }
  function fecharFolha() {
    if (!folha || folha.hidden) return;
    var tk = ++fechando;
    fundo.classList.remove('is-open'); folha.classList.remove('is-open'); folha.style.transform = ''; fundo.style.opacity = '';
    var fim = function () { if (tk !== fechando) return; folha.hidden = true; fundo.hidden = true; };
    if (semAnim()) fim(); else win.setTimeout(fim, 260);
    if (gatilho && doc.contains(gatilho)) { try { gatilho.focus({ preventScroll: true }); } catch (_) {} }
  }

  /* ---------- tela "Itens salvos" ---------- */
  var telaSalvos = null, lastFocus = null;
  function montarSalvos() {
    if (telaSalvos) return;
    telaSalvos = mk('div', 'cv-screen'); telaSalvos.hidden = true; telaSalvos.setAttribute('role', 'dialog'); telaSalvos.setAttribute('aria-modal', 'true'); telaSalvos.setAttribute('aria-label', tr('Itens salvos'));
    var bar = mk('header', 'cv-bar');
    var voltar = mk('button', 'cv-back'); voltar.type = 'button'; voltar.setAttribute('aria-label', tr('Voltar para os comunicados')); voltar.appendChild(ico(I.back));
    voltar.addEventListener('click', fecharSalvos);
    bar.appendChild(voltar); bar.appendChild(mk('h2', 'cv-title', tr('Itens salvos')));
    telaSalvos.appendChild(bar);
    var corpo = mk('div', 'cv-body'); corpo.id = 'cv-body'; telaSalvos.appendChild(corpo);
    doc.body.appendChild(telaSalvos);
    telaSalvos.addEventListener('click', onMais);
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && telaSalvos && !telaSalvos.hidden && (!folha || folha.hidden)) { e.stopPropagation(); fecharSalvos(); } }, true);
  }
  function pintarSalvos() {
    var corpo = doc.getElementById('cv-body'); if (!corpo) return; corpo.textContent = '';
    if (!sal.length) {
      var v = mk('div', 'cv-empty'); v.appendChild(mk('strong', '', tr('Nada salvo ainda'))); v.appendChild(mk('span', '', tr('Toque em ⋮ num comunicado e escolha Salvar para guardá-lo aqui.'))); corpo.appendChild(v); return;
    }
    sal.forEach(function (c) { corpo.appendChild(C().post(c)); });
  }
  function abrirSalvos() {
    montarSalvos(); lastFocus = doc.activeElement; pintarSalvos();
    telaSalvos.hidden = false; void telaSalvos.offsetHeight; telaSalvos.classList.add('is-open');
    var b = telaSalvos.querySelector('.cv-back'); win.setTimeout(function () { try { b.focus({ preventScroll: true }); } catch (_) {} }, semAnim() ? 0 : 220);
  }
  function fecharSalvos() {
    if (!telaSalvos || telaSalvos.hidden) return;
    telaSalvos.classList.remove('is-open');
    var fim = function () { if (!telaSalvos.classList.contains('is-open')) telaSalvos.hidden = true; };
    if (semAnim()) fim(); else win.setTimeout(fim, 240);
    if (lastFocus && doc.contains(lastFocus)) { try { lastFocus.focus({ preventScroll: true }); } catch (_) {} }
  }

  /* ---------- clique no ⋮ (lista e tela de salvos) ---------- */
  function onMais(e) {
    var b = e.target.closest && e.target.closest('.cp-more'); if (!b) return;
    e.preventDefault(); abrirFolha(b.dataset.cid, b);
  }
  function init() {
    var lista = doc.getElementById('comunicados-list'); if (lista) lista.addEventListener('click', onMais);
    sal = lerSalvos();
    afterRender();
  }
  win.ComunicadosPrefs = { arrange: arrange, isFav: isFav, afterRender: afterRender, abrirSalvos: abrirSalvos, abrirFolha: abrirFolha, fecharFolha: fecharFolha, estado: function () { return { fav: fav.slice(), ocultos: ocu.slice(), salvos: sal.map(function (c) { return c.id; }) }; } };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})();
