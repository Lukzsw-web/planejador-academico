/* FarmácIA · consulta aos glossários de linguagem informal (100% local, sem rede).
 *
 * Em TODA mensagem o chatbot consulta, ao mesmo tempo, os dois glossários que existem:
 *   1) FarmaGirias (farmacia-girias.js): abreviações e gírias que o app já normaliza;
 *   2) dicionário contextual PT-BR (dicionario_contextual_ptbr.js, ~1000 entradas): carregado sob demanda
 *      (não pesa na instalação; fica no cache do service worker e funciona offline depois do primeiro uso).
 *
 * O texto do aluno NUNCA é reescrito aqui. A camada só descreve o que reconheceu (analisar) e, quando a frase é
 * conversa pura, escolhe uma resposta (conversar) ou melhora a pergunta de esclarecimento (fallback) em vez de
 * "não entendi". Quem tem conteúdo acadêmico, número, pergunta ou dado de medicamento passa direto para os motores.
 *
 *   FarmaGlossario.analisar(txt)   -> { norm, tokens:[{t, info|null}], saudacao, desconhecidos, reconhecidos, ambiguos, cobertura }
 *   FarmaGlossario.conversar(txt)  -> { html, chips, intencao } | null   (frase só de conversa, toda explicada pelos glossários)
 *   FarmaGlossario.fallback(txt)   -> { html, chips } | null            (usado quando nenhum motor entendeu a frase)
 *   FarmaGlossario.carregar()      -> Promise                           (carrega o dicionário sob demanda; idempotente)
 */
(function (root) {
  'use strict';
  var M = root.FarmaMod = root.FarmaMod || {};
  if (root.FarmaGlossario && root.FarmaGlossario.versao === '1.0.0') return;

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function p(h) { return '<p>' + h + '</p>'; }
  function sa(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }

  // Pedido do aluno: "L" e "W" soltos não são tratados como gíria (também são litro, watt etc.).
  var IGNORAR = { w: 1, l: 1 };
  // Palavras do dicionário que também existem no vocabulário acadêmico/químico do app: nunca viram "gíria explicada" sozinhas.
  var CONTEUDO = { alpha: 1, beta: 1, chave: 1, menor: 1, date: 1, match: 1, massa: 1, real: 1, neg: 1, int: 1, ficar: 1, esquece: 1, tudo: 1, pra: 1, meu: 1, cria: 1, base: 1, build: 1, meta: 1, core: 1, bio: 1, post: 1, print: 1, drop: 1, main: 1, mid: 1, pro: 1, cap: 1, op: 1, ad: 1, ac: 1, dc: 1, cm: 1, au: 1, ne: 1, ce: 1, db: 1 };
  // Só estas categorias do dicionário contam como conversa informal; "internet", "games", "fandom" etc. ficam só como anotação.
  var CONVERSA = { giria: 1, expressao: 1, reacao: 1, meme: 1, relacionamento: 1, cumprimento: 1, risada: 1, vocativo: 1, forma_informal: 1, abreviacao: 1, escrita_fonetica: 1, intensificador: 1, internet: 1, games: 1, estetica: 1, cultura_pop: 1, fandom: 1 };
  // Termos do dicionário que também aparecem no vocabulário do app (medido nos arquivos de conteúdo): nunca viram "gíria explicada".
  ('ac aceita af agr alpha alt ate atm bc beta bio blz bugou cancelado cancelamento cancelar cap caô clip cmg concept contexto conteúdo cr ctz cu cê dc depois direct dm dps eae entendeu entendi era ez farm fechou flw fr gg gm hj line lit live main mds meta mid mn msm mto ngm nm nn np num nunca né obg oc offline old online op pdc pfv post pq pro pv qnt rn rolê sigma ss sup tbm tf tmj ty tão tô ult validado vc vdd visual vlw cf ft au').split(' ').forEach(function (w) { CONTEUDO[w] = 1; });
  var RESPOSTAS_CURTAS = { s: 1, ss: 1, n: 1, nn: 1, sim: 1, nao: 1 };
  // Vocativos e interjeições confirmados pelo aluno/app que o dicionário não traz ("klo" = amigo, mano).
  var LOCAIS = { klo: { sentido: 'amigo', categoria: 'vocativo' }, ixi: { sentido: 'espanto', categoria: 'reacao' }, vish: { sentido: 'espanto', categoria: 'reacao' }, eita: { sentido: 'espanto', categoria: 'reacao' }, oxe: { sentido: 'estranhamento', categoria: 'reacao' }, ue: { sentido: 'estranhamento', categoria: 'reacao' }, putz: { sentido: 'frustração', categoria: 'reacao' }, poxa: { sentido: 'frustração', categoria: 'reacao' } };
  // Abreviações seguras (sem choque com símbolos de elementos, siglas científicas ou palavras de conteúdo) que o dicionário
  // traz e o FarmaGirias ainda não tinha. Entram pelo caminho oficial FarmaGirias.registrar.
  var EXPANSOES = { algm: 'alguem', amanh: 'amanha', bgl: 'bagulho', bglh: 'bagulho', cgnt: 'com a gente', cntg: 'contigo', ctg: 'contigo', dboa: 'de boa', dms: 'demais',
    ent: 'entao', flr: 'falar', krl: 'caralho', krlh: 'caralho', crl: 'caralho', crlh: 'caralho', pkrl: 'pra caralho', mdss: 'meu deus', nds: 'nada', ndv: 'nada a ver',
    neh: 'ne', ngc: 'negocio', nmg: 'ninguem', nmrl: 'na moral', nois: 'nos', nsei: 'nao sei', oce: 'voce', ont: 'ontem', ql: 'qual', qlq: 'qualquer', qlqr: 'qualquer',
    qq: 'qualquer', tavam: 'estavam', tdd: 'tudo', tdds: 'todos', tdo: 'tudo', tendi: 'entendi', tlg: 'ta ligado', mrm: 'mesmo', tdb: 'tudo bem', sqn: 'so que nao', ae: 'ai' };
  var SAUDACAO = { oi: 1, ola: 1, oie: 1, oii: 1, opa: 1, eae: 1, eai: 1, iae: 1, iai: 1, salve: 1, fala: 1, coe: 1, hey: 1, hello: 1, hi: 1, alo: 1, bom: 1, boa: 1 };
  // Palavras comuns do português: não são gíria nem desconhecidas (evita "não peguei o 'bem'" em "oi tudo bem").
  var NEUTRAS = { a: 1, o: 1, e: 1, as: 1, os: 1, um: 1, uma: 1, de: 1, da: 1, do: 1, em: 1, no: 1, na: 1, que: 1, eu: 1, voce: 1, vou: 1, vai: 1, esta: 1, ta: 1, to: 1, tudo: 1, bem: 1, bom: 1, boa: 1, dia: 1, tarde: 1, noite: 1, joia: 1, certo: 1, ne: 1, mas: 1, entao: 1, ai: 1, la: 1, aqui: 1, com: 1, por: 1, para: 1 };
  var VOCATIVOS_FRASE = /^(?:(?:bom dia|boa tarde|boa noite)|(?:e ai|fala tu|fala ai))$/;
  var PALAVRA_DE_PERGUNTA = /\b(qual|quais|quanto|quantos|quantas|quando|onde|quem|por que|porque|como|o que|oq|me explica|explica|calcula|calcule|conta|disciplina|materia|periodo|grade|credito|ementa|prova|nota|falta|dose|mg|ml)\b/;

  /* ---------- dicionário sob demanda ---------- */
  var dicP = null;
  function dic() { return root.DicionarioGiriasPTBR || null; }
  function aplicarExpansoes() {
    var G = root.FarmaGirias; if (!G || !G.registrar || !G.ABREV) return 0;
    var n = 0;
    Object.keys(EXPANSOES).forEach(function (k) { if (G.ABREV[k] === undefined && G.registrar(k, EXPANSOES[k])) n++; });
    return n;
  }
  function carregar() {
    if (dic()) return Promise.resolve(dic());
    if (dicP) return dicP;
    if (typeof document === 'undefined') {
      dicP = Promise.resolve(null);
      try { if (typeof require === 'function') { root.DicionarioGiriasPTBR = require('./dicionario_contextual_ptbr.js'); dicP = Promise.resolve(dic()); } } catch (_) { /* sem dicionário */ }
      return dicP;
    }
    dicP = new Promise(function (resolve) {
      var s = document.createElement('script');
      s.src = 'dicionario_contextual_ptbr.js'; s.async = true;
      s.onload = function () { resolve(dic()); };
      s.onerror = function () { dicP = null; resolve(null); };      // offline sem cache: segue só com o FarmaGirias; tenta de novo na próxima mensagem
      document.head.appendChild(s);
    });
    return dicP;
  }

  /* ---------- análise ---------- */
  function alonga(w) { var al = root.FarmaInterp && root.FarmaInterp.alongamento; var r = w.replace(/([a-z])\1{2,}/g, '$1$1'); return al ? al(r) : r; }
  function limpar(txt) { return sa(txt).replace(/[^a-z0-9'\s-]/g, ' ').replace(/\s+/g, ' ').trim(); }

  function analisar(txt) {
    var original = String(txt == null ? '' : txt);
    var D = dic();
    var norm = limpar(original);
    var toks = norm ? norm.split(' ') : [];
    var cob = toks.map(function () { return null; });
    var ofs = [], pos = 0;
    toks.forEach(function (t) { ofs.push(pos); pos += t.length + 1; });

    // (1) dicionário contextual: expressões de várias palavras e desambiguação por contexto
    var ambiguos = [];
    if (D) {
      try {
        var r = D.interpretar(original, { maxResultados: 60 });
        var base = r.normalized;
        r.detected.forEach(function (d) {
          if (IGNORAR[d.term]) return;
          var info = { fonte: 'dicionario', termo: d.term, sentido: d.contextualMeaning || d.meaning, categoria: d.category, ambiguo: !!d.needsContext, candidatos: d.candidates || null };
          for (var i = 0; i < toks.length; i++) {
            // as posições do dicionário são sobre o texto dele; localizo o token pela forma, não pelo deslocamento, para não depender da normalização
            var ini = ofs[i], fim = ofs[i] + toks[i].length;
            var termoN = D.normalizar(d.term);
            if (base === norm ? (ini >= d.start && fim <= d.end) : (termoN.split(' ').indexOf(toks[i]) >= 0 && (termoN === toks[i] || norm.indexOf(termoN) >= 0))) { if (!cob[i]) cob[i] = info; }
          }
          if (info.ambiguo) ambiguos.push(info);
        });
      } catch (_) { /* dicionário com problema: segue só com o FarmaGirias */ }
    }
    // Pedido do aluno: S, SS = sim e N, NN = não. "ss" só vira captura de tela com pista clara ("manda ss"); o dicionário já decide isso.
    cob.forEach(function (c, i) {
      if (c && c.fonte === 'dicionario' && c.ambiguo && { ss: 'sim', s: 'sim', n: 'não', nn: 'não' }[c.termo]) {
        c.sentido = { ss: 'sim', s: 'sim', n: 'não', nn: 'não' }[c.termo]; c.ambiguo = false;
      }
    });
    ambiguos = ambiguos.filter(function (x) { return x.ambiguo; });
    // (2) FarmaGirias + saudações (o que o app já conhece tem prioridade no sentido)
    var G = root.FarmaGirias;
    toks.forEach(function (raw, i) {
      var t = alonga(raw);
      if (IGNORAR[t]) { cob[i] = null; return; }
      var tl = t.replace(/^(klo)o+$/, '$1');
      if (LOCAIS[tl] && !cob[i]) { cob[i] = { fonte: 'local', termo: tl, sentido: LOCAIS[tl].sentido, categoria: LOCAIS[tl].categoria, ambiguo: false }; return; }
      if (SAUDACAO[t] && !(t === 'bom' || t === 'boa')) { cob[i] = { fonte: 'local', termo: t, sentido: 'cumprimento', categoria: 'cumprimento', ambiguo: false }; return; }
      if (G && G.ABREV && G.ABREV[t] !== undefined && t.length > 0 && !(cob[i] && cob[i].candidatos)) {
        var sentido = G.ABREV[t];
        cob[i] = { fonte: 'farmagirias', termo: t, sentido: sentido, categoria: cob[i] ? cob[i].categoria : 'abreviacao', ambiguo: false };
      }
    });
    // frases de cumprimento com mais de uma palavra
    var texto2 = toks.map(alonga).join(' ');
    var mfrase = /^(bom dia|boa tarde|boa noite|e ai|fala tu|fala ai)\b/.exec(texto2);
    var nFrase = mfrase ? mfrase[1].split(' ').length : 0;
    for (var k = 0; k < nFrase; k++) cob[k] = { fonte: 'local', termo: mfrase[1], sentido: 'cumprimento', categoria: 'cumprimento', ambiguo: false };

    var tokens = toks.map(function (t, i) { return { t: t, info: cob[i] }; });
    var saudacao = !!(cob[0] && cob[0].categoria === 'cumprimento');
    var desconhecidos = tokens.filter(function (x) { return !x.info && !IGNORAR[x.t] && !NEUTRAS[alonga(x.t)]; }).map(function (x) { return x.t; });
    var reconhecidos = tokens.filter(function (x) { return x.info; });
    return { original: original, norm: norm, tokens: tokens, saudacao: saudacao, desconhecidos: desconhecidos, reconhecidos: reconhecidos, ambiguos: ambiguos,
      cobertura: toks.length ? reconhecidos.length / toks.length : 0 };
  }

  /* ---------- respostas ---------- */
  function topicoAtual() { try { var t = M.contexto && M.contexto.topico && M.contexto.topico(); return t && t.rotulo ? String(t.rotulo) : ''; } catch (_) { return ''; } }
  function retorno() {
    var top = topicoAtual();
    if (top) return { html: p('Quer continuar falando de <strong>' + esc(top) + '</strong> ou prefere outro assunto?'),
      chips: [{ label: 'Mais sobre ' + top, q: 'Me explica mais sobre ' + top }, { label: 'Outro assunto', q: 'O que você pode fazer?' }] };
    return { html: p('Sobre o que você quer falar: um <strong>conceito</strong> de Farmácia, uma <strong>conta</strong> ou a sua <strong>grade</strong>?'),
      chips: [{ label: 'Explicar um conceito', q: 'O que é farmacocinética?' }, { label: 'Fazer uma conta', q: 'Quanto é 20% de 500?' }, { label: 'O que posso puxar?', q: 'O que posso puxar?' }, { label: 'O que você pode fazer?', q: 'O que você pode fazer?' }] };
  }
  function cumprimentoDe(a) {
    var m = /^(bom dia|boa tarde|boa noite)/.exec(a.tokens.map(function (x) { return alonga(x.t); }).join(' '));
    if (m) return m[1].charAt(0).toUpperCase() + m[1].slice(1) + '!';
    return 'Oi!';
  }
  // Primeira parte do significado (antes de ";"): o dicionário traz várias nuances, a conversa só precisa da principal.
  function curto(s) { return String(s || '').split(';')[0].trim(); }
  function cita(l) { return l.map(function (x) { return '<strong>“' + esc(x) + '”</strong>'; }).join(' e '); }

  // Frase de conversa que não pede nada acadêmico: sem número, sem palavra de pergunta, curta.
  function ehConversa(a) {
    if (!a.tokens.length || a.tokens.length > 5) return false;
    if (/\d/.test(a.norm) || /\?\s*$/.test(a.original.trim()) && !a.saudacao) return false;
    if (PALAVRA_DE_PERGUNTA.test(a.norm)) return false;
    return true;
  }

  // Toda a frase é cumprimento/gíria/reação conhecida: responde com o sentido entendido, sem inventar assunto.
  function conversar(txt) {
    var a = analisar(txt);
    if (!ehConversa(a) || a.desconhecidos.length) return null;
    var inf = a.reconhecidos.map(function (x) { return x.info; });
    if (!inf.length) return null;
    // só categorias de conversa; palavras que também são conteúdo acadêmico ficam fora
    for (var i = 0; i < inf.length; i++) {
      if (inf[i].fonte === 'dicionario' && !CONVERSA[inf[i].categoria]) return null;
      if (CONTEUDO[inf[i].termo] || RESPOSTAS_CURTAS[inf[i].termo]) return null;
    }
    if (a.saudacao) return null;           // cumprimentos já têm resposta própria (nome, hora do dia) no farmacia.js
    var r = retorno();
    if (a.ambiguos.length) {
      var amb = a.ambiguos[0];
      return { html: p('Quando você diz <strong>“' + esc(amb.termo) + '”</strong>, quer dizer ' + amb.candidatos.map(function (c) { return '<strong>' + esc(c) + '</strong>'; }).join(' ou ') + '? Me conta um pouco mais que eu acompanho.'), chips: r.chips, intencao: 'glossario:ambiguo' };
    }
    var exp = []; inf.forEach(function (x) { if (x.fonte === 'dicionario' && x.categoria !== 'risada' && x.categoria !== 'vocativo' && x.sentido && exp.every(function (e) { return e.termo !== x.termo; })) exp.push(x); });
    if (!exp.length) return null;          // risada/vocativo/abreviação já têm tratamento próprio no interpretador
    var x0 = exp[0], sd = curto(x0.sentido);
    if (sd.length > 40 || /\bpode ser\b|irônic/.test(x0.sentido)) return null;          // sentido incerto: melhor não afirmar
    return { html: p('Pelo que entendi, <strong>“' + esc(x0.termo) + '”</strong> quer dizer <em>' + esc(sd) + '</em>.') + r.html, chips: r.chips, intencao: 'glossario:giria' };
  }

  // Usada quando nenhum motor entendeu: aproveita o que os glossários reconheceram em vez do "não consegui ligar".
  function fallback(txt) {
    var a = analisar(txt);
    if (!ehConversa(a)) return null;
    var r = retorno();
    if (a.saudacao && a.desconhecidos.length <= 2) {
      var corpo = p(cumprimentoDe(a) + ' Tô por aqui.');
      if (a.desconhecidos.length) corpo += p('Não peguei bem o ' + cita(a.desconhecidos) + ', mas pode falar do seu jeito que eu acompanho.');
      return { html: corpo + r.html, chips: r.chips };
    }
    var rec = a.reconhecidos.filter(function (x) { return x.info.fonte !== 'local' && x.info.sentido && x.info.categoria !== 'vocativo' && !NEUTRAS[alonga(x.t)]; });
    if (rec.length && a.desconhecidos.length) {
      var vistos = [], partes = [];
      rec.forEach(function (x) { if (vistos.indexOf(x.t) < 0) { vistos.push(x.t); partes.push('<strong>“' + esc(x.t) + '”</strong> (' + esc(curto(x.info.sentido)) + ')'); } });
      return { html: p('Entendi ' + partes.slice(0, 3).join(', ') + ', mas não consegui ligar ' + cita(a.desconhecidos.slice(0, 2)) + ' a um assunto que eu conheça.') + p('Me diz com outras palavras o que você quer, ou escolhe uma opção:'), chips: r.chips };
    }
    return null;
  }

  var API = { versao: '1.0.0', analisar: analisar, conversar: conversar, fallback: fallback, carregar: carregar, aplicarExpansoes: aplicarExpansoes, _IGNORAR: IGNORAR, _EXPANSOES: EXPANSOES };
  root.FarmaGlossario = API;
  M.glossario = API;
  aplicarExpansoes();
  // no navegador, o dicionário começa a carregar quando o app fica ocioso (não compete com a abertura)
  if (typeof document !== 'undefined') {
    var ocioso = root.requestIdleCallback || function (f) { return setTimeout(f, 1500); };
    ocioso(function () { carregar(); }, { timeout: 4000 });
    // conversa livre (farmacia-conversa.js): carregada daqui para não depender de nova linha no index.html; se falhar, o chat segue sem ela
    if (!root.FarmaConversa) {
      var sc = document.createElement('script'); sc.src = 'farmacia-conversa.js'; sc.async = true;
      sc.onerror = function () { /* offline sem cache: a conversa livre fica desligada até o próximo carregamento */ };
      document.head.appendChild(sc);
    }
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
