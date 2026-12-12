/* comunicados.js — Aba Comunicados (a área da equipe é carregada só quando alguém a abre: comunicados-equipe.js).
 * Cada seção abaixo era um arquivo próprio; a ordem das seções importa (scripts clássicos compartilham globais). */

// =====================================================================
// Seção: comunicados-lista
// =====================================================================
/* Comunicados — lista pública (somente leitura) vinda do Supabase.
 * Usa apenas a chave publishable, que é pública por desenho; quem decide o que cada pessoa vê é o RLS do banco.
 * Não envia a chave no cabeçalho Authorization (chaves sb_publishable_ não são JWT).
 * A última lista carregada fica no aparelho para funcionar sem conexão.
 * Todo texto vindo do banco entra na página via textContent (nunca innerHTML). */
(function () {
  'use strict';

  const SUPABASE_URL = 'https://tbmjgnaaehyqbridlqil.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_IyDFk6pjE3jEmgc2tVBTZQ_GUD1nDmP';
  // autor_id fica de fora de propósito: o acesso anônimo a essa coluna é revogado no banco.
  const COLUMNS = ['id', 'titulo', 'mensagem', 'categoria', 'prioridade', 'status', 'fixado', 'link_url',
    'autor_nome', 'origem', 'criado_em', 'atualizado_em', 'publicar_em', 'publicado_em', 'validade', 'imagem_url'];
  const CACHE_KEY = 'planejador_comunicados_v1';
  const TIMEOUT_MS = 10000;
  const STALE_MS = 60000;
  const MAX_ITEMS = 60;
  const CATS = { disciplinas: 'Disciplinas', eventos: 'Eventos', inscricoes: 'Inscrições', oportunidades: 'Oportunidades', avisos: 'Avisos', geral: 'Geral' };
  const PRIOS = { urgente: 'Urgente', importante: 'Importante' };

  const tr = (s, p) => (typeof T === 'function' ? T(s, p) : s);
  const $ = id => document.getElementById(id);
  const state = { items: [], loadedAt: 0, loading: false, online: null, filter: 'all', q: '', dia: '', fromCache: false, savedAt: 0 };

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function str(v, max) { return typeof v === 'string' ? v.slice(0, max) : ''; }
  function iso(v) { return typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null; }

  // Aceita só o formato esperado; qualquer campo estranho é descartado.
  function clean(row) {
    if (!row || typeof row !== 'object' || typeof row.id !== 'string') return null;
    const titulo = str(row.titulo, 180), mensagem = str(row.mensagem, 20000);
    if (!titulo || !mensagem) return null;
    // Só publicado e agendado interessam ao público; qualquer outra coisa é descartada aqui também.
    if (row.status !== 'publicado' && row.status !== 'agendado') return null;
    return {
      id: row.id.slice(0, 64), titulo, mensagem,
      categoria: CATS[row.categoria] ? row.categoria : 'geral',
      prioridade: PRIOS[row.prioridade] ? row.prioridade : 'normal',
      status: row.status,
      fixado: row.fixado === true,
      link_url: safeLink(row.link_url), imagem_url: safeLink(row.imagem_url),
      autor_nome: str(row.autor_nome, 120), origem: str(row.origem, 120),
      criado_em: iso(row.criado_em), atualizado_em: iso(row.atualizado_em),
      publicar_em: iso(row.publicar_em), publicado_em: iso(row.publicado_em), validade: iso(row.validade),
      enquete: cleanPoll(row.enquete)
    };
  }

  // Enquete (opcional): 2 a 7 opções, texto curto, imagem só por https. Qualquer outra forma é descartada.
  function cleanPoll(e) {
    if (Array.isArray(e)) e = e[0];
    if (!e || typeof e !== 'object' || !Array.isArray(e.opcoes)) return null;
    const dur = Number(e.duracao_seg); if (!(dur >= 60 && dur < 691200)) return null;
    const ops = e.opcoes.filter(o => o && typeof o.id === 'string' && typeof o.texto === 'string' && o.texto)
      .sort((a, b) => (Number(a.ordem) || 0) - (Number(b.ordem) || 0)).slice(0, 7)
      .map(o => ({ id: o.id.slice(0, 64), texto: o.texto.slice(0, 80), imagem_url: safeLink(o.imagem_url) }));
    return ops.length >= 2 ? { duracao_seg: Math.floor(dur), opcoes: ops } : null;
  }

  function safeLink(u) {
    if (typeof u !== 'string' || u.length > 2000) return null;
    try { const x = new URL(u); return x.protocol === 'https:' ? x.href : null; } catch (_) { return null; }
  }

  // Mesma regra da política do banco, repetida aqui para a lista guardada no aparelho não mostrar aviso vencido.
  function isVisible(c, now) {
    const okStatus = c.status === 'publicado' || (c.status === 'agendado' && c.publicar_em && Date.parse(c.publicar_em) <= now);
    return okStatus && (!c.validade || Date.parse(c.validade) > now);
  }
  // Dia (AAAA-MM-DD) no horário de Brasília — usado no filtro por data.
  function brDay(isoStr) {
    const t = Date.parse(isoStr); if (Number.isNaN(t)) return '';
    return new Date(t - 3 * 3600000).toISOString().slice(0, 10);
  }
  function when(c) { return c.status === 'agendado' ? c.publicar_em : (c.publicado_em || c.publicar_em || c.criado_em); }
  function sorted(items) {
    return items.slice().sort((a, b) => (b.fixado - a.fixado) || ((Date.parse(when(b)) || 0) - (Date.parse(when(a)) || 0)));
  }

  function fmt(isoStr) {
    if (!isoStr) return '';
    const lang = document.documentElement.lang || 'pt-BR';
    try {
      return new Intl.DateTimeFormat(lang, { timeZone: 'America/Sao_Paulo', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(isoStr));
    } catch (_) { return ''; }
  }

  function readCache() {
    try {
      const raw = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (!raw || !Array.isArray(raw.items)) return null;
      return { savedAt: Number(raw.savedAt) || 0, items: raw.items.map(clean).filter(Boolean).slice(0, MAX_ITEMS) };
    } catch (_) { return null; }
  }
  function writeCache(items) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), items })); } catch (_) {}
  }

  async function fetchRemote() {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), TIMEOUT_MS) : null;
    try {
      const q = 'select=' + COLUMNS.join(',') + '&order=fixado.desc,criado_em.desc&limit=' + MAX_ITEMS;
      const get = sel => fetch(SUPABASE_URL + '/rest/v1/comunicados?' + sel, {
        method: 'GET', headers: { apikey: SUPABASE_KEY, Accept: 'application/json' }, signal: ctl ? ctl.signal : undefined, cache: 'no-store'
      });
      // Com enquete embutida; se o banco recusar o embed (400/404), tenta de novo só com os avisos.
      let res = await get(q.replace('select=' + COLUMNS.join(','), 'select=' + COLUMNS.join(',') + ',enquete:enquetes(duracao_seg,opcoes:enquete_opcoes(id,ordem,texto,imagem_url))'));
      if (res.status === 400 || res.status === 404) res = await get(q);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error('formato inesperado');
      return data.map(clean).filter(Boolean);
    } finally { if (timer) clearTimeout(timer); }
  }

  async function load(force) {
    if (state.loading) return;
    if (!force && state.loadedAt && Date.now() - state.loadedAt < STALE_MS) return;
    state.loading = true; render();
    try {
      state.items = await fetchRemote();
      state.online = true; state.fromCache = false; state.loadedAt = Date.now(); state.savedAt = Date.now();
      writeCache(state.items);
    } catch (_) {
      state.online = false;
      if (!state.items.length) { const c = readCache(); if (c) { state.items = c.items; state.savedAt = c.savedAt; state.fromCache = true; } }
      else state.fromCache = true;
    } finally { state.loading = false; render(); }
  }

  // Código de disciplina escrito no aviso (ex.: BQM101) vira o nome da disciplina (ex.: Bioquímica I).
  // Só troca códigos que existem no cadastro; o código original fica no title do trecho trocado.
  const CODE_RE = /\b(?=[A-Za-z0-9]*\d)[A-Za-z]{3}[A-Za-z0-9]{3}\b/g;
  function codeName(code) {
    try { const d = typeof getDisciplinaByCode === 'function' ? getDisciplinaByCode(String(code).toUpperCase()) : null; return d && d.nome ? d.nome : null; } catch (_) { return null; }
  }
  const plain = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

  // ---- Busca: mesma tolerância das demais buscas do app (acentos, erros de digitação, código, abreviações) ----
  const sTxt = v => (typeof normalizeKeepSpaces === 'function' ? normalizeKeepSpaces(v) : plain(v));
  const sScore = (q, t) => { try { return typeof scoreSearchText === 'function' ? scoreSearchText(q, t) : (sTxt(t).includes(sTxt(q)) ? 940 : 0); } catch (_) { return 0; } };
  const MONTHS = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  function searchIndex(c) {
    if (c._si) return c._si;
    const text = c.titulo + ' ' + c.mensagem, names = [], re = new RegExp(CODE_RE.source, 'g'); let m;
    while ((m = re.exec(text))) { const n = codeName(m[0]); if (n) names.push(n, m[0]); }
    const d = new Date(c.criado_em), when = isNaN(d) ? [] : [String(d.getDate()), MONTHS[d.getMonth()], MONTHS[d.getMonth()].slice(0, 3), String(d.getFullYear())];
    const body = Array.from(new Set(sTxt(c.mensagem).split(' ').filter(w => w.length > 1)));
    // _si é só um cache em memória do aviso (não vai para o armazenamento local)
    Object.defineProperty(c, '_si', { value: { title: c.titulo, others: [c.origem || '', CATS[c.categoria] || '', PRIOS[c.prioridade] || ''].concat(names, when).filter(Boolean), body }, enumerable: false });
    return c._si;
  }
  // Pontuação do aviso para a consulta; 0 = não casa. Toda palavra digitada precisa casar em algum ponto do aviso.
  function matchScore(c, query) {
    const words = sTxt(query).split(' ').filter(Boolean);
    if (!words.length) return 1;
    const si = searchIndex(c); let total = 0;
    for (const w of words) {
      const min = w.length <= 2 ? 430 : 520;
      let best = 0;
      const t = sScore(w, si.title); if (t >= min) best = t;
      for (const o of si.others) { const v = sScore(w, o) * .9; if (v >= min && v > best) best = v; }
      if (w.length >= 2) for (const b of si.body) { const v = sScore(w, b) * .75; if (v >= 560 * .75 && sScore(w, b) >= 560 && v > best) best = v; }
      if (!best) return 0;
      total += best;
    }
    // frase inteira no título pesa a mais (ex.: "prova bioquimica")
    const whole = sScore(query, si.title); if (whole >= 520) total += whole * .3;
    return total / words.length;
  }
  function appendCodes(node, text, ctr) {
    let last = 0, m;
    CODE_RE.lastIndex = 0;
    while ((m = CODE_RE.exec(text))) {
      const name = codeName(m[0]);
      if (!name) continue;
      const start = m.index, end = start + m[0].length;
      // "Nome (CÓDIGO)": já tem o nome por perto, mantém como está.
      if (text.slice(Math.max(0, start - name.length - 2), start).toLowerCase() === (name + ' (').toLowerCase() && text[end] === ')') continue;
      let skipTo = end;
      // "CÓDIGO (Nome)": evita repetir o nome.
      const par = /^\s*\(\s*([^)]{1,120})\)/.exec(text.slice(end));
      if (par && plain(par[1]) === plain(name)) skipTo = end + par[0].length;
      if (start > last) node.appendChild(document.createTextNode(text.slice(last, start)));
      const span = el('span', 'com-disc', name); span.title = m[0].toUpperCase();
      if (ctr) span.style.setProperty('--i', String(ctr.i++));
      node.appendChild(span);
      last = skipTo; CODE_RE.lastIndex = skipTo;
    }
    if (last < text.length) node.appendChild(document.createTextNode(text.slice(last)));
  }

  // URLs escritas no texto viram links, sem interpretar HTML fornecido pelo banco.
  function appendRich(node, text, ctr) {
    const re = /https?:\/\/[^\s<>"']+/gi;
    let last = 0, m;
    while ((m = re.exec(text))) {
      let urlText = m[0];
      // Pontuação final pertence à frase, não ao endereço.
      while (/[.,!?;:)}\]]$/.test(urlText)) urlText = urlText.slice(0, -1);
      const href = safeLink(urlText);
      if (!href) continue;
      const start = m.index, end = start + urlText.length;
      if (start > last) appendCodes(node, text.slice(last, start), ctr);
      const a = el('a', 'cp-inline-link', urlText);
      a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.referrerPolicy = 'no-referrer';
      node.appendChild(a);
      last = end;
      re.lastIndex = end;
    }
    if (last < text.length) appendCodes(node, text.slice(last), ctr);
  }

  // Dia, mês e hora sempre no horário de Brasília (o ano só aparece quando não é o ano atual).
  function dateParts(isoStr) {
    const d = new Date(isoStr); if (Number.isNaN(d.getTime())) return null;
    try {
      const lang = document.documentElement.lang || 'pt-BR', p = {};
      const f = (o) => new Intl.DateTimeFormat(lang, Object.assign({ timeZone: 'America/Sao_Paulo' }, o)).formatToParts(d).forEach(x => { p[x.type] = x.value; });
      f({ day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
      const nowYear = new Intl.DateTimeFormat('en', { timeZone: 'America/Sao_Paulo', year: 'numeric' }).format(new Date());
      return { day: String(parseInt(p.day, 10)), mon: String(p.month || '').replace('.', ''), year: p.year !== nowYear ? p.year : '', time: (p.hour || '') + ':' + (p.minute || '') };
    } catch (_) { return null; }
  }

  const PIN_SVG = ['M9 3.5h6l-1 5 3 3v1.5h-5v6.5l-1 1-1-1V13H5v-1.5l3-3z'];
  function pinIcon() {
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'currentColor'); svg.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(ns, 'path'); p.setAttribute('d', PIN_SVG[0]); svg.appendChild(p); return svg;
  }

  function card(c) {
    const art = el('article', 'com-card' + (c.prioridade !== 'normal' ? ' com-' + c.prioridade : '') + (c.fixado ? ' is-pinned' : ''));
    const when_ = when(c), dp = dateParts(when_);
    if (c.fixado) { const pin = el('span', 'com-pin'); pin.title = tr('Fixado'); pin.appendChild(pinIcon()); pin.appendChild(el('span', 'com-sr', tr('Fixado'))); art.appendChild(pin); }
    const date = el('time', 'com-date');
    if (dp) {
      date.setAttribute('datetime', when_); date.setAttribute('aria-label', fmt(when_));
      date.appendChild(el('span', 'com-day', dp.day)); date.appendChild(el('span', 'com-mon', dp.mon));
      if (dp.year) date.appendChild(el('span', 'com-yr', dp.year));
      if (dp.time) date.appendChild(el('span', 'com-time', dp.time));
    }
    art.appendChild(date);
    const main = el('div', 'com-main'), ctr = { i: 0 };
    const h3 = el('h3', 'com-title'); appendRich(h3, c.titulo, ctr); main.appendChild(h3);
    const body = el('div', 'com-body');
    c.mensagem.split(/\n{1,}/).forEach(line => { if (line.trim()) { const p = el('p'); appendRich(p, line, ctr); body.appendChild(p); } });
    main.appendChild(body);
    if (c.link_url) {
      const a = el('a', 'com-link', tr('Abrir link'));
      a.href = c.link_url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      main.appendChild(a);
    }
    const foot = el('p', 'com-foot');
    if (PRIOS[c.prioridade]) foot.appendChild(el('span', 'com-flag', tr(PRIOS[c.prioridade])));
    if (c.origem) foot.appendChild(el('span', '', c.origem));
    foot.appendChild(el('span', '', tr(CATS[c.categoria])));
    main.appendChild(foot);
    art.appendChild(main);
    return art;
  }


  // ---- Balão no estilo de post: avatar + nome em cima, texto embaixo; foto (se houver) em moldura; ⋮ abre o menu ----
  const AUTOR = 'Administração do Planejador';
  const IMG_RE = /^https:\/\/\S+\.(?:png|jpe?g|webp|gif|avif)(?:\?\S*)?$/i;
  function avatarSvg() {
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2'); svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round'); svg.setAttribute('aria-hidden', 'true');
    ['M5.5 3.5h13v5.2a6.5 6.5 0 0 1-13 0z', 'M12 15.2V19M8.2 20.5h7.6'].forEach(d => { const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); svg.appendChild(p); });
    return svg;
  }
  function iconSvg(paths, cls) {
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'currentColor'); svg.setAttribute('aria-hidden', 'true'); if (cls) svg.setAttribute('class', cls);
    paths.forEach(d => { const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); svg.appendChild(p); }); return svg;
  }
  // A tabela não tem coluna de imagem: a foto vem de um link de imagem (https) no campo "link" ou numa linha só com a URL da imagem.
  function imageOf(c) {
    if (c.imagem_url) return { url: c.imagem_url, lines: c.mensagem, link: c.link_url };   // coluna imagem_url do banco
    if (c.link_url && IMG_RE.test(c.link_url)) return { url: c.link_url, lines: c.mensagem, link: null };
    const lines = c.mensagem.split(/\n/); const i = lines.findIndex(l => IMG_RE.test(l.trim()));
    if (i >= 0) { const url = safeLink(lines[i].trim()); if (url) { lines.splice(i, 1); return { url, lines: lines.join('\n'), link: c.link_url }; } }
    return { url: null, lines: c.mensagem, link: c.link_url };
  }
  // Quem publicou: a coordenação aparece como "Coordenação de Farmácia"; o resto, como a administração do app.
  const AUTOR_COORD = 'Coordenação de Farmácia';
  function autorDe(c) { return /coorden/i.test(String(c.origem || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')) ? AUTOR_COORD : AUTOR; }
  function post(c, opts) {
    opts = opts || {};
    const P = window.ComunicadosPrefs;
    const art = el('article', 'cp-card' + (c.prioridade !== 'normal' ? ' cp-' + c.prioridade : ''));
    art.dataset.cid = c.id;
    const isFav = !!(P && P.isFav(c.id));
    if (c.fixado || isFav) {
      const ctx = el('p', 'cp-ctx'); ctx.appendChild(c.fixado ? pinIcon() : iconSvg(['M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z']));
      ctx.appendChild(document.createTextNode(c.fixado ? tr('Fixado') : tr('Favoritado'))); art.appendChild(ctx);
    }
    const head = el('div', 'cp-head');
    const av = el('span', 'cp-avatar'); av.appendChild(avatarSvg()); head.appendChild(av);
    const who = el('div', 'cp-who');
    const nameRow = el('p', 'cp-name'); nameRow.appendChild(el('strong', '', tr(autorDe(c))));
    who.appendChild(nameRow);
    const sub = el('p', 'cp-sub');
    sub.appendChild(el('span', 'cp-tag cp-tag-' + c.categoria, tr(CATS[c.categoria])));   // pílula de cor fixa por categoria
    if (PRIOS[c.prioridade]) sub.appendChild(el('span', 'cp-flag', tr(PRIOS[c.prioridade])));
    who.appendChild(sub); head.appendChild(who);
    const more = el('button', 'cp-more'); more.type = 'button'; more.dataset.cid = c.id; more.setAttribute('aria-label', tr('Mais opções')); more.setAttribute('aria-haspopup', 'dialog');
    more.appendChild(iconSvg(['M12 6.4a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2zm0 7.2a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2zm0 7.2a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2z']));
    head.appendChild(more); art.appendChild(head);

    const img = imageOf(c), ctr = { i: 0 };
    const bolha = el('div', 'cp-bubble');   // o retângulo arredondado cresce conforme o conteúdo (título, texto, foto, link)
    const text = el('div', 'cp-text');
    const h3 = el('h3', 'cp-title'); appendRich(h3, c.titulo, ctr); text.appendChild(h3);
    const body = el('div', 'cp-body');
    img.lines.split(/\n{1,}/).forEach(line => { if (line.trim()) { const p = el('p'); appendRich(p, line, ctr); body.appendChild(p); } });
    if (body.childNodes.length) text.appendChild(body);
    bolha.appendChild(text);
    if (img.url) {
      const fig = el('figure', 'cp-media'), im = document.createElement('img');
      im.src = img.url; im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.referrerPolicy = 'no-referrer';
      im.addEventListener('error', () => { fig.hidden = true; });
      fig.appendChild(im); bolha.appendChild(fig);
    }
    if (img.link) {
      const a = el('a', 'cp-link', tr('Abrir link')); a.href = img.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; bolha.appendChild(a);
    }
    if (c.enquete && window.ComunicadosEnquete) { const pq = window.ComunicadosEnquete.montar(c, { preview: opts.preview }); if (pq) bolha.appendChild(pq); }
    art.appendChild(bolha);
    const dp = dateParts(when(c));
    if (dp) {
      const t = el('time', 'cp-time', dp.time + ' · ' + dp.day + ' ' + dp.mon + (dp.year ? ' ' + dp.year : ''));
      t.setAttribute('datetime', when(c)); art.appendChild(t);
    }
    if (!opts.preview && c.id !== 'previa' && window.ComunicadosReacoes) art.appendChild(window.ComunicadosReacoes.montar(c.id));
    return art;
  }

  function emptyState(title, text) {
    const box = el('div', 'comunicados-empty');
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8'); svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round'); svg.setAttribute('aria-hidden', 'true');
    ['M3.5 10.2v3.6a1 1 0 0 0 1 1h2.3l5.2 3.9a.6.6 0 0 0 1-.5V5.8a.6.6 0 0 0-1-.5L6.8 9.2H4.5a1 1 0 0 0-1 1z', 'M16.6 9.2a4 4 0 0 1 0 5.6', 'M19.2 6.6a7.7 7.7 0 0 1 0 10.8'].forEach(d => {
      const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); svg.appendChild(p);
    });
    box.appendChild(svg); box.appendChild(el('strong', '', title)); box.appendChild(el('span', '', text));
    return box;
  }

  function render() {
    const list = $('comunicados-list'); if (!list) return;
    const status = $('comunicados-status'), filters = $('comunicados-filters'), btn = $('comunicados-refresh');
    const now = Date.now();
    let visible = sorted(state.items.filter(c => isVisible(c, now)));
    const PR = window.ComunicadosPrefs; if (PR) visible = PR.arrange(visible);   // some o que a pessoa ocultou; favoritos (até 3) sobem
    if (btn) { btn.disabled = state.loading; btn.setAttribute('aria-busy', state.loading ? 'true' : 'false'); }

    if (status) {
      let msg = '';
      if (state.loading) msg = tr('Atualizando…');
      else if (state.online === false) msg = state.items.length ? tr('Sem conexão. Mostrando a última lista salva.') : tr('Não foi possível carregar os comunicados agora.');
      else if (state.online) msg = tr('Atualizado às {hora}.', { hora: new Intl.DateTimeFormat(document.documentElement.lang || 'pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(new Date(state.savedAt)) });
      status.textContent = msg;
      status.classList.toggle('is-warn', state.online === false);
    }

    if (filters) {
      filters.textContent = '';
      const present = Object.keys(CATS).filter(k => visible.some(c => c.categoria === k));
      if (present.length > 1) {
        [['all', 'Todos']].concat(present.map(k => [k, CATS[k]])).forEach(([k, label]) => {
          const b = el('button', 'com-chip' + (state.filter === k ? ' is-on' : ''), tr(label));
          b.type = 'button'; b.dataset.comFilter = k; b.setAttribute('aria-pressed', state.filter === k ? 'true' : 'false');
          filters.appendChild(b);
        });
      } else state.filter = 'all';
    }

    list.textContent = '';
    if (PR && PR.afterRender) PR.afterRender();
    const sbox = $('comunicados-search'); if (sbox) sbox.hidden = !visible.length && !state.q && !state.dia;
    const dchip = $('comunicados-datechip'); if (dchip) dchip.hidden = !state.dia;
    let shown = state.filter === 'all' ? visible : visible.filter(c => c.categoria === state.filter);
    const q = (state.q || '').trim();
    if (state.dia) shown = shown.filter(c => brDay(when(c)) === state.dia);
    if (q.length >= 2) shown = shown.map((c, i) => ({ c, i, s: matchScore(c, q) })).filter(r => r.s > 0).sort((a, b) => (b.s - a.s) || (a.i - b.i)).map(r => r.c);
    if (shown.length) {
      shown.forEach(c => list.appendChild(post(c)));
      if (!state.loading && !state.drawn) { state.drawn = true; list.classList.add('draw'); setTimeout(() => list.classList.remove('draw'), 3000); }
      return;
    }
    if (state.loading) { list.appendChild(emptyState(tr('Carregando comunicados…'), tr('Só um instante.'))); return; }
    if (state.online === false && !state.items.length) list.appendChild(emptyState(tr('Sem conexão'), tr('Conecte-se à internet e toque em Atualizar para ver os comunicados.')));
    else if (state.dia && visible.length) list.appendChild(emptyState(tr('Nenhum comunicado neste dia'), tr('Toque no calendário para escolher outro dia.')));
    else if (q.length >= 2 && visible.length) list.appendChild(emptyState(tr('Nenhum comunicado encontrado'), tr('Confira a grafia ou tente outra palavra.')));
    else list.appendChild(emptyState(tr('Nenhum comunicado por aqui ainda'), tr('Quando a coordenação publicar um aviso, ele aparece nesta aba.')));
  }

  let staffLoading = null;
  function openStaff() {
    const run = () => window.ComunicadosAdmin && window.ComunicadosAdmin.open();
    if (window.ComunicadosAdmin) return run();
    if (!staffLoading) {
      staffLoading = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'comunicados-equipe.js'; s.onload = resolve; s.onerror = () => { staffLoading = null; reject(new Error('load')); };
        document.head.appendChild(s);
      });
    }
    staffLoading.then(run).catch(() => { const st = $('comunicados-status'); if (st) { st.textContent = tr('Não foi possível abrir a área da equipe agora.'); st.classList.add('is-warn'); } });
  }

  function init() {
    const c = readCache();
    if (c) { state.items = c.items; state.savedAt = c.savedAt; state.fromCache = true; }
    $('comunicados-refresh')?.addEventListener('click', () => load(true));
    $('com-staff-open')?.addEventListener('click', openStaff);
    $('comunicados-filters')?.addEventListener('click', e => {
      const b = e.target.closest('[data-com-filter]'); if (!b) return;
      state.filter = b.dataset.comFilter; render();
    });
    const sin = $('comunicados-search-input'), sclr = $('comunicados-search-clear');
    if (sin) {
      sin.addEventListener('input', () => { state.q = sin.value; if (sclr) sclr.hidden = !sin.value; render(); });
      sin.addEventListener('keydown', e => { if (e.key === 'Escape' && sin.value) { sin.value = ''; state.q = ''; if (sclr) sclr.hidden = true; render(); } });
    }
    sclr?.addEventListener('click', () => { if (sin) { sin.value = ''; sin.focus(); } state.q = ''; sclr.hidden = true; render(); });
    // Calendário: mostra só os comunicados publicados no dia escolhido (a busca por texto continua valendo junto).
    const sdate = $('comunicados-search-date'), chip = $('comunicados-datechip'), sbox = $('comunicados-search');
    const diaTxt = d => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString(document.documentElement.lang || 'pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }); };
    function drawChip() {
      if (sbox) sbox.classList.toggle('has-date', !!state.dia);
      if (!chip) return; chip.textContent = ''; chip.hidden = !state.dia; if (!state.dia) return;
      const b = el('button', 'com-datechip-btn'); b.type = 'button'; b.setAttribute('aria-label', tr('Remover filtro de data'));
      b.appendChild(el('span', '', tr('Publicados em') + ' ' + diaTxt(state.dia))); b.appendChild(el('span', 'com-datechip-x', '✕'));
      b.addEventListener('click', () => { state.dia = ''; drawChip(); render(); });
      chip.appendChild(b);
    }
    if (sdate) {
      sdate.addEventListener('pointerdown', e => e.preventDefault());   // não tira o foco da busca antes do toque valer
      sdate.addEventListener('click', () => {
        if (!window.PAFolhas) return; if (sin) sin.blur();
        const marcados = {}; state.items.forEach(c => { if (isVisible(c, Date.now())) { const k = brDay(when(c)); if (k) marcados[k] = true; } });
        const sel = state.dia ? (([y, m, d]) => new Date(y, m - 1, d))(state.dia.split('-').map(Number)) : null;
        window.PAFolhas.escolherData({ titulo: tr('Filtrar por dia'), botao: tr('Ver comunicados'), max: window.PAFolhas.agoraCampos(), selecionado: sel, marcados, limpar: state.dia ? tr('Mostrar todos os dias') : '',
          aoEscolher: d => { state.dia = window.PAFolhas.ymd(d); drawChip(); render(); },
          aoLimpar: () => { state.dia = ''; drawChip(); render(); } });
      });
    }
    window.addEventListener('online', () => { if ($('modal-comunicados')?.classList.contains('bottom-tab-current')) load(true); });
    render();
  }

  window.Comunicados = { post, find: id => state.items.find(c => c.id === id) || null, rerender: () => render(), cfg: { url: SUPABASE_URL, key: SUPABASE_KEY, columns: COLUMNS }, CATS, PRIOS, clean, card, appendRich, fmt, show() { state.drawn = false; render(); load(false); }, refresh: () => load(true), _state: state, _clean: clean, _isVisible: isVisible };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
