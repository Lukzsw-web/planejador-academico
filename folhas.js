/* folhas.js — folhas (menus que sobem da parte de baixo), caixas centrais, calendário e seletores de números em cilindro.
 * Usado para agendar comunicados, definir a duração das enquetes e filtrar comunicados por dia.
 * Animações curtas (≈ 0,25 s), só transform/opacity, interrompíveis (tocar fora ou arrastar para baixo fecha a qualquer momento)
 * e reduzidas quando o aparelho pede menos movimento. */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
  function svg(path, size) {
    var s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '2.2'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
    if (size) { s.setAttribute('width', size); s.setAttribute('height', size); }
    var p = document.createElementNS(NS, 'path'); p.setAttribute('d', path); s.appendChild(p); return s;
  }
  var X = 'M6 6l12 12M18 6 6 18', LEFT = 'm15 6-6 6 6 6', RIGHT = 'm9 6 6 6-6 6';
  function reduced() { return document.documentElement.classList.contains('no-anim') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function tr(t) { return typeof window.tr === 'function' ? window.tr(t) : t; }
  function btnIcon(path, label, cls) { var b = el('button', 'pf-icon ' + (cls || '')); b.type = 'button'; b.setAttribute('aria-label', label); b.appendChild(svg(path, 22)); return b; }
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var MES3 = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
  // "Agora" em Brasília (UTC−3), como um Date cujos campos locais (dia, hora, minuto) mostram o horário de Brasília.
  function agoraCampos() { var n = new Date(), b = new Date(n.getTime() + n.getTimezoneOffset() * 60000 - 180 * 60000); return new Date(b.getFullYear(), b.getMonth(), b.getDate(), b.getHours(), b.getMinutes(), 0, 0); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }

  /* ---------- folha / caixa ---------- */
  var openCount = 0;
  function abrir(opt) {
    opt = opt || {};
    var dialog = opt.tipo === 'caixa';
    var layer = el('div', 'pf-layer' + (dialog ? ' is-dialog' : ''));
    var back = el('div', 'pf-back');
    var panel = el('div', 'pf-panel'); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.tabIndex = -1;
    if (opt.rotulo) panel.setAttribute('aria-label', opt.rotulo);
    var body = el('div', 'pf-body'); panel.appendChild(body);
    layer.appendChild(back); layer.appendChild(panel); document.body.appendChild(layer);
    var closed = false, anchor = document.activeElement, dur = reduced() ? 1 : (dialog ? 200 : 280);
    openCount++;
    function setBody(node) { body.textContent = ''; body.appendChild(node); }
    if (opt.conteudo) setBody(opt.conteudo);
    // abre: sobe de baixo (folha) ou cresce do centro (caixa)
    panel.style.transform = dialog ? 'scale(.92)' : 'translateY(105%)'; panel.style.opacity = dialog ? '0' : '1'; back.style.opacity = '0';
    void panel.offsetWidth;
    var ease = dialog ? 'cubic-bezier(.2,.9,.3,1)' : 'cubic-bezier(.22,1,.36,1)';
    panel.style.transition = 'transform ' + dur + 'ms ' + ease + ', opacity ' + Math.round(dur * .8) + 'ms ease';
    back.style.transition = 'opacity ' + dur + 'ms ease';
    requestAnimationFrame(function () { panel.style.transform = 'none'; panel.style.opacity = '1'; back.style.opacity = '1'; });
    setTimeout(function () { try { panel.focus({ preventScroll: true }); } catch (_) {} }, dur);

    function fechar(motivo) {
      if (closed) return; closed = true; openCount--;
      var d = reduced() ? 1 : (dialog ? 140 : 210);
      panel.style.transition = 'transform ' + d + 'ms cubic-bezier(.4,0,1,1), opacity ' + d + 'ms ease'; back.style.transition = 'opacity ' + d + 'ms ease';
      panel.style.transform = dialog ? 'scale(.94)' : 'translateY(105%)'; panel.style.opacity = dialog ? '0' : '1'; back.style.opacity = '0';
      document.removeEventListener('keydown', onKey, true);
      setTimeout(function () { layer.remove(); if (anchor && anchor.focus && anchor.isConnected) { try { anchor.focus({ preventScroll: true }); } catch (_) {} } if (opt.aoFechar) opt.aoFechar(motivo || 'fora'); }, d + 20);
    }
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); fechar('esc'); } }
    document.addEventListener('keydown', onKey, true);
    back.addEventListener('pointerdown', function (e) { e.preventDefault(); fechar('fora'); });
    if (dialog) layer.addEventListener('pointerdown', function (e) { if (e.target === layer) fechar('fora'); });

    // arrastar para baixo fecha a folha (a partir do topo dela)
    if (!dialog) {
      var g = null;
      panel.addEventListener('pointerdown', function (e) {
        if (e.target.closest('.pf-wheel, button, input, textarea, select, a')) return;
        g = { id: e.pointerId, y0: e.clientY, dy: 0, t0: performance.now() };
      });
      panel.addEventListener('pointermove', function (e) {
        if (!g || e.pointerId !== g.id) return;
        g.dy = Math.max(0, e.clientY - g.y0);
        if (g.dy > 4 && !g.on) { g.on = true; panel.setPointerCapture(e.pointerId); panel.style.transition = 'none'; }
        if (g.on) { panel.style.transform = 'translateY(' + g.dy + 'px)'; back.style.opacity = String(Math.max(0, 1 - g.dy / 420)); }
      });
      function end(e) {
        if (!g || (e && e.pointerId !== g.id)) return;
        var d = g.dy, v = d / Math.max(1, performance.now() - g.t0), on = g.on; g = null;
        if (!on) return;
        if (d > 90 || v > .6) fechar('arraste');
        else { panel.style.transition = 'transform .2s cubic-bezier(.22,1,.36,1)'; back.style.transition = 'opacity .2s ease'; panel.style.transform = 'none'; back.style.opacity = '1'; }
      }
      panel.addEventListener('pointerup', end); panel.addEventListener('pointercancel', end);
    }
    // troca o conteúdo com um deslize curto (de uma etapa para a outra)
    function trocar(node, dir) {
      if (closed) return;
      var d = reduced() ? 1 : 170, old = body;
      var novo = el('div', 'pf-body'); novo.appendChild(node);
      old.style.transition = 'transform ' + d + 'ms ease, opacity ' + d + 'ms ease'; old.style.position = 'absolute'; old.style.inset = '0 0 auto 0';
      novo.style.transform = 'translateX(' + (dir === 'voltar' ? '-' : '') + '28px)'; novo.style.opacity = '0';
      panel.appendChild(novo); void novo.offsetWidth;
      novo.style.transition = 'transform ' + d + 'ms cubic-bezier(.22,1,.36,1), opacity ' + d + 'ms ease';
      old.style.transform = 'translateX(' + (dir === 'voltar' ? '' : '-') + '28px)'; old.style.opacity = '0';
      novo.style.transform = 'none'; novo.style.opacity = '1';
      body = novo;
      setTimeout(function () { old.remove(); novo.style.transition = ''; novo.style.transform = ''; novo.style.opacity = ''; }, d + 20);
    }
    return { el: panel, fechar: fechar, trocar: trocar, setBody: setBody, get aberta() { return !closed; } };
  }

  /* ---------- calendário ---------- */
  function calendario(opt) {
    opt = opt || {};
    var hoje = agoraCampos(); hoje.setHours(0, 0, 0, 0);
    var min = opt.min ? new Date(opt.min) : null, max = opt.max ? new Date(opt.max) : null;
    if (min) min.setHours(0, 0, 0, 0); if (max) max.setHours(0, 0, 0, 0);
    var sel = opt.selecionado ? new Date(opt.selecionado) : null; if (sel) sel.setHours(0, 0, 0, 0);
    var mostra = new Date((sel || (min && min > hoje ? min : (max && max < hoje ? max : hoje))).getFullYear(), (sel || (min && min > hoje ? min : (max && max < hoje ? max : hoje))).getMonth(), 1);
    var marcados = opt.marcados || null;
    var wrap = el('div', 'pf-cal');
    var head = el('div', 'pf-head'); head.appendChild(el('h3', 'pf-title', tr(opt.titulo || 'Escolher data')));
    var xb = btnIcon(X, tr('Fechar'), 'pf-x'); head.appendChild(xb); wrap.appendChild(head); wrap.appendChild(el('div', 'pf-rule'));
    var bar = el('div', 'pf-monthbar'), label = el('span', 'pf-month'), nav = el('div', 'pf-nav');
    var prev = btnIcon(LEFT, tr('Mês anterior')), next = btnIcon(RIGHT, tr('Próximo mês'));
    nav.appendChild(prev); nav.appendChild(next); bar.appendChild(label); bar.appendChild(nav); wrap.appendChild(bar);
    var dow = el('div', 'pf-dow'); ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].forEach(function (d) { dow.appendChild(el('span', '', d)); }); wrap.appendChild(dow);
    var gridBox = el('div', 'pf-gridbox'), grid = el('div', 'pf-grid', ''); gridBox.appendChild(grid); wrap.appendChild(gridBox);
    var ok = el('button', 'pf-cta', tr(opt.botao || 'Próximo')); ok.type = 'button'; ok.disabled = !sel; wrap.appendChild(ok);
    var extra = null;
    if (opt.limpar) { extra = el('button', 'pf-link', tr(opt.limpar)); extra.type = 'button'; wrap.appendChild(extra); }

    function monthKey(d) { return d.getFullYear() * 12 + d.getMonth(); }
    function fora(d) { return (min && d < min) || (max && d > max); }
    function desenha(dir) {
      var novo = el('div', 'pf-grid'), y = mostra.getFullYear(), m = mostra.getMonth();
      label.textContent = MESES[m] + ' de ' + y;
      var first = new Date(y, m, 1).getDay(), dias = new Date(y, m + 1, 0).getDate();
      for (var i = 0; i < first; i++) novo.appendChild(el('span', 'pf-blank'));
      for (var d = 1; d <= dias; d++) {
        var dt = new Date(y, m, d), b = el('button', 'pf-day'); b.type = 'button'; b.textContent = String(d); b.dataset.d = ymd(dt);
        if (fora(dt)) { b.disabled = true; b.classList.add('is-off'); }
        if (+dt === +hoje) b.classList.add('is-today');
        if (sel && +dt === +sel) { b.classList.add('is-on'); b.setAttribute('aria-pressed', 'true'); }
        if (marcados && marcados[ymd(dt)]) b.classList.add('has-dot');
        b.setAttribute('aria-label', d + ' de ' + MESES[m] + ' de ' + y);
        novo.appendChild(b);
      }
      var velho = gridBox.firstChild;
      if (dir && velho && !reduced()) {
        novo.style.position = 'absolute'; novo.style.inset = '0 0 auto 0'; novo.style.opacity = '0'; novo.style.transform = 'translateX(' + (dir > 0 ? '' : '-') + '24px)';
        gridBox.appendChild(novo); void novo.offsetWidth;
        velho.style.transition = novo.style.transition = 'transform .18s ease, opacity .18s ease';
        velho.style.opacity = '0'; velho.style.transform = 'translateX(' + (dir > 0 ? '-' : '') + '24px)'; novo.style.opacity = '1'; novo.style.transform = 'none';
        setTimeout(function () { velho.remove(); novo.style.position = ''; novo.style.inset = ''; novo.style.transition = ''; novo.style.transform = ''; }, 200);
      } else { gridBox.textContent = ''; gridBox.appendChild(novo); }
      grid = novo;
      prev.disabled = !!(min && monthKey(mostra) <= monthKey(min)); next.disabled = !!(max && monthKey(mostra) >= monthKey(max));
    }
    prev.addEventListener('click', function () { mostra = new Date(mostra.getFullYear(), mostra.getMonth() - 1, 1); desenha(-1); });
    next.addEventListener('click', function () { mostra = new Date(mostra.getFullYear(), mostra.getMonth() + 1, 1); desenha(1); });
    gridBox.addEventListener('click', function (e) {
      var b = e.target.closest('.pf-day'); if (!b || b.disabled) return;
      var p = b.dataset.d.split('-'); sel = new Date(+p[0], +p[1] - 1, +p[2]);
      gridBox.querySelectorAll('.pf-day.is-on').forEach(function (n) { n.classList.remove('is-on'); n.removeAttribute('aria-pressed'); });
      b.classList.add('is-on'); b.setAttribute('aria-pressed', 'true'); ok.disabled = false;
    });
    ok.addEventListener('click', function () { if (sel) opt.aoEscolher(new Date(sel)); });
    if (extra) extra.addEventListener('click', function () { if (opt.aoLimpar) opt.aoLimpar(); });
    xb.addEventListener('click', function () { if (opt.aoFechar) opt.aoFechar(); });
    desenha(0);
    return wrap;
  }

  /* ---------- cilindro de números ---------- */
  function cilindro(opt) {
    var n = opt.max - opt.min + 1, H = opt.altura || 44, rows = opt.linhas || 3, loop = !!opt.loop && n > 6, pad = opt.pad !== false;
    var box = el('div', 'pf-wheel'); box.style.height = (H * rows) + 'px'; box.style.setProperty('--h', H + 'px');
    var scroller = el('ul', 'pf-wheel-list'); scroller.tabIndex = 0; scroller.setAttribute('role', 'spinbutton'); scroller.setAttribute('aria-label', opt.rotulo || '');
    scroller.setAttribute('aria-valuemin', opt.min); scroller.setAttribute('aria-valuemax', opt.max);
    var reps = loop ? 5 : 1, items = [], edge = ((rows - 1) / 2) * H;
    scroller.style.paddingTop = scroller.style.paddingBottom = edge + 'px';
    for (var r = 0; r < reps; r++) for (var i = 0; i < n; i++) {
      var li = el('li', 'pf-wheel-item', pad ? p2(opt.min + i) : String(opt.min + i)); li.style.height = H + 'px'; li.dataset.v = String(opt.min + i); scroller.appendChild(li); items.push(li);
    }
    box.appendChild(scroller); box.appendChild(el('div', 'pf-wheel-band'));
    var valor = Math.min(opt.max, Math.max(opt.min, opt.valor == null ? opt.min : opt.valor)), raf = 0, idle = 0, mute = false;
    function idxToTop(idx) { return idx * H; }
    function atual() { var idx = Math.round(scroller.scrollTop / H); idx = Math.max(0, Math.min(items.length - 1, idx)); return { idx: idx, v: opt.min + (idx % n) }; }
    function estilo() {
      raf = 0; var c = scroller.scrollTop / H, lo = Math.max(0, Math.floor(c - rows)), hi = Math.min(items.length - 1, Math.ceil(c + rows));
      for (var i = lo; i <= hi; i++) {
        var d = i - c, a = Math.min(Math.abs(d), 2.2);
        items[i].style.transform = 'rotateX(' + (-d * 26).toFixed(1) + 'deg) scale(' + (1 - a * .09).toFixed(3) + ')';
        items[i].style.opacity = String(Math.max(.12, 1 - a * .42).toFixed(2));
      }
    }
    function ir(v, suave) {
      var idx = (loop ? n * 2 : 0) + (v - opt.min);
      if (suave && !reduced()) scroller.scrollTo({ top: idxToTop(idx), behavior: 'smooth' }); else scroller.scrollTop = idxToTop(idx);
      estilo();
    }
    function mudou() {
      var a = atual(); if (a.v !== valor) { valor = a.v; scroller.setAttribute('aria-valuenow', valor); if (opt.aoMudar) opt.aoMudar(valor); }
    }
    scroller.addEventListener('scroll', function () {
      if (!raf) raf = requestAnimationFrame(estilo);
      if (mute) return; mudou();
      clearTimeout(idle);
      idle = setTimeout(function () {   // no laço, volta discretamente ao bloco do meio para nunca "acabar"
        if (!loop) return; var a = atual(), alvo = (n * 2) + (a.idx % n);
        if (a.idx < n || a.idx >= n * 4) { mute = true; scroller.style.scrollSnapType = 'none'; scroller.scrollTop = idxToTop(alvo); scroller.style.scrollSnapType = ''; setTimeout(function () { mute = false; }, 30); }
      }, 140);
    }, { passive: true });
    scroller.addEventListener('click', function (e) { var li = e.target.closest('.pf-wheel-item'); if (!li) return; var a = atual(); var i = items.indexOf(li); scroller.scrollTo({ top: idxToTop(i), behavior: reduced() ? 'auto' : 'smooth' }); });
    scroller.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0; if (!d) return; e.preventDefault();
      var a = atual(); scroller.scrollTo({ top: idxToTop(Math.max(0, Math.min(items.length - 1, a.idx + d))), behavior: reduced() ? 'auto' : 'smooth' });
    });
    // entrada: os números descem de cima até parar no valor (como um cilindro girando)
    box.iniciar = function () {
      var start = Math.max(opt.min, valor - 4), alvoIdx = (loop ? n * 2 : 0) + (valor - opt.min);
      scroller.style.scrollSnapType = 'none'; scroller.scrollTop = idxToTop((loop ? n * 2 : 0) + (start - opt.min)); estilo();
      if (reduced()) { scroller.scrollTop = idxToTop(alvoIdx); estilo(); scroller.style.scrollSnapType = ''; return; }
      var t0 = performance.now(), from = scroller.scrollTop, to = idxToTop(alvoIdx), D = 420;
      mute = true;
      (function passo(t) {
        var k = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - k, 3);
        scroller.scrollTop = from + (to - from) * e; estilo();
        if (k < 1) requestAnimationFrame(passo); else { scroller.style.scrollSnapType = ''; mute = false; scroller.setAttribute('aria-valuenow', valor); }
      })(t0);
    };
    box.valor = function () { return valor; };
    box.definir = function (v) { valor = v; ir(v, false); };
    scroller.setAttribute('aria-valuenow', valor);
    return box;
  }

  /* ---------- horário (hora : minuto) ---------- */
  function horario(opt) {
    var base = opt.data ? new Date(opt.data) : agoraCampos(); var wrap = el('div', 'pf-time');
    var head = el('div', 'pf-head is-center'), back = btnIcon(LEFT, tr('Voltar'), 'pf-x'), x = btnIcon(X, tr('Fechar'), 'pf-x');
    head.appendChild(back); head.appendChild(el('h3', 'pf-title', tr('Selecione um horário'))); head.appendChild(x); wrap.appendChild(head); wrap.appendChild(el('div', 'pf-rule'));
    var info = el('p', 'pf-info'); info.setAttribute('aria-live', 'polite'); wrap.appendChild(info);
    var hh = base.getHours(), mm = base.getMinutes();
    var row = el('div', 'pf-wheels'); var wh = cilindro({ min: 0, max: 23, valor: hh, loop: true, rotulo: tr('Hora'), aoMudar: function (v) { hh = v; atualiza(); } });
    var wm = cilindro({ min: 0, max: 59, valor: mm, loop: true, rotulo: tr('Minuto'), aoMudar: function (v) { mm = v; atualiza(); } });
    row.appendChild(wh); row.appendChild(el('span', 'pf-colon', ':')); row.appendChild(wm); wrap.appendChild(row);
    wrap.appendChild(el('p', 'pf-tz', tr('Horário de Brasília')));
    var ok = el('button', 'pf-cta', tr(opt.botao || 'Definir agendamento')); ok.type = 'button'; wrap.appendChild(ok);
    function dataFinal() { var d = new Date(base); d.setHours(hh, mm, 0, 0); return d; }
    function atualiza() {
      var d = dataFinal(), futuro = d.getTime() > agoraCampos().getTime() + 60000;
      info.textContent = futuro ? tr('O seu post será enviado em') + ' ' + d.getDate() + ' de ' + MES3[d.getMonth()] + ' de ' + d.getFullYear() + ' ' + tr('às') + ' ' + p2(hh) + ':' + p2(mm) + '.' : tr('Escolha um horário no futuro.');
      info.classList.toggle('is-warn', !futuro); ok.disabled = !futuro;
    }
    ok.addEventListener('click', function () { opt.aoEscolher(dataFinal()); });
    back.addEventListener('click', function () { if (opt.aoVoltar) opt.aoVoltar(); }); x.addEventListener('click', function () { if (opt.aoFechar) opt.aoFechar(); });
    atualiza(); wrap.iniciar = function () { wh.iniciar(); wm.iniciar(); };
    return wrap;
  }

  /* ---------- duração da enquete ---------- */
  function duracao(opt) {
    var seg = Math.max(60, opt.segundos || 86400), d = Math.floor(seg / 86400), h = Math.floor((seg % 86400) / 3600), m = Math.floor((seg % 3600) / 60);
    var wrap = el('div', 'pf-dur'); wrap.appendChild(el('h3', 'pf-title pf-dur-title', tr('Definir duração')));
    var cols = el('div', 'pf-dur-cols');
    function col(nome, max, v, set) {
      var c = el('div', 'pf-dur-col'); c.appendChild(el('span', 'pf-dur-label', tr(nome)));
      var w = cilindro({ min: 0, max: max, valor: v, linhas: 5, altura: 40, pad: false, loop: false, rotulo: tr(nome), aoMudar: function (x) { set(x); checa(); } }); c.appendChild(w); cols.appendChild(c); return w;
    }
    var w1 = col('Dias', 7, d, function (x) { d = x; }), w2 = col('Horas', 23, h, function (x) { h = x; }), w3 = col('Min', 59, m, function (x) { m = x; });
    wrap.appendChild(cols);
    var foot = el('div', 'pf-dur-foot'), aviso = el('span', 'pf-dur-warn'), ok = el('button', 'pf-cta is-small', tr('Definir')); ok.type = 'button'; foot.appendChild(aviso); foot.appendChild(ok); wrap.appendChild(foot);
    function checa() { var s = d * 86400 + h * 3600 + m * 60, bom = s >= 60; ok.disabled = !bom; aviso.textContent = bom ? '' : tr('Mínimo de 1 minuto.'); }
    ok.addEventListener('click', function () { opt.aoDefinir(d * 86400 + h * 3600 + m * 60); });
    checa(); wrap.iniciar = function () { w1.iniciar(); w2.iniciar(); w3.iniciar(); };
    return wrap;
  }
  function textoDuracao(seg) {
    var d = Math.floor(seg / 86400), h = Math.floor((seg % 86400) / 3600), m = Math.floor((seg % 3600) / 60), p = [];
    if (d) p.push(d + (d === 1 ? ' dia' : ' dias')); if (h) p.push(h + (h === 1 ? ' hora' : ' horas')); if (m) p.push(m + (m === 1 ? ' minuto' : ' minutos'));
    return p.join(' ') || '0 minuto';
  }

  /* ---------- fluxos prontos ---------- */
  // Escolher data e hora de uma publicação: calendário → horário (mesma folha, troca com deslize)
  function agendar(opt) {
    opt = opt || {}; var f = abrir({ rotulo: tr('Agendar post'), aoFechar: opt.aoFechar }), data = opt.inicial ? new Date(opt.inicial) : null, cal;
    function etapaData() {
      cal = calendario({ titulo: 'Agendar post', botao: 'Próximo', min: agoraCampos(), selecionado: data, limpar: opt.inicial ? 'Remover agendamento' : null,
        aoEscolher: function (d) { data = d; etapaHora(); }, aoFechar: function () { f.fechar('x'); }, aoLimpar: function () { f.fechar('limpar'); if (opt.aoLimpar) opt.aoLimpar(); } });
      return cal;
    }
    function etapaHora() {
      var base = new Date(data); var pad = opt.inicial ? new Date(opt.inicial) : new Date(agoraCampos().getTime() + 3600000); base.setHours(pad.getHours(), pad.getMinutes(), 0, 0);
      var t = horario({ data: base, aoVoltar: function () { f.trocar(etapaData(), 'voltar'); }, aoFechar: function () { f.fechar('x'); },
        aoEscolher: function (d) { f.fechar('ok'); opt.aoEscolher(d); } });
      f.trocar(t, 'ir'); setTimeout(function () { t.iniciar(); }, 140);
    }
    f.setBody(etapaData()); return f;
  }
  function escolherData(opt) {   // só o calendário (filtro por dia)
    var f = abrir({ rotulo: tr(opt.titulo || 'Escolher data'), aoFechar: opt.aoFechar });
    f.setBody(calendario({ titulo: opt.titulo || 'Escolher data', botao: opt.botao || 'Ver comunicados', max: opt.max, min: opt.min, selecionado: opt.selecionado, marcados: opt.marcados, limpar: opt.limpar,
      aoEscolher: function (d) { f.fechar('ok'); opt.aoEscolher(d); }, aoFechar: function () { f.fechar('x'); }, aoLimpar: function () { f.fechar('limpar'); if (opt.aoLimpar) opt.aoLimpar(); } }));
    return f;
  }
  function escolherDuracao(opt) {
    var f = abrir({ tipo: 'caixa', rotulo: tr('Definir duração'), aoFechar: opt.aoFechar }), w = duracao({ segundos: opt.segundos, aoDefinir: function (s) { f.fechar('ok'); opt.aoDefinir(s); } });
    f.setBody(w); setTimeout(function () { w.iniciar(); }, 120); return f;
  }
  function menu(opt) {   // lista curta de ações (ex.: foto da galeria / da câmera)
    var f = abrir({ rotulo: opt.titulo }), w = el('div', 'pf-menu'); w.appendChild(el('h3', 'pf-title', tr(opt.titulo || '')));
    opt.itens.forEach(function (it) { var b = el('button', 'pf-menu-item'); b.type = 'button'; if (it.icone) b.appendChild(it.icone); b.appendChild(el('span', '', tr(it.texto))); b.addEventListener('click', function () { f.fechar('ok'); it.fazer(); }); w.appendChild(b); });
    f.setBody(w); return f;
  }
  window.PAFolhas = { abrir: abrir, agendar: agendar, escolherData: escolherData, escolherDuracao: escolherDuracao, menu: menu, textoDuracao: textoDuracao, ymd: ymd, agoraCampos: agoraCampos, _cilindro: cilindro };
})();
