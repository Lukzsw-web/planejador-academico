/* FarmacIA: menu da mensagem do usuário (toque longo), hora de envio, editar e apagar.
 *  - Segurar o balão do usuário abre um menu: Copiar, Selecionar texto, Editar mensagem e Apagar.
 *  - No topo do menu vai a hora do envio no horário de Brasília: "Hoje", "Ontem", "Anteontem" ou a data ("12 de dezembro, 13:03").
 *  - Editar: o texto volta para o campo; ao enviar, a mensagem antiga e tudo o que veio depois dela somem e a FarmacIA responde de novo.
 *  - Apagar: tira a mensagem e a(s) resposta(s) dela, também do histórico de conversas; dá para desfazer pelo aviso.
 * Depende de FarmacIA (farmacia.js), FarmaVisual (farmacia-ia.js) e FarmaBarra (farmacia-barra.js). Sem dependências externas. */
(function (win) {
  'use strict';
  var doc = win.document;
  if (!doc || win.FarmaMensagens) return;

  var FUSO = 'America/Sao_Paulo';
  var LONGO_MS = 450, TOLERANCIA = 9;
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  function T(x) { return typeof win.T === 'function' ? win.T(x) : x; }
  function $(id) { return doc.getElementById(id); }
  function mk(tag, cls) { var el = doc.createElement(tag); if (cls) el.className = cls; return el; }

  /* ---------- data e hora (sempre em Brasília, qualquer que seja o fuso do aparelho) ---------- */
  var fmtPartes = null, fmtHora = null;
  try {
    fmtPartes = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' });
    fmtHora = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit', hour12: false });
  } catch (_) { /* navegador sem Intl completo: cai no fuso do aparelho abaixo */ }
  function partes(ts) {
    if (fmtPartes) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fmtPartes.format(new Date(ts))); if (m) return { a: +m[1], m: +m[2], d: +m[3] }; }
    var d = new Date(ts); return { a: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() };
  }
  function hora(ts) {
    if (fmtHora) return fmtHora.format(new Date(ts)).replace(/^24:/, '00:');
    var d = new Date(ts); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }
  function rotuloData(ts, agora) {
    ts = Number(ts); if (!isFinite(ts) || ts <= 0) return '';
    var p = partes(ts), h = partes(agora == null ? Date.now() : agora);
    var dias = Math.round((Date.UTC(h.a, h.m - 1, h.d) - Date.UTC(p.a, p.m - 1, p.d)) / 86400000);
    var dia;
    if (dias === 0) dia = 'Hoje';
    else if (dias === 1) dia = 'Ontem';
    else if (dias === 2) dia = 'Anteontem';
    else dia = p.d + ' de ' + MESES[p.m - 1] + (p.a !== h.a ? ' de ' + p.a : '');
    return dia + ', ' + hora(ts);
  }

  /* ---------- ícones (traço, mesmo desenho dos demais botões do chat) ---------- */
  function ico(path) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>'; }
  var ICO = {
    copiar: ico('<rect x="9" y="9" width="11" height="11" rx="2.5"></rect><path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15"></path>'),
    selecionar: ico('<rect x="4" y="3.5" width="16" height="17" rx="3"></rect><path d="M8 9h8M8 13h6"></path>'),
    editar: ico('<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"></path><path d="M13.5 6.5l4 4"></path>'),
    apagar: ico('<path d="M4 7h16M9 7V4.5h6V7M6.5 7l.9 12.5a1.5 1.5 0 0 0 1.5 1.4h6.2a1.5 1.5 0 0 0 1.5-1.4L17.5 7M10 11v6M14 11v6"></path>')
  };

  /* ---------- utilidades do chat ---------- */
  function mensagens() { return $('farma-messages'); }
  function ocupada() { try { return !!(win.FarmacIA && win.FarmacIA.ocupado && win.FarmacIA.ocupado()); } catch (_) { return false; } }
  function textoDe(div) {
    var t = div && (div.querySelector('.farma-user-txt') || div.querySelector('.farma-bubble'));
    return t ? t.textContent : '';
  }
  // a mensagem do usuário e as respostas dela (até a próxima mensagem do usuário)
  function grupoDe(div) {
    var lista = [div], n = div.nextElementSibling;
    while (n && !(n.classList.contains('farma-msg') && n.classList.contains('is-user'))) { if (n.classList.contains('farma-msg')) lista.push(n); n = n.nextElementSibling; }
    return lista;
  }
  function aviso(texto, acao) {
    try { if (typeof win.showToast === 'function') win.showToast({ text: texto, duration: acao ? 5000 : 2200, action: acao || null }); } catch (_) {}
  }

  /* ---------- menu ---------- */
  var menu = null;
  function fechar() {
    if (!menu) return;
    var m = menu; menu = null;
    m.el.remove(); m.cob.remove();
    doc.removeEventListener('keydown', m.tecla, true); win.removeEventListener('resize', fechar); win.removeEventListener('scroll', fechar, true);
    if (m.foco && m.foco.isConnected) { try { m.foco.focus({ preventScroll: true }); } catch (_) {} }
  }
  function item(rotulo, icone, perigo, aoClicar) {
    var b = mk('button', 'farma-pop-item' + (perigo ? ' is-perigo' : '')); b.type = 'button'; b.setAttribute('role', 'menuitem');
    b.innerHTML = icone; var s = mk('span'); s.textContent = T(rotulo); b.appendChild(s);
    b.addEventListener('click', function (e) { e.stopPropagation(); fechar(); aoClicar(); });
    return b;
  }
  function abrirMenu(div) {
    if (!div || !div.isConnected) return;
    fechar();
    var bolha = div.querySelector('.farma-bubble') || div;
    var ts = Number(div.getAttribute('data-ts')), cabeca = rotuloData(ts);
    var temTexto = !!textoDe(div).trim(), semAnexo = !div.classList.contains('has-midia'), livre = !ocupada();
    var el = mk('div', 'farma-pop'); el.setAttribute('role', 'menu'); el.setAttribute('aria-label', T('Opções da mensagem')); el.setAttribute('data-no-i18n', ''); el.setAttribute('data-no-tab-swipe', 'true');
    if (cabeca) { var h = mk('p', 'farma-pop-hora'); h.textContent = cabeca; el.appendChild(h); }
    if (temTexto) {
      el.appendChild(item('Copiar', ICO.copiar, false, function () { copiar(div); }));
      el.appendChild(item('Selecionar texto', ICO.selecionar, false, function () { selecionar(div); }));
      if (semAnexo && livre) el.appendChild(item('Editar mensagem', ICO.editar, false, function () { editar(div); }));
    }
    if (livre) el.appendChild(item('Apagar', ICO.apagar, true, function () { apagar(div); }));
    var cob = mk('div', 'farma-pop-cob');
    cob.addEventListener('pointerdown', function (e) { e.preventDefault(); fechar(); });
    var raiz = $('modal-farmacia') || doc.body;
    raiz.appendChild(cob); raiz.appendChild(el);
    // posição: logo abaixo do balão, alinhada à direita dele; sem espaço embaixo, vai para cima
    var r = bolha.getBoundingClientRect(), vw = doc.documentElement.clientWidth, vh = win.innerHeight;
    var w = el.offsetWidth, hgt = el.offsetHeight;
    var esq = Math.max(10, Math.min(vw - w - 10, r.right - w));
    var topo = r.bottom + 8;
    if (topo + hgt > vh - 10) topo = Math.max(10, r.top - hgt - 8);
    el.style.left = esq + 'px'; el.style.top = topo + 'px';
    var foco = doc.activeElement;
    var tecla = function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        var bs = Array.prototype.slice.call(el.querySelectorAll('button')), i = bs.indexOf(doc.activeElement);
        if (!bs.length) return; e.preventDefault();
        bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length].focus();
      }
    };
    doc.addEventListener('keydown', tecla, true);
    win.addEventListener('resize', fechar); win.addEventListener('scroll', fechar, true);
    menu = { el: el, cob: cob, tecla: tecla, foco: bolha.tabIndex >= 0 ? bolha : foco };
    win.requestAnimationFrame(function () { el.classList.add('is-in'); });
    var primeiro = el.querySelector('button'); if (primeiro && doc.activeElement && doc.activeElement.classList && doc.activeElement.classList.contains('farma-bubble')) primeiro.focus({ preventScroll: true });
  }

  /* ---------- ações ---------- */
  function copiar(div) {
    var t = textoDe(div);
    var ok = function () { aviso(T('Mensagem copiada')); }, falha = function () { aviso(T('Não foi possível copiar. Tente novamente.')); };
    try {
      if (win.navigator.clipboard && win.navigator.clipboard.writeText) { win.navigator.clipboard.writeText(t).then(ok, function () { legado(t) ? ok() : falha(); }); return; }
    } catch (_) {}
    legado(t) ? ok() : falha();
  }
  function legado(t) {
    try {
      var ta = mk('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
      doc.body.appendChild(ta); ta.select(); var r = doc.execCommand('copy'); ta.remove(); return !!r;
    } catch (_) { return false; }
  }
  // seleção com o seletor nativo do aparelho: o texto do balão é marcado inteiro e as alças nativas aparecem
  var selecionado = null;
  function limparSelecao() {
    if (!selecionado) return;
    selecionado.classList.remove('is-selecionando'); selecionado = null;
    doc.removeEventListener('selectionchange', aoMudarSelecao);
  }
  function aoMudarSelecao() {
    var s = win.getSelection && win.getSelection();
    if (!s || s.isCollapsed || !selecionado || !selecionado.contains(s.anchorNode)) limparSelecao();
  }
  function selecionar(div) {
    limparSelecao();
    var alvo = div.querySelector('.farma-user-txt') || div.querySelector('.farma-bubble'); if (!alvo) return;
    var bolha = div.querySelector('.farma-bubble') || alvo;
    bolha.classList.add('is-selecionando'); selecionado = bolha;
    win.setTimeout(function () {
      try {
        var s = win.getSelection(), r = doc.createRange(); r.selectNodeContents(alvo); s.removeAllRanges(); s.addRange(r);
      } catch (_) {}
      doc.addEventListener('selectionchange', aoMudarSelecao);
    }, 30);
  }

  var editando = null, aviso_edicao = null;
  function mostrarEdicao(sim) {
    if (!aviso_edicao) {
      var box = $('farma-box'); if (!box) return;
      aviso_edicao = mk('div', 'farma-editando'); aviso_edicao.setAttribute('role', 'status');
      aviso_edicao.innerHTML = '<span class="farma-editando-ico">' + ICO.editar + '</span><span class="farma-editando-txt"><strong></strong><small></small></span>';
      aviso_edicao.querySelector('strong').textContent = T('Editando mensagem');
      aviso_edicao.querySelector('small').textContent = T('As respostas seguintes serão refeitas.');
      var x = mk('button', 'farma-editando-x'); x.type = 'button'; x.setAttribute('aria-label', T('Cancelar edição')); x.title = T('Cancelar edição');
      x.innerHTML = ico('<path d="M7 7l10 10M17 7L7 17"></path>');
      x.addEventListener('click', cancelarEdicao);
      x.addEventListener('pointerdown', function (e) { e.preventDefault(); });
      aviso_edicao.appendChild(x);
      box.insertBefore(aviso_edicao, box.firstChild);
    }
    aviso_edicao.hidden = !sim;
  }
  function editar(div) {
    if (ocupada()) return;
    var t = textoDe(div); if (!t.trim()) return;
    editando = { div: div };
    mostrarEdicao(true);
    if (win.FarmaBarra && win.FarmaBarra.definirTexto) win.FarmaBarra.definirTexto(t);
    div.classList.add('is-editando');
  }
  function cancelarEdicao() {
    if (editando && editando.div) editando.div.classList.remove('is-editando');
    var antes = editando; editando = null; mostrarEdicao(false);
    var inp = $('farma-input');
    if (antes && inp && win.FarmaBarra && win.FarmaBarra.definirTexto) win.FarmaBarra.definirTexto('');
  }
  // chamado por farmacia-barra.js logo antes de enviar: se for uma edição, some a mensagem antiga e tudo o que veio depois
  function aoEnviar() {
    if (!editando) return;
    var div = editando.div; editando = null; mostrarEdicao(false);
    if (!div || !div.isConnected) return;
    var tirar = [div], n = div.nextElementSibling;
    while (n) { if (n.classList.contains('farma-msg')) tirar.push(n); n = n.nextElementSibling; }
    var ks = tirar.map(function (d) { return d.getAttribute('data-k'); }).filter(Boolean);
    try { if (win.FarmaVisual && win.FarmaVisual.removerMsgs) win.FarmaVisual.removerMsgs(ks); } catch (_) {}
    tirar.forEach(function (d) { d.remove(); });
    var chips = $('farma-chips'); if (chips) chips.innerHTML = '';
  }

  function apagar(div) {
    if (ocupada() || !div.isConnected) return;
    var grupo = grupoDe(div), depois = grupo[grupo.length - 1].nextSibling;
    var ks = grupo.map(function (d) { return d.getAttribute('data-k'); }).filter(Boolean);
    var tiradas = [];
    try { tiradas = (win.FarmaVisual && win.FarmaVisual.removerMsgs) ? win.FarmaVisual.removerMsgs(ks) : []; } catch (_) {}
    if (editando && grupo.indexOf(editando.div) >= 0) cancelarEdicao();
    grupo.forEach(function (d) { d.remove(); });
    var ultima = !depois || !(depois.classList && depois.classList.contains('farma-msg'));
    var chips = $('farma-chips'), chipsAntes = chips ? chips.innerHTML : '';
    if (ultima && chips) chips.innerHTML = '';
    try { if (win.FarmacIA && win.FarmacIA.show) win.FarmacIA.show(); } catch (_) {}
    aviso(T('Mensagem apagada'), {
      label: T('Desfazer'),
      onClick: function () {
        var c = mensagens(); if (!c) return;
        var ref = depois && depois.parentNode === c ? depois : null;
        grupo.forEach(function (d) { c.insertBefore(d, ref); });
        try { if (win.FarmaVisual && win.FarmaVisual.reinserirMsgs) win.FarmaVisual.reinserirMsgs(tiradas); } catch (_) {}
        if (ultima && chips) chips.innerHTML = chipsAntes;
        try { if (win.FarmacIA && win.FarmacIA.show) win.FarmacIA.show(); } catch (_) {}
      }
    });
  }

  /* ---------- gesto: segurar o balão do usuário ---------- */
  var g = null, silenciarAte = 0;
  function bolhaUsuario(alvo) {
    var b = alvo && alvo.closest && alvo.closest('#farma-messages .farma-msg.is-user .farma-bubble');
    return b ? b.closest('.farma-msg') : null;
  }
  function iniciar() {
    var c = mensagens(); if (!c) return;
    c.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      var div = bolhaUsuario(e.target); if (!div) return;
      if (e.target.closest('.farma-bubble.is-selecionando')) return;   // já está selecionando: o toque é do seletor nativo
      g = { div: div, x: e.clientX, y: e.clientY, id: e.pointerId, t: 0 };
      g.t = win.setTimeout(function () { var d = g && g.div; g = null; if (d) { silenciarAte = Date.now() + 700; abrirMenu(d); } }, LONGO_MS);
    });
    var cancelar = function () { if (g) { win.clearTimeout(g.t); g = null; } };
    c.addEventListener('pointermove', function (e) { if (g && e.pointerId === g.id && Math.hypot(e.clientX - g.x, e.clientY - g.y) > TOLERANCIA) cancelar(); });
    c.addEventListener('pointerup', cancelar); c.addEventListener('pointercancel', cancelar);
    c.addEventListener('scroll', cancelar, { passive: true });
    // botão direito (computador) ou o toque longo que o Android converte em "contextmenu"
    c.addEventListener('contextmenu', function (e) {
      var div = bolhaUsuario(e.target); if (!div) return;
      if (e.target.closest('.farma-bubble.is-selecionando')) return;
      e.preventDefault(); cancelar();
      if (!menu && Date.now() > silenciarAte) abrirMenu(div);
    });
    // teclado: o balão do usuário recebe foco; Enter, Espaço ou a tecla de menu abrem as opções
    c.addEventListener('keydown', function (e) {
      var b = e.target.closest && e.target.closest('.farma-msg.is-user .farma-bubble'); if (!b) return;
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) { e.preventDefault(); abrirMenu(b.closest('.farma-msg')); }
    });
    var marcar = function (no) {
      Array.prototype.forEach.call(no.querySelectorAll ? no.querySelectorAll('.farma-msg.is-user .farma-bubble:not([data-fm-pop])') : [], function (b) {
        b.setAttribute('data-fm-pop', '1'); b.tabIndex = 0; b.setAttribute('aria-haspopup', 'menu');
        b.setAttribute('aria-label', T('Sua mensagem') + ': ' + (b.textContent || '').slice(0, 80) + '. ' + T('Segure para abrir as opções.'));
      });
    };
    marcar(c);
    new win.MutationObserver(function (ms) { ms.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes, function (n) { if (n.nodeType === 1) marcar(n.matches && n.matches('.farma-msg') ? n.parentNode : n); }); }); }).observe(c, { childList: true });
  }

  win.FarmaMensagens = {
    rotuloData: rotuloData, abrirMenu: abrirMenu, fecharMenu: fechar, apagar: apagar, editar: editar, selecionar: selecionar, copiar: copiar,
    aoEnviar: aoEnviar, cancelarEdicao: cancelarEdicao, editando: function () { return !!editando; }
  };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})(window);
