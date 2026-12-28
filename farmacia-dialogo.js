/* FarmacIA · camada de diálogo (100% local, sem rede, sem custo).
 *
 * Responde a duas perguntas que os motores por palavra-chave não respondem:
 *   1. "O que o aluno está FAZENDO nesta mensagem?"  (contando algo, pedindo opinião, completando o pedido anterior…)
 *   2. "A que isto se REFERE?"                          (memória curta do que foi pedido e do que foi contado)
 *
 *   FarmaDialogo.analisar(original, normalizado?)  -> null | { ato, ... }
 *        ato 'elipse'   : "agora o de ouro" -> { reescrito, prefixo }  (o pedido anterior com o item trocado)
 *        ato 'elipse?'  : parece elipse mas o item não foi reconhecido -> { resposta } (pergunta com sugestões)
 *        ato 'relato' | 'relato+opiniao' | 'opiniao' -> { resposta, ia? }  (resposta local; "ia" = texto enxuto p/ a IA online)
 *   FarmaDialogo.lembrar({texto})   guarda um pedido (só se tiver item reconhecido)
 *   FarmaDialogo.confirmar(html)    marca se o último pedido foi respondido de fato (ou caiu num "não consegui")
 *   FarmaDialogo.esclarecimento(txt) -> null | { html, chips }  usado no lugar do "não consegui ligar" quando há o que aproveitar
 *   FarmaDialogo.reset()
 *
 * Princípios: (a) nada aqui toca em risco/saúde pessoal: mensagem com sinal de risco devolve null e segue o fluxo antigo,
 * que tem os portões de segurança; (b) nada é inventado: só se troca um item por outro RECONHECIDO nas bases locais, e erro
 * de digitação vira sugestão, nunca palpite aplicado; (c) sem lookbehind em regex (Safari antigo); (d) a base de itens é
 * montada na primeira necessidade, não no carregamento da página.
 */
(function (root) {
  'use strict';

  var TTL_PEDIDOS = 6, TTL_MS = 30 * 60 * 1000;
  var mem = { pedidos: [], relato: null, n: 0 };
  var janela = [];   // últimas 5 mensagens, já completadas

  function agora() { return Date.now(); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function p(h) { return '<p>' + h + '</p>'; }
  function sa(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  var ABREV = { oq: 'o que', pq: 'por que', vc: 'voce', vcs: 'voces', tb: 'tambem', tbm: 'tambem', n: 'nao', nn: 'nao', q: 'que', hr: 'hora', hrs: 'horas', mt: 'muito', td: 'tudo', dnv: 'de novo', hj: 'hoje', pra: 'para', msm: 'mesmo' };
  function norm(s) {
    var t = sa(s).replace(/[^a-z0-9%\/.,+\-*^=()\s?!]/g, ' ').replace(/([a-z])\1{2,}/g, '$1$1').replace(/\s+/g, ' ').trim();
    var al = root.FarmaInterp && root.FarmaInterp.alongamento;   // "oii" -> "oi", "obrigadoo" -> "obrigado" (léxico da camada de interpretação)
    if (al) t = t.replace(/[a-z]+/g, al);
    return t.split(' ').map(function (w) { var b = w.replace(/[?!.,;:]+$/, ''); return ABREV[b] !== undefined ? ABREV[b] + w.slice(b.length) : w; }).join(' ');
  }
  function toks(n) { return n.replace(/[?!.,;:()]+/g, ' ').split(' ').filter(Boolean); }

  /* ---------- 1. itens reconhecidos (montados só quando preciso) ---------- */
  var LEX = null;
  function lexico() {
    if (LEX) return LEX;
    LEX = { map: Object.create(null), max: 1 };
    function add(chave, tipo, rotulo) {
      var k = norm(chave); if (!k || LEX.map[k]) return;
      LEX.map[k] = { tipo: tipo, rotulo: rotulo }; var w = k.split(' ').length; if (w > LEX.max) LEX.max = w;
    }
    try {
      var EL = root.FarmaElementos;
      if (EL) { Object.keys(EL.nomes || {}).forEach(function (k) { var e = EL.nomes[k]; if (e && k.length > 2) add(k, 'elemento', e.n); }); }
      var Q = root.FarmaQuimica;
      if (Q && Q.base) Q.base.forEach(function (b) { add(b.nome, 'composto', b.nome); (b.sin || []).forEach(function (s) { if (/[a-z]{4,}/i.test(s)) add(s, 'composto', b.nome); }); });
    } catch (_) { /* sem bases: só funciona o que não depende delas */ }
    return LEX;
  }
  // itens reconhecidos num texto normalizado: [{ tipo, rotulo, i, j }] (i..j = posições de palavras, j exclusivo)
  function achar(n) {
    var L = lexico(), t = toks(n), out = [], i = 0, k, hit;
    while (i < t.length) {
      hit = null;
      for (k = Math.min(L.max, t.length - i); k >= 1 && !hit; k--) { var h = L.map[t.slice(i, i + k).join(' ')]; if (h) hit = { tipo: h.tipo, rotulo: h.rotulo, i: i, j: i + k }; }
      if (hit) { out.push(hit); i = hit.j; } else i++;
    }
    return out;
  }
  function distancia(a, b) {   // Damerau-Levenshtein (com transposição adjacente)
    var d = [], i, j, c;
    for (i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (j = 1; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) {
      c = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  function parecidos(termo, tipo) {
    var L = lexico(), lim = termo.length >= 6 ? 2 : 1, out = [], vistos = {};
    if (termo.length < 3) return out;
    Object.keys(L.map).forEach(function (k) {
      var h = L.map[k]; if (tipo && h.tipo !== tipo) return;
      if (Math.abs(k.length - termo.length) > lim) return;
      if (distancia(termo, k) <= lim && !vistos[h.rotulo]) { vistos[h.rotulo] = 1; out.push(h); }
    });
    return out.slice(0, 3);
  }

  /* ---------- 2. memória curta ---------- */
  function vivo(x) { return x && (mem.n - x.n) <= TTL_PEDIDOS && (agora() - x.ts) <= TTL_MS; }
  function ultimoPedido() {
    for (var i = mem.pedidos.length - 1; i >= 0; i--) if (vivo(mem.pedidos[i])) return mem.pedidos[i];
    return null;
  }
  function lembrar(t) {
    var n = norm(t && t.texto), ents = n ? achar(n) : [];
    mem.n += 1;
    if (/\b(mesmo|mesma coisa|igual)\b/.test(n) || /^(agora|e|entao|mas|tambem) /.test(n) && n.split(' ').length <= 6) return false;   // pedido elíptico: o que vale é o pedido que ele completa
    if (!ents.length && !/\d/.test(n)) return false;
    mem.pedidos.push({ texto: n, ents: ents, n: mem.n, ts: agora(), ok: null });
    if (mem.pedidos.length > 8) mem.pedidos.shift();
    return true;
  }
  var FALHA = /(nao consegui ligar|nao encontrei|sobre qual assunto|nao consegui entender|nao tenho certeza se entendi|nao consegui montar|nao consegui identificar)/;
  function confirmar(html) {
    var u = mem.pedidos[mem.pedidos.length - 1];
    if (u && u.n === mem.n) u.ok = !FALHA.test(sa(String(html || '').replace(/<[^>]+>/g, ' ')));
  }
  function reset() { mem = { pedidos: [], relato: null, n: 0 }; janela = []; }

  /* ---------- 2b. continuação curta: "e a farmacodinâmica?", "e de 300?", "e amanhã?" ----------
   * Reescreve a mensagem usando o molde de uma das últimas 5. Só age quando ela começa com "e", "agora", "mas" ou "então";
   * itens químicos (átomos, moléculas) continuam na elipse abaixo, que valida o item na base local. */
  var DIA = /\b(hoje|amanh[ãa]|ontem|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado|domingo)(-feira)?(?![a-zà-ÿ])/i;
  var MOLDES = [
    /^(o que (?:é|e|são|sao|significa) (?:a |o |as |os )?)(.+)$/i,
    /^(.*\bpr[ée]-?requisitos? (?:de|do|da|para) )(.+)$/i,
    /^(.*\b(?:quantos cr[ée]ditos|qual (?:a )?carga hor[áa]ria) (?:tem |vale |de |da |do )(?:a |o )?)(.+)$/i,
    /^(.*\b(?:ementa|co-?requisitos?|per[íi]odo) (?:de |da |do )(?:a |o )?)(.+)$/i,
    /^((?:me )?(?:explique|explica|defina|fale sobre|fala sobre) (?:a |o |as |os )?)(.+)$/i
  ];
  function seguir(q) {
    var m = /^(?:e|agora|mas|ent[ãa]o)\s+(?:(?:a|o|as|os|de|da|do|para|pra|no|na)\s+)*(.+?)\s*[?!.]*$/i.exec(q);
    if (!m) return null;
    var item = m[1], ni = sa(item);
    if (item.split(/\s+/).length > 4 || /\b(voce|vc|eu|como|que|qual|quando|onde|quem|por|agora|ai|obrigad\w*|valeu|tchau|sim|nao|isso|esse|essa)\b/.test(ni)) return null;
    var numero = /^\d+(?:[.,]\d+)?%?$/.test(item), dia = new RegExp('^(?:' + DIA.source + ')$', 'i').test(item);
    for (var i = janela.length - 1; i >= 0; i--) {
      var antes = janela[i].replace(/\s*[?!.]+$/, '');
      if (dia) { if (DIA.test(antes)) return antes.replace(DIA, item); continue; }
      if (numero) {
        if ((antes.match(/\d+(?:[.,]\d+)?/g) || []).length === 1) return antes.replace(/\d+(?:[.,]\d+)?%?/, function (v) { return /%$/.test(v) && !/%$/.test(item) ? item + '%' : item; });
        var re = /(\bde\s+)\d+(?:[.,]\d+)?(?!.*\bde\s+\d)/i;
        if (/\d%? de \d/i.test(antes)) return /%$/.test(item) ? antes.replace(/\d+(?:[.,]\d+)?%/, item) : antes.replace(re, '$1' + item);
        continue;
      }
      if (achar(norm(item)).length && achar(norm(antes)).length) return null;   // elemento/composto: a elipse valida
      for (var k = 0; k < MOLDES.length; k++) { var x = MOLDES[k].exec(antes); if (x) return x[1] + item + '?'; }
      // "e da Bioquímica?": troca o complemento da pergunta anterior
      if (/^(?:e|agora|mas|ent[ãa]o)\s+(?:de|da|do|no|na)\s/i.test(q)) { var y = /^(.*\b(?:de|do|da|sobre|no|na) )(.+)$/i.exec(antes); if (y) return y[1] + item + '?'; }
    }
    return null;
  }
  /* ---------- 2c. corretor de pequenos erros ----------
   * Só corrige para palavras que o app conhece (lista abaixo e nomes de estações), com 1 letra de diferença
   * (2 em palavras longas) e a mesma inicial. Palavras comuns do português ficam como estão. */
  var ALVOS = ('linhas linha terminal estacao estacoes metro paradora parador expresso expressa ramal horario horarios funcionamento cardapio bandejao disciplina disciplinas requisito requisitos ' +
    'creditos periodo ementa molecula atomo estrutura massa molar farmacocinetica farmacodinamica farmacologia bioquimica fisiologia anatomia quimica integracao corredor transbrasil transcarioca transoeste transolimpica ' +
    'grafico tabela porcentagem calcule desenhe coordenacao comunicados calendario cronometro faltometro escuro quero preciso chegar').split(' ');
  var ACENTO = { estacao: 'estação', estacoes: 'estações', metro: 'metrô', horario: 'horário', horarios: 'horários', cardapio: 'cardápio', bandejao: 'bandejão', creditos: 'créditos', periodo: 'período', molecula: 'molécula', atomo: 'átomo', farmacocinetica: 'farmacocinética', farmacodinamica: 'farmacodinâmica', bioquimica: 'bioquímica', quimica: 'química', integracao: 'integração', grafico: 'gráfico', coordenacao: 'coordenação', calendario: 'calendário', cronometro: 'cronômetro', faltometro: 'faltômetro' };
  var COMUNS = {};
  ('custa custam quanto leva endereco').split(' ').forEach(function (w) { COMUNS[w] = 1; });
  ('linda lindo lindas lindos ninhas minha minhas tinha vinha linho lenha pinha cinza conta contas conto canto forma norma coisa coisas massas missa maca mansa pasta posto ponto pontos porto parte partes perto certo certa carta cara caro casa casas caso causa calma cama mesa meta nota notas rota gosta gosto festa resta besta tarde parada paradas pagar parar passa passo passar pessoa peso preso prova provas provar tema temas termo termos morar molhar dinheiro trabalho estudo estudar estado esta este isso essa aula aulas data datas hora horas maior menor melhor pior quando quanto quantos quantas qual quais como onde porque sobre entre ainda agora antes depois muito pouco tudo nada algo alguem sempre nunca hoje ontem amanha semana final inicio querer quero queria gostar gostaria saber fazer vendo tendo sendo indo vindo chega cheguei chegou quarto quarta quinta sexta sabado domingo segunda terca feira ferias verdade vontade cidade idade metade mente menta musica rapido lento grande pequeno novo nova velho bonito feio triste feliz raiva medo sono fome sede frio calor tempo vida morte amor amigo amiga mano irmao pai mae filho filha professor professora aluno aluna colega faculdade curso escola livro texto ajuda ajudar explica explicar entender entendi obrigado obrigada valeu beleza legal massa lembrar esquecer comer beber dormir acordar estar ficar passei fiquei estou estava tava vou fui ser sou').split(' ').forEach(function (w) { COMUNS[w] = 1; });
  function corrigir(texto) {
    var q = String(texto || ''), nq = sa(q), igual = { texto: q, mudou: false };
    if (!q || nq.split(/\s+/).length > 30) return igual;
    var alvos = ALVOS.slice(), conhecidas = {};
    alvos.forEach(function (w) { conhecidas[w] = 1; });
    var transporte = /\b(linh\w*|estac\w*|termin\w*|metro|brt|trem|vlt|ramal|chego|chegar|estou|ir)\b/.test(nq), nomes = {};
    var T = root.FarmaTransporteLinhas;
    if (transporte && T && T.nomesDeEstacoes) T.nomesDeEstacoes().forEach(function (nome) {
      nome.split(/[^A-Za-zÀ-ÿ]+/).forEach(function (w) { var k = sa(w); if (k.length >= 5 && !conhecidas[k]) { conhecidas[k] = 1; nomes[k] = w; alvos.push(k); } });
    });
    var mudou = false;
    var novo = q.replace(/[A-Za-zÀ-ÿ]+/g, function (w) {
      var k = sa(w);
      if (k.length < 5 || conhecidas[k] || COMUNS[k] || COMUNS[k.replace(/s$/, '')] || conhecidas[k.replace(/s$/, '')] || conhecidas[k + 's']) return w;
      var lim = k.length >= 10 ? 2 : 1, melhor = null, dist = 9;
      for (var i = 0; i < alvos.length; i++) {
        var a = alvos[i];
        if (a.charAt(0) !== k.charAt(0) || Math.abs(a.length - k.length) > lim) continue;
        var d = distancia(k, a); if (d <= lim && d < dist) { melhor = a; dist = d; }
      }
      if (!melhor) return w;
      mudou = true;
      var certo = nomes[melhor] || ACENTO[melhor] || melhor;
      return /^[A-ZÀ-Ý]/.test(w) ? certo.charAt(0).toUpperCase() + certo.slice(1) : certo.toLowerCase();
    });
    return { texto: novo, mudou: mudou };
  }
  function completar(q) {
    var novo = seguir(String(q || '').trim());
    janela.push(novo || String(q || '').trim());
    if (janela.length > 5) janela.shift();
    return novo;
  }

  /* ---------- 3. elipse: "agora o de ouro", "e a prata?", "faz o mesmo com o cobre" ---------- */
  var ENCHIMENTO = { agora: 1, e: 1, entao: 1, mas: 1, tambem: 1, ok: 1, beleza: 1, certo: 1, o: 1, a: 1, os: 1, as: 1, de: 1, do: 1, da: 1, dos: 1, das: 1, para: 1, pro: 1, com: 1, no: 1, na: 1, so: 1, se: 1, for: 1, fosse: 1, caso: 1, tipo: 1, um: 1, uma: 1, ai: 1, ja: 1, mais: 1 };
  var FIM = { tambem: 1, mesmo: 1, favor: 1, por: 1, pf: 1, pfv: 1 };
  var MARCA_FORTE = /^(agora|e|entao|mas|tambem|faz|faca|fazer|repete|repita|mostra|mostre|mesma|mesmo|igual|e se)\b/;
  function elipse(n) {
    var t = toks(n); if (!t.length || t.length > 9) return null;
    var base = ultimoPedido(); if (!base) return null;
    var nm = /^(?:(?:agora|e|entao|mas|tambem|se|for|fosse|com|ficar|ficasse|seria|de|para)\s+)+(\d+(?:[.,]\d+)?)\s?(%|mg|g|kg|ml|l|h|min)?[?!. ]*$/.exec(n);
    if (nm) return trocarNumero(nm, base);
    var i = 0;
    if (/^(faz|faca|fazer|repete|repita|mostra|mostre)$/.test(t[0])) {
      var j = (t[1] === 'o' || t[1] === 'a') ? 2 : 1;
      if (/^(mesmo|mesma|igual)$/.test(t[j] || '')) { i = j + 1; if (t[i] === 'coisa') i++; }
    } else if (/^(mesma|mesmo|igual)$/.test(t[0])) i = t[1] === 'coisa' ? 2 : 1;
    var marcado = i > 0 || MARCA_FORTE.test(n);
    while (i < t.length && ENCHIMENTO[t[i]]) i++;
    var f = t.length; while (f > i && FIM[t[f - 1]]) f--;
    var resto = t.slice(i, f); if (!resto.length) return null;
    // o que sobra tem de ser só itens reconhecidos (com "e"/"ou" entre eles)
    var ents = achar(resto.join(' ')), cobertos = 0; ents.forEach(function (e) { cobertos += e.j - e.i; });
    var conectores = resto.filter(function (w) { return w === 'e' || w === 'ou'; }).length;
    if (!marcado && !(mem.n - base.n <= 2 && resto.length <= 3)) return null;   // item solto só vale logo depois do pedido
    if (ents.length && cobertos + conectores === resto.length) return trocar(base, ents);
    // parece elipse (marcador + poucas palavras) mas o item não é conhecido: sugere, não chuta
    if (marcado && resto.length <= 3 && resto.every(function (w) { return /^[a-z]{3,}$/.test(w); })) {
      if (!base.ents.length) return null;
      var tipo = base.ents[0].tipo, sug = parecidos(resto.join(' '), tipo);
      if (!sug.length) sug = parecidos(resto.join(' '));
      var chips = sug.map(function (s) { var r = trocar(base, [{ tipo: s.tipo, rotulo: s.rotulo, i: 0, j: 1, _n: norm(s.rotulo) }], true); return { label: s.rotulo, q: r.reescrito }; });
      var html = p('Entendi que você quer o mesmo pedido de antes com <strong>outro item</strong>, mas não reconheci “' + esc(resto.join(' ')) + '” na minha base.') +
        (sug.length ? p('Você quis dizer ' + sug.map(function (s) { return '<strong>' + esc(s.rotulo) + '</strong>'; }).join(' ou ') + '? Só aplico depois que você confirmar.') : p('Diga o nome completo do item (ou o símbolo, como <strong>Au</strong>).'));
      return { ato: 'elipse?', resposta: { html: html, chips: chips } };
    }
    return null;
  }
  // "e se for 30%?": troca o número do pedido anterior pelo novo, mas só sem ambiguidade
  function trocarNumero(m, base) {
    if (!/\d/.test(base.texto)) return null;
    var novo = m[1], un = m[2], txt = base.texto, re;
    if (un) {
      re = new RegExp('\\d+(?:[.,]\\d+)?\\s?' + (un === '%' ? '%' : un + '\\b'));
      if (!re.test(txt)) return null;
      txt = txt.replace(re, novo + (un === '%' ? '%' : ' ' + un));
    } else {
      if ((txt.match(/\d+(?:[.,]\d+)?/g) || []).length !== 1) return null;
      txt = txt.replace(/\d+(?:[.,]\d+)?/, novo);
    }
    return { ato: 'elipse', reescrito: txt, entidades: [novo + (un || '')], prefixo: 'Entendi como o pedido anterior, agora com ' + novo + (un ? (un === '%' ? '%' : ' ' + un) : '') + '.' };
  }
  function trocar(base, novas, semPrefixo) {
    var t = base.texto.split(' '), ant = base.ents, i;
    var alvo = ant.length === novas.length ? ant : [ant[ant.length - 1]];
    var subs = ant.length === novas.length ? novas : [novas[0]];
    // posições refletem toks(); reconstruo a partir de toks para não deslocar índices
    var tk = toks(base.texto), out = tk.slice(), k;
    for (k = alvo.length - 1; k >= 0; k--) out.splice(alvo[k].i, alvo[k].j - alvo[k].i, subs[k]._n || norm(subs[k].rotulo));
    var txt = out.join(' ');
    if (alvo[0].tipo === 'elemento' && subs[0].tipo === 'composto') txt = txt.replace(/\b(o )?atomo( isolado)?\b/, 'estrutura da molecula').replace(/\bdo\b(?= estrutura)/, '').replace(/\s+/g, ' ');
    else if (alvo[0].tipo === 'composto' && subs[0].tipo === 'elemento') txt = txt.replace(/\b(estrutura( da| de)? )?molecula( de| da)?\b|\bestrutura( de| da)?\b/, 'atomo de').replace(/\s+/g, ' ');
    var r = { ato: 'elipse', reescrito: txt.trim(), entidades: subs.map(function (s) { return s.rotulo; }) };
    if (!semPrefixo) r.prefixo = 'Entendi como o pedido anterior, agora com ' + r.entidades.join(' e ') + '.';
    void t;
    return r;
  }

  /* ---------- 4. relato e pedido de opinião ---------- */
  var RISCO = /\b(overdose|intoxic\w*|envenen\w*|tomei|tomou|ingeri\w*|engoli\w*|dose|doses|comprimid\w*|\d+ ?mg|gravida|gravidez|amament\w*|suicid\w*|me matar|morrer|sangr\w*|desmai\w*|convuls\w*|dor no peito|falta de ar|alergi\w*|automedic\w*|remedio|me machucar|automutil\w*|desistir|sumir|nao aguento)\b/;
  var OPINIAO = /\b(o que (voce )?(acha|pensa|achou|acharia|acha disso|acha de)|qual (e )?(a )?(sua|tua) (opiniao|visao|posicao|leitura)|na sua opiniao|(voce )?concorda|(voce )?discorda|voce (acha|recomenda|indica|faria)|tenho razao|(estou|to|tou) (certo|certa|errado|errada)|faz sentido|vale a pena|sera que (e|eu|devo|vale|esta)|e normal|o que (voce )?faria|o que (eu )?devo fazer|o que eu faco|que que (voce )?acha|que acha|me da (a )?(sua )?opiniao|acha (que )?(devo|deveria))\b/;
  var CONCRETO = /\b(qual|quais|quanto|quantos|quantas|quando|onde|quem|como (faco|fazer|calcula|calcular|funciona|se|eu)|por que|porque|o que (e|eh|sao|significa|quer dizer)|me (diga|diz|fala|explica|mostra|ajuda a|lista|passa|manda|da)|calcul\w+|desenh\w+|explic\w+|list\w+|mostr\w+|compar\w+|resolv\w+|resum\w+|pre ?requisito|posso (puxar|cursar|fazer|trancar)|disciplinas?|periodo|creditos?|coeficiente|ementa|horario|professor)\b/;
  var PRIMEIRA = /\b(eu|meu|minha|meus|minhas|comigo|fui|estava|estive|tava|tive|fiz|disse|falou|contou|aconteceu|ontem|semana passada|outro dia|dai|ai eu|quando eu|fiquei|ficou|resolvi|decidi|combinei|tenho|estou|to|tou|preciso|nao sei|nao consigo|monte de|tenho que|vou ter|com muita|essa semana|nessa semana)\b/g;
  var PASSADO = /\b(ontem|semana passada|outro dia|antes de ontem|disse|falou|contou|aconteceu|estava|estive|tava|fui|fiquei|ficou|decidiu|reclamou|perguntou|respondeu|achou|acha)\b/;
  var ANAFORA = /\b(disso|isso|nisso|tudo|dele|dela|desse|dessa|esse|essa|aquilo|a situacao|a ideia|o que (eu )?contei|o que falei|que falei)\b/;
  var AREAS = [['farmacologia', 'Farmacologia'], ['bioquimica', 'Bioquímica'], ['fisiologia', 'Fisiologia'], ['quimica organica', 'Química Orgânica'], ['quimica analitica', 'Química Analítica'], ['quimica geral', 'Química Geral'], ['quimica', 'Química'], ['calculo', 'Cálculo'], ['fisica', 'Física'], ['anatomia', 'Anatomia'], ['histologia', 'Histologia'], ['microbiologia', 'Microbiologia'], ['imunologia', 'Imunologia'], ['farmacotecnica', 'Farmacotécnica'], ['toxicologia', 'Toxicologia'], ['farmacognosia', 'Farmacognosia'], ['patologia', 'Patologia'], ['estatistica', 'Estatística'], ['biologia celular', 'Biologia Celular'], ['genetica', 'Genética'], ['parasitologia', 'Parasitologia'], ['bromatologia', 'Bromatologia']];
  var EVENTOS = [['prova', 'prova'], ['trabalho', 'trabalho'], ['seminario', 'seminário'], ['relatorio', 'relatório'], ['lista de exercicio', 'lista de exercícios'], ['estagio', 'estágio'], ['monitoria', 'monitoria'], ['iniciacao cientifica', 'iniciação científica'], ['tcc', 'TCC'], ['laboratorio', 'laboratório']];
  function temas(n) {
    var a = [], e = [];
    AREAS.forEach(function (x) { if (n.indexOf(x[0]) >= 0 && !a.some(function (y) { var ny = sa(y); return ny.indexOf(x[0]) >= 0 || x[0].indexOf(ny) >= 0; })) a.push(x[1]); });
    EVENTOS.forEach(function (x) { if (new RegExp('\\b' + x[0] + 's?\\b').test(n)) e.push(x[1]); });
    return { areas: a, eventos: e };
  }
  var DILEMAS = [
    { id: 'decorar', re: /\b(decor\w+|memoriz\w+|de cor|decoreba)\b/,
      html: p('<strong>Minha opinião, em termos de estudo:</strong> nenhum dos dois sozinho funciona.') +
        p('Em Farmácia há o que precisa ser memorizado (nomenclatura, classes, alvos), mas memória sem entendimento cai rápido e não ajuda a resolver caso ou questão. O que a pesquisa sobre aprendizagem mostra funcionar melhor é <strong>testar a si mesmo sem olhar</strong> e <strong>revisar espaçado</strong> (hoje, em 2 dias, em uma semana).') +
        p('Um bom truque: use o mecanismo para decorar. Entender <em>por que</em> um efeito acontece costuma fixar mais do que uma lista solta.'),
      chips: [{ label: 'Como estudar mecanismos?', q: 'Como estudar mecanismos de ação?' }] },
    { id: 'acumulo', re: /\b(muita coisa|nao sei por onde (comecar|ir|vou)|tudo (ao mesmo tempo|junto)|acumulou|acumulad\w+|sem tempo)\b/,
      html: p('<strong>Minha opinião:</strong> quando tudo parece urgente, o que ajuda é transformar a bagunça em ordem.') +
        p('1) Liste tudo com <strong>data</strong> e <strong>peso</strong> na nota.<br>2) Comece pelo que vence primeiro e pesa mais, e onde você está menos preparado.<br>3) Divida em blocos de 25 a 50 minutos com pausa curta, e deixe a véspera de cada prova só para revisar.') +
        p('Se quiser, me diga as datas e eu ajudo a montar a ordem.'), chips: [] },
    { id: 'grupo', re: /\b(grupo de estudo|estudar em grupo|estudar sozinh\w+|estudo em grupo)\b/,
      html: p('<strong>Minha opinião:</strong> os dois têm lugar. Sozinho, você aprende o conteúdo; em grupo, você testa se entendeu (explicar para o colega é um ótimo teste).') +
        p('Funciona bem estudar antes por conta própria e só então juntar o grupo, com perguntas prontas, em vez de usar o grupo para ver matéria pela primeira vez.'), chips: [] },
    { id: 'noite', re: /\b(madrugada|virar a noite|noite em claro|estudar a noite)\b/,
      html: p('<strong>Minha opinião:</strong> virar a noite costuma sair caro. Sono é parte do estudo, porque é nele que a memória se consolida.') +
        p('Se a prova é cedo, vale mais dormir bem depois de uma revisão leve do que ganhar duas horas a mais acordado.'), chips: [] },
    { id: 'procrastina', re: /\b(procrastin\w+|ultima hora|enrolando|nao consigo (focar|me concentrar|comecar))\b/,
      html: p('<strong>Minha opinião:</strong> o difícil quase sempre é começar, não estudar. Combine contigo mesmo um começo pequeno: 10 minutos com uma tarefa definida (“resolver 3 questões”), e deixe o resto acontecer.') +
        p('Tirar o celular do alcance durante o bloco ajuda mais do que força de vontade.'), chips: [] },
    { id: 'extra', re: /\b(estagio|iniciacao cientifica|monitoria|extensao)\b.*\b(ou|vale a pena|devo|escolher)\b|\b(vale a pena|devo|escolher)\b.*\b(estagio|iniciacao cientifica|monitoria|extensao)\b/,
      html: p('<strong>Minha opinião:</strong> depende do que você quer depois da graduação, e não existe a opção certa para todo mundo.') +
        p('Iniciação científica e monitoria aprofundam o conteúdo e abrem caminho para pós; estágio dá prática e contato com o mercado. Pese três coisas: seu objetivo, a carga horária que cabe sem derrubar suas notas e o que cada vaga realmente ensina.'), chips: [] }
  ];
  function chipsTema(t) { return t.areas.slice(0, 2).map(function (a) { return { label: 'Estudar ' + a, q: 'O que é ' + a + '?' }; }); }
  function sentencas(o) { return String(o).replace(/([.!?…]+)\s+/g, '$1\u0001').replace(/\n+/g, '\u0001').split('\u0001').map(function (s) { return s.trim(); }).filter(Boolean); }
  function condensar(ss, orc) {   // mantém a última frase (a pergunta) inteira e o máximo do começo que couber
    var fim = ss[ss.length - 1].slice(0, Math.floor(orc / 2)), resto = ss.slice(0, -1).join(' ');
    var cab = orc - fim.length - 'Contexto:  Pergunta: '.length - 1;
    if (resto.length > cab) resto = resto.slice(0, Math.max(0, cab)).replace(/\s+\S*$/, '') + '…';
    return 'Contexto: ' + resto + ' Pergunta: ' + fim;
  }
  var CHIPS_BASE = [{ label: 'Explicar um conceito', q: 'O que é farmacocinética?' }, { label: 'O que posso puxar?', q: 'O que posso puxar?' }];

  function relato(original, n) {
    var t = toks(n), ss = sentencas(original), ultimo = ss[ss.length - 1] || '', nu = norm(ultimo);
    var pedeOp = OPINIAO.test(n), anafora = ANAFORA.test(nu);
    // só conta como pedido concreto a FRASE que pergunta ou manda (termina em "?" ou começa com palavra de pergunta/ordem); "quem" no meio de um relato não é pedido
    var concreto = ss.some(function (s) {
      var x = norm(s).replace(new RegExp(OPINIAO.source, 'g'), ' ').trim();
      var pergunta = /\?\s*$/.test(s.trim()) || /^(por favor |pode |poderia |me |qual |quais |quanto |quantos |quando |onde |quem |como |calcul|desenh|explic|list|mostr|compar|resolv|resum)/.test(x);
      return pergunta && CONCRETO.test(x);
    });
    var curto = t.length <= 9;
    if (pedeOp && curto) {   // "o que você acha disso tudo?": só faz sentido com algo antes
      if (achar(n).length) return null;   // opina sobre um item específico: segue para os motores de conteúdo
      if (!anafora) return null;
      if (mem.relato && vivo(mem.relato)) return { ato: 'opiniao', resposta: respostaRelato(mem.relato, true), ia: null };
      var u = ultimoPedido();
      return { ato: 'opiniao', resposta: { html: p('Sobre o que você quer a minha opinião' + (u ? '? Se for sobre o seu último pedido (<strong>' + esc(u.ents.map(function (e) { return e.rotulo; }).join(' e ')) + '</strong>), me diga o que quer saber dele' : '?') + ' Conta o contexto em uma ou duas frases que eu respondo.'), chips: CHIPS_BASE } };
    }
    if (curto || concreto) return null;
    var pessoal = (n.match(PRIMEIRA) || []).length;
    if (!(pessoal >= 2 || PASSADO.test(n))) return null;
    if (t.length < 12) return null;
    var tm = temas(n), dil = null;
    DILEMAS.forEach(function (d) { if (!dil && d.re.test(n)) dil = d; });
    var r = { texto: original, temas: tm, dilema: dil, opiniao: pedeOp || /\?\s*$/.test(original.trim()), n: ++mem.n, ts: agora() };
    mem.relato = r;
    var out = { ato: r.opiniao ? 'relato+opiniao' : 'relato', resposta: respostaRelato(r, false) };
    if (r.opiniao) out.ia = { texto: condensar(ss, 480) };
    return out;
  }
  function respostaRelato(r, retomada) {
    var tm = r.temas, partes = [], html = '';
    if (tm.areas.length) partes.push('<strong>' + tm.areas.map(esc).join('</strong> e <strong>') + '</strong>');
    if (tm.eventos.length) partes.push(tm.eventos.slice(0, 3).map(esc).join(', '));
    html += p(retomada ? 'Voltando ao que você contou' + (partes.length ? ' (' + partes.join(', ') + ')' : '') + ':' : (partes.length ? 'Li o seu relato: o assunto envolve ' + partes.join(' e ') + '.' : 'Li o seu relato.'));
    if (r.dilema) html += r.dilema.html;
    else if (r.opiniao && (tm.areas.length || tm.eventos.length)) html += p('Para dar uma opinião que preste, eu preciso saber <strong>o que exatamente você está decidindo</strong>. Qual é a dúvida central: como estudar, o que priorizar ou se vale a pena fazer algo?');
    else if (r.opiniao) html += p('Eu sou focada em <strong>Farmácia e vida acadêmica na UFRJ</strong>, então não tenho base para opinar sobre isso com qualidade. Se tiver relação com seus estudos, me diga qual é.');
    else html += p('Anotei. O que você quer fazer com isso: tirar uma dúvida, planejar ou entender um assunto?');
    return { html: html, chips: (r.dilema && r.dilema.chips && r.dilema.chips.length ? r.dilema.chips : []).concat(chipsTema(tm)).concat(CHIPS_BASE).slice(0, 4) };
  }

  /* ---------- 5. ponto de entrada ---------- */
  function analisar(original, normalizado) {
    var n = norm(original);   // normalização própria: a do chat já passou pela camada de gírias, que reescreve trechos
    if (!n || RISCO.test(n) || (normalizado != null && RISCO.test(String(normalizado)))) return null;   // risco e saúde pessoal: fluxo antigo, com os portões de segurança
    var e = elipse(n); if (e) return e;
    if (/\d/.test(n) && CONCRETO.test(n)) return null;          // conta ou pedido com dados: é do motor de cálculo
    return relato(String(original), n);
  }

  // texto no lugar do "não consegui ligar": usa o que foi reconhecido e o último pedido
  function esclarecimento(txt) {
    var n = norm(txt), ents = achar(n), u = ultimoPedido();
    if (!ents.length) return null;
    var e0 = ents[0], r = esc(e0.rotulo);
    var chips = e0.tipo === 'elemento'
      ? [{ label: 'Átomo de ' + e0.rotulo, q: 'desenhe o átomo de ' + e0.rotulo }, { label: 'Massa atômica', q: 'massa atômica de ' + e0.rotulo }]
      : [{ label: 'Estrutura de ' + e0.rotulo, q: 'estrutura da molécula ' + e0.rotulo }];
    if (u && u.texto && u.ents[0].tipo === e0.tipo) { var rt = trocar(u, [{ tipo: e0.tipo, rotulo: e0.rotulo, i: 0, j: 1 }], true); chips.unshift({ label: 'Repetir o pedido anterior', q: rt.reescrito }); }
    return { html: p('Reconheci <strong>' + r + '</strong> (' + (e0.tipo === 'elemento' ? 'elemento químico' : 'substância') + '), mas não entendi o que você quer dele.') + p('Quer ver uma destas opções?'), chips: chips.slice(0, 3) };
  }

  root.FarmaDialogo = { versao: '1.0.0', analisar: analisar, completar: completar, corrigir: corrigir, lembrar: lembrar, confirmar: confirmar, esclarecimento: esclarecimento, reset: reset, achar: function (t) { return achar(norm(t)); }, estado: function () { return { pedidos: mem.pedidos.length, relato: !!mem.relato, n: mem.n }; }, _norm: norm };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.FarmaDialogo;
})(typeof window !== 'undefined' ? window : globalThis);
