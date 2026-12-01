/* farmacia-comandos.js — Central visual de comandos da FarmácIA.
 * Os atalhos usam o mesmo formulário/evento do chat, portanto respeitam o roteador local e a IA existente.
 */
(function () {
  'use strict';
  var doc = document, win = window;
  var GRUPOS = [
    { titulo: 'Controlar o site', itens: [
      ['Abrir planejador', 'abre minha grade'], ['Abrir grade atual', 'abre minha grade atual'], ['Abrir calendário', 'abre calendário'], ['Abrir anotações', 'abre minhas anotações'],
      ['Abrir comunicados', 'abre comunicados'], ['Abrir configurações', 'abre configurações'], ['Biblioteca de imagens', 'abre minha biblioteca'], ['Nova conversa', 'nova conversa'], ['Tela inicial', 'volta para a tela inicial']
    ]},
    { titulo: 'Relógio e foco', itens: [
      ['Cronômetro', 'abre cronômetro'], ['Pausar cronômetro', 'pausar cronômetro'], ['Zerar cronômetro', 'zerar cronômetro'], ['Temporizador de 25 min', 'timer de 25 minutos'], ['Pausar temporizador', 'pausar temporizador'], ['Retomar temporizador', 'retomar temporizador'],
      ['Sessão de estudo · 50 min', 'hora de estudar'], ['Pausa · 10 min', 'pausa de 10 minutos'], ['Modo concentração', 'ativa modo concentração']
    ]},
    { titulo: 'Estudar Farmácia', itens: [
      ['Quiz de Farmacologia', 'me faça um quiz sobre Farmacologia'], ['Flashcards de Farmacocinética', 'crie flashcards sobre Farmacocinética'], ['Simulado', 'monte um simulado de Farmácia'],
      ['Mapa mental', 'faça um mapa mental sobre Farmácia'], ['Estrutura molecular', 'desenhe a estrutura molecular da cafeína'], ['Tabela periódica', 'mostre a tabela periódica'], ['Explicação passo a passo', 'quero estudar um assunto passo a passo']
    ]},
    { titulo: 'Rotinas personalizadas', itens: [ ['Ver minhas rotinas', 'listar minhas rotinas'], ['Como criar uma rotina', 'como criar uma rotina'] ]},
    { titulo: 'Ferramentas', itens: [
      ['Calcular meu CR', 'calcule meu CR'], ['Converter arquivos para PDF', 'abrir conversor para PDF'],
      ['Tema escuro', 'ative o modo escuro'], ['Tema claro', 'ative o modo claro'], ['Ajuda e comandos', 'o que você pode fazer?']
    ]}
  ];
  function el(tag, cls, txt) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }
  function enviar(texto) {
    var input = doc.getElementById('farma-input'), form = doc.getElementById('farma-form');
    if (!input || !form) return;
    input.value = texto;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    if (typeof form.requestSubmit === 'function') form.requestSubmit();
    else form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  }
  function init() {
    var screen = doc.querySelector('#modal-farmacia .farma-screen');
    var header = screen && screen.querySelector('.farma-header');
    if (!screen || !header || doc.getElementById('farma-command-btn')) return;
    var btn = el('button', 'farma-tool farma-command-btn');
    btn.id = 'farma-command-btn'; btn.type = 'button';
    btn.setAttribute('aria-label', 'Abrir central de comandos'); btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'farma-command-panel'); btn.title = 'Comandos';
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"></path><circle cx="8" cy="6" r="1.6"></circle><circle cx="15" cy="12" r="1.6"></circle><circle cx="10" cy="18" r="1.6"></circle></svg>';
    var reset = doc.getElementById('farma-reset');
    if (reset) header.insertBefore(btn, reset); else header.appendChild(btn);

    var panel = el('section', 'farma-command-panel');
    panel.id = 'farma-command-panel'; panel.hidden = true;
    panel.setAttribute('aria-label', 'Central de comandos da FarmácIA');
    var topo = el('div', 'farma-command-top');
    var titulo = el('strong', '', 'O que você quer fazer?');
    var fechar = el('button', 'farma-command-close', 'Fechar'); fechar.type = 'button';
    topo.appendChild(titulo); topo.appendChild(fechar); panel.appendChild(topo);
    GRUPOS.forEach(function (grupo) {
      var sec = el('div', 'farma-command-group');
      sec.appendChild(el('h3', '', grupo.titulo));
      var lista = el('div', 'farma-command-list');
      grupo.itens.forEach(function (item) {
        var b = el('button', 'farma-command-item', item[0]);
        b.type = 'button'; b.dataset.command = item[1];
        lista.appendChild(b);
      });
      sec.appendChild(lista); panel.appendChild(sec);
    });
    screen.appendChild(panel);
    function fecharPainel() { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
    function abrirPainel() { panel.hidden = false; btn.setAttribute('aria-expanded', 'true'); }
    btn.addEventListener('click', function () { panel.hidden ? abrirPainel() : fecharPainel(); });
    fechar.addEventListener('click', fecharPainel);
    panel.addEventListener('click', function (e) {
      var item = e.target.closest('[data-command]');
      if (!item) return;
      var q = item.dataset.command;
      fecharPainel();
      enviar(q);
    });
    doc.addEventListener('click', function (e) {
      if (!panel.hidden && !panel.contains(e.target) && !btn.contains(e.target)) fecharPainel();
    });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) fecharPainel(); });
  }
  win.FarmaComandos = { grupos: GRUPOS, enviar: enviar, abrir: function () { var b = doc.getElementById('farma-command-btn'); if (b) b.click(); } };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})();