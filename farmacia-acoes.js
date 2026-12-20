/* FarmacIA · comandos (100% local, sem rede, sem custo).
 *
 * Faz o chat EXECUTAR pedidos sobre o que o aluno guardou no próprio site, em vez de só conversar:
 *   - tema escuro/claro;  - temporizador ("timer de 30 segundos") e cronômetro;
 *   - "qual minha grade atual" (lê a grade guardada no aparelho);
 *   - "faltei hoje em Fisqui 1" (grava no faltômetro; pergunta o que faltar: disciplina, dia, horário da aula);
 *   - "marca pra dia 23 de agosto prova de farmacobotânica" (cria o evento no calendário);
 *   - "que dia é hoje".
 *
 *   FarmaAcoes.tentar(texto) -> null | { html, chips }      (null = não é comando: o chat segue o fluxo normal)
 *   FarmaAcoes.resolverDisciplina(texto) -> { tipo:'ok'|'confirmar'|'ambigua'|'serie'|'nenhuma', d?, lista? }
 *   FarmaAcoes.parseData(texto, contexto) / parseDuracao(texto) / parseHorario(texto)   (funções puras, testadas em node)
 *
 * Não altera regra nenhuma do currículo nem do faltômetro: usa as mesmas funções que as telas usam (Perfil.registrar,
 * Perfil.definirHorario, Calendario.adicionarEvento, Relogio.*, setThemePref). As disciplinas vêm de `disciplinas`
 * (somente leitura). Toda confirmação ao aluno ("consegui colocar") só sai DEPOIS de a função devolver sucesso.
 */
(function (root) {
  'use strict';
  var win = typeof window !== 'undefined' ? window : root;

  /* ---------- texto ---------- */
  var MAPA = { 'á': 'a', 'à': 'a', 'â': 'a', 'ã': 'a', 'ä': 'a', 'é': 'e', 'è': 'e', 'ê': 'e', 'ë': 'e', 'í': 'i', 'ì': 'i', 'î': 'i', 'ï': 'i', 'ó': 'o', 'ò': 'o', 'ô': 'o', 'õ': 'o', 'ö': 'o', 'ú': 'u', 'ù': 'u', 'û': 'u', 'ü': 'u', 'ç': 'c', 'ñ': 'n' };
  // Mesmo tamanho do original (posição a posição): permite cortar trechos do texto original usando índices do texto "dobrado".
  function dobrar(s) { return String(s || '').toLowerCase().replace(/[áàâãäéèêëíìîïóòôõöúùûüçñ]/g, function (c) { return MAPA[c]; }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function limpo(f) { return f.replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function P(h) { return '<p>' + h + '</p>'; }
  function R(html, chips) { return { html: html, chips: chips || [], acao: true }; }

  /* ---------- hoje (horário de Brasília) ---------- */
  var agoraFn = null;
  function agora() {
    if (agoraFn) return agoraFn();
    var d = new Date(), y = d.getFullYear(), m = d.getMonth() + 1, dd = d.getDate(), hh = d.getHours(), mi = d.getMinutes();
    try {
      var partes = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d), o = {};
      partes.forEach(function (x) { o[x.type] = x.value; });
      y = +o.year; m = +o.month; dd = +o.day; hh = +o.hour; mi = +o.minute;
    } catch (_) { /* usa o relógio do aparelho */ }
    return { y: y, m: m, d: dd, hh: hh, mi: mi };
  }
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var MESES_F = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var MES_ABREV = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
  var DIAS_SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  var DIAS_SEM_F = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
  function iso(y, m, d) { return y + '-' + pad(m) + '-' + pad(d); }
  function valida(y, m, d) { var t = new Date(y, m - 1, d); return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d; }
  function ordem(y, m, d) { return y * 10000 + m * 100 + d; }
  function somarDias(y, m, d, n) { var t = new Date(y, m - 1, d + n); return { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate() }; }
  function diaSemana(y, m, d) { return new Date(y, m - 1, d).getDay(); }
  function longa(y, m, d) { return d + ' de ' + MESES[m - 1] + ' de ' + y; }
  function nomeDia(w) { return DIAS_SEM[w] + (w >= 1 && w <= 5 ? '-feira' : ''); }
  function curta(y, m, d) { return nomeDia(diaSemana(y, m, d)) + ', ' + pad(d) + '/' + pad(m) + '/' + y; }

  /* ---------- números por extenso ---------- */
  var UNID = { zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, catorze: 14, quatorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19 };
  var DEZ = { vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100 };
  // "vinte e cinco segundos" -> "25 segundos". Só troca sequências de números; o resto do texto fica igual.
  function numerosPorExtenso(f) {
    var t = f.split(' '), out = [], i = 0;
    while (i < t.length) {
      var w = t[i];
      if (Object.prototype.hasOwnProperty.call(DEZ, w)) {
        var v = DEZ[w];
        if (v < 100 && t[i + 1] === 'e' && Object.prototype.hasOwnProperty.call(UNID, t[i + 2]) && UNID[t[i + 2]] >= 1 && UNID[t[i + 2]] <= 9) { v += UNID[t[i + 2]]; i += 3; } else i += 1;
        out.push(String(v)); continue;
      }
      if (Object.prototype.hasOwnProperty.call(UNID, w)) { out.push(String(UNID[w])); i++; continue; }
      out.push(w); i++;
    }
    return out.join(' ');
  }

  /* ---------- duração ("1h30", "30 segundos", "meia hora", "um minuto e meio") ---------- */
  function parseDuracao(texto) {
    var f = numerosPorExtenso(dobrar(texto).replace(/[,;]/g, function (c) { return c === ',' ? '.' : ' '; })), total = 0, achou = false, m;
    f = f.replace(/(\d)\s*\.\s*(\d)/g, '$1.$2');
    var re;
    // 1h30 / 1h30min
    re = /(\d+)\s*h\s*(\d{1,2})(?:\s*(?:min|m|minutos?))?\b/g;
    f = f.replace(re, function (_, h, mi) { total += (+h) * 3600 + (+mi) * 60; achou = true; return ' '; });
    f = f.replace(/\b(\d+)\s*horas?\s*e\s*meia\b/g, function (_, h) { total += (+h) * 3600 + 1800; achou = true; return ' '; });
    f = f.replace(/\b(\d+)\s*minutos?\s*e\s*meio\b/g, function (_, mi) { total += (+mi) * 60 + 30; achou = true; return ' '; });
    f = f.replace(/\bmeia\s*hora\b/g, function () { total += 1800; achou = true; return ' '; });
    re = /(\d+(?:\.\d+)?)\s*(horas?|hrs?|h|minutos?|mins?|m|segundos?|segs?|s)\b/g;
    f = f.replace(re, function (_, n, u) {
      var v = parseFloat(n), c = u.charAt(0);
      if (c === 'h') total += v * 3600; else if (c === 'm') total += v * 60; else total += v;
      achou = true; return ' ';
    });
    if (!achou) return null;
    total = Math.round(total);
    return total > 0 ? total : null;
  }
  function rotuloDuracao(s) {
    var h = Math.floor(s / 3600), mi = Math.floor((s % 3600) / 60), se = s % 60, o = [];
    if (h) o.push(h + (h === 1 ? ' hora' : ' horas'));
    if (mi) o.push(mi + (mi === 1 ? ' minuto' : ' minutos'));
    if (se) o.push(se + (se === 1 ? ' segundo' : ' segundos'));
    return o.length > 1 ? o.slice(0, -1).join(', ') + ' e ' + o[o.length - 1] : o[0];
  }

  /* ---------- horário ("às 14h", "8h às 10h", "das 08:00 às 10:00") ---------- */
  function hhmm(h, mi) { h = +h; mi = mi == null || mi === '' ? 0 : +mi; return h >= 0 && h <= 23 && mi >= 0 && mi <= 59 ? pad(h) + ':' + pad(mi) : null; }
  // Faixa de aula: dois horários. Devolve { ini, fim } ou null.
  function parseFaixa(texto) {
    var f = numerosPorExtenso(dobrar(texto));
    var re = /(\d{1,2})\s*(?:h|:)?\s*(\d{2})?\s*(?:h|horas?)?\s*(?:as|ate|a|e|-|–|ao)\s*(\d{1,2})\s*(?:h|:)?\s*(\d{2})?\s*(?:h|horas?)?/;
    var m = re.exec(f.replace(/\s+/g, ' ')); if (!m) return null;
    var a = hhmm(m[1], m[2]), b = hhmm(m[3], m[4]); if (!a || !b) return null;
    return { ini: a, fim: b };
  }
  // Horário isolado marcado explicitamente (h, : ou "horas"). Devolve "HH:MM" e o trecho encontrado.
  function acharHora(f) {
    var m = /(?:\b(?:as|a)\s+)?\b(\d{1,2})\s*(?:h\s*(\d{2})?|:(\d{2})|\s*horas?)\b/.exec(f);
    if (!m) return null;
    var h = hhmm(m[1], m[2] || m[3]); if (!h) return null;
    return { hora: h, i: m.index, j: m.index + m[0].length };
  }
  function parseHorario(texto) { var a = acharHora(dobrar(texto)); return a ? a.hora : null; }

  /* ---------- data ---------- */
  // contexto: 'evento' (futuro) ou 'falta' (passado). Devolve null (sem data) ou
  // { y, m, d, iso, i, j (trecho no texto dobrado), semAno, soDia, relativa, erro? }.
  function parseData(texto, contexto) {
    var f = dobrar(texto), h = agora(), m;
    function ok(y, mo, d, ext) {
      if (ext.semAno && mo === 2 && d === 29 && !valida(y, mo, d)) { while (!valida(y, mo, d)) y++; }
      var r = { y: y, m: mo, d: d, iso: valida(y, mo, d) ? iso(y, mo, d) : '', i: ext.i, j: ext.j, semAno: !!ext.semAno, soDia: !!ext.soDia, relativa: !!ext.relativa };
      if (!r.iso) r.erro = 'invalida';
      return r;
    }
    // depois de amanhã / amanhã / hoje / ontem / anteontem
    if ((m = /\bdepois de amanha\b/.exec(f))) { var a = somarDias(h.y, h.m, h.d, 2); return ok(a.y, a.m, a.d, { i: m.index, j: m.index + m[0].length, relativa: true }); }
    if ((m = /\banteontem\b/.exec(f))) { var b = somarDias(h.y, h.m, h.d, -2); return ok(b.y, b.m, b.d, { i: m.index, j: m.index + m[0].length, relativa: true }); }
    if ((m = /\bamanha\b/.exec(f))) { var c = somarDias(h.y, h.m, h.d, 1); return ok(c.y, c.m, c.d, { i: m.index, j: m.index + m[0].length, relativa: true }); }
    if ((m = /\bontem\b/.exec(f))) { var e = somarDias(h.y, h.m, h.d, -1); return ok(e.y, e.m, e.d, { i: m.index, j: m.index + m[0].length, relativa: true }); }
    if ((m = /\bhoje\b/.exec(f))) return ok(h.y, h.m, h.d, { i: m.index, j: m.index + m[0].length, relativa: true });
    // 23/08, 23/08/2027, 23.08.27, 23-08-2027
    var dm = /\b(\d{1,2})\s*([\/.])\s*(\d{1,2})(?:\s*[\/.\-]\s*(\d{2,4}))?\b/.exec(f);
    if (dm && dm[2] === '.' && (+dm[3] > 12 || +dm[1] > 31)) dm = null;      // "14.30" é hora, não data
    var dm3 = dm ? null : /\b(\d{1,2})-(\d{1,2})-(\d{2,4})\b/.exec(f);
    dm = dm || (dm3 && [dm3[0], dm3[1], '-', dm3[2], dm3[3]]);
    if (dm) {
      var ano = dm[4] ? +dm[4] : h.y; if (dm[4] && dm[4].length === 2) ano += 2000;
      var ix = dm3 ? dm3.index : f.indexOf(dm[0]);
      return ok(ano, +dm[3], +dm[1], { i: ix, j: ix + dm[0].length, semAno: !dm[4] });
    }
    // 23 de agosto (de 2027) / dia 23 de agosto / 23 ago
    var nomes = MESES_F.join('|') + '|' + Object.keys(MES_ABREV).join('|');
    m = new RegExp('\\b(?:dia\\s+)?(\\d{1,2})\\s*(?:o\\s+)?(?:de\\s+)?(' + nomes + ')\\b\\.?(?:\\s*(?:de|do)?\\s*(\\d{4}))?', 'i').exec(f);
    if (m) {
      var idx = MESES_F.indexOf(m[2]), mo = idx >= 0 ? idx + 1 : MES_ABREV[m[2]];
      // abreviações curtas só valem com "de" ou com o dia colado ("23 ago"), para não confundir "mar"/"set"/"out" com palavras comuns
      if (idx < 0 && !/\bde\s/.test(m[0]) && !/^\s*(?:dia\s+)?\d{1,2}\s+[a-z]{3}\b/.test(m[0])) m = null;
      if (m) return ok(m[3] ? +m[3] : h.y, mo, +m[1], { i: m.index, j: m.index + m[0].length, semAno: !m[3] });
    }
    // dia da semana
    m = new RegExp('\\b(?:(proxima|passada|ultima)\\s+)?(' + DIAS_SEM_F.join('|') + ')(?:\\s*-?\\s*feira)?\\b(?:\\s+(que vem|passada|passado|proxima|proximo))?').exec(f);
    if (m) {
      var w = DIAS_SEM_F.indexOf(m[2]), hoje = diaSemana(h.y, h.m, h.d), passado = contexto === 'falta' || m[1] === 'passada' || m[1] === 'ultima' || m[3] === 'passada' || m[3] === 'passado';
      var delta = passado ? -((hoje - w + 7) % 7) : ((w - hoje + 7) % 7);
      if (!passado && delta === 0 && (m[1] === 'proxima' || m[3])) delta = 7;
      var s = somarDias(h.y, h.m, h.d, delta);
      return ok(s.y, s.m, s.d, { i: m.index, j: m.index + m[0].length, relativa: true });
    }
    // dia 23
    m = /\bdia\s+(\d{1,2})\b/.exec(f);
    if (m) return ok(h.y, h.m, +m[1], { i: m.index, j: m.index + m[0].length, semAno: true, soDia: true });
    return null;
  }
  function cortar(orig, f, i, j) { return { o: orig.slice(0, i) + ' ' + orig.slice(j), f: f.slice(0, i) + ' ' + f.slice(j) }; }

  /* ---------- catálogo de disciplinas e resolvedor ---------- */
  var STOP = { de: 1, da: 1, do: 1, das: 1, dos: 1, e: 1, em: 1, a: 1, o: 1, as: 1, os: 1, na: 1, no: 1, nas: 1, nos: 1, para: 1, por: 1, com: 1, ao: 1, aos: 1, pro: 1, pra: 1, ff: 1, disciplina: 1, materia: 1, cadeira: 1, aula: 1, aulas: 1, minha: 1, meu: 1, la: 1 };
  var ROMANOS = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9 };
  var NAO_ROMANO_APOS = { eu: 1, que: 1, ja: 1, nao: 1, dia: 1, fui: 1, vou: 1, e: 1, o: 1, a: 1 };
  var catalogo = null, aliases = {};
  function fontes() {
    var lista = [], aj = {}, al = {};
    try { if (typeof disciplinas !== 'undefined') lista = disciplinas; } catch (_) { /* sem catálogo */ }
    try { if (typeof disciplinaAjustes !== 'undefined') aj = disciplinaAjustes; } catch (_) { /* sem ajustes */ }
    try { if (typeof aliasesPesquisaDisciplinas !== 'undefined') al = aliasesPesquisaDisciplinas; } catch (_) { /* sem aliases */ }
    if (root.__acoesFonte) { lista = root.__acoesFonte.lista || lista; aj = root.__acoesFonte.ajustes || aj; al = root.__acoesFonte.aliases || al; }
    return { lista: lista, ajustes: aj, aliases: al };
  }
  function tokensNome(nome) {
    var t = limpo(dobrar(nome)).split(' ').filter(Boolean);
    return t.map(function (w) { return Object.prototype.hasOwnProperty.call(ROMANOS, w) ? String(ROMANOS[w]) : w; });
  }
  function montar() {
    var fo = fontes(); aliases = {};
    Object.keys(fo.aliases).forEach(function (k) { aliases[dobrar(k)] = limpo(dobrar(fo.aliases[k])); });
    catalogo = fo.lista.map(function (d) {
      var nome = d.nome + (fo.ajustes[d.codigo] || ''), toks = tokensNome(nome), sig = toks.filter(function (w) { return !STOP[w] && !/^\d+$/.test(w); });
      var base = tokensNome(d.nome).filter(function (w) { return !STOP[w] && !/^\d+$/.test(w); });
      var num = null; toks.forEach(function (w) { if (/^\d+$/.test(w)) num = w; });
      return { d: d, cod: d.codigo, nome: nome, toks: toks, sig: sig, num: num, base: base.join(' '), ini: base.map(function (w) { return w.charAt(0); }).join('') };
    });
    return catalogo;
  }
  function dl(a, b) {   // Damerau–Levenshtein (com transposição)
    var n = a.length, m = b.length, d = [], i, j;
    for (i = 0; i <= n; i++) { d[i] = [i]; }
    for (j = 0; j <= m; j++) d[0][j] = j;
    for (i = 1; i <= n; i++) for (j = 1; j <= m; j++) {
      var c = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[n][m];
  }
  // Compara uma palavra do aluno com uma palavra do nome. 3 exata · 2 prefixo · 1,5 dentro da palavra · 1 erro de digitação.
  function casar(q, w) {
    if (q === w) return { w: 3, f: false };
    if (q.length >= 3 && w.indexOf(q) === 0) return { w: 2, f: false };
    if (q.length >= 3 && w.indexOf(q) > 0) return { w: 1.5, f: false };
    if (w.length >= 5 && q.length > w.length && q.indexOf(w) === 0) return { w: 1.8, f: false };   // nome abreviado no cadastro ("Industr", "Aplic")
    if (q.length >= 4 && q.charAt(0) === w.charAt(0)) {
      var lim = q.length >= 7 ? 2 : 1;
      if (dl(q, w) <= lim) return { w: 1, f: true };
      if (w.length > q.length && dl(q, w.slice(0, q.length)) <= (q.length >= 7 ? 1 : 0) && q.length >= 7) return { w: 1, f: true };
    }
    return null;
  }
  function tokensConsulta(texto) {
    var f = limpo(dobrar(texto)).split(' ').filter(Boolean), out = [], num = null, ant = '';
    f.forEach(function (w) {
      if (Object.prototype.hasOwnProperty.call(aliases, w)) { aliases[w].split(' ').forEach(function (x) { if (!STOP[x]) out.push(x); }); ant = w; return; }
      var mm = /^([a-z]+)(\d+)$/.exec(w);
      var partes = mm ? [mm[1], mm[2]] : [w];
      partes.forEach(function (x) {
        if (Object.prototype.hasOwnProperty.call(aliases, x)) { aliases[x].split(' ').forEach(function (y) { if (!STOP[y]) out.push(y); }); ant = x; return; }
        if (/^\d+$/.test(x)) { num = x; ant = x; return; }
        if (Object.prototype.hasOwnProperty.call(ROMANOS, x) && ant && ant.length >= 2 && !NAO_ROMANO_APOS[ant]) { num = String(ROMANOS[x]); ant = x; return; }
        if (STOP[x]) { ant = x; return; }
        out.push(x); ant = x;
      });
    });
    return { toks: out, num: num };
  }
  function pontuar(c, q) {
    // todas as palavras do aluno precisam achar uma palavra distinta do nome (ou a sigla formada pelas iniciais)
    var usadas = {}, total = 0, fuzzy = false, fraco = false, idxs = [];
    for (var i = 0; i < q.toks.length; i++) {
      var w = q.toks[i], melhor = null, bi = -1;
      for (var k = 0; k < c.sig.length; k++) {
        if (usadas[k]) continue;
        var r = casar(w, c.sig[k]);
        if (r && (!melhor || r.w > melhor.w)) { melhor = r; bi = k; }
      }
      if (!melhor && w.length >= 2 && w.length <= 5 && w === c.ini) { total += 3; continue; }              // sigla completa: "cif", "pcq"
      if (!melhor && w.length >= 2 && c.ini.indexOf(w) === 0) { total += 1.6; continue; }                  // começo da sigla: "qf"
      if (!melhor) return null;
      usadas[bi] = 1; total += melhor.w; idxs.push(bi); if (melhor.f) fuzzy = true; if (melhor.w < 2) fraco = true;
    }
    var semUso = 0; for (var k2 = 0; k2 < c.sig.length; k2++) if (!usadas[k2]) semUso++;
    var seq = idxs.length > 1; for (var z = 1; z < idxs.length; z++) if (idxs[z] !== idxs[z - 1] + 1) seq = false;   // palavras juntas e na ordem do nome valem mais
    return { s: total - 0.05 * semUso + (seq ? 0.3 : 0), f: fuzzy || fraco };
  }
  function resolverDisciplina(texto) {
    if (!catalogo) montar();
    var q = tokensConsulta(texto);
    if (!q.toks.length) return { tipo: 'nenhuma' };
    var pts = [];
    catalogo.forEach(function (c) {
      var r = pontuar(c, q); if (!r) return;
      if (q.num != null && c.num !== q.num) return;      // "fisqui 2" não pode virar Físico-Química I, nem uma matéria sem número
      pts.push({ c: c, s: r.s, f: r.f });
    });
    if (!pts.length) return { tipo: 'nenhuma' };
    pts.sort(function (a, b) { return b.s - a.s; });
    var topo = pts[0].s, margem = q.toks.length === 1 ? 1.1 : 0.2, empate = pts.filter(function (x) { return topo - x.s < margem; });
    if (empate.length === 1) {
      var u = empate[0];
      // série sem número ("cuidado integrado" → I, II, III…): pergunta qual
      if (q.num == null && u.c.num != null) {
        var irmaos = catalogo.filter(function (c) { return c.num != null && c.base === u.c.base; });
        if (irmaos.length > 1) return { tipo: 'serie', lista: irmaos.map(function (c) { return c.d; }) };
      }
      return { tipo: u.f ? 'confirmar' : 'ok', d: u.c.d };
    }
    // empate: se são irmãos da mesma série, é pergunta de série; senão, ambiguidade
    var chave = empate[0].c.base, todosSerie = q.num == null && empate.every(function (x) { return x.c.num != null && x.c.base === chave; });
    return { tipo: todosSerie ? 'serie' : 'ambigua', lista: empate.slice(0, 8).map(function (x) { return x.c.d; }) };
  }
  function nomeDe(d) { var fo = fontes(); return d.nome + (fo.ajustes[d.codigo] || ''); }

  /* ---------- intenções ---------- */
  var VERBO_CMD = /\b(marca|marcar|marque|agenda|agendar|agende|cria|criar|crie|adiciona|adicionar|adicione|coloca|colocar|coloque|anota|anotar|anote|registra|registrar|registre|bota|botar|poe|lembra|lembrar|insere|inserir)\b/;
  // Só é pedido quando o verbo abre a frase ("marca pra dia 23…", "pode anotar…", "por favor, agenda…"): relatos longos
  // ("tô com prova e trabalho, não sei por onde começar") nunca viram evento só por conterem uma palavra parecida.
  var VERBO_INICIO = new RegExp('^(?:(?:oi|ola|e ai|claude|farmacia)[ ,]+)?(?:(?:por favor|pf|pfv)[ ,]+)?(?:(?:voce |vc )?(?:pode|poderia|consegue|conseguiria) |(?:eu )?(?:quero|queria|preciso|gostaria) (?:que voce |de )?|(?:me )?ajuda(?:r)? a )?(?:por favor[ ,]+)?' + VERBO_CMD.source.replace(/^\\b\(/, '(?:').replace(/\)\\b$/, ')') + '\\b');
  function comandoNoInicio(f) { return VERBO_INICIO.test(limpo(f)); }
  var SIM = /^(sim+|siim+|s|ss+|isso|isso mesmo|claro|pode|pode ser|ok|okay|certo|confirmo|confirmado|quero|vai|manda|uhum|aham|positivo|essa mesma|e essa|e ela|e isso|exato|correto|marca|marcar|pode marcar|pode sim)$/;
  var NAO = /^(nao+|naum|n|nn+|nope|negativo|nao quero|nao e|nao e essa|outra|outra data|de jeito nenhum)$/;
  var CANCELA = /^(cancela|cancelar|deixa|deixa pra la|deixa quieto|esquece|esqueca|para|parar|desiste|nada|nao precisa|deixa para la)$/;
  function simnao(f) { var t = limpo(f); if (SIM.test(t)) return 'sim'; if (NAO.test(t)) return 'nao'; if (CANCELA.test(t)) return 'cancela'; return null; }

  var FILLER_FALTA = /\b(faltei|faltar|faltou|falta|faltas|falte|tive|tenho|hoje|ontem|anteontem|em|na|no|nas|nos|dia|aula|aulas|disciplina|materia|cadeira|minha|meu|a|o|as|os|um|uma|nao|fui|compareci|perdi|matei|registra|registrar|registre|anota|anotar|anote|coloca|colocar|coloque|adiciona|adicionar|adicione|marca|marcar|marque|poe|por|favor|pf|pfv|la|pro|pra|para|mais|ai|so|hein|ne|que|eu|aqui|de|da|do|das|dos|e|ausencia|ausente|num|numa|pela|pelo|na|desde|inclusive|tambem|mais uma)\b/g;

  /* ---------- estado conversacional ---------- */
  var pend = null, ultima = null, tentativas = 0, momento = 0, outroComando = false;
  var VALIDADE_MS = 4 * 60 * 1000;
  function dormir() { pend = null; tentativas = 0; }
  function pergunta(estado, html, chips) { pend = estado; momento = Date.now(); return R(html, chips); }

  /* ---------- tema ---------- */
  function tentarTema(f) {
    if (!/\b(modo|tema)\b/.test(f) && !/\b(deixa|deixe)\s+(o\s+)?(app|site|planejador|tela|fundo)?\s*(escuro|claro)/.test(f)) return null;
    var escuro = /\b(escuro|dark|noturno|noite)\b/.test(f), claro = /\b(claro|light|diurno|dia)\b/.test(f), auto = /\b(automatico|do sistema|do aparelho|auto)\b/.test(f);
    if (!escuro && !claro && !auto) return null;
    var desliga = /\b(desativa|desativar|desative|desliga|desligar|desligue|tira|tirar|tire|remove|remover|sai do|sair do|volta|voltar|volte)\b/.test(f);
    var pedido = VERBO_CMD.test(f) || /\b(ativa|ativar|ative|liga|ligar|ligue|muda|mudar|mude|troca|trocar|troque|habilita|habilitar|deixa|deixe|quero|usar|use|usa|volta|voltar|volte|desativa|desliga|tira|remove|sair|sai)\b/.test(f) || /^(modo|tema)\s/.test(limpo(f));
    if (!pedido || /\?\s*$/.test(f) && !/\b(pode|poderia|consegue)\b/.test(f)) return null;
    if (/\b(o que e|que e|como funciona|para que serve|serve para)\b/.test(f)) return null;
    var alvo = auto ? 'auto' : (escuro ? (desliga ? 'light' : 'dark') : (desliga ? 'dark' : 'light'));
    try {
      if (typeof setThemePref !== 'function') throw new Error('sem tema');
      setThemePref(alvo);
    } catch (_) { return R(P('Não consegui trocar o tema agora. Tente em <strong>Configurações</strong>.'), []); }
    var nome = alvo === 'dark' ? 'modo escuro' : alvo === 'light' ? 'modo claro' : 'tema automático (segue o aparelho)';
    return R(P('Pronto, ativei o <strong>' + nome + '</strong>.'), [alvo === 'dark' ? { label: 'Voltar ao modo claro', q: 'ativar modo claro' } : { label: 'Ativar modo escuro', q: 'ativar modo escuro' }]);
  }

  /* ---------- relógio ---------- */
  var RELOGIO_FALHA = P('Não consegui acessar o relógio agora. Abra-o pelo menu e tente de novo.');
  function tentarRelogio(f, t0) {
    var R_ = win.Relogio;
    var temTimer = /\b(timer|temporizador|contagem regressiva|cronometro regressivo|alarme)\b/.test(f) || /\b(me avisa|me avise|me chama|me lembra|me lembre)\b.*\b(em|daqui a|daqui)\b/.test(f);
    var temCrono = /\bcronometro\b/.test(f) && !/regressivo/.test(f);
    if (!temTimer && !temCrono) return null;
    if (/\b(o que e|que e|como funciona|para que serve|qual a diferenca)\b/.test(f)) return null;
    if (!R_) return R(RELOGIO_FALHA, []);
    var chipsAbrir = function (qual) { return [{ label: 'Abrir o relógio', q: 'abrir ' + qual }]; };
    if (temTimer) {
      if (/\b(pausa|pausar|pause|segura)\b/.test(f)) return R(P(R_.pausarTemporizador() ? 'Timer <strong>pausado</strong>.' : 'Não há timer rodando para pausar.'), [{ label: 'Retomar', q: 'retomar o timer' }]);
      if (/\b(retoma|retomar|retome|continua|continuar|continue|volta|despausa)\b/.test(f)) return R(P(R_.retomarTemporizador() ? 'Timer <strong>retomado</strong>.' : 'Não há timer pausado para retomar.'), []);
      if (/\b(cancela|cancelar|cancele|para|parar|pare|desliga|desligar|apaga|zera|zerar|encerra)\b/.test(f)) { R_.cancelarTemporizador(); return R(P('Timer <strong>cancelado</strong>.'), []); }
      if (/\b(abre|abrir|abra|mostra|mostrar)\b/.test(f) && !parseDuracao(t0)) { R_.abrir('temporizador'); return R(P('Abri o temporizador.'), []); }
      var s = parseDuracao(t0);
      if (!s) return pergunta({ tipo: 'timer' }, P('Por quanto tempo? Por exemplo: <em>30 segundos</em>, <em>5 minutos</em> ou <em>1h30</em>.'), [{ label: '1 minuto', q: '1 minuto' }, { label: '5 minutos', q: '5 minutos' }, { label: '10 minutos', q: '10 minutos' }]);
      return iniciarTimer(s);
    }
    // cronômetro
    if (/\b(zera|zerar|zere|reinicia|reiniciar|reinicie|limpa|limpar|reseta|resetar)\b/.test(f)) return R(P(R_.zerarCronometro() ? 'Cronômetro <strong>zerado</strong>.' : 'Não consegui zerar o cronômetro.'), []);
    if (/\b(pausa|pausar|pause|para|parar|pare|desliga|desligar|congela)\b/.test(f)) return R(P(R_.pausarCronometro() ? 'Cronômetro <strong>pausado</strong>.' : 'O cronômetro não está rodando.'), [{ label: 'Retomar', q: 'iniciar o cronômetro' }]);
    if (/\b(inicia|iniciar|inicie|comeca|comecar|comece|liga|ligar|ligue|dispara|disparar|dispare|starta|start|retoma|retomar|retome|continua|continuar|continue|ativa|ativar|ative|roda|rodar)\b/.test(f)) {
      return R(P(R_.iniciarCronometro() ? 'Cronômetro <strong>iniciado</strong>.' : 'Não consegui iniciar o cronômetro.'), [{ label: 'Pausar', q: 'pausar o cronômetro' }, { label: 'Zerar', q: 'zerar o cronômetro' }]);
    }
    if (/\b(abre|abrir|abra|mostra|mostrar|mostre)\b/.test(f)) { R_.abrir('crono'); return R(P('Abri o cronômetro.'), []); }
    return null;
  }
  function iniciarTimer(s) {
    var R_ = win.Relogio; if (!R_) return R(RELOGIO_FALHA, []);
    if (s > 99 * 3600 + 59 * 60 + 59) return R(P('O temporizador vai até <strong>99h59min59s</strong>. Quer um tempo menor?'), []);
    var ok = false; try { ok = R_.iniciarTemporizador(s) !== false; } catch (_) { ok = false; }
    if (!ok) return R(P('Não consegui iniciar o timer. Tente de novo ou use o relógio pelo menu.'), []);
    dormir();
    return R(P('Timer de <strong>' + rotuloDuracao(s) + '</strong> iniciado. Vou tocar o aviso quando acabar.'), [{ label: 'Pausar', q: 'pausar o timer' }, { label: 'Cancelar', q: 'cancelar o timer' }]);
  }

  /* ---------- data de hoje ---------- */
  function tentarHoje(f) {
    if (!/\b(que dia (e|eh) hoje|qual (e )?a data( de hoje| atual)?|data de hoje|que dia estamos|em que dia estamos|que horas sao|qual (e )?o dia de hoje|que dia e)\b/.test(f)) return null;
    var h = agora();
    return R(P('Hoje é <strong>' + curta(h.y, h.m, h.d) + '</strong> (' + longa(h.y, h.m, h.d) + '), ' + pad(h.hh) + ':' + pad(h.mi) + ' no horário de Brasília.'), []);
  }

  /* ---------- grade atual ---------- */
  function lerGrade() {
    try { var j = JSON.parse(win.localStorage.getItem('planejador_grade_atual_v1') || '[]'); return Array.isArray(j) ? j.filter(function (c) { return typeof c === 'string'; }) : []; } catch (_) { return []; }
  }
  function porCod(cod) { if (!catalogo) montar(); for (var i = 0; i < catalogo.length; i++) if (catalogo[i].cod === cod) return catalogo[i].d; return null; }
  function tentarGrade(f) {
    var pede = /\bgrade atual\b/.test(f) || (/\b(qual|quais|mostra|mostrar|mostre|ver|me diz|me diga|me mostra|me mostre|exibe|abre)\b/.test(f) && /\b(minha grade|minhas disciplinas|minhas materias)\b/.test(f)) || /\b(o que|quais (disciplinas|materias)|que (disciplinas|materias)) (eu )?(estou|to|tou) cursando\b/.test(f);
    if (!pede) return null;
    if (/\b(sugere|sugestao|monta|montar|monte|planeja|planejar|recomenda|montagem)\b/.test(f)) return null;
    var cods = lerGrade(), lista = cods.map(porCod).filter(Boolean);
    if (!lista.length) return R(P('Você ainda não informou sua <strong>grade atual</strong>. Quer informar agora?'), [{ label: 'Informar minha grade', q: 'abrir grade atual' }]);
    var cred = 0, ch = 0; lista.forEach(function (d) { cred += +d.cred || 0; ch += +d.ch || 0; });
    var TB = win.FarmaTabela, corpo;
    if (TB && TB.tabela) corpo = TB.tabela({ titulo: 'Sua grade atual', codigos: lista.map(function (d) { return d.codigo; }), rodape: true });
    else corpo = '<ul>' + lista.map(function (d) { return '<li><strong>' + esc(nomeDe(d)) + '</strong> · ' + d.cred + ' cr · ' + d.ch + ' h</li>'; }).join('') + '</ul>';
    return R(P('Sua grade atual tem <strong>' + lista.length + (lista.length === 1 ? ' disciplina' : ' disciplinas') + '</strong>, somando <strong>' + cred + ' créditos</strong> e <strong>' + ch + ' horas</strong>.') + corpo, [{ label: 'Editar grade atual', q: 'abrir grade atual' }, { label: 'Minhas faltas', q: 'quantas faltas eu tenho' }]);
  }

  /* ---------- faltômetro ---------- */
  function nf(n) { return String(Math.round(n * 10) / 10).replace('.', ','); }
  function statusFalta(cod) {
    var c = win.Perfil && win.Perfil.calcular(cod); if (!c) return '';
    var base = 'Você está com <strong>' + c.faltas + (c.faltas === 1 ? ' falta' : ' faltas') + '</strong> (' + nf(c.horasFaltadas) + ' h de ' + nf(c.limiteHoras) + ' h antes de atingir 25%).';
    if (c.estado === 'out') return P(base + ' <strong>Pela regra de 25% do faltômetro, essa disciplina já passou do limite de faltas.</strong>');
    if (c.estado === 'edge') return P(base + ' Você está <strong>no limite</strong>: mais uma falta e passa dos 25%.');
    return P(base + ' Ainda pode faltar <strong>' + c.restam + (c.restam === 1 ? ' vez' : ' vezes') + '</strong> sem passar do limite.');
  }
  function listaChips(lista, prefixo) { return lista.slice(0, 5).map(function (d) { return { label: nomeDe(d), q: prefixo + nomeDe(d) }; }); }
  function pedirDisc(estado, verbo) {
    return pergunta(estado, P('Em qual disciplina ' + verbo + '? Pode usar a sigla (ex.: <em>Fisqui 1</em>, <em>CIF 2</em>).'), lerGrade().map(porCod).filter(Boolean).slice(0, 5).map(function (d) { return { label: nomeDe(d), q: nomeDe(d) }; }));
  }
  function tratarDisc(r, s, ctx) {
    // devolve { resposta } se precisou perguntar, ou { d } quando a disciplina está definida
    if (r.tipo === 'ok') return { d: r.d };
    if (r.tipo === 'confirmar') { s.etapa = 'confirmaDisc'; s.candidata = r.d.codigo; return { resposta: pergunta(s, P('Você está se referindo à matéria <strong>' + esc(nomeDe(r.d)) + '</strong>?'), [{ label: 'Sim, é essa', q: 'sim' }, { label: 'Não', q: 'não' }]) }; }
    if (r.tipo === 'serie' || r.tipo === 'ambigua') { s.etapa = 'disciplina'; return { resposta: pergunta(s, P(r.tipo === 'serie' ? 'Qual delas? Essa matéria tem mais de uma parte.' : 'Encontrei mais de uma possibilidade. Qual delas?'), r.lista.slice(0, 6).map(function (d) { return { label: nomeDe(d), q: nomeDe(d) }; })) }; }
    s.etapa = 'disciplina'; s.falhas = (s.falhas || 0) + 1;
    if (s.falhas > 2) { dormir(); return { resposta: R(P('Não consegui identificar a disciplina. Se preferir, registre direto no <strong>faltômetro</strong>, no seu perfil.'), [{ label: 'Abrir o perfil', go: 'modal-perfil' }]) }; }
    return { resposta: pergunta(s, P('Não reconheci essa disciplina. Pode escrever o nome ou a sigla de outro jeito?'), lerGrade().map(porCod).filter(Boolean).slice(0, 5).map(function (d) { return { label: nomeDe(d), q: nomeDe(d) }; })) };
  }
  function dataTexto(s) { return curta(s.y, s.m, s.d); }
  function avancarFalta(s) {
    if (!win.Perfil) { dormir(); return R(P('Não consegui acessar o faltômetro agora. Abra seu perfil e registre por lá.'), [{ label: 'Abrir o perfil', go: 'modal-perfil' }]); }
    var vdf = validarDataFalta(s); if (vdf) return vdf;
    if (!s.cod) { s.etapa = 'disciplina'; return pedirDisc(s, 'você faltou'); }
    if (!s.iso) { s.etapa = 'data'; return pergunta(s, P('Que dia?'), [{ label: 'Hoje', q: 'hoje' }, { label: 'Ontem', q: 'ontem' }]); }
    var d = porCod(s.cod), calc = win.Perfil.calcular(s.cod);
    if (!calc) { dormir(); return R(P('Não consegui encontrar essa disciplina no faltômetro.'), []); }
    if (!calc.horarioInformado && !s.faixa) { s.etapa = 'horario'; return pergunta(s, P('Qual o horário da aula de <strong>' + esc(nomeDe(d)) + '</strong>? Por exemplo: <em>8h às 10h</em>. Preciso dele para converter a falta em horas.'), []); }
    if (!s.confirmouDupla && calc.datas && calc.datas.indexOf(s.iso) >= 0) { s.etapa = 'dupla'; return pergunta(s, P('Você já tem uma falta em <strong>' + esc(nomeDe(d)) + '</strong> nesse dia. Quer registrar mais uma?'), [{ label: 'Sim, registrar outra', q: 'sim' }, { label: 'Não', q: 'não' }]); }
    return executarFalta(s, d);
  }
  function executarFalta(s, d) {
    var P_ = win.Perfil, ok = true;
    if (s.faixa) { try { ok = P_.definirHorario(s.cod, s.faixa.ini, s.faixa.fim) !== false; } catch (_) { ok = false; } }
    if (!ok) { s.faixa = null; s.etapa = 'horario'; s.falhas = (s.falhas || 0) + 1; if (s.falhas > 2) { dormir(); return R(P('Não consegui salvar esse horário. A aula precisa ter entre 15 minutos e 8 horas. Tente pelo faltômetro, no seu perfil.'), [{ label: 'Abrir o perfil', go: 'modal-perfil' }]); } return pergunta(s, P('Esse horário não ficou válido (a aula precisa ter entre 15 min e 8 h, com o fim depois do início). Qual o horário da aula? Ex.: <em>8h às 10h</em>.'), []); }
    var salvou = false; try { salvou = P_.registrar(s.cod, s.iso) === true; } catch (_) { salvou = false; }
    if (!salvou) { dormir(); return R(P('Não consegui registrar a falta: ocorreu um erro ao salvar (o aparelho pode estar sem espaço ou a disciplina atingiu o limite de registros).'), [{ label: 'Abrir o perfil', go: 'modal-perfil' }]); }
    try { P_.show(); } catch (_) { /* a tela do perfil é só reflexo */ }
    ultima = { tipo: 'falta', cod: s.cod, iso: s.iso };
    dormir();
    return R(P('Consegui colocar: falta em <strong>' + esc(nomeDe(d)) + '</strong> no dia <strong>' + dataTexto(s) + '</strong>.') + statusFalta(s.cod), [{ label: 'Desfazer essa falta', q: 'desfazer a última falta' }, { label: 'Ver faltômetro', go: 'modal-perfil' }]);
  }
  function limparFalta(t0) {
    var f = dobrar(t0), d = parseData(t0, 'falta'), o = t0;
    if (d) { var c = cortar(o, f, d.i, d.j); o = c.o; f = c.f; }
    var fx = parseFaixa(o); if (fx) { var m = /(\d{1,2})\s*(?:h|:)?\s*(\d{2})?\s*(?:h|horas?)?\s*(?:as|ate|a|e|-|–|ao)\s*(\d{1,2})\s*(?:h|:)?\s*(\d{2})?\s*(?:h|horas?)?/.exec(dobrar(o)); if (m) { var c2 = cortar(o, dobrar(o), m.index, m.index + m[0].length); o = c2.o; } }
    return { restante: dobrar(o).replace(FILLER_FALTA, ' ').replace(/\s+/g, ' ').trim(), data: d, faixa: fx };
  }
  function tentarFalta(f, t0) {
    var comando = /\b(faltei|falta|faltas|faltar|matei aula|nao fui|nao compareci|perdi (a )?aula|ausencia|ausente)\b/.test(f);
    if (!comando) return null;
    // perguntas e hipóteses não são registro
    var consulta = /\b(quantas?|quantos|qual|quais|posso|pode|devo|limite|restam|sobram|resta|como|o que|se eu|ainda posso|estou (no|com)|situacao|status|total)\b/.test(f);
    var imperativo = /\b(registra|registrar|registre|anota|anotar|anote|coloca|colocar|coloque|adiciona|adicionar|adicione|marca|marcar|marque|lanca|lancar)\b/.test(f);
    var passado = /\b(faltei|matei aula|nao fui|nao compareci|perdi)\b/.test(f);
    if (consulta && !imperativo && !(passado && !/\?/.test(t0))) return consultaFaltas(f, t0);
    if (/\?\s*$/.test(t0) && !imperativo) return consultaFaltas(f, t0);
    if (!passado && !imperativo && !/\b(tive falta|tive uma falta|tomei falta|levei falta)\b/.test(f)) return null;
    var l = limparFalta(t0), s = { tipo: 'falta' };
    if (l.data) { if (l.data.erro) return R(P('Essa data não existe no calendário. Qual foi o dia?'), []); s.y = l.data.y; s.m = l.data.m; s.d = l.data.d; s.iso = l.data.iso; s.soDia = l.data.soDia; }
    if (l.faixa) s.faixa = l.faixa;
    if (l.restante) {
      var r = resolverDisciplina(l.restante);
      if (r.tipo === 'nenhuma' && l.restante.split(' ').length > 3) return null;   // frase de conversa ("faltei na prova e fiquei preocupado"), não um registro
      var t = tratarDisc(r, s);
      if (t.resposta) return t.resposta;
      s.cod = t.d.codigo;
    }
    return avancarFalta(s);
  }
  function validarDataFalta(s) {
    if (!s.iso) return null;
    var h = agora();
    if (ordem(s.y, s.m, s.d) <= ordem(h.y, h.m, h.d)) return null;
    var msg = s.soDia ? 'O dia ' + s.d + ' ainda não chegou neste mês. Se foi no mês passado, diga a data completa (por exemplo, ' + pad(s.d) + '/' + pad(h.m === 1 ? 12 : h.m - 1) + ').' : 'Essa data (' + dataTexto(s) + ') ainda não chegou, então não dá para registrar falta nela. Hoje é ' + curta(h.y, h.m, h.d) + '.';
    s.iso = ''; s.etapa = 'data';
    return pergunta(s, P(msg) + P('Qual foi o dia da falta?'), [{ label: 'Hoje', q: 'hoje' }, { label: 'Ontem', q: 'ontem' }]);
  }
  function consultaFaltas(f, t0) {
    if (!win.Perfil) return null;
    var l = limparFalta(t0).restante.replace(/\b(quantas?|quantos|qual|quais|posso|pode|devo|limite|restam|sobram|resta|como|se|ainda|estou|situacao|status|total|esta|esse|semestre|minhas|meus)\b/g, ' ').replace(/\s+/g, ' ').trim();
    if (l) {
      var r = resolverDisciplina(l);
      if (r.tipo === 'ok' || r.tipo === 'confirmar') {
        var calc = win.Perfil.calcular(r.d.codigo);
        if (calc) return R(P((r.tipo === 'confirmar' ? 'Entendi como <strong>' + esc(nomeDe(r.d)) + '</strong>. ' : 'Em <strong>' + esc(nomeDe(r.d)) + '</strong>: ') + '') + statusFalta(r.d.codigo) + (calc.horarioInformado ? '' : P('Ainda não tenho o horário dessa aula; sem ele cada falta conta como 2 h.')), [{ label: 'Registrar falta', q: 'faltei hoje em ' + nomeDe(r.d) }, { label: 'Ver faltômetro', go: 'modal-perfil' }]);
      }
    }
    var grade = lerGrade().map(porCod).filter(Boolean);
    if (!grade.length) return R(P('Para resumir suas faltas eu preciso saber sua grade atual, ou me diga a disciplina (por exemplo, <em>quantas faltas tenho em Fisqui 1</em>).'), [{ label: 'Informar minha grade', q: 'abrir grade atual' }]);
    var li = grade.map(function (d) { var c = win.Perfil.calcular(d.codigo); return c ? '<li><strong>' + esc(nomeDe(d)) + '</strong>: ' + c.faltas + (c.faltas === 1 ? ' falta' : ' faltas') + ' · ' + (c.estado === 'out' ? 'acima do limite' : c.estado === 'edge' ? 'no limite' : 'pode faltar mais ' + c.restam) + '</li>' : ''; }).join('');
    return R(P('Suas faltas nas disciplinas da grade atual:') + '<ul>' + li + '</ul>', [{ label: 'Ver faltômetro', go: 'modal-perfil' }]);
  }
  function desfazer() {
    if (!ultima) return R(P('Não tenho nada recente para desfazer.'), []);
    var u = ultima, okD = false;
    try {
      if (u.tipo === 'falta' && win.Perfil) { win.Perfil.remover(u.cod, u.iso); win.Perfil.show(); okD = true; }
      if (u.tipo === 'evento' && win.Calendario) okD = win.Calendario.removerEvento(u.id) === true;
    } catch (_) { okD = false; }
    ultima = null;
    return R(P(okD ? 'Desfeito. Removi ' + (u.tipo === 'falta' ? 'a falta' : 'o evento') + ' que acabei de colocar.' : 'Não consegui desfazer. Você pode remover manualmente em ' + (u.tipo === 'falta' ? 'seu perfil (faltômetro)' : 'seu calendário') + '.'), []);
  }

  /* ---------- calendário ---------- */
  var FILLER_EV = /\b(marca|marcar|marque|agenda|agendar|agende|cria|criar|crie|adiciona|adicionar|adicione|coloca|colocar|coloque|anota|anotar|anote|registra|registrar|registre|bota|botar|poe|lembra|lembrar|lembre|insere|inserir|insira|pra|para|no calendario|na agenda|no meu calendario|na minha agenda|calendario|agenda|um|uma|evento|dia|que|ai|la|favor|pf|pfv|meu|minha|tem|vai ter|vou ter|vai)\b/g;
  function tentarEvento(f, t0) {
    var cmd = comandoNoInicio(f), data = parseData(t0, 'evento'), noCal = /\b(calendario|agenda)\b/.test(f);
    if (!cmd || (!data && !noCal)) return null;
    if (/\b(faltei|falta|faltas)\b/.test(f)) return null;
    if (!data && /\b(o que|quais|qual|quantos|mostra|mostrar|ver|abre|abrir)\b/.test(f)) return null;
    var s = { tipo: 'evento' }, o = t0, fo = dobrar(t0);
    if (data) {
      if (data.erro) return R(P('Essa data não existe no calendário (por exemplo, o dia ' + data.d + ' de ' + MESES[data.m - 1] + '). Qual é a data certa?'), []);
      s.y = data.y; s.m = data.m; s.d = data.d; s.semAno = data.semAno; s.soDia = data.soDia;
      var c = cortar(o, fo, data.i, data.j); o = c.o; fo = c.f;
    }
    var hr = acharHora(fo); if (hr) { s.hora = hr.hora; var c3 = cortar(o, fo, hr.i, hr.j); o = c3.o; fo = c3.f; }
    var titulo = limparTitulo(o); if (titulo) s.titulo = titulo;
    return avancarEvento(s);
  }
  function limparTitulo(o) {
    var t = dobrar(o).replace(FILLER_EV, function (m, _, off) { return m.split('').map(function () { return '\u0001'; }).join(''); });
    // remove do original as mesmas posições marcadas
    var out = '', i;
    for (i = 0; i < o.length; i++) out += t.charAt(i) === '\u0001' ? ' ' : o.charAt(i);
    out = out.replace(/\s+/g, ' ').replace(/^[\s,.;:–-]+|[\s,.;:–-]+$/g, '').replace(/^(de|da|do|a|o|as|os|em|pra|para)\s+/i, '').trim();
    out = out.replace(/\s+(de|da|do|a|o|em|pra|para|e)$/i, '').trim();
    return out ? out.charAt(0).toUpperCase() + out.slice(1) : '';
  }
  function avancarEvento(s) {
    if (!win.Calendario || !win.Calendario.adicionarEvento) { dormir(); return R(P('Não consegui acessar o calendário agora. Abra-o pelo menu para criar o evento.'), []); }
    var h = agora();
    if (!s.titulo) { s.etapa = 'titulo'; return pergunta(s, P('Qual o título do evento?'), []); }
    if (s.d == null) { s.etapa = 'data'; return pergunta(s, P('Para qual dia?'), [{ label: 'Hoje', q: 'hoje' }, { label: 'Amanhã', q: 'amanhã' }]); }
    if (!s.confirmado) {
      var antes = ordem(s.y, s.m, s.d) < ordem(h.y, h.m, h.d);
      if (antes && s.semAno && !s.soDia) {
        var ano = s.y + 1; while (!valida(ano, s.m, s.d) && ano < s.y + 9) ano++;
        s.anoSugerido = ano; s.etapa = 'confirmaAno';
        return pergunta(s, P('O dia ' + s.d + ' de ' + MESES[s.m - 1] + ' já passou. Nós estamos no dia ' + h.d + ' de ' + MESES[h.m - 1] + '. Gostaria de marcar nessa data para ' + ano + '?'), [{ label: 'Sim, para ' + ano, q: 'sim' }, { label: 'Não', q: 'não' }]);
      }
      if (antes && s.soDia) {
        var prox = new Date(h.y, h.m, s.d), n = 0;   // próximo mês em que o dia existe
        while (n < 14 && prox.getDate() !== s.d) { prox = new Date(prox.getFullYear(), prox.getMonth() + 1, s.d); n++; }
        s.y = prox.getFullYear(); s.m = prox.getMonth() + 1; s.d = prox.getDate(); s.avisoProx = true;
      } else if (antes) {
        dormir(); return R(P('O dia ' + s.d + ' de ' + MESES[s.m - 1] + ' de ' + s.y + ' já passou. Me diga uma data a partir de hoje (' + curta(h.y, h.m, h.d) + ').'), []);
      }
    }
    var id = null; try { id = win.Calendario.adicionarEvento({ data: iso(s.y, s.m, s.d), titulo: s.titulo, hora: s.hora || '' }); } catch (_) { id = null; }
    if (!id) { dormir(); return R(P('Não consegui salvar o evento: o calendário pode estar cheio (limite de 400 eventos) ou o aparelho sem espaço, ou a data está fora do período do calendário.'), [{ label: 'Abrir calendário', q: 'abrir calendário' }]); }
    ultima = { tipo: 'evento', id: id }; dormir();
    return R(P('Pronto, marquei <strong>“' + esc(s.titulo) + '”</strong> no calendário para <strong>' + longa(s.y, s.m, s.d) + '</strong> (' + nomeDia(diaSemana(s.y, s.m, s.d)) + ')' + (s.hora ? ', às ' + s.hora.replace(':', 'h').replace(/h00$/, 'h') : '') + '.' + (s.avisoProx ? ' Como esse dia já passou neste mês, usei o próximo mês.' : '')), [{ label: 'Desfazer', q: 'desfazer o evento' }, { label: 'Abrir calendário', q: 'abrir calendário' }]);
  }
  function tentarAgenda(f) {
    if (!/\b(meus eventos|minha agenda|meu calendario|o que (eu )?tenho (marcado|na agenda|no calendario|agendado)|proximos eventos|proximas provas|compromissos)\b/.test(f)) return null;
    if (VERBO_CMD.test(f)) return null;
    var ev = win.Calendario && win.Calendario._eventos ? win.Calendario._eventos() : [], h = agora(), hojeI = iso(h.y, h.m, h.d);
    ev = ev.filter(function (e) { return e.data >= hojeI; }).sort(function (a, b) { return (a.data + (a.hora || '99')).localeCompare(b.data + (b.hora || '99')); });
    if (!ev.length) return R(P('Você não tem eventos futuros no calendário.'), [{ label: 'Abrir calendário', q: 'abrir calendário' }]);
    var li = ev.slice(0, 8).map(function (e) { var p = e.data.split('-'); return '<li><strong>' + pad(+p[2]) + '/' + p[1] + '</strong> · ' + esc(e.titulo || 'Evento') + (e.hora ? ' · ' + e.hora : '') + '</li>'; }).join('');
    return R(P('Seus próximos eventos:') + '<ul>' + li + '</ul>' + (ev.length > 8 ? P('E mais ' + (ev.length - 8) + ' depois destes.') : ''), [{ label: 'Abrir calendário', q: 'abrir calendário' }]);
  }
  function tentarAbrir(f) {
    if (!/^(abrir|abre|abra) /.test(limpo(f))) return null;
    if (/\bgrade atual\b/.test(f)) { try { if (win.FarmaMenu && win.FarmaMenu.abrirGrade) { win.FarmaMenu.abrirGrade(); return R(P('Abri sua grade atual.'), []); } } catch (_) { /* cai no aviso */ } return R(P('Não consegui abrir a grade agora. Use o menu do chat.'), []); }
    if (/\bcalendario\b/.test(f)) { try { if (win.Calendario) { win.Calendario.abrir(); return R(P('Abri o calendário.'), []); } } catch (_) { /* aviso */ } return R(P('Não consegui abrir o calendário agora.'), []); }
    if (/\b(relogio|temporizador|timer|cronometro)\b/.test(f)) { try { if (win.Relogio) { win.Relogio.abrir(/cronometro/.test(f) ? 'crono' : 'temporizador'); return R(P('Abri o relógio.'), []); } } catch (_) { /* aviso */ } return R(P('Não consegui abrir o relógio agora.'), []); }
    return null;
  }

  /* ---------- continuação de perguntas ---------- */
  function continuar(t0, f) {
    var s = pend;
    if (Date.now() - momento > VALIDADE_MS) { dormir(); return undefined; }
    var sn = simnao(f);
    if (sn === 'cancela') { dormir(); return R(P('Tudo bem, cancelei.'), []); }
    // um comando novo e claro interrompe a pergunta anterior
    outroComando = detectar(f, t0, true);
    if (outroComando && sn === null && (s.etapa === 'confirmaAno' || s.etapa === 'dupla')) { dormir(); return undefined; }
    if (s.tipo === 'timer') {
      var seg = parseDuracao(t0);
      if (seg) return iniciarTimer(seg);
      var so = /^\s*(\d+)\s*$/.exec(f);
      if (so) return pergunta(s, P(so[1] + ' o quê?'), [{ label: so[1] + ' segundos', q: so[1] + ' segundos' }, { label: so[1] + ' minutos', q: so[1] + ' minutos' }]);
      return falhou(s, 'Não entendi o tempo. Diga algo como <em>30 segundos</em> ou <em>5 minutos</em>.');
    }
    if (s.tipo === 'falta') return continuarFalta(s, t0, f, sn);
    if (s.tipo === 'evento') return continuarEvento(s, t0, f, sn);
    dormir(); return undefined;
  }
  function falhou(s, msg) { tentativas++; if (outroComando || tentativas > 2) { dormir(); return undefined; } momento = Date.now(); return R(P(msg), []); }
  function continuarFalta(s, t0, f, sn) {
    var h = agora(), t;
    if (s.etapa === 'confirmaDisc') {
      if (sn === 'sim') { s.cod = s.candidata; s.candidata = null; s.etapa = ''; return avancarFalta(s); }
      if (sn === 'nao') { s.etapa = 'disciplina'; s.candidata = null; return pedirDisc(s, 'você faltou'); }
    }
    if (s.etapa === 'dupla') {
      if (sn === 'sim') { s.confirmouDupla = true; return avancarFalta(s); }
      if (sn === 'nao') { dormir(); return R(P('Certo, não registrei nada.'), []); }
    }
    if (s.etapa === 'confirmaDisc' || s.etapa === 'disciplina') {
      var dd = parseData(t0, 'falta'), txt = t0;
      if (dd && !dd.erro) { s.y = dd.y; s.m = dd.m; s.d = dd.d; s.iso = dd.iso; s.soDia = dd.soDia; txt = cortar(t0, dobrar(t0), dd.i, dd.j).o; }
      var l = dobrar(txt).replace(FILLER_FALTA, ' ').trim();
      if (!l) return pedirDisc(s, 'você faltou');
      t = tratarDisc(resolverDisciplina(l), s);
      if (t.resposta) return t.resposta;
      s.cod = t.d.codigo; s.etapa = ''; s.candidata = null;
      var vd0 = validarDataFalta(s); if (vd0) return vd0;
      return avancarFalta(s);
    }
    if (s.etapa === 'data') {
      var d2 = parseData(t0, 'falta');
      if (!d2) return falhou(s, 'Não entendi o dia. Pode dizer, por exemplo, <em>hoje</em>, <em>ontem</em>, <em>12/12</em> ou <em>dia 5</em>.');
      if (d2.erro) return falhou(s, 'Essa data não existe no calendário. Qual foi o dia?');
      s.y = d2.y; s.m = d2.m; s.d = d2.d; s.iso = d2.iso; s.soDia = d2.soDia;
      var vd = validarDataFalta(s); if (vd) return vd;
      return avancarFalta(s);
    }
    if (s.etapa === 'horario') {
      var fx = parseFaixa(t0);
      if (!fx) return falhou(s, 'Não entendi o horário. Diga o início e o fim da aula, por exemplo <em>8h às 10h</em>.');
      s.faixa = fx; return avancarFalta(s);
    }
    return falhou(s, 'Não entendi. Pode repetir?');
  }
  function continuarEvento(s, t0, f, sn) {
    var h = agora();
    if (s.etapa === 'confirmaAno') {
      if (sn === 'sim') { s.y = s.anoSugerido; s.confirmado = true; return avancarEvento(s); }
      if (sn === 'nao') { s.etapa = 'data'; s.d = null; return pergunta(s, P('Tudo bem. Para qual data você quer marcar?'), []); }
    }
    if (s.etapa === 'titulo') { var tt = limparTitulo(t0); if (!tt) return falhou(s, 'Não entendi o título. Pode escrever de novo?'); s.titulo = tt; return avancarEvento(s); }
    if (s.etapa === 'data' || s.etapa === 'confirmaAno') {
      var d = parseData(t0, 'evento');
      if (!d) return falhou(s, 'Não entendi a data. Diga algo como <em>23 de agosto</em>, <em>23/08</em> ou <em>amanhã</em>.');
      if (d.erro) return falhou(s, 'Essa data não existe no calendário. Qual é a data certa?');
      s.y = d.y; s.m = d.m; s.d = d.d; s.semAno = d.semAno; s.soDia = d.soDia; s.confirmado = false;
      var hr = acharHora(dobrar(t0)); if (hr && !s.hora) s.hora = hr.hora;
      return avancarEvento(s);
    }
    return falhou(s, 'Não entendi. Pode repetir?');
  }

  /* ---------- roteamento ---------- */
  function detectar(f, t0, soTestar) {
    // usado só para saber se a frase parece um NOVO comando (interrompe a pergunta anterior)
    if (/\b(timer|temporizador|cronometro|modo escuro|modo claro|tema escuro|tema claro)\b/.test(f)) return true;
    if (/\b(faltei|marca|marcar|agenda|agendar)\b/.test(f) && f.split(' ').length > 3) return true;
    return false;
  }
  function tentar(texto) {
    var t0 = String(texto == null ? '' : texto).trim();
    if (!t0 || t0.length > 400 || /\n/.test(t0)) { if (pend) dormir(); return null; }
    var f = dobrar(t0).replace(/\s+/g, ' ');
    try {
      if (pend) {
        var rc = continuar(t0, f);
        if (rc !== undefined) return rc;
      }
      if (/^(desfaz|desfazer|desfaca|desfeito)\b/.test(f) || /\bdesfazer (a|o|essa|esse|ultima|ultimo)\b/.test(f)) return desfazer();
      var r = tentarAbrir(f) || tentarHoje(f) || tentarTema(f) || tentarRelogio(f, t0) || tentarFalta(f, t0) || tentarEvento(f, t0) || tentarGrade(f) || tentarAgenda(f);
      return r || null;
    } catch (err) {
      if (typeof console !== 'undefined') console.warn('FarmacIA comandos:', err);
      dormir();
      return null;
    }
  }

  root.FarmaAcoes = {
    versao: '1.0.0', tentar: tentar, resolverDisciplina: resolverDisciplina, parseData: parseData, parseDuracao: parseDuracao, parseHorario: parseHorario, parseFaixa: parseFaixa,
    rotuloDuracao: rotuloDuracao, numerosPorExtenso: numerosPorExtenso, limparTitulo: limparTitulo,
    pendente: function () { return pend; }, reset: function () { dormir(); ultima = null; },
    _setAgora: function (fn) { agoraFn = fn; }, _remontar: function () { catalogo = null; }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.FarmaAcoes;
})(typeof window !== 'undefined' ? window : globalThis);
