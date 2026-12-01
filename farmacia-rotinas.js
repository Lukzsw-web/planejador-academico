/* farmacia-rotinas.js — Rotinas personalizadas de comandos, salvas localmente.
 * Só permite ações explícitas reconhecidas pelo roteador FarmaControle; nunca executa código fornecido pelo usuário.
 */
(function () {
  'use strict';
  var win = window, KEY = 'farmacia_rotinas_v1', MAX_ROTINAS = 20, MAX_ACOES = 8;
  function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]); }); }
  function ler() {
    try { var v = JSON.parse(win.localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; }
    catch (_) { return []; }
  }
  function salvarTudo(v) {
    try { win.localStorage.setItem(KEY, JSON.stringify(v)); return true; }
    catch (_) { return false; }
  }
  function acaoPermitida(a) {
    var n = norm(a);
    return /^(abra|abre|abrir|mostre|mostrar|va para|ir para|volte|voltar|retorne|retornar|inicie|iniciar|comece|comecar|ativa|ative|ativar|desative|desativar|expanda|expandir|recolha|recolher|busque|buscar|procure|localize|encontre|calcule|calcular|calcula|qual|quanto|minha nota|registre|registrar|anote|salve|timer|temporizador|ampulheta|pausar|parar|retomar|continuar|cancelar|zerar|resetar|modo concentracao|sair do modo concentracao|hora de estudar|pausa de|pomodoro|aumentar|diminuir)\b/.test(n) &&
      !/^(crie|criar|salve|salvar|execute|executar|rode|rodar|inicie|iniciar|apague|apagar|exclua|excluir|remova|remover|listar|mostre|mostrar) rotina\\b/.test(n) && !/^(listar|mostre|mostrar) minhas rotinas\\b/.test(n);
  }
  function salvar(nome, acoes) {
    nome = String(nome || '').trim().replace(/^["']|["']$/g, '').slice(0, 40);
    var n = norm(nome), lista = ler();
    if (!nome || !acoes.length || acoes.length > MAX_ACOES) return { ok: false, erro: 'Use um nome e de 1 a 8 ações por rotina.' };
    if (lista.length >= MAX_ROTINAS && !lista.some(function (r) { return norm(r.nome) === n; })) return { ok: false, erro: 'Você já chegou ao limite de 20 rotinas.' };
    if (acoes.some(function (a) { return !acaoPermitida(a); })) return { ok: false, erro: 'Uma das ações não é compatível. Use comandos de navegação, tema, relógio, notas ou planejador.' };
    var item = { nome: nome, acoes: acoes.map(function (a) { return String(a).trim(); }), atualizado: Date.now() };
    var i = lista.findIndex(function (r) { return norm(r.nome) === n; });
    if (i >= 0) lista[i] = item; else lista.push(item);
    return salvarTudo(lista) ? { ok: true, item: item } : { ok: false, erro: 'Não consegui salvar a rotina neste aparelho.' };
  }
  function executar(nome) {
    var lista = ler(), item = lista.find(function (r) { return norm(r.nome) === norm(nome); });
    if (!item) return { ok: false, erro: 'Não encontrei essa rotina. Diga “listar minhas rotinas”.' };\n    if (!Array.isArray(item.acoes) || item.acoes.length > MAX_ACOES || item.acoes.some(function (a) { return !acaoPermitida(a); })) return { ok: false, erro: 'Esta rotina contém uma ação inválida e não será executada.' };
    if (!win.FarmaControle || typeof win.FarmaControle.executar !== 'function') return { ok: false, erro: 'O controlador de comandos ainda não está pronto.' };
    var i = 0;
    function proxima() {
      if (i >= item.acoes.length) return;
      var acao = item.acoes[i++];
      if (!win.FarmaControle.executar(acao)) {
        if (win.FarmacIA && win.FarmacIA.adicionarResposta) win.FarmacIA.adicionarResposta('<p>Parei a rotina porque não consegui executar: <strong>' + esc(acao) + '</strong>.</p>');
        return;
      }
      if (i < item.acoes.length) win.setTimeout(proxima, 450);
    }
    proxima();
    return { ok: true, item: item };
  }
  function remover(nome) {
    var lista = ler(), n = norm(nome), nova = lista.filter(function (r) { return norm(r.nome) !== n; });
    if (nova.length === lista.length) return false;
    return salvarTudo(nova);
  }
  function listar() { return ler(); }
  win.FarmaRotinas = { salvar: salvar, executar: executar, remover: remover, listar: listar, acaoPermitida: acaoPermitida };
})();