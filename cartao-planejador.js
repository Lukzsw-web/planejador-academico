/* cartao-planejador.js — cartão da aba "O que puxar?" (window.CartaoPlanejador).
 *
 * Mostra foto, nome, período, turno, as matérias que o usuário marcou (em pílulas) e barras dinâmicas de créditos e horas.
 *  - Foto e nome começam iguais aos de "Meu perfil", mas podem ser trocados AQUI sem mexer no perfil nem no menu
 *    (ficam em localStorage "planejador_cartao_v1"; apagar o override volta ao perfil).
 *  - Período e turno sempre seguem "Meu perfil" ("Não informado" quando vazios).
 *  - Mais de 32 créditos (limite do SIGA): barra vermelha carmesim + triângulo piscando com explicação.
 *  - Compartilhar: a imagem é desenhada a partir das medidas reais do cartão na tela (mesma largura, quebras e cores).
 * Os dados das disciplinas (disciplinas.js) só são lidos, nunca alterados. */
(function (root) {
  'use strict';
  var doc = root.document;
  if (!doc || root.CartaoPlanejador) return;

  var KEY = 'planejador_cartao_v1';
  var MAX_CRED = (typeof SIGA_MAX_CRED === 'number') ? SIGA_MAX_CRED : 32;
  var HORAS_REF = 480;          // 32 créditos × 15 h: escala da barra de horas
  var TEXTURA_PASSO = 44;       // lado da malha de fundo (igual ao CSS do cartão)
  var LIMITE_PILULA = 18;       // nomes de optativas maiores que isto são encurtados sem reticências (toque para ver o nome inteiro)
  var ultimo = { selecionadas: [], creditos: 0, horas: 0 };
  var tipAtual = null;

  function $(id) { return doc.getElementById(id); }
  function tr(s) { try { return typeof T === 'function' ? T(s) : s; } catch (_) { return s; } }
  function ler() { try { var o = JSON.parse(root.localStorage.getItem(KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (_) { return {}; } }
  function gravar(o) {
    try {
      var vazio = !o.nome && !o.foto;
      if (vazio) root.localStorage.removeItem(KEY); else root.localStorage.setItem(KEY, JSON.stringify(o));
    } catch (_) { /* sem armazenamento: vale só nesta sessão */ }
  }
  function limparNome(v) { return String(v || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24); }
  function fotoValida(v) { return typeof v === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v) ? v : ''; }

  /* ---------- abreviações das tags (lista definida pela coordenação do projeto; sem reticências) ---------- */
  var SIGLAS = {
    BMW103: 'Bases', BQM101: 'BQM I', IQG114: 'Geral I', FFW111: 'F&S', MAC108: 'Cálculo',
    BQM103: 'BQM II', CFF122: 'Físio', IQF235: 'Fisqui I', IQO120: 'Org I', IQG122: 'Inorg', FFW121: 'Políticas',
    BMF310: 'F1', FFW232: 'Diagnóstico', FFW231: 'FC', IQA123: 'Anal I', IQF232: 'Fisqui II', IQO230: 'Org II', IQO220: 'Métodos',
    FFW241: 'PCQ I', FFW242: 'QF I', FFW243: 'MACF', IQA240: 'Anal Exp', IQA233: 'Anal II', IQG241: 'Coord.', IQO242: 'Org Exp',
    FFW351: 'Tóxico', FFW352: 'QF II', FFW353: 'Planeja', IMW360: 'MicroImuno', FFW354: 'PCQ II', FFW355: 'Hemato',
    FFW361: 'CIF I', FFW362: 'CIF II', FFW363: 'Bot', FFW364: 'Gestão', FFW365: 'PCQ III',
    FFW471: 'CIF III', FFW472: 'CIF IV', FFW473: 'Gnosia', FFW474: 'PCQ IV',
    FFW481: 'CIF V', FFW483: 'PCQ V', FFW484: 'Biomol', FFW485: 'BioTec', FFW486: 'Metodologia',
    FFW591: 'CIF VI', FFW592: 'PCQA', FFW593: 'PCQ VI', IEE326: 'Admin', FFWK03: 'TCC',
    FFW501: 'Terapia', FFW502: 'CIF VII', FFW503: 'PCQ VII',
    FFM010: 'Análise', FFC501: 'BQM Clin', FFC009: 'Mico Méd', FFC005: 'Hemato Clin', FFC008: 'Cito', FFM012: 'Metria Lab', BMF001: 'Farma Clin', FFM024: 'Farma Estt', FFW003: 'Diabetes', FFI005: 'BMDM', FFM009: 'BTR', FFP007: 'Bot Apli', FFP015: 'Fito', FFP002: 'Injetáveis', FFI019: 'Metabol', FFC003: 'Tóxico Clin', FFC004: 'Parasito', FFC007: 'Micro Clin', FFM018: 'Purifica', FFM022: 'Indústria', FFM027: 'Cosme', FFI013: 'Biocatal', FFP016: 'Naturais', FFP004: 'Controle', FFP304: 'Intro Química', FFM413: 'FarmaHome', PNN015: 'Croma', FFW006: 'Hemocomp', FFM026: 'CromaTéc', FFM415: 'TécFarma', NEP149: 'DH-Ambi', NEP148: 'DH-Raci', LEB599: 'Libras', FFM025: 'Patente', FFW005: 'História', FFI010: 'Inova', FFW002: 'TEF II', FFW001: 'TEF I', FFW007: 'Comport', FFW008: 'Gestão Aplic', FFI021: 'Empreend', FFM006: 'TécMod', FFP008: 'Bot Foren', FFC015: 'Análi Foren'
  };
  var LIGACOES = /^(de|da|do|das|dos|e|em|a|à|ao|na|no|para|por|com)$/i;
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function apelido(d) {
    var cod = String(d.codigo || '').toUpperCase();
    return Object.prototype.hasOwnProperty.call(SIGLAS, cod) ? SIGLAS[cod] : '';
  }
  // Disciplinas fora da lista (optativas): nome inteiro se couber; senão as primeiras palavras que cabem, sem pontos de reticências.
  function encurtar(nome) {
    if (nome.length <= LIMITE_PILULA) return nome;
    var ps = nome.split(' '), out = '';
    for (var k = 0; k < ps.length; k++) { var t = out ? out + ' ' + ps[k] : ps[k]; if (t.length > LIMITE_PILULA && out) break; out = t; }
    var q = out.split(' '); while (q.length > 1 && LIGACOES.test(q[q.length - 1])) q.pop();
    return q.join(' ');
  }
  function rotulo(d) {
    var completo = d.nome || d.codigo || '', base = apelido(d) || encurtar(completo);
    return { texto: base, completo: completo, reduzido: base !== completo };
  }

  /* ---------- balão de informação (sem sombra e sem blur) ---------- */
  var tipTimer = 0;
  function fecharTip() { clearTimeout(tipTimer); if (tipAtual) { tipAtual.remove(); tipAtual = null; } }
  function abrirTip(ancora, texto) {
    var card = $('planner-card'); if (!card) return;
    if (tipAtual && tipAtual.getAttribute('data-ancora') === (ancora.id || ancora.textContent)) { fecharTip(); return; }
    fecharTip();
    var tip = doc.createElement('div'); tip.className = 'pcard-tip'; tip.setAttribute('role', 'status'); tip.setAttribute('data-no-i18n', '');
    tip.setAttribute('data-ancora', ancora.id || ancora.textContent); tip.textContent = texto;
    card.appendChild(tip);
    var cr = card.getBoundingClientRect(), ar = ancora.getBoundingClientRect(), tr_ = tip.getBoundingClientRect();
    var cx = ar.left + ar.width / 2 - cr.left, esq = Math.max(8, Math.min(cr.width - tr_.width - 8, cx - tr_.width / 2));
    var acima = ar.top - cr.top - tr_.height - 9 >= 4;
    tip.style.left = esq + 'px';
    tip.style.top = (acima ? ar.top - cr.top - tr_.height - 9 : ar.bottom - cr.top + 9) + 'px';
    tip.classList.add(acima ? 'is-acima' : 'is-abaixo');
    tip.style.setProperty('--seta', Math.max(10, Math.min(tr_.width - 10, cx - esq)) + 'px');
    tipAtual = tip; clearTimeout(tipTimer); tipTimer = setTimeout(fecharTip, 3800);  // some sozinho, como o balão do menu lateral
  }
  doc.addEventListener('pointerdown', function (e) { if (tipAtual && !e.target.closest('.pcard-tip, .pcard-pill, .pcard-warn')) fecharTip(); }, true);
  doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') fecharTip(); });
  root.addEventListener('scroll', fecharTip, true);

  /* ---------- desenho do cartão na tela ---------- */
  function nomeAtual() { var o = ler(); return limparNome(o.nome) || limparNome(root.UserProfile && root.UserProfile.name()); }
  function fotoAtual() { var o = ler(); return fotoValida(o.foto) || (typeof root.perfilFotoDataUrl === 'function' ? root.perfilFotoDataUrl() : ''); }

  function ehCond(d) { try { return typeof periodIsCond === 'function' ? !!periodIsCond(d.periodo) : /condicionada/i.test(String(d.periodo || '')); } catch (_) { return false; } }
  function renderizar() {
    var card = $('planner-card'); if (!card) return;
    var perfil = root.UserProfile ? root.UserProfile.get() : { period: '', shift: '' };
    var naoInf = tr('Não informado');
    var nome = nomeAtual(), el;
    if ((el = $('pcard-name')) && !el.classList.contains('is-editando')) { el.textContent = nome || naoInf; el.classList.toggle('is-vazio', !nome); }
    if ((el = $('pcard-period'))) { el.textContent = perfil.period ? perfil.period + 'º ' + tr('Período') : naoInf; el.classList.toggle('is-vazio', !perfil.period); }
    if ((el = $('pcard-shift'))) { el.textContent = perfil.shift ? tr(perfil.shift === 'noturno' ? 'Noturno' : 'Integral') : naoInf; el.classList.toggle('is-vazio', !perfil.shift); }
    var f = fotoAtual(), foto = $('pcard-photo');
    if (foto) { foto.classList.toggle('has-photo', !!f); foto.style.backgroundImage = f ? 'url("' + f + '")' : ''; }

    // pílulas das matérias marcadas
    var box = $('pcard-pills'), vazio = $('pcard-empty'); fecharTip();
    if (box) {
      box.textContent = '';
      ultimo.selecionadas.forEach(function (d) {
        var r = rotulo(d), p = doc.createElement(r.reduzido ? 'button' : 'span');
        p.className = 'pcard-pill' + (ehCond(d) ? ' is-cond' : ''); p.textContent = r.texto; p.setAttribute('data-no-i18n', '');
        if (r.reduzido) {
          p.type = 'button'; p.setAttribute('aria-label', r.completo);
          p.addEventListener('click', function () { abrirTip(p, r.completo); });
        } else p.title = r.completo;
        box.appendChild(p);
      });
      if (vazio) vazio.hidden = ultimo.selecionadas.length > 0;
    }

    // barras
    var cred = ultimo.creditos || 0, horas = ultimo.horas || 0, passou = cred > MAX_CRED;
    if ((el = $('pcard-num-cred'))) el.textContent = String(cred);
    if ((el = $('pcard-num-hours'))) el.textContent = String(horas);
    if ((el = $('pcard-fill-cred'))) el.style.setProperty('--v', String(Math.max(0, Math.min(1, cred / MAX_CRED))));
    if ((el = $('pcard-fill-hours'))) el.style.setProperty('--v', String(Math.max(0, Math.min(1, horas / HORAS_REF))));
    var bc = $('pcard-bar-cred'); if (bc) bc.classList.toggle('is-excesso', passou);
    var w = $('pcard-warn'); if (w) w.hidden = !passou;
  }

  function dados(d) {
    ultimo = { selecionadas: Array.isArray(d && d.selecionadas) ? d.selecionadas : [], creditos: +(d && d.creditos) || 0, horas: +(d && d.horas) || 0 };
    renderizar();
  }

  /* ---------- nome editável ---------- */
  function editarNome() {
    var b = $('pcard-name'); if (!b || b.classList.contains('is-editando')) return;
    var inp = doc.createElement('input'); inp.type = 'text'; inp.className = 'pcard-value pcard-name-in'; inp.maxLength = 24;
    inp.setAttribute('aria-label', tr('Nome no cartão')); inp.autocomplete = 'off'; inp.spellcheck = false; inp.autocapitalize = 'words';
    inp.value = nomeAtual(); b.classList.add('is-editando'); b.textContent = ''; b.appendChild(inp);
    inp.focus({ preventScroll: true }); inp.select();
    var feito = false;
    function fechar(salvar) {
      if (feito) return; feito = true;
      if (salvar) {
        var o = ler(), v = limparNome(inp.value), padrao = limparNome(root.UserProfile && root.UserProfile.name());
        if (!v || v === padrao) delete o.nome; else o.nome = v;
        gravar(o);
      }
      b.classList.remove('is-editando'); renderizar();
    }
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); fechar(true); } else if (e.key === 'Escape') { e.preventDefault(); fechar(false); } });
    inp.addEventListener('blur', function () { fechar(true); });
  }

  /* ---------- foto do cartão (editor padrão do site; não altera a foto do perfil) ---------- */
  function ligarFoto() {
    var input = $('pcard-photo-input'); if (!input) return;
    function abrir() { if (typeof root.pickImage === 'function') root.pickImage(input); else input.click(); }
    $('pcard-photo').addEventListener('click', abrir);
    $('pcard-photo-edit').addEventListener('click', abrir);
    input.addEventListener('change', function () {
      var f = input.files && input.files[0]; input.value = '';
      if (!f || typeof root.setProfilePhotoFromFile !== 'function') return;
      root.setProfilePhotoFromFile(f, function (dataUrl) { var o = ler(); o.foto = fotoValida(dataUrl); if (!o.foto) delete o.foto; gravar(o); renderizar(); });
    });
  }

  /* ---------- aviso dos 32 créditos ---------- */
  function ligarAviso() {
    var w = $('pcard-warn'); if (!w) return;
    w.addEventListener('click', function () { abrirTip(w, tr('O SIGA não permite mais de 32 créditos em um período. Selecione menos.')); });
  }

  /* ---------- imagem do cartão (canvas desenhado com as medidas reais do DOM) ---------- */
  function carregarImagem(src) { return new Promise(function (ok, erro) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = erro; i.src = src; }); }
  function arredondado(c, x, y, w, h, r) {
    if (typeof r === 'number') r = [r, r, r, r];
    var m = Math.min(w, h) / 2; r = r.map(function (v) { return Math.max(0, Math.min(v, m)); });
    c.beginPath(); c.moveTo(x + r[0], y); c.lineTo(x + w - r[1], y); c.arcTo(x + w, y, x + w, y + r[1], r[1]);
    c.lineTo(x + w, y + h - r[2]); c.arcTo(x + w, y + h, x + w - r[2], y + h, r[2]); c.lineTo(x + r[3], y + h); c.arcTo(x, y + h, x, y + h - r[3], r[3]);
    c.lineTo(x, y + r[0]); c.arcTo(x, y, x + r[0], y, r[0]); c.closePath();
  }
  function raios(cs) { return [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].map(function (v) { return parseFloat(v) || 0; }); }
  function linhasDe(el) {
    var out = [];
    Array.prototype.forEach.call(el.childNodes, function (n) {
      if (n.nodeType !== 3 || !n.nodeValue.trim()) return;
      var re = /\S+/g, m, grupos = [];
      while ((m = re.exec(n.nodeValue))) {
        var r = doc.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
        var q = r.getClientRects()[0]; if (!q) continue;
        var g = grupos.length ? grupos[grupos.length - 1] : null;
        if (g && Math.abs(g.top - q.top) < 3) g.texto += ' ' + m[0]; else grupos.push({ top: q.top, left: q.left, height: q.height, texto: m[0] });
      }
      out = out.concat(grupos);
    });
    return out;
  }
  function texto(c, el, cr, cor) {
    var cs = getComputedStyle(el);
    c.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    if ('letterSpacing' in c) { try { c.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing; } catch (_) { /* sem suporte */ } }
    c.fillStyle = cor || cs.color; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    linhasDe(el).forEach(function (l) {
      var mt = c.measureText(l.texto), asc = mt.fontBoundingBoxAscent || parseFloat(cs.fontSize) * 0.8;
      c.fillText(l.texto, l.left - cr.left, l.top - cr.top + asc);
    });
  }
  // Fichas de transporte: o trilho e as bolinhas do trajeto são ::before/::after, que não existem no DOM.
  function pintarPseudo(ctx, n, b, cs, qual, acima) {
    var ps = getComputedStyle(n, qual);
    if (n.classList.contains('ft-ficha-card')) return; // enfeites do cartão: não entram na imagem
    if (!ps.content || ps.content === 'none' || ps.display === 'none' || ps.position !== 'absolute') return;
    if ((parseInt(ps.zIndex, 10) > 0) !== acima) return;
    var w = parseFloat(ps.width), h = parseFloat(ps.height), l = parseFloat(ps.left), t = parseFloat(ps.top);
    if (!(w > 0 && h > 0) || isNaN(l) || isNaN(t)) return;
    var x = b.x + (parseFloat(cs.borderLeftWidth) || 0) + l, y = b.y + (parseFloat(cs.borderTopWidth) || 0) + t;
    var bt = parseFloat(ps.borderTopWidth) || 0, bb = parseFloat(ps.borderBottomWidth) || 0, bl = parseFloat(ps.borderLeftWidth) || 0;
    var redondo = /%/.test(ps.borderTopLeftRadius);
    function forma(i) { ctx.beginPath(); if (redondo) ctx.ellipse(x + w / 2, y + h / 2, w / 2 - i, h / 2 - i, 0, 0, Math.PI * 2); else ctx.rect(x + i, y + i, w - 2 * i, h - 2 * i); }
    ctx.save();
    ctx.globalAlpha = parseFloat(ps.opacity);
    var m = /^matrix\(([^)]+)\)/.exec(ps.transform);
    if (m) { var k = m[1].split(',').map(Number), o = ps.transformOrigin.split(' ').map(parseFloat); ctx.translate(x + o[0], y + o[1]); ctx.transform(k[0], k[1], k[2], k[3], k[4], k[5]); ctx.translate(-x - o[0], -y - o[1]); }
    if (ps.backgroundColor && ps.backgroundColor !== 'rgba(0, 0, 0, 0)') { forma(0); ctx.fillStyle = ps.backgroundColor; ctx.fill(); }
    // Meio a meio (Linha Bicolor): linear-gradient de duas cores, com miolo branco quando é anel.
    var meio = /linear-gradient\((rgb\([^)]*\)) 50%, (rgb\([^)]*\)) 50%\)/.exec(ps.backgroundImage || '');
    if (meio) {
      ctx.save(); forma(0); ctx.clip(); ctx.fillStyle = meio[1]; ctx.fillRect(x, y, w, h / 2); ctx.fillStyle = meio[2]; ctx.fillRect(x, y + h / 2, w, h / 2); ctx.restore();
      if (/radial-gradient/.test(ps.backgroundImage)) { ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 4.2, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); }
    }
    if (bt && bl) { forma(bt / 2); ctx.lineWidth = bt; ctx.strokeStyle = ps.borderTopColor; ctx.stroke(); }
    else {
      if (bt) { ctx.fillStyle = ps.borderTopColor; ctx.fillRect(x, y, w, bt); }
      if (bb) { ctx.fillStyle = ps.borderBottomColor; ctx.fillRect(x, y + h - bb, w, bb); }
    }
    ctx.restore();
  }
  // ---------- Respostas da FarmacIA: a imagem é desenhada pelo próprio navegador, com o CSS do app ----------
  // Assim entram também marcadores, numeração, ::before/::after, fundos, fórmulas e textos de gráficos.
  // Se o navegador não permitir (canvas bloqueado, SVG inválido), cai na pintura manual abaixo.
  var fontesEmDados = {};
  function emDados(url) {
    if (!fontesEmDados[url]) fontesEmDados[url] = fetch(url).then(function (r) { if (!r.ok) throw new Error('indisponível'); return r.blob(); }).then(function (b) {
      return new Promise(function (ok, fail) { var f = new FileReader(); f.onload = function () { ok(f.result); }; f.onerror = fail; f.readAsDataURL(b); });
    }).catch(function () { delete fontesEmDados[url]; return ''; });
    return fontesEmDados[url];
  }
  async function cssDaPagina(elemento) {
    var regras = [], fontes = [];
    Array.prototype.forEach.call(doc.styleSheets, function (folha) {
      var lista; try { lista = folha.cssRules; } catch (_) { return; }   // folha de outro domínio: não dá para ler
      Array.prototype.forEach.call(lista || [], function (r) {
        if (r.type === 5) fontes.push({ css: r.cssText, base: folha.href || doc.baseURI });
        else if (r.type !== 3) regras.push(r.cssText);
      });
    });
    var usaFormula = !!elemento.querySelector('.katex');
    var embutidas = await Promise.all(fontes.filter(function (f) { return usaFormula || !/KaTeX_/.test(f.css); }).map(async function (f) {
      var m = /url\("?([^")]+\.woff2)"?\)/.exec(f.css); if (!m) return '';
      var dados = /^data:/.test(m[1]) ? m[1] : await emDados(new URL(m[1], f.base).href);
      return dados ? f.css.replace(/src:[^;}]+/, 'src: url("' + dados + '") format("woff2")') : '';
    }));
    return embutidas.join('\n') + '\n' + regras.join('\n') + '\n*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}::-webkit-scrollbar{display:none!important}';
  }
  function fundoVisivel(el) {
    for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
      var c = getComputedStyle(n).backgroundColor;
      if (c && c !== 'transparent' && c !== 'rgba(0, 0, 0, 0)' && !/rgba\([^)]*,\s*0?\.\d+\)$/.test(c)) return c;
    }
    return doc.documentElement.classList.contains('dark') ? '#101512' : '#ffffff';
  }
  function copiarAtributos(de, para) {
    Array.prototype.forEach.call(de.attributes, function (a) {
      if (a.name === 'class' || a.name === 'id' || a.name === 'dir' || a.name === 'lang' || a.name.indexOf('data-') === 0) para.setAttribute(a.name, a.value);
    });
  }
  async function gerarImagemFiel(elemento) {
    if (doc.fonts && doc.fonts.ready) await doc.fonts.ready;
    var rect = elemento.getBoundingClientRect(), w = Math.ceil(rect.width), h = Math.ceil(rect.height), folga = 12;
    if (!w || !h || h > 12000 || w > 5000) throw new Error('Dimensões inválidas.');
    var XHTML = 'http://www.w3.org/1999/xhtml';
    var copia = elemento.cloneNode(true);
    var vivos = elemento.querySelectorAll('canvas,img,input,textarea'), novos = copia.querySelectorAll('canvas,img,input,textarea');
    for (var i = 0; i < vivos.length; i++) {
      var v = vivos[i], n = novos[i];
      if (v.tagName === 'CANVAS') {
        var im = doc.createElement('img'); copiarAtributos(v, im);
        im.setAttribute('style', 'width:' + v.clientWidth + 'px;height:' + v.clientHeight + 'px');
        try { im.setAttribute('src', v.toDataURL()); } catch (_) {}
        n.parentNode.replaceChild(im, n);
      } else if (v.tagName === 'IMG') {
        var src = v.currentSrc || v.src;
        n.removeAttribute('srcset'); n.removeAttribute('loading');
        if (src && !/^data:/i.test(src)) n.setAttribute('src', await emDados(src));
      } else { n.setAttribute('value', v.value); if (v.tagName === 'TEXTAREA') n.textContent = v.value; }
    }
    var soltar = 'box-sizing:border-box!important;margin:0!important;width:' + w + 'px!important;max-width:none!important;min-width:0!important';
    copia.setAttribute('style', (copia.getAttribute('style') || '') + ';' + soltar);
    // Na tela, a margem de cima do 1º bloco fica fora do balão; sem isto a imagem desceria e cortaria o fim.
    for (var p1 = copia.firstElementChild; p1; p1 = p1.firstElementChild) p1.setAttribute('style', (p1.getAttribute('style') || '') + ';margin-top:0!important');
    // Os ancestrais entram vazios, só para os seletores do CSS continuarem valendo.
    var neutro = 'display:block!important;position:static!important;margin:0!important;padding:0!important;border:0!important;width:auto!important;height:auto!important;min-height:0!important;max-height:none!important;max-width:none!important;overflow:visible!important;transform:none!important;opacity:1!important;visibility:visible!important;background:none!important;box-shadow:none!important;filter:none!important';
    var raiz = copia, cadeia = [];
    for (var a = elemento.parentElement; a; a = a.parentElement) cadeia.push(a);
    cadeia.forEach(function (orig) {
      var casca = doc.createElementNS(XHTML, orig.tagName.toLowerCase()); copiarAtributos(orig, casca);
      casca.setAttribute('style', neutro); casca.appendChild(raiz); raiz = casca;
    });
    var estilo = doc.createElementNS(XHTML, 'style'); estilo.textContent = await cssDaPagina(elemento);
    var NS = 'http://www.w3.org/2000/svg', svg = doc.createElementNS(NS, 'svg'), alvo = doc.createElementNS(NS, 'foreignObject');
    var largura = Math.max(w, doc.documentElement.clientWidth);
    copiarAtributos(doc.documentElement, svg);
    svg.setAttribute('width', largura); svg.setAttribute('height', h);
    alvo.setAttribute('width', largura); alvo.setAttribute('height', h);
    alvo.appendChild(estilo); alvo.appendChild(raiz); svg.appendChild(alvo);
    var pintura = new Image();
    pintura.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
    await (pintura.decode ? pintura.decode() : new Promise(function (ok, fail) { pintura.onload = ok; pintura.onerror = fail; }));
    var escala = Math.min(3, Math.max(2, root.devicePixelRatio || 2), 10000 / (h + 2 * folga));
    var cv = doc.createElement('canvas'); cv.width = Math.round((w + 2 * folga) * escala); cv.height = Math.round((h + 2 * folga) * escala);
    var ctx = cv.getContext('2d'); if (!ctx) throw new Error('Canvas indisponível.');
    function desenhar() {
      ctx.setTransform(escala, 0, 0, escala, 0, 0);
      ctx.fillStyle = fundoVisivel(elemento); ctx.fillRect(0, 0, w + 2 * folga, h + 2 * folga);
      ctx.drawImage(pintura, folga, folga, largura, h);
    }
    desenhar();
    await new Promise(function (ok) { setTimeout(ok, 120); });   // fontes embutidas podem terminar depois do 1º desenho
    desenhar();
    return new Promise(function (ok, fail) { cv.toBlob(function (blob) { blob ? ok(blob) : fail(new Error('Falha ao exportar imagem.')); }, 'image/png'); });
  }
  // Renderizador compartilhado: usa as medidas e os estilos computados do elemento real.
  // O cartão acadêmico mantém seu desenho especializado; outros cartões usam esta pintura DOM→Canvas.
  function gerarImagemElemento(elemento) {
    if (!elemento || !elemento.isConnected) return Promise.reject(new Error('Elemento indisponível.'));
    return (doc.fonts && doc.fonts.ready ? doc.fonts.ready : Promise.resolve()).then(async function () {
      var rect = elemento.getBoundingClientRect(), w = Math.ceil(rect.width), h = Math.ceil(rect.height);
      if (!w || !h || h > 12000 || w > 5000) throw new Error('Dimensões inválidas.');
      var scale = Math.min(3, 1800 / w, 10000 / h), cv = doc.createElement('canvas');
      cv.width = Math.max(1, Math.round(w * scale)); cv.height = Math.max(1, Math.round(h * scale));
      var ctx = cv.getContext('2d'); if (!ctx) throw new Error('Canvas indisponível.');
      ctx.scale(scale, scale);
      var nodes = [elemento].concat(Array.prototype.slice.call(elemento.querySelectorAll('*')));
      // A captura representa o cartão inteiro como ele está na tela.
      // Não ocultamos menu, reações, contadores, coração, tomate, links ou data.
      // Só os elementos de partículas transitórias não fazem parte do conteúdo estático.
      var hidden = new Set();
      nodes.forEach(function (n) {
        if (n.matches && n.matches('.rx-burst')) hidden.add(n);
        if (n.parentElement && hidden.has(n.parentElement)) hidden.add(n);
      });
      function box(n) { var r=n.getBoundingClientRect(); return {x:r.left-rect.left,y:r.top-rect.top,w:r.width,h:r.height}; }
      function color(v) { return v && v !== 'transparent' && v !== 'rgba(0, 0, 0, 0)' ? v : ''; }
      function rounded(x,y,b,cs) {
        if (b.w<=0 || b.h<=0) return;
        var rs=raios(cs);
        arredondado(ctx,x+b.x,y+b.y,b.w,b.h,rs);
      }
      async function imageFor(src) {
        if (!src) return null;
        try { return await carregarImagem(src); } catch (_) { return null; }
      }
      var imageMap = new Map(), svgMap = new Map();
      await Promise.all(nodes.filter(function(n){return n.tagName==='IMG' && !hidden.has(n);}).map(async function(n){
        var src=n.currentSrc||n.src, safeSrc=src;
        try {
          if (src && !/^data:/i.test(src)) {
            var response=await fetch(src,{mode:'cors',credentials:'omit'});
            if (!response.ok) throw new Error('imagem indisponível');
            var blob=await response.blob();
            safeSrc=await new Promise(function(resolve,reject){
              var reader=new FileReader(); reader.onload=function(){resolve(reader.result);}; reader.onerror=reject; reader.readAsDataURL(blob);
            });
          }
          var im=await imageFor(safeSrc); if(im) imageMap.set(n,im);
        } catch (_) { /* imagem remota sem CORS: exporta o comunicado sem ela */ }
      }));
      await Promise.all(nodes.filter(function(n){return n.tagName==='svg' && !hidden.has(n);}).map(async function(n){
        try {
          // SVGs usam currentColor e classes do CSS da página. Ao serializar sem
          // estilos computados, o navegador assume preto. Congela as cores reais
          // de cada parte antes de rasterizar, preservando coração, tomate e cálice.
          var clone=n.cloneNode(true), originals=[n].concat(Array.prototype.slice.call(n.querySelectorAll('*')));
          var copies=[clone].concat(Array.prototype.slice.call(clone.querySelectorAll('*')));
          var pressed=n.closest('.rx-btn') && n.closest('.rx-btn').getAttribute('aria-pressed')==='true';
          originals.forEach(function(src,index){
            var dst=copies[index]; if(!dst) return;
            var st=getComputedStyle(src);
            var fill=st.fill, stroke=st.stroke, color=st.color;
            if(fill==='currentColor') fill=color;
            if(stroke==='currentColor') stroke=color;
            dst.style.setProperty('fill',fill);
            dst.style.setProperty('stroke',stroke);
            dst.style.setProperty('color',color);
            dst.style.setProperty('stroke-width',st.strokeWidth);
            dst.style.setProperty('stroke-linecap',st.strokeLinecap);
            dst.style.setProperty('stroke-linejoin',st.strokeLinejoin);
            dst.style.setProperty('opacity',st.opacity);
            dst.style.setProperty('visibility',st.visibility);
            dst.style.setProperty('display',st.display);
            // Não captura o quadro intermediário da animação de arremesso.
            dst.style.setProperty('transform','none');
            dst.style.setProperty('animation','none');
          });
          if(n.classList.contains('rx-ico-tomate')){
            var halo=clone.querySelector('.tm-halo'), drops=clone.querySelector('.tm-drops'), drips=clone.querySelector('.tm-drips');
            if(halo) halo.style.opacity=pressed?'.38':'0';
            if(drops) drops.style.opacity=pressed?'1':'0';
            if(drips) drips.style.opacity=pressed?'1':'0';
          }
          var markup=new XMLSerializer().serializeToString(clone);
          if (!/xmlns=/.test(markup)) markup=markup.replace('<svg','<svg xmlns="http://www.w3.org/2000/svg"');
          var data='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(markup), svgImg= new Image();
          await new Promise(function(resolve,reject){svgImg.onload=resolve;svgImg.onerror=reject;svgImg.src=data;});
          svgMap.set(n,svgImg);
        } catch (_) {}
      }));
      // Ícones de integração são imagens de fundo (só nas fichas de transporte).
      var fundoMap = new Map();
      await Promise.all(nodes.filter(function (n) { return n.closest && n.closest('.ft-ficha-card'); }).map(async function (n) {
        var m = /^url\("(data:image\/[^]*)"\)$/.exec(getComputedStyle(n).backgroundImage.replace(/\\"/g, '%22'));
        if (!m) return;
        var im = await imageFor(m[1]); if (im) fundoMap.set(n, im);
      }));
      // Pinta fundos, bordas, imagens, SVGs e texto na mesma ordem visual do DOM.
      function paint(n) {
        if (hidden.has(n)) return;
        var b=box(n); if (!b.w || !b.h) return;
        var cs=getComputedStyle(n), bg=color(cs.backgroundColor);
        var ficha=n.closest && n.closest('.ft-ficha-card');
        if (ficha && (cs.visibility==='hidden' || n.classList.contains('ft-sr'))) return; // texto só para leitor de tela
        if (bg) { ctx.save(); rounded(0,0,b,cs); ctx.fillStyle=bg; ctx.fill(); ctx.restore(); }
        var bw=parseFloat(cs.borderTopWidth)||0;
        // Nas fichas, divisória com borda só em cima é uma linha, não um retângulo.
        if (ficha && bw && color(cs.borderTopColor) && !parseFloat(cs.borderLeftWidth)) {
          ctx.fillStyle=cs.borderTopColor; ctx.fillRect(b.x,b.y,b.w,bw);
        } else if (bw && color(cs.borderTopColor)) {
          ctx.save(); rounded(0,0,b,cs); ctx.lineWidth=bw; ctx.strokeStyle=cs.borderTopColor; ctx.stroke(); ctx.restore();
        }
        var fundo=fundoMap.get(n);
        if (fundo) { ctx.save(); rounded(0,0,b,cs); ctx.clip(); ctx.drawImage(fundo,b.x,b.y,b.w,b.h); ctx.restore(); }
        if (ficha) pintarPseudo(ctx,n,b,cs,'::before',false);
        // Nome de ramal escrito na vertical (de baixo para cima).
        if (ficha && /^vertical/.test(cs.writingMode)) {
          ctx.save(); ctx.translate(b.x+b.w/2,b.y+b.h/2); ctx.rotate(-Math.PI/2);
          ctx.font=[cs.fontStyle,cs.fontWeight,cs.fontSize,cs.fontFamily].join(' ');
          ctx.fillStyle=cs.color; ctx.textAlign='center'; ctx.textBaseline='middle';
          ctx.fillText(n.textContent,0,0,b.h); ctx.restore();
          return;
        }
        if (n.tagName==='IMG') {
          var im=imageMap.get(n);
          if (im) {
            var fit=cs.objectFit||'fill', iw=im.naturalWidth, ih=im.naturalHeight, sx=0,sy=0,sw=iw,sh=ih;
            if (fit==='cover') { var ratio=Math.max(b.w/iw,b.h/ih); sw=b.w/ratio; sh=b.h/ratio; sx=(iw-sw)/2; sy=(ih-sh)/2; }
            ctx.save(); ctx.beginPath(); rounded(0,0,b,cs); ctx.clip(); ctx.drawImage(im,sx,sy,sw,sh,b.x,b.y,b.w,b.h); ctx.restore();
          }
        } else if (n.tagName==='svg') {
          var svgImg=svgMap.get(n); if(svgImg) ctx.drawImage(svgImg,b.x,b.y,b.w,b.h);
          return;
        }
        Array.prototype.forEach.call(n.childNodes,function(ch){
          if (ch.nodeType===1) paint(ch);
          else if (ch.nodeType===3 && ch.nodeValue.trim()) {
            // Mede os caracteres no DOM para identificar cada linha, mas desenha
            // cada sequência inteira. Assim o Canvas preserva kerning e espaçamento.
            var range=doc.createRange(), value=ch.nodeValue, offset=0, runs=[];
            ctx.font=[cs.fontStyle,cs.fontVariant,cs.fontWeight,cs.fontSize,cs.fontFamily].filter(Boolean).join(' ');
            try { if ('letterSpacing' in ctx) ctx.letterSpacing=cs.letterSpacing==='normal'?'0px':cs.letterSpacing; } catch (_) {}
            ctx.fillStyle=cs.color; ctx.textBaseline='alphabetic'; ctx.textAlign='left';
            Array.from(value).forEach(function(char){
              var len=char.length;
              range.setStart(ch,offset); range.setEnd(ch,offset+len); offset+=len;
              var r=range.getBoundingClientRect();
              if(!r.height) return;
              var line=runs.length?runs[runs.length-1]:null;
              if(line && Math.abs(line.top-r.top)<2) line.text+=char;
              else runs.push({text:char,left:r.left,top:r.top,height:r.height});
            });
            var metrics=ctx.measureText('Mg');
            var asc=metrics.fontBoundingBoxAscent || (parseFloat(cs.fontSize)||14)*.82;
            var desc=metrics.fontBoundingBoxDescent || (parseFloat(cs.fontSize)||14)*.22;
            runs.forEach(function(line){
              var baseline=(line.height>asc+desc?(line.height-asc-desc)/2:0)+asc;
              var escrito=line.text;
              if (ficha && cs.textTransform==='uppercase') escrito=escrito.toLocaleUpperCase('pt-BR');
              ctx.fillText(escrito,line.left-rect.left,line.top-rect.top+baseline);
              if (ficha && n.tagName==='S') ctx.fillRect(line.left-rect.left,line.top-rect.top+line.height*.52,ctx.measureText(escrito).width,2);
            });
          }
        });
        // z-index positivo (trilho por cima do balão) vai depois dos filhos.
        if (ficha) { pintarPseudo(ctx,n,b,cs,'::before',true); pintarPseudo(ctx,n,b,cs,'::after',false); pintarPseudo(ctx,n,b,cs,'::after',true); }
      }
      paint(elemento);
      return new Promise(function(ok,fail){cv.toBlob(function(blob){blob?ok(blob):fail(new Error('Falha ao exportar imagem.'));},'image/png');});
    });
  }
  function gerarImagem(elemento) {
    if (elemento && elemento !== $('planner-card') && elemento.closest && elemento.closest('#modal-farmacia'))
      return gerarImagemFiel(elemento).catch(function (e) { console.warn('Imagem pelo navegador falhou:', e); return gerarImagemElemento(elemento); });
    if (elemento && elemento !== $('planner-card')) return gerarImagemElemento(elemento);
    var card = $('planner-card'); if (!card) return Promise.reject(new Error('sem cartão'));
    fecharTip();
    var ed = card.querySelector('.pcard-name-in'); if (ed) ed.blur();
    return (doc.fonts && doc.fonts.ready ? doc.fonts.ready : Promise.resolve()).then(function () {
      var cr = card.getBoundingClientRect(), S = Math.min(3, Math.max(2, root.devicePixelRatio || 2));
      var cv = doc.createElement('canvas'); cv.width = Math.round(cr.width * S); cv.height = Math.round(cr.height * S);
      var c = cv.getContext('2d'); c.scale(S, S);
      var cs = getComputedStyle(card);
      arredondado(c, 0, 0, cr.width, cr.height, raios(cs)); c.fillStyle = cs.backgroundColor; c.fill();
      // textura (mesma malha do CSS) e fundo liso sob os textos
      var ink = cs.getPropertyValue('--pc-ink').trim() || '#15271d', escuro = doc.documentElement.classList.contains('dark');
      c.save(); arredondado(c, 0, 0, cr.width, cr.height, raios(cs)); c.clip();
      c.globalAlpha = escuro ? .08 : .075; c.strokeStyle = ink; c.lineWidth = 1; c.beginPath();
      var P = TEXTURA_PASSO, h = P / 2;
      for (var ty = 0; ty < cr.height + P; ty += P) for (var tx = 0; tx < cr.width + P; tx += P) {
        c.moveTo(tx + h, ty); c.lineTo(tx + P, ty + h); c.lineTo(tx + h, ty + P); c.lineTo(tx, ty + h); c.closePath();
        c.moveTo(tx, ty); c.lineTo(tx + P, ty + P); c.moveTo(tx + P, ty); c.lineTo(tx + h, ty + h);
      }
      c.stroke(); c.restore();
      c.fillStyle = cs.backgroundColor;
      card.querySelectorAll('.pcard-label, .pcard-value, .pcard-empty, .pcard-pill, .pcard-bar-num, .pcard-bar-lab').forEach(function (el) {
        var q = el.getBoundingClientRect(); if (!q.width || !q.height) return; var m = 4.5; arredondado(c, q.left - cr.left - m, q.top - cr.top - m, q.width + 2 * m, q.height + 2 * m, el.classList.contains('pcard-pill') ? q.height / 2 + m : 4.8 + m); c.fill();
      });
      var rel = function (el) { var r = el.getBoundingClientRect(); return { x: r.left - cr.left, y: r.top - cr.top, w: r.width, h: r.height }; };

      // foto
      var fb = $('pcard-photo'), fr = rel(fb), fcs = getComputedStyle(fb), url = fotoAtual();
      c.save(); c.beginPath(); c.arc(fr.x + fr.w / 2, fr.y + fr.h / 2, fr.w / 2, 0, Math.PI * 2); c.clip();
      c.fillStyle = fcs.backgroundColor; c.fillRect(fr.x, fr.y, fr.w, fr.h);
      var pronto = url ? carregarImagem(url).then(function (img) {
        var lado = Math.min(img.naturalWidth, img.naturalHeight), sx = (img.naturalWidth - lado) / 2, sy = (img.naturalHeight - lado) / 2;
        c.drawImage(img, sx, sy, lado, lado, fr.x, fr.y, fr.w, fr.h);
      }) : Promise.resolve().then(function () {
        var ph = fb.querySelector('.pcard-photo-ph'), k = fr.w / 96, pcs = getComputedStyle(ph); c.fillStyle = pcs.fill && pcs.fill !== 'none' ? pcs.fill : '#fff';
        c.save(); c.translate(fr.x, fr.y); c.scale(k, k); c.beginPath(); c.arc(48, 36, 15, 0, Math.PI * 2); c.fill(); c.fill(new Path2D('M17 88c2-17 14-26 31-26s29 9 31 26z')); c.restore();
      });
      return pronto.catch(function () { /* foto ilegível: fica o círculo */ }).then(function () {
        c.restore();
        // textos
        card.querySelectorAll('.pcard-label, .pcard-value, .pcard-bar-num > span, .pcard-bar-lab').forEach(function (el) { if (!el.closest('.pcard-pill')) texto(c, el, cr); });
        // pílulas
        card.querySelectorAll('.pcard-pill').forEach(function (p) {
          var r = rel(p), pcs = getComputedStyle(p);
          arredondado(c, r.x + .75, r.y + .75, r.w - 1.5, r.h - 1.5, raios(pcs)); c.fillStyle = pcs.backgroundColor; c.fill();
          c.lineWidth = parseFloat(pcs.borderTopWidth) || 1.5; c.strokeStyle = pcs.borderTopColor; c.stroke();
          texto(c, p, cr);
        });
        // barras
        card.querySelectorAll('.pcard-fill').forEach(function (b) { var r = rel(b), bcs = getComputedStyle(b); arredondado(c, r.x, r.y, r.w, r.h, raios(bcs)); c.fillStyle = bcs.backgroundColor; c.fill(); });
        // triângulo de aviso (aparece na imagem só quando está visível na tela)
        var w = $('pcard-warn');
        if (w && !w.hidden) {
          var wr = rel(w), k = wr.w / 24, wcs = getComputedStyle(w);
          c.save(); c.translate(wr.x, wr.y); c.scale(k, k);
          c.fillStyle = wcs.color; c.fill(new Path2D('M12 2.6 22.4 20.6H1.6z')); c.lineJoin = 'round'; c.lineWidth = 1.6; c.strokeStyle = wcs.color; c.stroke(new Path2D('M12 2.6 22.4 20.6H1.6z'));
          c.strokeStyle = '#fff'; c.lineWidth = 2.2; c.lineCap = 'round'; c.beginPath(); c.moveTo(12, 9.2); c.lineTo(12, 14.4); c.stroke();
          c.fillStyle = '#fff'; c.beginPath(); c.arc(12, 17.4, 1.25, 0, Math.PI * 2); c.fill(); c.restore();
        }
        return new Promise(function (ok, erro) { cv.toBlob(function (b) { b ? ok(b) : erro(new Error('toBlob')); }, 'image/png'); });
      });
    });
  }

  /* ---------- menu de compartilhamento ---------- */
  var sheet = null;
  function fecharSheet() { if (!sheet) return; if (sheet.url) URL.revokeObjectURL(sheet.url); sheet.el.remove(); doc.removeEventListener('keydown', sheet.tecla, true); var f = sheet.foco; sheet = null; try { f && f.focus({ preventScroll: true }); } catch (_) { /* foco perdido */ } }
  function abrirCompartilhar(opcoes) {
    opcoes = opcoes && typeof opcoes === 'object' ? opcoes : {};
    var gerar = typeof opcoes.gerarImagem === 'function' ? opcoes.gerarImagem : gerarImagem;
    var titulo = typeof opcoes.titulo === 'string' ? opcoes.titulo : 'Compartilhar cartão';
    var nomeArquivo = typeof opcoes.nomeArquivo === 'string' ? opcoes.nomeArquivo : 'meu-cartao-planejador.png';
    if (sheet) return;
    var el = doc.createElement('div'); el.className = 'pcard-sheet'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', tr(titulo));
    el.setAttribute('data-no-tab-swipe', 'true');
    el.innerHTML = '<div class="pcard-sheet-box"><p class="pcard-sheet-t"></p><div class="pcard-sheet-prev" aria-live="polite"><span class="pcard-sheet-wait"></span></div><div class="pcard-sheet-acts"></div><button type="button" class="pcard-sheet-x"></button></div>';
    el.querySelector('.pcard-sheet-t').textContent = tr(titulo);
    el.querySelector('.pcard-sheet-wait').textContent = tr('Preparando a imagem…');
    el.querySelector('.pcard-sheet-x').textContent = tr('Fechar');
    doc.body.appendChild(el);
    var estado = { el: el, url: '', foco: doc.activeElement, tecla: function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fecharSheet(); } } };
    sheet = estado; doc.addEventListener('keydown', estado.tecla, true);
    el.addEventListener('pointerdown', function (e) { if (e.target === el) fecharSheet(); });
    el.querySelector('.pcard-sheet-x').addEventListener('click', fecharSheet);
    el.querySelector('.pcard-sheet-x').focus({ preventScroll: true });
    Promise.resolve().then(gerar).then(function (blob) {
      if (sheet !== estado) return;
      estado.url = URL.createObjectURL(blob);
      var prev = el.querySelector('.pcard-sheet-prev'); prev.textContent = '';
      var img = doc.createElement('img'); img.src = estado.url; img.alt = tr(titulo === 'Compartilhar comunicado' ? 'Prévia do comunicado' : 'Prévia do cartão'); prev.appendChild(img);
      var acts = el.querySelector('.pcard-sheet-acts');
      var arq = new File([blob], nomeArquivo, { type: 'image/png' });
      function botao(txt, fn) { var b = doc.createElement('button'); b.type = 'button'; b.className = 'pcard-sheet-b'; b.textContent = tr(txt); b.addEventListener('click', fn); acts.appendChild(b); return b; }
      var msg = doc.createElement('p'); msg.className = 'pcard-sheet-msg'; msg.setAttribute('role', 'status'); el.querySelector('.pcard-sheet-box').insertBefore(msg, el.querySelector('.pcard-sheet-x'));
      var dizer = function (t) { msg.textContent = tr(t); };
      if (navigator.canShare && navigator.share) {
        var ok = false; try { ok = navigator.canShare({ files: [arq] }); } catch (_) { ok = false; }
        if (ok) botao('Enviar para…', function () { navigator.share({ files: [arq], title: tr(titulo) }).catch(function (e) { if (e && e.name !== 'AbortError') dizer('Não foi possível abrir o compartilhamento.'); }); }).classList.add('is-primario');
      }
      botao('Salvar imagem', function () { var a = doc.createElement('a'); a.href = estado.url; a.download = arq.name; doc.body.appendChild(a); a.click(); a.remove(); dizer('Imagem salva.'); });
      if (root.ClipboardItem && navigator.clipboard && navigator.clipboard.write) botao('Copiar imagem', function () {
        navigator.clipboard.write([new root.ClipboardItem({ 'image/png': blob })]).then(function () { dizer('Imagem copiada.'); }, function () { dizer('Não foi possível copiar a imagem.'); });
      });
      if (!acts.querySelector('.is-primario')) acts.firstChild.classList.add('is-primario');
    }).catch(function (erro) {
      if (sheet !== estado) return;
      try { console.error('[Compartilhamento] Falha ao preparar a imagem:', erro); } catch (_) {}
      el.querySelector('.pcard-sheet-prev').textContent = tr('Não foi possível gerar a imagem.');
    });
  }

  function iniciar() {
    if (!$('planner-card')) return;
    $('pcard-name').addEventListener('click', editarNome);
    $('pcard-share').addEventListener('click', abrirCompartilhar);
    ligarFoto(); ligarAviso(); renderizar();
    try { if (typeof updatePlannerSummary === 'function') updatePlannerSummary(); } catch (_) { /* a primeira marcação atualiza o cartão */ }
  }

  root.CartaoPlanejador = { dados: dados, atualizar: renderizar, imagem: gerarImagem, apelido: apelido, rotulo: rotulo, compartilhar: abrirCompartilhar, compartilharImagem: function (gerador, titulo, nomeArquivo) { abrirCompartilhar({ gerarImagem: gerador, titulo: titulo, nomeArquivo: nomeArquivo }); } };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})(window);
