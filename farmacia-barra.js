/* =========================================================
   Barra de mensagem da FarmacIA (v0.6.9)
   - Sem texto: só o campo (cálice | divisória | texto). Com texto: o texto sobe e aparece a linha de baixo
     com o botão "+", a opção escolhida e o envio (seta em bola verde, dentro da barra).
   - "+" abre a folha "Selecionar opção": Câmera, Fotos, Arquivos e a lista de opções.
   - Câmera/Fotos abrem o editor de imagem (editor-imagem.js); o resultado entra como anexo.
   Esta camada só cuida da interface. A lógica de cada opção (ex.: conversor de PDF) fica a cargo de quem
   escutar o evento "farma:enviar" (document), que traz { texto, opcao, anexos }.
   ========================================================= */
(function () {
  'use strict';
  var doc = document, win = window;

  // Para acrescentar opções, basta incluir um item aqui.
  var OPCOES = [
    { id: 'pdf', nome: 'Conversor para PDF', sub: 'Transforma qualquer arquivo, ou imagem, em PDF' }
  ];

  function T(x) { return typeof win.T === 'function' ? win.T(x) : x; }
  function $(id) { return doc.getElementById(id); }
  function mk(tag, cls) { var el = doc.createElement(tag); if (cls) el.className = cls; return el; }

  var form, box, input, bar, send, plus, chip, chipNome, anexosEl, sheet, lista;
  var estado = { opcao: null, anexos: [] };
  var ocupado = false;   // a FarmacIA está pensando: o envio vira "Parar"
  var focoUsuario = false; // só expande por foco depois de interação direta no campo
  var seq = 0;

  /* ---------- aparência: recolhida × expandida ---------- */
  function sync() {
    if (!input) return;
    var texto = input.value.trim().length > 0, temAnexo = estado.anexos.length > 0;
    var foco = focoUsuario && box.contains(doc.activeElement);
    var editor = !!(win.EditorImagem && win.EditorImagem.aberto());
    // A folha de opções não expande a barra; só a interação com o campo faz isso.
    var expandida = foco || texto || temAnexo || ocupado || editor;
    box.classList.toggle('is-expandida', expandida);
    plus.hidden = !expandida;
    send.hidden = false;
    send.classList.toggle('is-stop', ocupado);
    send.disabled = ocupado ? false : !(texto || temAnexo);
    var rot = T(ocupado ? 'Parar' : 'Enviar');
    send.setAttribute('aria-label', rot); send.setAttribute('title', rot);
    chip.hidden = !estado.opcao;
    if (estado.opcao) chipNome.textContent = T(estado.opcao.nome);
    chip.setAttribute('aria-label', estado.opcao ? T('Remover opção selecionada') + ': ' + T(estado.opcao.nome) : T('Remover opção selecionada'));
    anexosEl.hidden = !temAnexo;
    // altura do campo: 1 linha recolhida; cresce com o texto até 10 linhas (a 11ª nunca aparece: rola, com degradê nas bordas)
    input.style.height = 'auto';
    var cheio = input.scrollHeight, max = alturaMaxima(), estoura = cheio > max + 1;
    if (expandida) input.style.height = Math.min(cheio, max) + 'px';
    else input.style.removeProperty('height');
    input.style.overflowY = expandida && estoura ? 'auto' : 'hidden';
    if (expandir) expandir.hidden = !!(tela && !tela.hidden);
    degrade();
  }
  var ALTURA_LINHA = 24, MAX_LINHAS = 10, expandir = null, tela = null, telaTxt = null;
  // 10 linhas, ou menos se o teclado deixar pouco espaço (nunca fração de linha: o corte é sempre entre linhas)
  function alturaMaxima() {
    var vv = win.visualViewport, h = vv ? vv.height : win.innerHeight;
    var linhas = Math.max(3, Math.min(MAX_LINHAS, Math.floor((h * 0.42) / ALTURA_LINHA)));
    var pad = parseFloat(win.getComputedStyle(input).paddingBottom) || 0;
    return linhas * ALTURA_LINHA + pad;
  }
  // degradê: só nas bordas onde ainda há texto escondido (o fim da linha vai ficando cinza e some)
  function degrade() {
    if (!input) return;
    var rolavel = input.scrollHeight > input.clientHeight + 1 && win.getComputedStyle(input).overflowY !== 'hidden';
    input.classList.toggle('fade-topo', rolavel && input.scrollTop > 2);
    input.classList.toggle('fade-base', rolavel && input.scrollTop + input.clientHeight < input.scrollHeight - 2);
  }

  /* ---------- texto em tela cheia (ver e editar o que foi escrito) ---------- */
  var ICO_EXPANDIR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7.5 7.5M3 21l7.5-7.5"></path></svg>';
  var ICO_RECOLHER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10h-6V4M4 14h6v6M14 10l7-7M10 14l-7 7"></path></svg>';
  function ajustarTela() {
    if (!tela || tela.hidden) return;
    var vv = win.visualViewport;
    tela.style.height = vv ? vv.height + 'px' : '100%';
    tela.style.top = vv ? vv.offsetTop + 'px' : '0';
  }
  function abrirTela() {
    if (!tela) criarTela();
    telaTxt.value = input.value;
    tela.hidden = false; doc.documentElement.classList.add('farma-full-on');
    ajustarTela(); sync();
    win.requestAnimationFrame(function () { tela.classList.add('is-open'); });
    try { telaTxt.focus({ preventScroll: true }); telaTxt.setSelectionRange(telaTxt.value.length, telaTxt.value.length); } catch (_) {}
  }
  function fecharTela(enviarAgora) {
    if (!tela || tela.hidden) return;
    input.value = telaTxt.value;
    tela.classList.remove('is-open'); tela.hidden = true; doc.documentElement.classList.remove('farma-full-on');
    sync();
    if (enviarAgora) { if (form.requestSubmit) form.requestSubmit(); else form.dispatchEvent(new Event('submit', { cancelable: true })); }
    else { try { input.focus({ preventScroll: true }); input.setSelectionRange(input.value.length, input.value.length); } catch (_) {} }
  }
  function criarTela() {
    tela = mk('div', 'farma-full'); tela.id = 'farma-full'; tela.hidden = true; tela.setAttribute('role', 'dialog'); tela.setAttribute('aria-modal', 'true');
    tela.setAttribute('aria-label', T('Mensagem em tela cheia')); tela.setAttribute('data-no-tab-swipe', 'true');
    var topo = mk('div', 'farma-full-top');
    var t = mk('span', 'farma-full-t'); t.textContent = T('Sua mensagem'); topo.appendChild(t);
    var fe = mk('button', 'farma-full-x'); fe.type = 'button'; fe.innerHTML = ICO_RECOLHER; fe.setAttribute('aria-label', T('Voltar para o chat')); fe.title = T('Voltar para o chat');
    fe.addEventListener('click', function () { fecharTela(false); }); topo.appendChild(fe);
    telaTxt = mk('textarea', 'farma-full-txt'); telaTxt.setAttribute('aria-label', T('Mensagem')); telaTxt.spellcheck = false; telaTxt.setAttribute('enterkeyhint', 'enter');
    telaTxt.addEventListener('input', function () { input.value = telaTxt.value; });
    var rod = mk('div', 'farma-full-bot');
    var en = mk('button', 'farma-full-send'); en.type = 'button'; en.setAttribute('aria-label', T('Enviar')); en.title = T('Enviar');
    en.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"></path></svg>';
    en.addEventListener('click', function () { if (telaTxt.value.trim()) fecharTela(true); }); rod.appendChild(en);
    tela.appendChild(topo); tela.appendChild(telaTxt); tela.appendChild(rod);
    ($('modal-farmacia') || doc.body).appendChild(tela);
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !tela.hidden) { e.preventDefault(); e.stopPropagation(); fecharTela(false); } }, true);
    if (win.visualViewport) { win.visualViewport.addEventListener('resize', ajustarTela); win.visualViewport.addEventListener('scroll', ajustarTela); }
  }

  /* ---------- anexos ---------- */
  function adicionarAnexo(arquivo, nome) {
    var a = { id: ++seq, arquivo: arquivo, nome: nome || arquivo.name || T('Arquivo'), imagem: /^image\//.test(arquivo.type), url: '' };
    if (a.imagem) a.url = URL.createObjectURL(arquivo);
    estado.anexos.push(a); desenharAnexos(); sync();
  }
  function removerAnexo(id) {
    estado.anexos = estado.anexos.filter(function (a) { if (a.id === id && a.url) URL.revokeObjectURL(a.url); return a.id !== id; });
    desenharAnexos(); sync();
  }
  function desenharAnexos() {
    anexosEl.innerHTML = '';
    estado.anexos.forEach(function (a) {
      var it = mk('div', 'farma-anexo' + (a.imagem ? ' is-img' : '')); it.setAttribute('role', 'listitem');
      if (a.imagem) { var im = mk('img'); im.src = a.url; im.alt = a.nome; it.appendChild(im); }
      else {
        it.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"></path><path d="M14 2v4a2 2 0 0 0 2 2h4"></path></svg>';
        var n = mk('span', 'farma-anexo-nome'); n.textContent = a.nome; it.appendChild(n);
      }
      var x = mk('button', 'farma-anexo-x'); x.type = 'button';
      x.setAttribute('aria-label', T('Remover anexo') + ': ' + a.nome);
      x.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"></path></svg>';
      x.addEventListener('click', function () { removerAnexo(a.id); input.focus({ preventScroll: true }); });
      it.appendChild(x); anexosEl.appendChild(it);
    });
  }

  /* ---------- folha "Selecionar opção" ---------- */
  var fecharTimer = 0;
  function desenharLista() {
    lista.innerHTML = '';
    OPCOES.forEach(function (o) {
      var on = estado.opcao && estado.opcao.id === o.id;
      var li = mk('li'); li.setAttribute('role', 'presentation');
      var b = mk('button', 'farma-opt' + (on ? ' is-on' : '')); b.type = 'button';
      b.setAttribute('role', 'option'); b.setAttribute('aria-selected', on ? 'true' : 'false'); b.setAttribute('data-farma-opcao', o.id);
      var t = mk('span', 'farma-opt-t'); t.textContent = T(o.nome);
      var s = mk('span', 'farma-opt-s'); s.textContent = T(o.sub);
      var txt = mk('span', 'farma-opt-txt'); txt.appendChild(t); txt.appendChild(s); b.appendChild(txt);
      var ck = mk('span', 'farma-opt-ck');
      ck.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg>';
      b.appendChild(ck); li.appendChild(b); lista.appendChild(li);
    });
  }
  function abrirFolha() {
    win.clearTimeout(fecharTimer);
    desenharLista();
    sheet.hidden = false; doc.documentElement.classList.add('farma-sheet-on');
    plus.setAttribute('aria-expanded', 'true'); sync();
    win.requestAnimationFrame(function () { win.requestAnimationFrame(function () { sheet.classList.add('is-open'); }); });
    var x = sheet.querySelector('.farma-sheet-x'); if (x) x.focus({ preventScroll: true });
  }
  function fecharFolha(devolverFoco) {
    if (sheet.hidden) return;
    sheet.classList.remove('is-open');
    plus.setAttribute('aria-expanded', 'false');
    var reduz = win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches || doc.documentElement.classList.contains('no-anim');
    fecharTimer = win.setTimeout(function () { sheet.hidden = true; doc.documentElement.classList.remove('farma-sheet-on'); sync(); }, reduz ? 0 : 260);
    if (devolverFoco !== false) { try { plus.focus({ preventScroll: true }); } catch (_) {} }
  }
  function abrirSeletor(id) {
    var inp = $(id); if (!inp) return;
    try { if (id === 'farma-file-fotos' && inp.showPicker) inp.showPicker(); else inp.click(); } catch (_) { inp.click(); }
  }
  function aoEscolherArquivo(e, tipo) {
    var inp = e.target, fs = Array.prototype.slice.call(inp.files || []);
    inp.value = '';
    if (!fs.length) return;
    fecharFolha(false);
    var f = fs[0];
    // várias seleções, ou opção "Conversor para PDF": os arquivos entram como estão (sem editor de imagem)
    if (fs.length > 1 || (estado.opcao && estado.opcao.id === 'pdf')) { fs.forEach(function (x) { adicionarAnexo(x); }); return; }
    if (tipo !== 'arquivos' && /^image\//.test(f.type) && win.EditorImagem) {
      win.EditorImagem.abrir(f, { aoConfirmar: function (blob, nome) { adicionarAnexo(new File([blob], nome, { type: blob.type }), nome); try { input.focus({ preventScroll: true }); } catch (_) {} }, aoCancelar: function () { sync(); } });
      sync();
    } else adicionarAnexo(f);
  }
  function escolherOpcao(id) {
    var o = OPCOES.filter(function (x) { return x.id === id; })[0];
    estado.opcao = (estado.opcao && estado.opcao.id === id) ? null : (o || null);   // tocar de novo desmarca
    sync(); fecharFolha(false);
    try { input.focus({ preventScroll: true }); } catch (_) {}
  }

  /* ---------- envio ---------- */
  function enviar() {
    if (ocupado) return;
    var texto = input.value.trim(), anexos = estado.anexos.slice();
    if (!texto && !anexos.length) return;
    var det = { texto: texto, opcao: estado.opcao ? estado.opcao.id : null, anexos: anexos.map(function (a) { return a.arquivo; }), tratado: false };
    // Quem implementar uma opção (ex.: conversor de PDF) escuta este evento, marca det.tratado = true e responde
    // com FarmacIA.adicionarResposta(html). Sem isso a FarmacIA responde só o texto.
    try { doc.dispatchEvent(new CustomEvent('farma:enviar', { detail: det })); } catch (_) {}
    try { if (win.FarmaMensagens && win.FarmaMensagens.aoEnviar) win.FarmaMensagens.aoEnviar(); } catch (_) {}   // edição: apaga a mensagem antiga (e o que veio depois) antes de reenviar
    var vista = anexos.map(function (a) { return { url: a.url, nome: a.nome, imagem: a.imagem, arquivo: a.arquivo }; });   // as miniaturas passam para o chat
    estado.anexos = []; estado.opcao = null; desenharAnexos();
    input.value = '';
    if (win.FarmacIA) win.FarmacIA.ask(texto, null, { anexos: vista, opcao: det.opcao, tratado: det.tratado });
    sync();
  }

  function init() {
    form = $('farma-form'); input = $('farma-input'); send = $('farma-send');
    box = $('farma-box'); bar = $('farma-bar'); plus = $('farma-plus'); chip = $('farma-opcao'); chipNome = $('farma-opcao-nome');
    anexosEl = $('farma-anexos'); sheet = $('farma-sheet'); lista = $('farma-sheet-list');
    if (!form || !input || !box || !sheet) return;

    // o texto pode ser limpo por código (ao enviar, ao reiniciar): reavalia sempre que o valor muda
    var desc = Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, 'value');
    if (desc && desc.set) Object.defineProperty(input, 'value', { configurable: true, get: function () { return desc.get.call(input); }, set: function (v) { desc.set.call(input, v); sync(); } });

    expandir = mk('button', 'farma-expandir'); expandir.type = 'button'; expandir.id = 'farma-expandir'; expandir.hidden = false;
    expandir.innerHTML = ICO_EXPANDIR; expandir.setAttribute('aria-label', T('Abrir em tela cheia')); expandir.title = T('Abrir em tela cheia');
    // Ações ficam sempre na linha inferior; nunca ocupam a mesma linha do texto.
    bar.appendChild(expandir);
    bar.appendChild(send);
    expandir.addEventListener('click', abrirTela);
    input.addEventListener('scroll', degrade, { passive: true });
    if (win.visualViewport) win.visualViewport.addEventListener('resize', sync);
    input.addEventListener('input', sync);
    input.addEventListener('pointerdown', function () { focoUsuario = true; });
    // No toque (celular/tablet) a tecla do teclado pula linha e o envio fica no botão; no computador Enter continua enviando.
    var toque = !!(win.matchMedia && win.matchMedia('(pointer: coarse)').matches);
    if (toque) input.setAttribute('enterkeyhint', 'enter');
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !toque && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        if (!ocupado && (input.value.trim() || estado.anexos.length)) { if (form.requestSubmit) form.requestSubmit(); else form.dispatchEvent(new Event('submit', { cancelable: true })); }
      }
    });
    // o envio é daqui (texto e/ou anexos); o tratamento antigo do formulário não deve rodar junto
    form.addEventListener('submit', function (e) { e.preventDefault(); e.stopImmediatePropagation(); enviar(); }, true);
    send.addEventListener('click', function (e) { if (ocupado) { e.preventDefault(); e.stopPropagation(); if (win.FarmacIA && win.FarmacIA.parar) win.FarmacIA.parar(); } }, true);
    // tocar nos botões da barra não tira o foco do campo (o teclado e a barra expandida ficam)
    bar.addEventListener('pointerdown', function (e) { if (e.target.closest && e.target.closest('button')) e.preventDefault(); });
    anexosEl.addEventListener('pointerdown', function (e) { if (e.target.closest && e.target.closest('button')) e.preventDefault(); });
    box.addEventListener('focusin', sync);
    box.addEventListener('focusout', function () { win.setTimeout(function () { if (!box.contains(doc.activeElement)) focoUsuario = false; sync(); }, 150); });
    doc.addEventListener('farma:ocupado', function (e) { ocupado = !!(e.detail && e.detail.ocupado); sync(); });
    ocupado = !!(win.FarmacIA && win.FarmacIA.ocupado && win.FarmacIA.ocupado());

    plus.addEventListener('click', function () { if (sheet.hidden) abrirFolha(); else fecharFolha(); });
    // a taça do campo faz o mesmo que o "+": abre a folha "Selecionar opção"
    var taca = box.querySelector('.farma-composer-mark');
    if (taca) {
      taca.setAttribute('role', 'button'); taca.setAttribute('tabindex', '0');
      taca.setAttribute('aria-haspopup', 'dialog'); taca.setAttribute('aria-controls', 'farma-sheet');
      taca.setAttribute('aria-label', T('Adicionar')); taca.classList.add('is-acao');
      taca.addEventListener('pointerdown', function (e) { e.preventDefault(); });   // não tira nem dá foco ao campo (a barra não se mexe sob o dedo)
      taca.addEventListener('click', function (e) { e.preventDefault(); plus.click(); });
      taca.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); plus.click(); } });
    }
    chip.addEventListener('click', function () { estado.opcao = null; sync(); input.focus({ preventScroll: true }); });
    sheet.addEventListener('click', function (e) {
      var t = e.target; if (!t.closest) return;
      if (t.closest('[data-farma-sheet-close]')) { fecharFolha(); return; }
      var pick = t.closest('[data-farma-pick]');
      if (pick) { abrirSeletor('farma-file-' + pick.getAttribute('data-farma-pick')); return; }
      var op = t.closest('[data-farma-opcao]');
      if (op) escolherOpcao(op.getAttribute('data-farma-opcao'));
    });
    ['camera', 'fotos', 'arquivos'].forEach(function (k) { $('farma-file-' + k).addEventListener('change', function (e) { aoEscolherArquivo(e, k); }); });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sheet.hidden && !(win.EditorImagem && win.EditorImagem.aberto())) { e.preventDefault(); fecharFolha(); } });
    // trocar de aba ou abrir o menu lateral fecha a folha
    doc.addEventListener('click', function (e) { if (!sheet.hidden && e.target.closest && e.target.closest('#bottom-nav, #farma-menu-btn')) fecharFolha(false); }, true);
    sync();
  }

  win.FarmaBarra = { definirTexto: function (t) { input.value = t; sync(); try { input.focus({ preventScroll: true }); input.setSelectionRange(t.length, t.length); } catch (_) {} }, abrirTela: abrirTela, fecharTela: fecharTela, opcoes: OPCOES, estado: function () { return { opcao: estado.opcao && estado.opcao.id, anexos: estado.anexos.length }; }, sync: sync };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})();
