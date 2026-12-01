/* farmacia-controle.js — Camada determinística de controle do site e cálculo ponderado de CR.
 * Os comandos são executados localmente antes de a pergunta seguir para o motor conversacional.
 * Não usa IA online, não executa código arbitrário e não altera dados acadêmicos sem pedido explícito.
 */
(function () {
  'use strict';
  var STORAGE_KEY = 'farmacia_notas_v1';
  var doc = document, win = window;

  function normalizar(v) {
    return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9.,:+/º° -]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function resposta(html) {
    if (win.FarmacIA && typeof win.FarmacIA.adicionarResposta === 'function') {
      // O evento farma:enviar é interceptado antes de FarmacIA.ask() inserir a mensagem do usuário.
      // Adiar a resposta garante a ordem correta (usuário primeiro, resposta depois) e encerra o indicador de digitação.
      win.setTimeout(function () {
        if (win.FarmacIA && typeof win.FarmacIA.ocupado === 'function' && win.FarmacIA.ocupado() &&
            typeof win.FarmacIA.parar === 'function') win.FarmacIA.parar();
        if (win.FarmacIA && typeof win.FarmacIA.adicionarResposta === 'function') win.FarmacIA.adicionarResposta(html, []);
      }, 0);
    } else if (typeof win.showToast === 'function') {
      win.showToast({ text: 'Comando executado.' });
    }
  }
  function sucesso(texto) { resposta('<p>' + esc(texto) + '</p>'); }
  function lerNotas() {
    try {
      var raw = win.localStorage.getItem(STORAGE_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (_) { return {}; }
  }
  function salvarNotas(dados) {
    try { win.localStorage.setItem(STORAGE_KEY, JSON.stringify(dados)); return true; }
    catch (_) { return false; }
  }
  function listaDisciplinas() { return typeof disciplinas !== 'undefined' && Array.isArray(disciplinas) ? disciplinas : []; }
  function disciplinaPorTexto(texto) {
    var lista = listaDisciplinas();
    if (!lista.length) return null;
    var q = normalizar(texto);
    if (!q) return null;
    var exata = lista.find(function (d) {
      return normalizar(d.codigo) === q || normalizar(d.nome) === q;
    });
    if (exata) return exata;
    var candidatas = lista.filter(function (d) {
      var nome = normalizar(d.nome), codigo = normalizar(d.codigo);
      return nome.indexOf(q) >= 0 || q.indexOf(nome) >= 0 || codigo === q;
    });
    return candidatas.length === 1 ? candidatas[0] : null;
  }
  function numero(v) {
    var n = Number(String(v).replace(',', '.'));
    return Number.isFinite(n) ? n : NaN;
  }

  // CR: média ponderada por créditos. Nota zero/ausente não entra no CR corrente.
  // O denominador é a soma dos créditos das disciplinas com nota válida, nunca a quantidade de matérias.
  function calcularCR(registros, periodo) {
    var lista = Array.isArray(registros) ? registros : [];
    var somaPonderada = 0, somaCreditos = 0, usadas = [];
    lista.forEach(function (item) {
      var nota = Number(item && item.nota);
      var cred = Number(item && item.creditos);
      if (!Number.isFinite(nota) || nota <= 0 || nota > 10 || !Number.isFinite(cred) || cred <= 0) return;
      if (periodo != null && String(item.periodo) !== String(periodo)) return;
      somaPonderada += nota * cred;
      somaCreditos += cred;
      usadas.push(item);
    });
    return {
      valor: somaCreditos ? somaPonderada / somaCreditos : null,
      somaPonderada: somaPonderada,
      somaCreditos: somaCreditos,
      quantidade: usadas.length,
      disciplinas: usadas
    };
  }

  function registrosSalvos() {
    var dados = lerNotas();
    return Object.keys(dados).map(function (codigo) {
      var d = listaDisciplinas().find(function (x) { return x.codigo === codigo; });
      if (!d) return null;
      return {
        codigo: d.codigo, nome: d.nome, periodo: d.periodo,
        creditos: Number(d.cred) || 0, nota: Number(dados[codigo])
      };
    }).filter(Boolean);
  }
  function formatar(n) { return Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

  function registrarNota(texto) {
    // Formas aceitas: "minha nota em Bioquímica I é 8,5" ou "registrar nota Bioquímica I: 8,5".
    var m = texto.match(/(?:minha\s+)?nota\s+(?:final\s+)?(?:em|de|da|do)?\s*(.+?)\s*(?:é|foi|:|=)\s*(10(?:[,.]0+)?|[0-9](?:[,.][0-9]+)?)(?:\s|$)/i);
    if (!m) return false;
    var d = disciplinaPorTexto(m[1]);
    var nota = numero(m[2]);
    if (!d) {
      sucesso('Não consegui identificar uma única disciplina. Informe o nome completo ou o código da matéria.');
      return true;
    }
    if (!Number.isFinite(nota) || nota < 0 || nota > 10) {
      sucesso('A nota precisa estar entre 0 e 10.');
      return true;
    }
    var dados = lerNotas();
    dados[d.codigo] = nota;
    if (!salvarNotas(dados)) {
      sucesso('Não consegui salvar a nota neste aparelho. Verifique o espaço e as permissões de armazenamento.');
      return true;
    }
    sucesso('Nota ' + formatar(nota) + ' registrada para ' + d.nome + ' (' + d.codigo + '). Ela ficou salva somente neste aparelho.');
    return true;
  }

  function responderCR(texto) {
    var dados = registrosSalvos();
    var norm = normalizar(texto);
    var pm = norm.match(/(?:do|no)\s+(\d{1,2})(?:º|o)?\s*(?:periodo|semestre)/);
    var periodo = pm ? pm[1] : null;
    if (!dados.length) {
      sucesso('Ainda não há notas válidas registradas. Para cadastrar, diga: “Minha nota em Bioquímica I é 8,5”. O cálculo usa nota × créditos e divide pela soma dos créditos.');
      return true;
    }

    // CR é calculado por período. Sem um período explícito, mostramos cada período separadamente
    // em vez de misturar tudo e apresentar indevidamente uma média acumulada como se fosse CR.
    if (periodo == null) {
      var grupos = {};
      dados.forEach(function (d) {
        var chave = String(d.periodo);
        if (!grupos[chave]) grupos[chave] = [];
        grupos[chave].push(d);
      });
      var chaves = Object.keys(grupos).sort(function (a, b) {
        var na = Number(a), nb = Number(b);
        if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
        return a.localeCompare(b, 'pt-BR');
      });
      var linhasResumo = chaves.map(function (chave) {
        var c = calcularCR(grupos[chave]);
        var nome = /^\d+$/.test(chave) ? chave + 'º período' : chave;
        return '<tr><td>' + esc(nome) + '</td><td><strong>' + formatar(c.valor) +
          '</strong></td><td>' + c.somaCreditos + '</td><td>' + c.quantidade + '</td></tr>';
      }).join('');
      resposta('<p><strong>CR por período</strong></p><p>Como o CR é calculado separadamente em cada período, não misturei as notas de semestres diferentes.</p>' +
        '<div class="farma-table-wrap"><table><thead><tr><th>Período</th><th>CR</th><th>Créditos considerados</th><th>Disciplinas</th></tr></thead><tbody>' +
        linhasResumo + '</tbody></table></div><p>Para ver a memória de cálculo, peça: “calcule meu CR do 1º período”.</p>' +
        '<p class="farma-source">Notas iguais a zero ou ainda não registradas ficam fora do CR corrente. As notas são armazenadas somente neste aparelho.</p>');
      return true;
    }

    var calc = calcularCR(dados, periodo);
    if (!calc.quantidade) {
      sucesso('Ainda não há notas válidas registradas no ' + periodo + 'º período. Para cadastrar, diga: “Minha nota em Bioquímica I é 8,5”.');
      return true;
    }
    var linhas = calc.disciplinas.map(function (d) {
      return '<tr><td>' + esc(d.nome) + '</td><td>' + formatar(d.nota) + '</td><td>' +
        esc(d.creditos) + '</td><td>' + formatar(d.nota * d.creditos) + '</td></tr>';
    }).join('');
    var html = '<p><strong>CR do ' + periodo + 'º período: ' + formatar(calc.valor) + '</strong></p>' +
      '<p>Somei nota × créditos de cada disciplina e dividi por <strong>' + calc.somaCreditos +
      ' créditos</strong> — não pela quantidade de disciplinas (' + calc.quantidade + ').</p>' +
      '<div class="farma-table-wrap"><table><thead><tr><th>Disciplina</th><th>Nota</th><th>Créditos</th><th>Nota × créditos</th></tr></thead><tbody>' +
      linhas + '</tbody></table></div><p><strong>Conta:</strong> ' + formatar(calc.somaPonderada) +
      ' ÷ ' + calc.somaCreditos + ' = <strong>' + formatar(calc.valor) + '</strong>.</p>' +
      '<p class="farma-source">Notas iguais a zero ou ainda não registradas ficam fora do CR corrente. Confira os critérios oficiais do seu histórico acadêmico.</p>';
    resposta(html);
    return true;
  }

  function iniciarTimer(texto) {
    var n = normalizar(texto), total = 0, achou = false, m;
    var re = /(\d+(?:[.,]\d+)?)\s*(h|hora|horas|min|minuto|minutos|s|seg|segundo|segundos)\b/g;
    while ((m = re.exec(n))) {
      var v = numero(m[1]), u = m[2];
      if (!Number.isFinite(v) || v <= 0) continue;
      total += v * (/^h|^hora/.test(u) ? 3600 : /^s|^seg/.test(u) ? 1 : 60);
      achou = true;
    }
    if (!achou) {
      m = n.match(/(?:timer|temporizador|ampulheta)\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
      if (m) {
        total = m[3] != null ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : Number(m[1]) * 60 + Number(m[2]);
        achou = total > 0;
      }
    }
    if (!achou || !win.Relogio || typeof win.Relogio.iniciarTemporizador !== 'function') return false;
    if (!win.Relogio.iniciarTemporizador(Math.round(total))) {
      sucesso('Não consegui iniciar esse temporizador. Confira a duração informada.');
    } else sucesso('Temporizador iniciado para ' + Math.round(total / 60) + ' minuto(s). Ele continuará contando mesmo se você fechar o relógio enquanto o site permanecer aberto.');
    return true;
  }

  function buscarDisciplina(texto) {
    var d = disciplinaPorTexto(texto);
    if (!d) return false;
    if (typeof win.openBottomPlanner === 'function') win.openBottomPlanner();
    win.setTimeout(function () {
      var page = doc.getElementById('modal-planner');
      if (!page) return;
      var input = page.querySelector('input[type="search"], input[placeholder*="Buscar"], input[placeholder*="buscar"]');
      if (input) {
        input.value = d.nome;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      var card = page.querySelector('.planner-card[data-codigo="' + d.codigo + '"]');
      if (card) {
        var group = card.closest('details');
        if (group) group.open = true;
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        card.classList.add('planner-search-highlight');
        win.setTimeout(function () { card.classList.remove('planner-search-highlight'); }, 1800);
      }
      if (input) input.focus({ preventScroll: true });
    }, 120);
    sucesso('Localizei ' + d.nome + ' na grade.');
    return true;
  }

  function executarComando(texto) {
    var raw = String(texto || '').trim(), n = normalizar(raw);
    if (!n) return false;

    if (/\b(como criar|como salvar) (uma )?rotina\b/.test(n)) {
      sucesso('Para criar uma rotina, diga: “criar rotina Revisão com: abre minha grade; timer de 45 minutos; abre minhas anotações”. Separe cada ação com ponto e vírgula. Depois, diga “executar rotina Revisão”. As rotinas ficam salvas somente neste aparelho.');
      return true;
    }
    if (/\b(listar|mostre|mostrar)\b/.test(n) && /\brotinas\b/.test(n) || /\bminhas rotinas\b/.test(n)) {
      var rotinas = win.FarmaRotinas ? win.FarmaRotinas.listar() : [];
      if (!rotinas.length) sucesso('Você ainda não criou rotinas. Diga “como criar uma rotina” para ver um exemplo.');
      else resposta('<p><strong>Suas rotinas salvas neste aparelho:</strong></p><ul>' + rotinas.map(function (r) {
        return '<li><strong>' + esc(r.nome) + '</strong> — ' + r.acoes.length + ' ações</li>';
      }).join('') + '</ul><p>Para iniciar, diga “executar rotina ' + esc(rotinas[0].nome) + '”.</p>');
      return true;
    }
    var criarRotina = raw.match(/^(?:crie|criar|salve|salvar)\s+rotina\s+(.+?)\s+(?:com\s*:?|:)\s*(.+)$/i);
    if (criarRotina && win.FarmaRotinas) {
      var partes = criarRotina[2].split(/[;\n,]|\bdepois\b/i).map(function (x) { return x.replace(/^\s*(e|entao)\s+/i, '').replace(/\s+e\s*$/i, '').trim(); }).filter(Boolean);
      var criada = win.FarmaRotinas.salvar(criarRotina[1], partes);
      if (criada.ok) sucesso('Rotina “' + criada.item.nome + '” salva com ' + criada.item.acoes.length + ' ações. Diga “executar rotina ' + criada.item.nome + '” quando quiser.');
      else sucesso(criada.erro);
      return true;
    }
    var executarRotina = raw.match(/^(?:execute|executar|rode|rodar|inicie|iniciar)\s+rotina\s+(.+)$/i);
    if (executarRotina && win.FarmaRotinas) {
      var executada = win.FarmaRotinas.executar(executarRotina[1]);
      if (!executada.ok) sucesso(executada.erro);
      else sucesso('Executando a rotina “' + executada.item.nome + '”.');
      return true;
    }
    var apagarRotina = raw.match(/^(?:apague|apagar|exclua|excluir|remova|remover)\s+rotina\s+(.+)$/i);
    if (apagarRotina && win.FarmaRotinas) {
      sucesso(win.FarmaRotinas.remover(apagarRotina[1]) ? 'Rotina removida.' : 'Não encontrei uma rotina com esse nome.');
      return true;
    }

    if (/^(o que voce pode fazer|ajuda|lista de comandos|quais comandos|mostrar comandos)$/.test(n)) {
      resposta('<p><strong>Posso controlar o site e ajudar nos estudos.</strong></p><ul>' +
        '<li>Abrir planejador, FarmácIA, comunicados e configurações.</li><li>Localizar disciplinas e expandir/recolher os períodos.</li>' +
        '<li>Trocar entre tema claro e escuro.</li><li>Iniciar temporizador e cronômetro.</li>' +
        '<li>Abrir suas anotações.</li><li>Registrar notas e calcular CR ponderado por créditos.</li></ul>' +
        '<p>Exemplos: “abre minha grade”, “timer de 25 minutos”, “minha nota em Bioquímica I é 8,5”, “calcule meu CR do 1º período”.</p>');
      return true;
    }

    if (/^(que horas sao|horario atual|me diga as horas)$/.test(n)) {
      sucesso('Agora são ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + '.');
      return true;
    }
    if (/\b(cancelar|zerar|interromper)\b/.test(n) && /\b(timer|temporizador|ampulheta)\b/.test(n) && win.Relogio && win.Relogio.cancelarTemporizador) {
      win.Relogio.cancelarTemporizador(); sucesso('Temporizador cancelado.'); return true;
    }
    if (/\b(pausar|parar|suspender)\b/.test(n) && /\b(timer|temporizador|ampulheta)\b/.test(n) && win.Relogio && win.Relogio.pausarTemporizador) {
      if (win.Relogio.pausarTemporizador()) sucesso('Temporizador pausado. Diga “retomar temporizador” para continuar.');
      else sucesso('Não há temporizador em andamento para pausar.');
      return true;
    }
    if (/\b(retomar|continuar|prosseguir)\b/.test(n) && /\b(timer|temporizador|ampulheta)\b/.test(n) && win.Relogio && win.Relogio.retomarTemporizador) {
      if (win.Relogio.retomarTemporizador()) sucesso('Temporizador retomado.');
      else sucesso('Não há temporizador pausado para retomar.');
      return true;
    }
    if (/\b(timer|temporizador|ampulheta)\b/.test(n) && /\d/.test(n)) return iniciarTimer(raw);
    if (/\b(iniciar|comecar|comece|abrir|abre)\b/.test(n) && /\b(cronometro)\b/.test(n) && win.Relogio && win.Relogio.iniciarCronometro) {
      win.Relogio.iniciarCronometro(); sucesso('Cronômetro iniciado.'); return true;
    }
    if (/\b(pausar|parar|suspender)\b/.test(n) && /\b(cronometro)\b/.test(n) && win.Relogio && win.Relogio.pausarCronometro) {
      if (win.Relogio.pausarCronometro()) sucesso('Cronômetro pausado.'); else sucesso('O cronômetro já está parado.');
      return true;
    }
    if (/\b(zerar|resetar|reiniciar)\b/.test(n) && /\b(cronometro)\b/.test(n) && win.Relogio && win.Relogio.zerarCronometro) {
      win.Relogio.zerarCronometro(); sucesso('Cronômetro zerado.'); return true;
    }
    if (/\b(feche|fechar|encerre|encerrar)\b/.test(n) && /\b(relogio|cronometro|temporizador|ampulheta)\b/.test(n) && win.Relogio) {
      win.Relogio.fechar(); sucesso('Janela do relógio fechada. O temporizador continua contando se estiver ativo.'); return true;
    }

    if (/\b(modo escuro|tema escuro|ativar tema escuro|ativar modo escuro|colocar modo escuro)\b/.test(n)) {
      if (typeof win.setThemePref === 'function') win.setThemePref('dark'); else if (typeof win.setTheme === 'function') win.setTheme(true);
      sucesso('Tema escuro ativado.'); return true;
    }
    if (/\b(modo claro|tema claro|ativar tema claro|ativar modo claro|colocar modo claro)\b/.test(n)) {
      if (typeof win.setThemePref === 'function') win.setThemePref('light'); else if (typeof win.setTheme === 'function') win.setTheme(false);
      sucesso('Tema claro ativado.'); return true;
    }
    if (/\b(hora de estudar|preparar (meu )?(ambiente|espaco) de estudos|comecar a estudar|iniciar sessao de estudo)\b/.test(n)) {
      if (typeof win.openBottomPlanner === 'function') win.openBottomPlanner();
      if (win.Relogio && typeof win.Relogio.iniciarTemporizador === 'function') win.Relogio.iniciarTemporizador(50 * 60);
      sucesso('Ambiente de estudos preparado: planejador aberto e temporizador de 50 minutos iniciado.');
      return true;
    }
    if (/\b(pausa de 10 minutos|pausa de dez minutos|iniciar pausa)\b/.test(n)) {
      if (win.Relogio && typeof win.Relogio.iniciarTemporizador === 'function') win.Relogio.iniciarTemporizador(10 * 60);
      sucesso('Pausa de 10 minutos iniciada.');
      return true;
    }
    if (/\b(pomodoro|ciclo pomodoro)\b/.test(n)) {
      if (win.Relogio && typeof win.Relogio.iniciarTemporizador === 'function') win.Relogio.iniciarTemporizador(25 * 60);
      sucesso('Bloco de foco de 25 minutos iniciado. Ao terminar, você pode pedir uma pausa de 5 minutos.');
      return true;
    }
    if (/\b(modo concentracao|ativar concentracao|foco total)\b/.test(n)) {
      doc.documentElement.classList.add('farma-focus-mode');
      sucesso('Modo concentração ativado. Diga “sair do modo concentração” para voltar.');
      return true;
    }
    if (/\b(sair do modo concentracao|desativar concentracao|voltar ao normal)\b/.test(n)) {
      doc.documentElement.classList.remove('farma-focus-mode');
      sucesso('Modo concentração desativado.');
      return true;
    }
    if (/\b(aumentar (o )?texto|aumentar fonte|letra maior)\b/.test(n)) {
      if (typeof win.setTextSize === 'function') {
        var atual = typeof win.getTextSize === 'function' ? win.getTextSize() : 'md';
        win.setTextSize(atual === 'sm' ? 'md' : atual === 'md' ? 'lg' : 'xl');
        sucesso('Tamanho do texto aumentado.');
      } else sucesso('Não encontrei o controle de tamanho do texto.');
      return true;
    }
    if (/\b(diminuir (o )?texto|diminuir fonte|letra menor)\b/.test(n)) {
      if (typeof win.setTextSize === 'function') {
        var atual2 = typeof win.getTextSize === 'function' ? win.getTextSize() : 'md';
        win.setTextSize(atual2 === 'xl' ? 'lg' : atual2 === 'lg' ? 'md' : 'sm');
        sucesso('Tamanho do texto reduzido.');
      } else sucesso('Não encontrei o controle de tamanho do texto.');
      return true;
    }
    if (/\b(nova conversa|limpar conversa|reiniciar conversa)\b/.test(n)) {
      var reset = doc.getElementById('farma-reset');
      if (reset) reset.click();
      sucesso('Nova conversa iniciada.'); return true;
    }
    if (/\b(abrir|abra|abre|mostre|mostrar)\b/.test(n) && /\b(menu lateral|menu da farmacia|menu da farmacia)\b/.test(n)) {
      var menuBtn = doc.getElementById('farma-menu-btn');
      if (menuBtn) menuBtn.click();
      sucesso('Menu da FarmácIA aberto.'); return true;
    }
    if (/\b(biblioteca|imagens salvas|minhas imagens)\b/.test(n) && win.FarmaMenu && win.FarmaMenu.abrirBiblioteca) {
      win.FarmaMenu.abrirBiblioteca(); sucesso('Biblioteca da FarmácIA aberta.'); return true;
    }
    if (/\b(grade atual|disciplinas atuais)\b/.test(n) && win.FarmaMenu && win.FarmaMenu.abrirGrade) {
      win.FarmaMenu.abrirGrade(); sucesso('Sua grade atual foi aberta.'); return true;
    }
    if (/\b(expanda|expandir|abra) todas as disciplinas\b/.test(n) || /\bexpanda todos os periodos\b/.test(n)) {
      if (typeof win.openBottomPlanner === 'function') win.openBottomPlanner();
      win.setTimeout(function () { doc.querySelectorAll('#modal-planner details').forEach(function (el) { el.open = true; }); }, 100);
      sucesso('Todos os períodos foram expandidos.'); return true;
    }
    if (/\b(recolha|recolher|feche) todas as disciplinas\b/.test(n) || /\brecolha todos os periodos\b/.test(n)) {
      doc.querySelectorAll('#modal-planner details').forEach(function (el) { el.open = false; });
      sucesso('Todos os períodos foram recolhidos.'); return true;
    }
    if (/\b(volte|voltar|retorne|retornar) (para )?(a )?(tela )?inicial\b|^inicio$/.test(n)) {
      if (typeof win.goToHome === 'function') win.goToHome();
      sucesso('Voltei para a tela inicial.'); return true;
    }
    if (/\b(abra|abre|abrir|mostre|mostrar|va para|ir para)\b/.test(n)) {
      if (/\b(grade|planejador|o que puxar)\b/.test(n) && typeof win.openBottomPlanner === 'function') { win.openBottomPlanner(); sucesso('Planejador aberto.'); return true; }
      if (/\b(farmacia|assistente|chatbot)\b/.test(n) && typeof win.openBottomFarmacia === 'function') { win.openBottomFarmacia(); sucesso('FarmácIA aberta.'); return true; }
      if (/\b(comunicados|avisos)\b/.test(n) && typeof win.openBottomComunicados === 'function') { win.openBottomComunicados(); sucesso('Comunicados abertos.'); return true; }
      if (/\b(configuracoes|preferencias)\b/.test(n) && typeof win.openBottomSettings === 'function') { win.openBottomSettings(); sucesso('Configurações abertas.'); return true; }
      if (/\b(perfil|minha conta)\b/.test(n) && typeof win.openBottomSettings === 'function') {
        win.openBottomSettings(); if (typeof win.showSettingsView === 'function') win.showSettingsView('profile');
        sucesso('Seu perfil foi aberto.'); return true;
      }
      if (/\b(aparencia|personalizacao)\b/.test(n) && typeof win.openBottomSettings === 'function') {
        win.openBottomSettings(); if (typeof win.showSettingsView === 'function') win.showSettingsView('appearance');
        sucesso('Configurações de aparência abertas.'); return true;
      }
      if (/\b(acessibilidade)\b/.test(n) && typeof win.openBottomSettings === 'function') {
        win.openBottomSettings(); if (typeof win.showSettingsView === 'function') win.showSettingsView('access');
        sucesso('Configurações de acessibilidade abertas.'); return true;
      }
      if (/\b(agenda|calendario|agenda academica)\b/.test(n) && win.Calendario && win.Calendario.abrir) { win.Calendario.abrir(); sucesso('Calendário aberto.'); return true; }
      if (/\b(anotacoes|minhas notas)\b/.test(n) && win.Notas && win.Notas.open) { win.Notas.open(); sucesso('Anotações abertas.'); return true; }
      if (/\b(relogio|cronometro|temporizador|ampulheta)\b/.test(n) && win.Relogio) { win.Relogio.abrir(/cronometro/.test(n) ? 'crono' : /temporizador|ampulheta/.test(n) ? 'temporizador' : 'agenda'); sucesso('Relógio aberto.'); return true; }
      if (/\b(conversor|converter arquivos|converter imagens)\b/.test(n) && /\bpdf\b/.test(n)) {
        var mais = doc.getElementById('farma-plus');
        if (mais) {
          mais.click();
          win.setTimeout(function () {
            var op = doc.querySelector('[data-farma-opcao="pdf"]');
            if (op) op.click();
          }, 80);
          sucesso('Conversor para PDF selecionado. Agora toque em adicionar arquivos para escolher o que deseja converter.');
        } else sucesso('Abra a FarmácIA para acessar o conversor de PDF.');
        return true;
      }
      if (/\b(menu de comandos|central de comandos|o que posso fazer)\b/.test(n) && win.FarmaComandos) {
        win.FarmaComandos.abrir(); sucesso('Central de comandos aberta.'); return true;
      }
    }
    if (/\b(busque|buscar|procure|localize|encontre)\b/.test(n)) {
      var alvo = raw.replace(/^.*?\b(?:busque|buscar|procure|localize|encontre)\b\s*/i, '').replace(/\s+(na|no)\s+(minha )?(grade|planejador).*$/i, '').trim();
      if (alvo && buscarDisciplina(alvo)) return true;
    }

    // Registrar nota é explícito; perguntas sobre notas não são interpretadas como alteração.
    if (/\b(registre|registrar|anote|salve|minha nota)\b/.test(n) && /\bnota\b/.test(n)) return registrarNota(raw);
    if (/\b(calcul\w*|qual|quanto|mostr\w*|ver)\b/.test(n) && /\b(cr|coeficiente de rendimento)\b/.test(n) &&
        (/\bmeu\b/.test(n) || /\bcalcule\b|\bcalcular\b|\bcalcula meu\b/.test(n))) return responderCR(raw);

    if (/\b(abra|abrir|inicie|iniciar|comece|comecar)\b/.test(n) && /\b(cronometro)\b/.test(n) && win.Relogio) {
      win.Relogio.abrir('crono'); sucesso('Cronômetro aberto.'); return true;
    }
    return false;
  }

  // O evento é disparado pela barra antes de FarmacIA.ask(). Marcar como tratado evita que
  // comandos executados localmente sejam enviados ao classificador ou à IA online.
  doc.addEventListener('farma:enviar', function (event) {
    var detail = event && event.detail;
    if (!detail || detail.tratado || !detail.texto) return;
    try {
      if (executarComando(detail.texto)) detail.tratado = true;
    } catch (err) {
      console.error('FarmácIA controle:', err);
      detail.tratado = true;
      sucesso('Não consegui executar esse comando. Tente novamente ou reformule a instrução.');
    }
  });

  win.FarmaControle = {
    executar: executarComando,
    calcularCR: calcularCR,
    registrarNota: registrarNota,
    registrosSalvos: registrosSalvos,
    versao: '1.0.0'
  };
})();