/* perfil.js — aba Perfil da dock: cabeçalho (foto, nome), Faltômetro e Grade Atual.
 *
 * Reaproveita o que já existe, sem duplicar:
 *  - foto, nome, período e turno: window.UserProfile e as classes .profile-avatar (applyProfilePhoto pinta todas);
 *  - editor de perfil e Configurações: showSettingsView / activateBottomTab (a página 'modal-settings' continua a mesma);
 *  - grade atual: chave planejador_grade_atual_v1 e FarmaMenu.abrirGrade (mesmo editor do "Meu perfil");
 *  - catálogo: disciplinas.js é SÓ LIDO (códigos, nomes, cargas horárias). Nada dele é alterado.
 * Dados novos (só neste aparelho): planejador_faltas_v1 = { v:1, d:{ [codigo]: { f:['AAAA-MM-DD',...], i:'08:00', e:'10:00' } } } (i/e = início e fim da aula).
 *
 * Regra do Faltômetro: reprova-se ao atingir 25% da carga horária em horas faltadas (ex.: 60 h → 15 h). Cada falta vale a
 * duração da aula que o aluno informa (fim − início); sem horário, 2 h. Presença = 100% − horas faltadas ÷ carga horária.
 */
(function () {
  'use strict';
  var win = window, doc = document;
  var KEY = 'planejador_faltas_v1', GRADE_KEY = 'planejador_grade_atual_v1';
  var MIN_PADRAO = 120, MIN_MIN = 15, MIN_MAX = 480, MAX_FALTAS = 200;   // duração padrão de uma falta: 2 h, até o aluno informar o horário

  /* ---------- utilidades ---------- */
  function ler(k) { try { return win.localStorage.getItem(k); } catch (_) { return null; } }
  function gravar(k, v) { try { win.localStorage.setItem(k, v); return true; } catch (_) { return false; } }
  function tr(s, p) { try { return typeof T === 'function' ? T(s, p) : s; } catch (_) { return s; } }
  function mk(tag, cls, txt, attrs) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    return e;
  }
  function $(id) { return doc.getElementById(id); }
  function semAnim() {
    try { if (typeof animationsOff === 'function' && animationsOff()) return true; } catch (_) {}
    try { return !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (_) { return false; }
  }
  function svg(path, cls) {
    return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';
  }
  var ICO = { chev: '<path d="m9 6 6 6-6 6"></path>', back: '<path d="m15 6-6 6 6 6"></path>', x: '<path d="M6 6l12 12M18 6 6 18"></path>', minus: '<path d="M5 12h14"></path>', plus: '<path d="M12 5v14M5 12h14"></path>', cal: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"></rect><path d="M8 3v4M16 3v4M3.5 10h17"></path>' };

  /* ---------- catálogo (somente leitura) ---------- */
  function catalogo() { try { return typeof disciplinas !== 'undefined' && Array.isArray(disciplinas) ? disciplinas : []; } catch (_) { return []; } }
  function porCodigo(cod) { var c = catalogo(); for (var i = 0; i < c.length; i++) if (c[i].codigo === cod) return c[i]; return null; }
  function nomeDe(d) { try { return typeof formatName === 'function' ? formatName(d) : d.nome; } catch (_) { return d.nome; } }
  function horasDe(d) { try { return typeof hoursOf === 'function' ? hoursOf(d) : (d.ch || (d.cred || 4) * 15); } catch (_) { return d.ch || 60; } }
  function credDe(d) { try { return typeof creditsOf === 'function' ? creditsOf(d) : (d.cred || 4); } catch (_) { return d.cred || 4; } }
  function ehCond(d) { try { return typeof periodIsCond === 'function' ? !!periodIsCond(d.periodo) : false; } catch (_) { return false; } }

  /* ---------- armazenamento das faltas ---------- */
  var dados = { v: 1, d: {} };
  function dataValida(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var p = s.split('-'), dt = new Date(+p[0], +p[1] - 1, +p[2]);
    return dt.getFullYear() === +p[0] && dt.getMonth() === +p[1] - 1 && dt.getDate() === +p[2];
  }
  function carregar() {
    var raw; try { raw = JSON.parse(ler(KEY) || '{}'); } catch (_) { raw = {}; }
    var out = { v: 1, d: {} };
    var src = raw && typeof raw === 'object' && raw.d && typeof raw.d === 'object' ? raw.d : {};
    Object.keys(src).forEach(function (cod) {
      var it = src[cod]; if (!it || typeof it !== 'object' || !porCodigo(cod)) return;
      var f = Array.isArray(it.f) ? it.f.filter(dataValida).slice(0, MAX_FALTAS) : [];
      var ini = horaValida(it.i) ? it.i : '', fim = horaValida(it.e) ? it.e : '';
      if (ini && fim && !duracaoOk(ini, fim)) { ini = ''; fim = ''; }
      if (f.length || ini) { var o = { f: f.sort() }; if (ini && fim) { o.i = ini; o.e = fim; } out.d[cod] = o; }
    });
    dados = out;
  }
  function salvar() {
    var vazio = !Object.keys(dados.d).length;
    if (vazio) { try { win.localStorage.removeItem(KEY); } catch (_) {} } else gravar(KEY, JSON.stringify(dados));
  }
  function horaValida(v) { return typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v); }
  function emMin(v) { return +v.slice(0, 2) * 60 + +v.slice(3); }
  function duracaoOk(i, e) { var d = emMin(e) - emMin(i); return d >= MIN_MIN && d <= MIN_MAX; }
  function item(cod) { return dados.d[cod] || { f: [] }; }
  function duracaoMin(it) { return it.i && it.e && duracaoOk(it.i, it.e) ? emMin(it.e) - emMin(it.i) : MIN_PADRAO; }
  function fmtH(min) { var h = Math.round(min / 60 * 100) / 100; return String(h).replace('.', ','); }
  function hoje() { var n = new Date(); return n.getFullYear() + '-' + ('0' + (n.getMonth() + 1)).slice(-2) + '-' + ('0' + n.getDate()).slice(-2); }
  function fmtData(iso) {
    var p = iso.split('-'), dt = new Date(+p[0], +p[1] - 1, +p[2]);
    var dia = ''; try { dia = dt.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''); } catch (_) {}
    return (dia ? dia.charAt(0).toUpperCase() + dia.slice(1) + ', ' : '') + p[2] + '/' + p[1] + '/' + p[0];
  }

  /* ---------- cálculo ---------- */
  // Regra: a carga horária total é H; reprova-se ao atingir 25% de H em horas faltadas. Cada falta vale a duração da aula
  // informada (fim − início); sem horário, 2 h. Ex.: 60 h → limite 15 h; com aulas de 2 h, 7 faltas (14 h) ainda passam e a 8ª (16 h) reprova.
  function calcular(cod) {
    var d = porCodigo(cod); if (!d) return null;
    var it = item(cod), H = horasDe(d), dur = duracaoMin(it), n = it.f.length;
    var descMin = n * dur, limMin = H * 60 * 0.25;
    var faltasPct = Math.min(100, Math.round((descMin / (H * 60)) * 1000) / 10);
    var limite = Math.max(0, Math.ceil(limMin / dur - 1e-9) - 1);   // maior nº de faltas que ainda fica abaixo de 25%
    var restam = limite - n;
    var estado = descMin >= limMin - 1e-9 ? 'out' : (restam <= 0 ? 'edge' : 'ok');
    return { codigo: cod, horas: H, duracaoMin: dur, horarioInformado: !!(it.i && it.e && duracaoOk(it.i, it.e)), inicio: it.i || '', fim: it.e || '', faltas: n, horasFaltadas: descMin / 60, limiteHoras: limMin / 60, faltasPct: faltasPct, presenca: Math.round((100 - faltasPct) * 10) / 10, limite: limite, restam: restam, estado: estado, datas: it.f.slice() };
  }
  function registrar(cod, iso) {
    if (!porCodigo(cod) || !calcular(cod).horarioInformado) return false;   // sem horário da aula não há conversão em horas
    var data = iso && dataValida(iso) ? iso : hoje();
    var it = dados.d[cod] || (dados.d[cod] = { f: [] });
    if (it.f.length >= MAX_FALTAS) return false;
    it.f.push(data); it.f.sort(); salvar(); return true;
  }
  function removerFalta(cod, iso, indice) {
    var it = dados.d[cod]; if (!it) return;
    var i = it.f.indexOf(iso); if (typeof indice === 'number' && it.f[indice] === iso) i = indice;
    if (i >= 0) it.f.splice(i, 1);
    if (!it.f.length && !it.i) delete dados.d[cod];
    salvar();
  }
  function definirHorario(cod, ini, fim) {
    if (!porCodigo(cod)) return false;
    var it = dados.d[cod] || (dados.d[cod] = { f: [] });
    if (!ini && !fim) { delete it.i; delete it.e; }
    else if (horaValida(ini) && horaValida(fim) && duracaoOk(ini, fim)) { it.i = ini; it.e = fim; }
    else { if (!it.f.length && !it.i) delete dados.d[cod]; return false; }
    if (!it.f.length && !it.i) delete dados.d[cod];
    salvar(); return true;
  }

  /* ---------- cabeçalho ---------- */
  var voltarPerfil = false;
  function atualizarCabecalho() {
    var P = win.UserProfile, nome = P ? P.name() : '';
    var t = $('pf2-name-txt'); if (t) { t.textContent = nome || tr('Sem nome'); t.classList.toggle('is-empty', !nome); }
    var partes = [];
    if (P && P.period()) partes.push(tr('{n}º período', { n: P.period() }));
    if (P && P.shift()) partes.push(tr(P.shift() === 'noturno' ? 'Noturno' : 'Integral'));
    var sub = $('pf2-sub'); if (sub) sub.textContent = partes.length ? partes.join(' · ') : tr('Não informado');
  }
  function abrirEditor() {
    voltarPerfil = true;
    if (typeof activateBottomTab === 'function') activateBottomTab('modal-settings');
    if (typeof showSettingsView === 'function') showSettingsView('profile');
  }
  function abrirConfig() {
    voltarPerfil = false;
    if (typeof activateBottomTab === 'function') activateBottomTab('modal-settings');
  }
  function voltarAoPerfil(view) {
    if (!voltarPerfil) return false;
    voltarPerfil = false;
    if (view !== 'profile') return false;
    if (typeof activateBottomTab === 'function') activateBottomTab('modal-perfil');
    return true;
  }
  /* Banner do perfil: padrão = o das Configurações (banner-ccs.jpg); trocar passa pelo mesmo editor de imagens do site. */
  var BANNER_KEY = 'planejador_banner_v1';
  function bannerValido(v) { return typeof v === 'string' && v.length < 900000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v) ? v : ''; }
  function aplicarBanner() {
    var b = $('modal-perfil') && doc.querySelector('.pf2-band'), v = bannerValido(ler(BANNER_KEY));
    if (b) { b.style.backgroundImage = v ? 'url("' + v + '")' : ''; b.classList.toggle('is-custom', !!v); }
    var r = $('pf2-banner-reset'); if (r) r.hidden = !v;
  }
  function reduzirBanner(blob) {
    var url = URL.createObjectURL(blob), img = new Image();
    img.onload = function () {
      try {
        var w = img.naturalWidth, h = img.naturalHeight, esc = Math.min(1, 1100 / Math.max(w, 1));
        var c = doc.createElement('canvas'); c.width = Math.max(1, Math.round(w * esc)); c.height = Math.max(1, Math.round(h * esc));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        var dados = c.toDataURL('image/jpeg', 0.82);
        if (!bannerValido(dados) || !gravar(BANNER_KEY, dados)) throw new Error('banner');
        aplicarBanner();
      } catch (_) { try { showToast({ text: tr('Não foi possível salvar esse banner.'), mode: 'error' }); } catch (__) {} }
      URL.revokeObjectURL(url);
    };
    img.onerror = function () { URL.revokeObjectURL(url); try { showToast({ text: tr('Não foi possível abrir essa imagem.'), mode: 'error' }); } catch (_) {} };
    img.src = url;
  }
  function trocarBanner() {
    var inp = $('pf2-banner-input'); if (!inp) return;
    if (typeof win.pickImage === 'function') win.pickImage(inp); else inp.click();
  }
  function bannerEscolhido(file) {
    if (!file || !/^image\//.test(file.type)) { try { showToast({ text: tr('Escolha um arquivo de imagem.'), mode: 'error' }); } catch (_) {} return; }
    if (win.EditorImagem && win.EditorImagem.abrir && !win.EditorImagem.aberto()) {
      try {
        // a moldura do editor tem o formato exato do banner: o que está dentro dela é o que aparece
        var band = doc.querySelector('.pf2-band'), r = band ? band.getBoundingClientRect() : null;
        var prop = r && r.width > 0 && r.height > 0 ? Math.min(4, Math.max(1.2, r.width / r.height)) : 1.84;
        win.EditorImagem.abrir(file, { proporcao: prop, aoConfirmar: function (blob) { reduzirBanner(blob || file); }, aoCancelar: function () {} });
        try { showToast({ text: tr('Mova a moldura: o banner mostra exatamente o que estiver dentro dela.') }); } catch (_) {}
        return;
      } catch (_) { /* segue direto */ }
    }
    reduzirBanner(file);
  }
  function trocarFoto() { var b = $('profile-photo-btn'); if (b) b.click(); }

  /* ---------- abas Faltômetro / Grade Atual (botões + arrastar) ---------- */
  var aba = 0, pager, track, ind;
  function larguraPager() { return Math.max(1, pager ? pager.clientWidth : 1); }
  function posicao(i, dx, animar) {
    if (!track) return;
    var w = larguraPager();
    track.style.transition = animar && !semAnim() ? 'transform .28s cubic-bezier(.22,1,.36,1)' : 'none';
    track.style.transform = 'translate3d(' + (-i * w + dx) + 'px,0,0)';
    var p = Math.max(0, Math.min(1, i - dx / w));
    if (ind) { ind.style.transition = animar && !semAnim() ? 'transform .28s cubic-bezier(.22,1,.36,1)' : 'none'; ind.style.transform = 'translate3d(' + (p * 100) + '%,0,0)'; }
  }
  function marcarAba(i) {
    aba = i;
    var tabs = doc.querySelectorAll('.pf2-tab');
    Array.prototype.forEach.call(tabs, function (b, k) {
      var on = k === i; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1;
    });
    [$('pf2-pane-falt'), $('pf2-pane-grade')].forEach(function (p, k) {
      if (!p) return; var on = k === i;
      p.setAttribute('aria-hidden', on ? 'false' : 'true');
      if (on) p.removeAttribute('inert'); else p.setAttribute('inert', '');
    });
  }
  function irParaAba(i, animar) {
    i = i ? 1 : 0; marcarAba(i); posicao(i, 0, animar !== false);
    if (i === 1) renderGrade();
  }
  function ligarAbas() {
    pager = $('pf2-pager'); track = $('pf2-track'); ind = doc.querySelector('.pf2-ind');
    if (!pager || !track) return;
    Array.prototype.forEach.call(doc.querySelectorAll('.pf2-tab'), function (b) {
      b.addEventListener('click', function () { irParaAba(+b.getAttribute('data-pf2-tab')); });
      b.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); var n = e.key === 'ArrowRight' ? 1 : 0; irParaAba(n); var alvo = doc.querySelector('.pf2-tab[data-pf2-tab="' + n + '"]'); if (alvo) alvo.focus(); }
      });
    });
    // Arrastar de lado: o painel acompanha o dedo, pode ser interrompido a qualquer momento e volta se o gesto for curto.
    var g = null;
    function xAtual() { try { var m = new DOMMatrixReadOnly(getComputedStyle(track).transform); return m.m41; } catch (_) { return -aba * larguraPager(); } }
    pager.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.target.closest('input, select, textarea, [data-no-pf2-swipe]')) return;
      var w = larguraPager(), x0 = xAtual();
      track.style.transition = 'none'; track.style.transform = 'translate3d(' + x0 + 'px,0,0)';   // congela a animação em andamento
      g = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, base: x0, w: w, trava: false, dx: 0 };
    });
    pager.addEventListener('pointermove', function (e) {
      if (!g || e.pointerId !== g.id) return;
      var dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.trava) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { g = null; posicao(aba, 0, true); return; }
        if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
        g.trava = true; try { pager.setPointerCapture(e.pointerId); } catch (_) {}
      }
      var x = g.base + dx, min = -g.w, max = 0;
      if (x > max) x = max + (x - max) * 0.3; else if (x < min) x = min + (x - min) * 0.3;   // resistência nas pontas
      g.dx = dx; track.style.transform = 'translate3d(' + x + 'px,0,0)';
      var p = Math.max(0, Math.min(1, -x / g.w)); if (ind) { ind.style.transition = 'none'; ind.style.transform = 'translate3d(' + (p * 100) + '%,0,0)'; }
    });
    function fim(e) {
      if (!g || e.pointerId !== g.id) return;
      var s = g; g = null;
      try { pager.releasePointerCapture(e.pointerId); } catch (_) {}
      if (!s.trava) return;
      var x = s.base + s.dx, p = -x / s.w, v = s.dx / Math.max(1, e.timeStamp - s.t);
      var destino = p > 0.5 ? 1 : 0;
      if (Math.abs(v) > 0.45 && Math.abs(s.dx) > 30) destino = v < 0 ? 1 : 0;
      if (e.type === 'pointercancel') destino = aba;
      // evita o "clique" que o navegador dispara depois de arrastar
      pager.addEventListener('click', function bloquear(ev) { ev.stopPropagation(); ev.preventDefault(); }, { capture: true, once: true });
      win.setTimeout(function () { }, 0);
      irParaAba(destino, true);
    }
    pager.addEventListener('pointerup', fim); pager.addEventListener('pointercancel', fim);
    win.addEventListener('resize', function () { posicao(aba, 0, false); });
    marcarAba(0); posicao(0, 0, false);
  }

  /* ---------- Faltômetro: lista por período (sanfonas) ---------- */
  var abertos = {}, abertosIniciado = false;
  function grupos() {
    var mapa = {}, cond = [], ordem = [];
    catalogo().forEach(function (d) {
      if (ehCond(d)) { cond.push(d); return; }
      var k = String(d.periodo); if (!mapa[k]) { mapa[k] = []; ordem.push(k); } mapa[k].push(d);
    });
    ordem.sort(function (a, b) { return Number(a) - Number(b); });
    var out = ordem.map(function (k) { return { id: 'p' + k, titulo: tr('{n}º Período', { n: k }), itens: mapa[k] }; });
    if (cond.length) out.push({ id: 'cond', titulo: tr('Escolha Condicionada'), itens: cond });
    return out;
  }
  function renderLista() {
    var pane = $('pf2-pane-falt'); if (!pane) return;
    var P = win.UserProfile;
    if (!abertosIniciado) { abertosIniciado = true; var pp = P && P.period(); if (pp) abertos['p' + pp] = true; }
    pane.textContent = '';
    pane.appendChild(mk('p', 'pf2-hint', tr('Escolha uma disciplina para acompanhar suas faltas.')));
    var lista = mk('div', 'pf2-acc-list');
    grupos().forEach(function (g) {
      var sec = mk('div', 'pf2-acc' + (abertos[g.id] ? ' is-open' : ''));
      var total = 0; g.itens.forEach(function (d) { total += item(d.codigo).f.length; });
      var head = mk('button', 'pf2-acc-head', null, { type: 'button', 'aria-expanded': abertos[g.id] ? 'true' : 'false' });
      head.appendChild(mk('span', 'pf2-acc-t', g.titulo));
      if (total) head.appendChild(mk('span', 'pf2-count', String(total)));
      head.insertAdjacentHTML('beforeend', svg(ICO.chev, 'pf2-acc-chev'));
      var corpo = mk('div', 'pf2-acc-body'); var inner = mk('div', 'pf2-acc-inner');
      g.itens.forEach(function (d) {
        var n = item(d.codigo).f.length;
        var row = mk('button', 'pf2-row', null, { type: 'button', 'data-cod': d.codigo });
        var txt = mk('span', 'pf2-row-txt'); txt.appendChild(mk('span', 'pf2-row-name', nomeDe(d))); txt.appendChild(mk('span', 'pf2-row-code', d.codigo));
        row.appendChild(txt);
        if (n && calcular(d.codigo).horarioInformado) { var c = calcular(d.codigo); row.appendChild(mk('span', 'pf2-badge-f is-' + c.estado, n + '/' + c.limite + ' ' + tr(c.limite === 1 ? 'falta' : 'faltas'))); }
        row.insertAdjacentHTML('beforeend', svg(ICO.chev, 'pf2-row-chev'));
        row.addEventListener('click', function () { abrirDetalhe(d.codigo, row); });
        inner.appendChild(row);
      });
      corpo.appendChild(inner);
      head.addEventListener('click', function () {
        var on = !sec.classList.contains('is-open'); sec.classList.toggle('is-open', on); abertos[g.id] = on; head.setAttribute('aria-expanded', on ? 'true' : 'false');
      });
      sec.appendChild(head); sec.appendChild(corpo); lista.appendChild(sec);
    });
    pane.appendChild(lista);
  }

  /* ---------- Faltômetro: detalhe da disciplina ---------- */
  var atual = null, gaugeEls = null, ultimoGatilho = null, rolagemAntes = 0;
  var NS = 'http://www.w3.org/2000/svg';
  function pol(cx, cy, r, pct) { var a = Math.PI * (1 - pct / 100); return [cx + r * Math.cos(a), cy - r * Math.sin(a)]; }
  function criarGauge() {
    // Meia-lua: verde = presenças, vermelho = faltas (do total da carga horária); marca no 75% = limite de frequência.
    var cx = 160, cy = 150, rm = 97, sw = 42;
    var s = doc.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 320 176'); s.setAttribute('class', 'pf2-gauge'); s.setAttribute('role', 'img');
    function add(tag, attrs, parent) { var e = doc.createElementNS(NS, tag); Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); }); (parent || s).appendChild(e); return e; }
    var d = 'M' + (cx - rm) + ' ' + cy + ' A' + rm + ' ' + rm + ' 0 0 1 ' + (cx + rm) + ' ' + cy;
    add('path', { d: d, pathLength: '100', class: 'pf2-g-track', 'stroke-width': sw });
    var ok = add('path', { d: d, pathLength: '100', class: 'pf2-g-ok', 'stroke-width': sw });
    var bad = add('path', { d: d, pathLength: '100', class: 'pf2-g-bad', 'stroke-width': sw });
    var a = pol(cx, cy, rm - sw / 2 - 4, 75), b = pol(cx, cy, rm + sw / 2 + 4, 75);
    add('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: 'pf2-g-lim' });
    [0, 25, 50, 75, 100].forEach(function (v) {
      var p = pol(cx, cy, rm + sw / 2 + 16, v); var t = add('text', { x: p[0], y: p[1] + 4, 'text-anchor': v === 0 ? 'end' : (v === 100 ? 'start' : 'middle'), class: 'pf2-g-lab' }); t.textContent = String(v);
    });
    var g = add('g', { class: 'pf2-g-needle' });
    add('path', { d: 'M' + (cx - 6) + ' ' + cy + ' L' + (cx + rm - 24) + ' ' + (cy - 0.5) + ' L' + (cx - 6) + ' ' + (cy - 7) + ' Z', transform: 'translate(0 3.5)' }, g);
    add('circle', { cx: cx, cy: cy, r: 11, class: 'pf2-g-hub' });
    return { svg: s, needle: g, ok: ok, bad: bad };
  }
  function angulo(pres) { return -180 + Math.max(0, Math.min(100, pres)) * 1.8; }
  function pintarDetalhe(animar) {
    var c = calcular(atual); if (!c || !gaugeEls) return;
    var lib = c.horarioInformado;   // sem o horário da aula não há como converter faltas em horas: o Faltômetro fica travado
    var pres = lib ? c.presenca : 100;
    gaugeEls.svg.classList.toggle('is-vazio', !lib);
    gaugeEls.ok.setAttribute('stroke-dasharray', lib ? pres + ' 100' : '0 100');
    gaugeEls.bad.setAttribute('stroke-dasharray', lib ? '0 ' + pres + ' ' + Math.max(0, 100 - pres) + ' 100' : '0 100');
    var n = gaugeEls.needle;
    n.style.transition = animar && !semAnim() ? 'transform .7s cubic-bezier(.22,1,.36,1)' : 'none';
    n.style.transform = 'rotate(' + angulo(lib ? pres : 0) + 'deg)';
    gaugeEls.svg.setAttribute('aria-label', lib ? tr('Presença de {p}%. Limite mínimo de 75%.', { p: String(c.presenca).replace('.', ',') }) : tr('Faltômetro aguardando o horário da aula.'));
    var f = function (v) { return lib ? String(v).replace('.', ',') + '%' : '—'; };
    $('pf2-v-pres').textContent = f(c.presenca); $('pf2-v-falt').textContent = f(c.faltasPct);
    var sp = $('pf2-s-pres'), sf = $('pf2-s-falt');
    var tPres = !lib ? tr('Sem horário') : (c.estado === 'out' ? tr('Reprovado por falta') : (c.estado === 'edge' ? tr('No limite') : tr('Regular')));
    var tFalt = !lib ? tr('Sem horário') : (c.estado === 'out' ? tr('Limite atingido') : (c.estado === 'edge' ? tr('No limite') : tr('{n} de {l} faltas', { n: c.faltas, l: c.limite })));
    sp.textContent = tPres; sf.textContent = tFalt;
    sp.className = 'pf2-chip is-' + (lib ? c.estado : 'idle'); sf.className = 'pf2-chip is-' + (lib ? 'bad' : 'idle');
    $('pf2-n-pos').textContent = lib ? String(c.limite) : '—'; $('pf2-n-atual').textContent = lib ? String(c.faltas) : '—'; $('pf2-n-rest').textContent = lib ? String(Math.max(0, c.restam)) : '—';
    $('pf2-n-rest').parentNode.className = 'pf2-stat is-rest is-' + (!lib ? 'idle' : (c.estado === 'ok' ? 'ok' : (c.estado === 'edge' ? 'edge' : 'out')));
    $('pf2-resumo').textContent = lib ? tr('{f} h faltadas · reprova ao atingir 25% ({l} h de {h} h).', { f: fmtH(c.faltas * c.duracaoMin), l: fmtH(c.horas * 15), h: c.horas })
      : tr('Informe abaixo o horário em que a aula começa e termina. Com ele, o Faltômetro calcula quantas faltas cabem em {h} h de carga horária.', { h: c.horas });
    $('pf2-lab-ini').textContent = c.inicio || tr('Início'); $('pf2-lab-fim').textContent = c.fim || tr('Fim');
    $('pf2-dur').textContent = lib ? tr('Cada falta = {x} h (das {a} às {b})', { x: fmtH(c.duracaoMin), a: c.inicio, b: c.fim }) : '';
    $('pf2-t-ini').value = c.inicio; $('pf2-t-fim').value = c.fim;
    $('pf2-horas').classList.toggle('is-precisa', !lib);
    var mb = $('pf2-marcar'); mb.disabled = !lib; mb.textContent = lib ? tr('Marcar falta') : tr('Informe o horário da aula');
    if (!lib && !$('pf2-painel').hidden) { $('pf2-painel').hidden = true; mb.setAttribute('aria-expanded', 'false'); }
    renderRegistradas(c);
  }
  function renderRegistradas(c) {
    var ul = $('pf2-regs'); ul.textContent = '';
    $('pf2-regs-t').hidden = !c.datas.length;
    c.datas.slice().reverse().forEach(function (iso, k) {
      var idx = c.datas.length - 1 - k;
      var li = mk('li', 'pf2-reg'); li.appendChild(mk('span', 'pf2-reg-d', fmtData(iso)));
      var b = mk('button', 'pf2-reg-x', null, { type: 'button', 'aria-label': tr('Remover a falta de {d}', { d: fmtData(iso) }) });
      b.innerHTML = svg(ICO.x, '');
      b.addEventListener('click', function () { removerFalta(atual, iso, idx); pintarDetalhe(true); renderLista(); });
      li.appendChild(b); ul.appendChild(li);
    });
  }
  function abrirDetalhe(cod, gatilho) {
    var d = porCodigo(cod); var box = $('pf2-detail'); if (!d || !box) return;
    atual = cod; ultimoGatilho = gatilho || null;
    box.textContent = '';
    var barra = mk('div', 'pf2-dbar');
    var voltar = mk('button', 'pf2-back', null, { type: 'button', 'aria-label': tr('Voltar para a lista de disciplinas') });
    voltar.innerHTML = svg(ICO.back, 'pf2-back-ico'); voltar.appendChild(mk('span', 'pf2-back-t', nomeDe(d)));
    voltar.addEventListener('click', fecharDetalhe); barra.appendChild(voltar); box.appendChild(barra);
    var corpo = mk('div', 'pf2-dbody');
    gaugeEls = criarGauge(); var gw = mk('div', 'pf2-gauge-wrap'); gw.appendChild(gaugeEls.svg); corpo.appendChild(gw);

    var st = mk('div', 'pf2-stats');
    function stat(cls, rot, id) { var d = mk('div', 'pf2-stat ' + cls); d.appendChild(mk('span', 'pf2-stat-n', '0', { id: id })); d.appendChild(mk('span', 'pf2-stat-l', rot)); return d; }
    st.appendChild(stat('is-pos', tr('Faltas possíveis'), 'pf2-n-pos')); st.appendChild(stat('is-atual', tr('Suas faltas'), 'pf2-n-atual')); st.appendChild(stat('is-rest', tr('Ainda pode faltar'), 'pf2-n-rest'));
    corpo.appendChild(st);
    var tab = mk('div', 'pf2-rows');
    var cab = mk('div', 'pf2-rows-h'); cab.appendChild(mk('span', null, '')); cab.appendChild(mk('span', 'pf2-col', tr('Porcent.'))); cab.appendChild(mk('span', 'pf2-col', tr('Situação'))); tab.appendChild(cab);
    function linha(cls, nome, idV, idS) {
      var r = mk('div', 'pf2-rowline'); var l = mk('span', 'pf2-rl-name'); l.appendChild(mk('i', 'pf2-dot ' + cls)); l.appendChild(mk('span', null, nome)); r.appendChild(l);
      r.appendChild(mk('span', 'pf2-pct', '', { id: idV })); r.appendChild(mk('span', 'pf2-chip', '', { id: idS })); return r;
    }
    tab.appendChild(linha('is-ok', tr('Presenças'), 'pf2-v-pres', 'pf2-s-pres'));
    tab.appendChild(linha('is-bad', tr('Faltas'), 'pf2-v-falt', 'pf2-s-falt'));
    corpo.appendChild(tab);
    corpo.appendChild(mk('p', 'pf2-resumo', '', { id: 'pf2-resumo', 'aria-live': 'polite' }));

    // Marcar falta: botão → painel com "Colocar data" + OK (sem data, vale hoje)
    var acao = mk('div', 'pf2-acao');
    var marcar = mk('button', 'pf2-primary', tr('Marcar falta'), { type: 'button', id: 'pf2-marcar', 'aria-expanded': 'false', 'aria-controls': 'pf2-painel' });
    var painel = mk('div', 'pf2-painel', null, { id: 'pf2-painel' }); painel.hidden = true;
    var dataBtn = mk('label', 'pf2-databtn'); dataBtn.innerHTML = svg(ICO.cal, ''); dataBtn.appendChild(mk('span', null, tr('Colocar data'), { id: 'pf2-datalab' }));
    var inp = mk('input', 'pf2-datainp', null, { type: 'date', id: 'pf2-data', max: hoje(), 'aria-label': tr('Data da falta') }); dataBtn.appendChild(inp);
    var ok = mk('button', 'pf2-ok', 'OK', { type: 'button', id: 'pf2-ok' });
    var cancelar = mk('button', 'pf2-cancelar', tr('Cancelar'), { type: 'button' });
    var hint = mk('p', 'pf2-datahint', tr('Sem data, vale hoje.'));
    var linhaBtns = mk('div', 'pf2-painel-l'); linhaBtns.appendChild(dataBtn); linhaBtns.appendChild(ok);
    painel.appendChild(linhaBtns); painel.appendChild(hint); painel.appendChild(cancelar);
    function abrirPainel(on) {
      painel.hidden = !on; marcar.setAttribute('aria-expanded', on ? 'true' : 'false'); acao.classList.toggle('is-open', on);
      if (on) { inp.value = ''; $('pf2-datalab').textContent = tr('Colocar data'); inp.max = hoje(); }
    }
    marcar.addEventListener('click', function () { abrirPainel(painel.hidden); });
    cancelar.addEventListener('click', function () { abrirPainel(false); marcar.focus(); });
    inp.addEventListener('change', function () { $('pf2-datalab').textContent = inp.value && dataValida(inp.value) ? fmtData(inp.value) : tr('Colocar data'); });
    ok.addEventListener('click', function () {
      var iso = inp.value && dataValida(inp.value) && inp.value <= hoje() ? inp.value : hoje();
      if (!registrar(atual, iso)) { try { showToast({ text: tr('Limite de faltas registradas atingido.'), mode: 'error' }); } catch (_) {} return; }
      abrirPainel(false); pintarDetalhe(true); renderLista();
      try { showToast({ text: tr('Falta registrada em {d}.', { d: fmtData(iso) }), icon: 'check' }); } catch (_) {}
    });
    acao.appendChild(marcar); acao.appendChild(painel);

    // Horário da aula: a duração (fim − início) é o quanto vale cada falta
    var hh = mk('div', 'pf2-horas', null, { id: 'pf2-horas' });
    hh.appendChild(mk('span', 'pf2-horas-l', tr('Horário da aula')));
    var tl = mk('div', 'pf2-tempos');
    function tempo(rotuloId, idInp, aria) {
      var l = mk('label', 'pf2-databtn pf2-tempo'); l.innerHTML = svg('<circle cx="12" cy="12" r="8.5"></circle><path d="M12 7.5V12l3 2"></path>', '');
      l.appendChild(mk('span', null, '', { id: rotuloId }));
      l.appendChild(mk('input', 'pf2-datainp', null, { type: 'time', id: idInp, 'aria-label': aria, step: '60' })); return l;
    }
    tl.appendChild(tempo('pf2-lab-ini', 'pf2-t-ini', tr('Horário em que a aula começa')));
    tl.appendChild(mk('span', 'pf2-tempos-s', tr('até')));
    tl.appendChild(tempo('pf2-lab-fim', 'pf2-t-fim', tr('Horário em que a aula termina')));
    hh.appendChild(tl);
    hh.appendChild(mk('p', 'pf2-dur', '', { id: 'pf2-dur', 'aria-live': 'polite' }));
    function aoMudarHorario() {
      var a = $('pf2-t-ini').value, b = $('pf2-t-fim').value;
      if (a && b) {
        if (!definirHorario(atual, a, b)) { try { showToast({ text: tr('O horário precisa terminar depois de começar (entre 15 min e 8 h).'), mode: 'error' }); } catch (_) {} }
        pintarDetalhe(true); renderLista();
      }
    }
    hh.addEventListener('change', function (ev) { if (ev.target && (ev.target.id === 'pf2-t-ini' || ev.target.id === 'pf2-t-fim')) aoMudarHorario(); });
    var limpar = mk('button', 'pf2-cancelar', tr('Limpar horário'), { type: 'button' });
    limpar.addEventListener('click', function () { definirHorario(atual, '', ''); pintarDetalhe(true); renderLista(); });
    hh.appendChild(limpar);
    corpo.appendChild(hh);
    corpo.appendChild(acao);

    corpo.appendChild(mk('h3', 'pf2-regs-t', tr('Faltas registradas'), { id: 'pf2-regs-t' }));
    corpo.appendChild(mk('ul', 'pf2-regs', null, { id: 'pf2-regs' }));
    box.appendChild(corpo);

    // entrada: a lista sai para o lado e o detalhe entra (continuidade); a agulha varre do 100% até o valor real
    var pg = $('modal-perfil'); rolagemAntes = pg ? pg.scrollTop : 0;
    box.hidden = false; $('pf2-main').hidden = true;   // a lista sai de cena de vez: não sobra altura para rolar além do conteúdo
    pintarDetalheInicial();
    box.classList.remove('is-in'); void box.offsetWidth; box.classList.add('is-in');
    var page = $('modal-perfil'); if (page) page.scrollTop = 0; box.scrollTop = 0;
    win.setTimeout(function () { try { voltar.focus({ preventScroll: true }); } catch (_) {} }, semAnim() ? 0 : 220);
  }
  function pintarDetalheInicial() {
    gaugeEls.needle.style.transition = 'none'; gaugeEls.needle.style.transform = 'rotate(' + angulo(100) + 'deg)';
    pintarDetalhe(false);
    gaugeEls.needle.style.transform = 'rotate(' + angulo(100) + 'deg)';
    void gaugeEls.needle.getBoundingClientRect();
    win.requestAnimationFrame(function () { win.requestAnimationFrame(function () { if (atual && gaugeEls) pintarDetalhe(true); }); });
  }
  function fecharDetalhe() {
    var box = $('pf2-detail'); if (!box || box.hidden) return;
    box.hidden = true; box.classList.remove('is-in'); atual = null; gaugeEls = null;
    var m = $('pf2-main'); m.hidden = false; m.removeAttribute('inert'); m.classList.remove('is-away');
    renderLista();
    var pg = $('modal-perfil'); if (pg) pg.scrollTop = rolagemAntes;
    if (ultimoGatilho && doc.contains(ultimoGatilho)) { try { var novo = doc.querySelector('.pf2-row[data-cod="' + ultimoGatilho.getAttribute('data-cod') + '"]'); (novo || ultimoGatilho).focus({ preventScroll: true }); } catch (_) {} }
  }

  /* ---------- Grade Atual ---------- */
  function lerGrade() {
    var a; try { a = JSON.parse(ler(GRADE_KEY) || '[]'); } catch (_) { a = []; }
    if (!Array.isArray(a)) return [];
    var vistos = {}; return a.filter(function (c) { if (typeof c !== 'string' || vistos[c] || !porCodigo(c)) return false; vistos[c] = 1; return true; });
  }
  function renderGrade() {
    var pane = $('pf2-pane-grade'); if (!pane) return;
    pane.textContent = '';
    var cods = lerGrade();
    function editar() { if (win.FarmaMenu && win.FarmaMenu.abrirGrade) win.FarmaMenu.abrirGrade(); }
    if (!cods.length) {
      var vazio = mk('div', 'pf2-empty');
      vazio.appendChild(mk('p', 'pf2-empty-t', tr('Você ainda não informou sua grade atual.')));
      vazio.appendChild(mk('p', 'pf2-empty-s', tr('Escolha as disciplinas que você está cursando neste período.')));
      var b = mk('button', 'pf2-primary', tr('Informar grade'), { type: 'button' }); b.addEventListener('click', editar); vazio.appendChild(b);
      pane.appendChild(vazio); return;
    }
    var cr = 0, hr = 0; cods.forEach(function (c) { var d = porCodigo(c); cr += credDe(d); hr += horasDe(d); });
    var topo = mk('div', 'pf2-grade-top');
    topo.appendChild(mk('p', 'pf2-grade-sum', tr('{n} disciplinas · {c} créditos · {h} h', { n: cods.length, c: cr, h: hr })));
    var ed = mk('button', 'pf2-link', tr('Editar'), { type: 'button' }); ed.addEventListener('click', editar); topo.appendChild(ed);
    pane.appendChild(topo);
    var ul = mk('ul', 'pf2-grade-list');
    cods.forEach(function (c) {
      var d = porCodigo(c), li = mk('li', 'pf2-g-item');
      var t = mk('span', 'pf2-g-txt'); t.appendChild(mk('span', 'pf2-row-name', nomeDe(d)));
      t.appendChild(mk('span', 'pf2-row-code', c + ' · ' + credDe(d) + ' ' + tr('créd.') + ' · ' + horasDe(d) + ' h'));
      li.appendChild(t); ul.appendChild(li);
    });
    pane.appendChild(ul);
  }

  /* ---------- ciclo de vida ---------- */
  function show() { atualizarCabecalho(); renderLista(); if (aba === 1) renderGrade(); }
  function iniciar() {
    carregar();
    ligarAbas();
    var e;
    if ((e = $('pf2-edit'))) e.addEventListener('click', abrirEditor);
    if ((e = $('pf2-name'))) e.addEventListener('click', abrirEditor);
    if ((e = $('pf2-menu'))) e.addEventListener('click', abrirConfig);
    if ((e = $('pf2-photo'))) e.addEventListener('click', trocarFoto);
    if ((e = $('pf2-banner'))) e.addEventListener('click', trocarBanner);
    if ((e = $('pf2-banner-reset'))) e.addEventListener('click', function () { try { win.localStorage.removeItem(BANNER_KEY); } catch (_) {} aplicarBanner(); });
    if ((e = $('pf2-banner-input'))) e.addEventListener('change', function () { bannerEscolhido(e.files && e.files[0]); e.value = ''; });
    aplicarBanner();
    renderGrade(); atualizarCabecalho(); renderLista();
    win.addEventListener('planejador:profile', atualizarCabecalho);
    win.addEventListener('planejador:grade-atual', function () { renderGrade(); });
    doc.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && atual) { var b = $('pf2-detail'); if (b && !b.hidden) { ev.stopPropagation(); fecharDetalhe(); } } }, true);
    // Voltar com o dedo/botão do sistema também fecha o detalhe antes de sair da aba? Não: o app não usa o histórico para isso.
  }
  /* Seta da lista de Configurações: volta para a aba de onde ela foi aberta (normalmente o Perfil).
     Fase de captura: .settings-screen tem onclick="event.stopPropagation()", que impede o clique de chegar ao document. */
  doc.addEventListener('click', function (ev) {
    var b = ev.target && ev.target.closest && ev.target.closest('#settings-hub-back');
    if (!b || typeof activateBottomTab !== 'function') return;
    var de = win.__abaAntesConfig;
    activateBottomTab(de && de !== 'modal-settings' ? de : 'modal-perfil');
  }, true);
  win.Perfil = { show: show, voltarAoPerfil: voltarAoPerfil, calcular: calcular, registrar: registrar, remover: removerFalta, definirHorario: definirHorario, abrirDetalhe: abrirDetalhe, fecharDetalhe: fecharDetalhe, irParaAba: irParaAba, hoje: hoje };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
