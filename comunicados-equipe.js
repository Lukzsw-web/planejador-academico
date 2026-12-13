/* Comunicados — área da equipe (login, escrever com foto/enquete, agendar, rascunhos, editar, arquivar, excluir).
 * Carregado só quando alguém toca em "Área da equipe".
 * Segurança de verdade está no banco (RLS + triggers): aqui o app apenas guia a pessoa.
 *  - usa a chave publishable + o token do usuário logado (nunca service_role);
 *  - a senha não é guardada: só o token de sessão e o refresh token;
 *  - quem assina o aviso (origem/autor) é definido pelo banco conforme o papel da conta, não pelo app.
 * Horário: tudo que a pessoa digita é entendido como horário de Brasília (UTC-3, sem horário de verão desde 2019). */
(function () {
  'use strict';
  const C = window.Comunicados;
  if (!C) return;
  const { url: URL_BASE, key: KEY } = C.cfg;
  const SESSION_KEY = 'planejador_staff_v1';
  const COLS = C.cfg.columns.join(',');
  const ORIGEM = { proprietario: 'Administração do planejador', coordenacao: 'Coordenação' };
  const STATUS_LABEL = { rascunho: 'Rascunho', agendado: 'Agendado', publicado: 'Publicado', arquivado: 'Arquivado' };
  const S = { session: null, perfil: null, items: [], editing: null, mode: 'now', busy: false, view: 'login', img: null, poll: null, base: '', enqueteFixa: false };

  const $ = id => document.getElementById(id);
  function h(tag, props, ...kids) {
    const n = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => {
      if (v === undefined || v === null || v === false) return;
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v);
    });
    kids.flat().forEach(k => { if (k !== null && k !== undefined && k !== false) n.appendChild(typeof k === 'string' ? document.createTextNode(k) : k); });
    return n;
  }

  // ---------- horário de Brasília ----------
  const BRT_OFFSET_MIN = -180;
  function brtToIso(local) { // 'YYYY-MM-DDTHH:mm' em Brasília -> ISO UTC
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local || '')) return null;
    const ms = Date.parse(local + ':00-03:00');
    return Number.isNaN(ms) ? null : new Date(ms).toISOString();
  }
  function isoToBrt(iso) {
    const ms = Date.parse(iso); if (Number.isNaN(ms)) return '';
    return new Date(ms + BRT_OFFSET_MIN * 60000).toISOString().slice(0, 16);
  }
  function nowBrt() { return isoToBrt(new Date().toISOString()); }

  // ---------- sessão ----------
  function loadSession() { try { const s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); return s && s.access_token && s.refresh_token && s.uid ? s : null; } catch (_) { return null; } }
  function saveSession(s) { S.session = s; try { if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s)); else localStorage.removeItem(SESSION_KEY); } catch (_) {} }
  function fromAuth(j) {
    return { access_token: j.access_token, refresh_token: j.refresh_token, uid: j.user && j.user.id, email: (j.user && j.user.email) || '', expires_at: (j.expires_at ? j.expires_at * 1000 : Date.now() + (j.expires_in || 3600) * 1000) };
  }
  async function authCall(grant, body) {
    const res = await fetch(URL_BASE + '/auth/v1/token?grant_type=' + grant, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    let j = null; try { j = await res.json(); } catch (_) {}
    if (!res.ok || !j || !j.access_token) { const e = new Error('auth'); e.status = res.status; throw e; }
    return fromAuth(j);
  }
  async function refresh() {
    if (!S.session) throw new Error('sem sessão');
    saveSession(await authCall('refresh_token', { refresh_token: S.session.refresh_token }));
  }
  async function api(path, opt) {
    opt = opt || {};
    if (!S.session) throw Object.assign(new Error('sem sessão'), { status: 401 });
    if (S.session.expires_at - Date.now() < 60000) { try { await refresh(); } catch (_) { saveSession(null); throw Object.assign(new Error('sessão expirada'), { status: 401 }); } }
    const go = () => fetch(URL_BASE + '/rest/v1/' + path, {
      method: opt.method || 'GET',
      headers: Object.assign({ apikey: KEY, Authorization: 'Bearer ' + S.session.access_token, Accept: 'application/json' }, opt.body ? { 'Content-Type': 'application/json' } : {}, opt.prefer ? { Prefer: opt.prefer } : {}),
      body: opt.body ? JSON.stringify(opt.body) : undefined, cache: 'no-store'
    });
    let res = await go();
    if (res.status === 401) { try { await refresh(); res = await go(); } catch (_) { saveSession(null); throw Object.assign(new Error('sessão expirada'), { status: 401 }); } }
    let data = null; try { data = await res.json(); } catch (_) {}
    if (!res.ok) throw Object.assign(new Error((data && data.message) || 'erro'), { status: res.status, code: data && data.code });
    return data;
  }
  function friendly(e) {
    if (!e) return 'Algo deu errado.';
    if (e.status === 401) return 'Sua sessão expirou. Entre de novo.';
    if (e.code === '42501' || e.status === 403) return 'Esta conta não tem permissão para essa ação.';
    if (e.code === '23514') return 'Algum campo não passou na validação do banco: título de 3 a 180 caracteres, mensagem de até 20 mil, link começando com https:// e, se agendado, uma data de publicação.';
    if (e instanceof TypeError || e.name === 'AbortError') return 'Sem conexão com o servidor. Tente de novo.';
    return 'Não foi possível concluir (' + (e.status || 'erro') + ').';
  }

  // ---------- tela ----------
  function root() { return $('com-staff'); }
  function setStatus(msg, kind) { const s = $('staff-msg'); if (!s) return; s.textContent = msg || ''; s.className = 'staff-msg' + (kind ? ' is-' + kind : ''); }
  function toggleBase(hide) {
    document.querySelectorAll('#modal-comunicados .comunicados-bar, #modal-comunicados .comunicados-sub, #comunicados-list, #comunicados-search, #comunicados-active, #com-staff-entry').forEach(n => { n.hidden = hide; });
    root().hidden = !hide;
  }
  function close() { fecharTela(); toggleBase(false); root().textContent = ''; C.show(); }

  async function open() {
    toggleBase(true);
    S.session = loadSession();
    if (S.session) { draw(h('p', { class: 'staff-loading', text: 'Verificando sua conta…' })); try { await ensureProfile(); return showComposer(); } catch (e) { if (e.status === 401 || e.noRole) { saveSession(null); } else { draw(errorBox(e)); return; } } }
    showLogin();
  }
  function draw(...nodes) {
    const r = root(); r.textContent = '';
    r.appendChild(h('button', { type: 'button', class: 'staff-back', onclick: close }, '‹ Voltar aos comunicados'));
    nodes.forEach(n => r.appendChild(n));
  }
  function errorBox(e) { return h('div', { class: 'staff-card' }, h('p', { class: 'staff-msg is-err', text: friendly(e) }), h('button', { type: 'button', class: 'staff-btn', onclick: open }, 'Tentar de novo')); }

  async function ensureProfile() {
    const rows = await api('perfis?select=nome,papel&id=eq.' + encodeURIComponent(S.session.uid));
    const p = rows && rows[0];
    if (!p || !ORIGEM[p.papel]) { const e = new Error('sem papel'); e.noRole = true; throw e; }
    S.perfil = p;
  }

  function showLogin(msg) {
    S.view = 'login';
    const email = h('input', { id: 'staff-email', type: 'email', autocomplete: 'username', required: true, placeholder: 'seu e-mail', 'aria-label': 'E-mail' });
    const pass = h('input', { id: 'staff-pass', type: 'password', autocomplete: 'current-password', required: true, placeholder: 'senha', 'aria-label': 'Senha' });
    const btn = h('button', { type: 'submit', class: 'staff-send', 'aria-label': 'Entrar' }, 'Entrar');
    const form = h('form', { class: 'staff-card staff-login', novalidate: true, onsubmit: async ev => {
      ev.preventDefault();
      if (!email.value.trim() || !pass.value) { setStatus('Preencha e-mail e senha.', 'err'); return; }
      btn.disabled = true; setStatus('Entrando…');
      try {
        saveSession(await authCall('password', { email: email.value.trim(), password: pass.value }));
        pass.value = '';
        await ensureProfile();
        showComposer();
      } catch (e) {
        pass.value = '';
        if (e.noRole) { saveSession(null); setStatus('Esta conta não tem permissão para publicar comunicados.', 'err'); }
        else if (e.message === 'auth') setStatus(e.status === 400 || e.status === 401 ? 'E-mail ou senha incorretos.' : 'Não foi possível entrar agora. Tente de novo.', 'err');
        else setStatus('Sem conexão com o servidor. Tente de novo.', 'err');
        btn.disabled = false;
      }
    } },
      h('h3', { class: 'staff-h', text: 'Área da equipe' }),
      h('p', { class: 'staff-sub', text: 'Entre com a conta da coordenação ou da equipe do Planejador para publicar avisos.' }),
      email, pass, h('div', { class: 'staff-row' }, h('span', { id: 'staff-msg', class: 'staff-msg', role: 'status' }, msg || ''), btn));
    draw(form);
  }

  // ---------- ícones (traço 1.9, pontas redondas: mesma família dos ícones do app) ----------
  const NS = 'http://www.w3.org/2000/svg';
  const circ = (cx, cy, r) => 'M' + (cx - r) + ' ' + cy + 'a' + r + ' ' + r + ' 0 1 0 ' + (2 * r) + ' 0a' + r + ' ' + r + ' 0 1 0 ' + (-2 * r) + ' 0';
  const ICON = {
    x: ['M6 6l12 12M18 6 6 18'], back: ['M15 5l-7 7 7 7'], plus: ['M12 5v14M5 12h14'],
    img: ['M5.5 4h13A2.5 2.5 0 0 1 21 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-11A2.5 2.5 0 0 1 5.5 4z', circ(9, 9.5, 1.5), 'M3.5 17l5-4.5 3.5 3 3-2.5 5.5 4.5'],
    cam: ['M4 9a2.5 2.5 0 0 1 2.5-2.5H8L9.2 4.5h5.6L16 6.5h1.5A2.5 2.5 0 0 1 20 9v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17z', circ(12, 12.8, 3.3)],
    cal: ['M5.5 5h13A2.5 2.5 0 0 1 21 7.5v11a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18.5v-11A2.5 2.5 0 0 1 5.5 5z', 'M3 10h18M8 3v4M16 3v4', 'M12 13.2v2.6l1.8 1'],
    poll: ['M6 19.5v-7M12 19.5V5M18 19.5V10'], link: ['M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1', 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'],
    pin: ['M9 3.5h6l-1 5 3 3v1.5h-5v6.5l-1 1-1-1V13H5v-1.5l3-3z'], hourglass: ['M7 3.5h10M7 20.5h10M8 3.5c0 4 4 5 4 8.5s-4 4.5-4 8.5M16 3.5c0 4-4 5-4 8.5s4 4.5 4 8.5'],
    chal: ['M5.5 3.5h13v5.2a6.5 6.5 0 0 1-13 0z', 'M12 15.2V19M8.2 20.5h7.6'], chev: ['m6 9 6 6 6-6']
  };
  function ico(nome, cls) {
    const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', nome === 'poll' ? '2.4' : '1.9'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true'); if (cls) s.setAttribute('class', cls);
    ICON[nome].forEach(d => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.appendChild(p); }); return s;
  }
  function aviso(t, erro) { try { if (typeof showToast === 'function') showToast(erro ? { text: t, mode: 'error' } : { text: t }); } catch (_) {} }
  const MES = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
  function quando(local) { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local || ''); return m ? (+m[3]) + ' de ' + MES[+m[2] - 1] + ' de ' + m[1] + ' às ' + m[4] + ':' + m[5] : ''; }
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const reduzido = () => document.documentElement.classList.contains('no-anim') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  // ---------- fotos: reduz no aparelho e envia para o armazenamento do Supabase ----------
  async function authedRaw(url, init) {
    if (!S.session) throw Object.assign(new Error('sem sessão'), { status: 401 });
    if (S.session.expires_at - Date.now() < 60000) { try { await refresh(); } catch (_) { saveSession(null); throw Object.assign(new Error('sessão expirada'), { status: 401 }); } }
    const go = () => fetch(url, Object.assign({}, init, { headers: Object.assign({ apikey: KEY, Authorization: 'Bearer ' + S.session.access_token }, init.headers || {}) }));
    let res = await go();
    if (res.status === 401) { try { await refresh(); res = await go(); } catch (_) { saveSession(null); throw Object.assign(new Error('sessão expirada'), { status: 401 }); } }
    return res;
  }
  async function comprimir(file, max, q0) {
    if (!file || !/^image\//.test(file.type || '')) throw Object.assign(new Error('tipo'), { foto: true });
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (_) { bmp = await new Promise((ok, no) => { const i = new Image(), u = URL.createObjectURL(file); i.onload = () => { URL.revokeObjectURL(u); ok(i); }; i.onerror = () => no(Object.assign(new Error('img'), { foto: true })); i.src = u; }); }
    const w0 = bmp.width || bmp.naturalWidth, h0 = bmp.height || bmp.naturalHeight, k = Math.min(1, max / Math.max(w0, h0));
    const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w0 * k)); cv.height = Math.max(1, Math.round(h0 * k));
    const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(bmp, 0, 0, cv.width, cv.height);
    if (bmp.close) bmp.close();
    let q = q0 || .86, blob = null;
    for (let i = 0; i < 6; i++) { blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', q)); if (blob && blob.size <= 2.8 * 1048576) break; q -= .12; }
    if (!blob || blob.size > 2.9 * 1048576) throw Object.assign(new Error('grande'), { foto: true });
    return blob;
  }
  async function upload(blob) {
    const nome = (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(16).slice(2)) + '.jpg';
    const res = await authedRaw(URL_BASE + '/storage/v1/object/comunicados/' + nome, { method: 'POST', headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'false' }, body: blob });
    if (!res.ok) throw Object.assign(new Error('upload'), { status: res.status, storage: true });
    return URL_BASE + '/storage/v1/object/public/comunicados/' + nome;
  }

  // ---------- compositor (tela cheia) ----------
  const MAX_OPC = 7, DUR_PADRAO = 86400;
  let ov = null, vvFn = null;
  const el = id => $(id);
  function fecharTela() {
    const r = el('com-rascunhos'); if (r) r.remove();
    if (ov) { ov.remove(); ov = null; }
    if (vvFn && window.visualViewport) { visualViewport.removeEventListener('resize', vvFn); visualViewport.removeEventListener('scroll', vvFn); vvFn = null; }
    document.removeEventListener('keydown', onEsc, true);
    S.editing = null; S.img = null; S.poll = null; S.base = '';
  }
  function onEsc(e) { if (e.key === 'Escape' && ov && !(window.EditorImagem && window.EditorImagem.aberto()) && !document.querySelector('.pf-layer') && !el('com-rascunhos')) { e.stopPropagation(); tentarFechar(); } }

  function modoAtual() {
    if (S.editing && (S.editing.status === 'publicado' || S.editing.status === 'arquivado') && !el('staff-when').value) return 'now';
    return el('staff-when').value ? 'schedule' : 'now';
  }
  function snapshot() {
    const f = readForm();
    return JSON.stringify([f, S.img ? (S.img.blob ? 'b' + S.img.blob.size : S.img.url) : null, S.poll ? [S.poll.dur, S.poll.ops.map(o => [o.texto, o.blob ? 'b' + o.blob.size : o.url || ''])] : null]);
  }
  const sujo = () => snapshot() !== S.base;
  function vazio() { const f = readForm(); return !f.titulo && !f.mensagem && !S.img && !(S.poll && S.poll.ops.some(o => o.texto.trim())); }

  function atualizar() {
    if (!ov) return;
    const m = modoAtual(), f = readForm();
    const salvar = S.editing && (S.editing.status === 'publicado' || S.editing.status === 'arquivado') && m === 'now' && S.editing.status === 'publicado';
    const label = m === 'schedule' ? 'Agendar' : salvar ? 'Salvar' : 'Publicar';
    el('staff-send-label').textContent = label; el('staff-send').setAttribute('aria-label', label);
    el('staff-send').disabled = S.busy || f.titulo.length < 3 || !f.mensagem;
    const tag = el('cx-cat-tag'); tag.className = 'cp-tag cp-tag-' + f.categoria; tag.firstChild.textContent = C.CATS[f.categoria] || '';
    const when = el('staff-when').value, chip = el('cx-when');
    chip.hidden = !when; if (when) el('cx-when-txt').textContent = 'Será publicado em ' + quando(when);
    const temFoto = !!S.img, temEnq = !!S.poll;
    const bloqPub = !!(S.editing && (S.editing.status === 'publicado' || S.editing.status === 'arquivado'));
    [['cx-t-gal', temEnq], ['cx-t-cam', temEnq], ['cx-t-poll', temFoto || (bloqPub && !temEnq)], ['cx-t-cal', bloqPub]].forEach(([id, off]) => { const b = el(id); if (b) { b.classList.toggle('is-off', !!off); b.setAttribute('aria-disabled', off ? 'true' : 'false'); } });
    el('cx-t-poll').classList.toggle('is-on', temEnq); el('cx-t-cal').classList.toggle('is-on', !!when);
    el('cx-fix').classList.toggle('is-on', el('staff-fixado').checked);
    const pr = el('staff-prio'); pr.parentNode.classList.toggle('is-on', pr.value !== 'normal');
  }

  function desenharFoto() {
    const fig = el('cx-img'); fig.hidden = !S.img; fig.textContent = ''; if (!S.img) return;
    const im = h('img', { alt: 'Foto do comunicado', src: S.img.blob ? (S.img.prev || (S.img.prev = URL.createObjectURL(S.img.blob))) : S.img.url });
    fig.appendChild(im); fig.appendChild(h('button', { type: 'button', class: 'cx-img-x', 'aria-label': 'Remover foto', onclick: () => { S.img = null; desenharFoto(); atualizar(); } }, ico('x')));
  }

  function desenharEnquete() {
    const box = el('cx-poll'); box.hidden = !S.poll; box.textContent = ''; if (!S.poll) return;
    const P = S.poll, fixa = S.enqueteFixa;
    P.ops.forEach((o, i) => {
      const inp = h('input', { class: 'cx-op-in', type: 'text', maxlength: '80', placeholder: 'Opção ' + (i + 1), 'aria-label': 'Opção ' + (i + 1), disabled: fixa });
      inp.value = o.texto; inp.addEventListener('input', () => { o.texto = inp.value; atualizar(); });
      const foto = h('button', { type: 'button', class: 'cx-op-img' + (o.blob || o.url ? ' has-img' : ''), 'aria-label': 'Foto da opção ' + (i + 1), disabled: fixa, onclick: () => escolherFotoOpcao(i) });
      if (o.blob || o.url) foto.appendChild(h('img', { alt: '', src: o.blob ? (o.prev || (o.prev = URL.createObjectURL(o.blob))) : o.url })); else foto.appendChild(ico('img'));
      const linha = h('div', { class: 'cx-op' }, inp, foto);
      if (!fixa && P.ops.length > 2) linha.appendChild(h('button', { type: 'button', class: 'cx-op-rm', 'aria-label': 'Remover opção ' + (i + 1), onclick: () => { P.ops.splice(i, 1); desenharEnquete(); atualizar(); } }, ico('x')));
      box.appendChild(linha);
    });
    if (!fixa && P.ops.length < MAX_OPC) box.appendChild(h('button', { type: 'button', class: 'cx-op-add', onclick: () => { P.ops.push({ texto: '' }); desenharEnquete(); atualizar(); const ins = box.querySelectorAll('.cx-op-in'); ins[ins.length - 1].focus(); } }, ico('plus'), h('span', { text: 'Adicionar opção' })));
    const dur = h('button', { type: 'button', class: 'cx-poll-dur', disabled: fixa, onclick: () => PAFolhas.escolherDuracao({ segundos: P.dur, aoDefinir: s => { P.dur = s; desenharEnquete(); atualizar(); } }) },
      h('span', { class: 'cx-poll-dur-k', text: 'Duração da enquete' }), h('span', { class: 'cx-poll-dur-v', text: PAFolhas.textoDuracao(P.dur) }));
    box.appendChild(dur);
    if (fixa) box.appendChild(h('p', { class: 'cx-poll-note', text: 'Esta enquete já está no ar: as opções e a duração não podem mais mudar.' }));
    else box.appendChild(h('button', { type: 'button', class: 'cx-poll-rm', onclick: () => { S.poll = null; desenharEnquete(); atualizar(); } }, 'Remover enquete'));
  }

  function escolherFotoOpcao(i) {
    S._op = i;
    const o = S.poll.ops[i], itens = [{ texto: 'Galeria', icone: ico('img'), fazer: () => el('cx-f-opg').click() }, { texto: 'Câmera', icone: ico('cam'), fazer: () => el('cx-f-opc').click() }];
    if (o.blob || o.url) itens.push({ texto: 'Remover foto', icone: ico('x'), fazer: () => { delete o.blob; delete o.url; delete o.prev; desenharEnquete(); atualizar(); } });
    PAFolhas.menu({ titulo: 'Foto da opção ' + (i + 1), itens });
  }

  // Toda foto escolhida aqui passa primeiro pelo editor de imagem do site (cortar, girar, desenhar). Sem o editor, segue direto.
  function editarFoto(file, proporcao) {
    return new Promise(ok => {
      const Ed = window.EditorImagem;
      if (Ed && typeof Ed.abrir === 'function' && !Ed.aberto()) {
        try { Ed.abrir(file, Object.assign({ aoConfirmar: blob => ok(blob || file), aoCancelar: () => ok(null) }, proporcao ? { proporcao } : {})); return; } catch (_) { /* segue direto */ }
      }
      ok(file);
    });
  }
  async function aoFoto(file, alvo) {
    if (!file) return;
    if (!/^image\//.test(file.type || '')) { setStatus('Não foi possível usar essa imagem. Escolha uma foto JPG, PNG ou WebP.', 'err'); return; }
    setStatus('');
    const editada = await editarFoto(file, alvo === 'post' ? 0 : 1);   // opção de enquete: moldura quadrada (é assim que aparece)
    if (!editada) return;   // cancelou no editor
    setStatus('Preparando a foto…');
    try {
      if (alvo === 'post') { const blob = await comprimir(editada, 1600, .86); S.img = { blob }; desenharFoto(); }
      else { const blob = await comprimir(editada, 960, .84), o = S.poll && S.poll.ops[alvo]; if (o) { o.blob = blob; delete o.url; delete o.prev; desenharEnquete(); } }
      setStatus(''); atualizar();
    } catch (e) { setStatus('Não foi possível usar essa imagem. Escolha uma foto JPG, PNG ou WebP.', 'err'); }
  }

  function preencherInicio() {
    S.editing = null; S.img = null; S.poll = null; S.enqueteFixa = false;
    el('staff-titulo').value = ''; el('staff-mensagem').value = ''; el('staff-cat').value = 'avisos'; el('staff-prio').value = 'normal'; el('staff-fixado').checked = false;
    el('staff-link').value = ''; el('staff-validade').value = ''; el('staff-when').value = '';
    el('cx-link-row').hidden = true; el('cx-val-row').hidden = true;
    desenharFoto(); desenharEnquete(); crescer(); atualizar(); S.base = snapshot();
  }
  function crescer() { const m = el('staff-mensagem'); m.style.height = 'auto'; m.style.height = Math.max(96, Math.min(m.scrollHeight, 420)) + 'px'; }

  function showComposer() {
    S.view = 'composer'; S.mode = 'now';
    fecharTela();
    const quem = ORIGEM[S.perfil.papel];
    const titulo = h('input', { id: 'staff-titulo', class: 'cx-title', type: 'text', maxlength: '180', placeholder: 'Título do comunicado', autocomplete: 'off', 'aria-label': 'Título' });
    const msg = h('textarea', { id: 'staff-mensagem', class: 'cx-text', rows: '3', maxlength: '20000', placeholder: 'Escreva o comunicado. Pode digitar o código de uma disciplina (BQM101): o site troca pelo nome.', 'aria-label': 'Mensagem' });
    const cat = h('select', { id: 'staff-cat', 'aria-label': 'Categoria' }, Object.keys(C.CATS).map(k => h('option', { value: k, selected: k === 'avisos' }, C.CATS[k])));
    const tag = h('span', { id: 'cx-cat-tag', class: 'cp-tag cp-tag-avisos' }, h('span', { text: 'Avisos' }), ico('chev', 'cx-chev'));
    const prio = h('select', { id: 'staff-prio', 'aria-label': 'Prioridade' }, [['normal', 'Prioridade normal'], ['importante', 'Importante'], ['urgente', 'Urgente']].map(([v, t]) => h('option', { value: v }, t)));
    const fix = h('label', { id: 'cx-fix', class: 'cx-chip' }, h('input', { id: 'staff-fixado', type: 'checkbox' }), ico('pin'), h('span', { text: 'Fixar no topo' }));
    const linkIn = h('input', { id: 'staff-link', class: 'cx-field', type: 'url', inputmode: 'url', placeholder: 'https://…', 'aria-label': 'Link (opcional)', maxlength: '2000', autocomplete: 'off' });
    const valIn = h('input', { id: 'staff-validade', class: 'cx-field', type: 'datetime-local', 'aria-label': 'Some do site em (Brasília)' });
    const whenIn = h('input', { id: 'staff-when', type: 'hidden' });
    const linkRow = h('label', { id: 'cx-link-row', class: 'cx-extra', hidden: true }, h('span', { text: 'Link do comunicado' }), linkIn);
    const valRow = h('label', { id: 'cx-val-row', class: 'cx-extra', hidden: true }, h('span', { text: 'Some do site em (horário de Brasília)' }), valIn);
    const chipLink = h('button', { type: 'button', class: 'cx-chip', 'aria-label': 'Adicionar link', onclick: () => { linkRow.hidden = !linkRow.hidden; if (!linkRow.hidden) linkIn.focus(); } }, ico('link'), h('span', { text: 'Link' }));
    const chipVal = h('button', { type: 'button', class: 'cx-chip', 'aria-label': 'Definir validade', onclick: () => { valRow.hidden = !valRow.hidden; } }, ico('hourglass'), h('span', { text: 'Validade' }));
    const fGal = h('input', { id: 'cx-f-gal', type: 'file', accept: 'image/*', class: 'cx-file', tabindex: '-1' });
    const fCam = h('input', { id: 'cx-f-cam', type: 'file', accept: 'image/*', capture: 'environment', class: 'cx-file', tabindex: '-1' });
    const fOpg = h('input', { id: 'cx-f-opg', type: 'file', accept: 'image/*', class: 'cx-file', tabindex: '-1' });
    const fOpc = h('input', { id: 'cx-f-opc', type: 'file', accept: 'image/*', capture: 'environment', class: 'cx-file', tabindex: '-1' });
    fGal.addEventListener('change', () => { aoFoto(fGal.files[0], 'post'); fGal.value = ''; }); fCam.addEventListener('change', () => { aoFoto(fCam.files[0], 'post'); fCam.value = ''; });
    fOpg.addEventListener('change', () => { aoFoto(fOpg.files[0], S._op); fOpg.value = ''; }); fOpc.addEventListener('change', () => { aoFoto(fOpc.files[0], S._op); fOpc.value = ''; });
    const bloqueada = (txt) => setStatus(txt, 'err');
    const tool = (id, nome, rotulo, fn) => h('button', { id, type: 'button', class: 'cx-tool', 'aria-label': rotulo, title: rotulo, onclick: fn }, ico(nome));
    const tGal = tool('cx-t-gal', 'img', 'Foto da galeria', () => { if (S.poll) return bloqueada('Uma enquete não leva foto no post. Remova a enquete para anexar uma foto.'); fGal.click(); });
    const tCam = tool('cx-t-cam', 'cam', 'Tirar foto', () => { if (S.poll) return bloqueada('Uma enquete não leva foto no post. Remova a enquete para anexar uma foto.'); fCam.click(); });
    const tCal = tool('cx-t-cal', 'cal', 'Agendar publicação', () => {
      if (S.editing && (S.editing.status === 'publicado' || S.editing.status === 'arquivado')) return bloqueada('Um comunicado que já foi publicado não pode ser agendado.');
      const w = whenIn.value, m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(w);
      PAFolhas.agendar({ inicial: m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null, aoEscolher: d => { const p = n => String(n).padStart(2, '0'); whenIn.value = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes()); setStatus(''); atualizar(); } });
    });
    const tPoll = tool('cx-t-poll', 'poll', 'Criar enquete', () => {
      if (S.img) return bloqueada('Um post com foto não leva enquete. Remova a foto para criar uma enquete.');
      if (!S.poll && S.editing && (S.editing.status === 'publicado' || S.editing.status === 'arquivado')) return bloqueada('A enquete precisa ser criada antes de publicar o comunicado.');
      if (S.poll) { const i = S.poll.ops.findIndex(o => !o.texto.trim()); const ins = el('cx-poll').querySelectorAll('.cx-op-in'); (ins[i >= 0 ? i : 0] || msg).focus(); return; }
      S.poll = { ops: [{ texto: '' }, { texto: '' }], dur: DUR_PADRAO }; S.enqueteFixa = false; desenharEnquete(); atualizar(); const f = el('cx-poll').querySelector('.cx-op-in'); if (f) f.focus();
    });
    const send = h('button', { id: 'staff-send', type: 'submit', form: 'staff-form', class: 'cx-pub', 'aria-label': 'Publicar' }, h('span', { id: 'staff-send-label', text: 'Publicar' }));
    const form = h('form', { id: 'staff-form', class: 'cx-body', novalidate: true, onsubmit: ev => { ev.preventDefault(); enviar(modoAtual()); } },
      h('div', { class: 'cx-row' },
        h('span', { class: 'cx-avatar', 'aria-hidden': 'true' }, ico('chal')),
        h('div', { class: 'cx-col' },
          h('label', { class: 'cx-cat' }, tag, cat),
          titulo, msg,
          h('figure', { id: 'cx-img', class: 'cx-img', hidden: true }),
          h('div', { id: 'cx-poll', class: 'cx-poll', hidden: true }),
          h('div', { id: 'cx-when', class: 'cx-when', hidden: true }, ico('cal'), h('span', { id: 'cx-when-txt' }), h('button', { type: 'button', class: 'cx-when-x', 'aria-label': 'Publicar agora em vez de agendar', onclick: () => { whenIn.value = ''; atualizar(); } }, ico('x'))),
          h('div', { class: 'cx-chips' }, h('label', { class: 'cx-chip cx-chip-sel' }, h('span', { id: 'cx-prio-txt' }, ''), prio, ico('chev', 'cx-chev')), fix, chipLink, chipVal),
          linkRow, valRow, whenIn,
          h('p', { class: 'cx-who' }, 'Publicando como ', h('strong', { text: quem }), ' · ', h('button', { type: 'button', class: 'cx-out', onclick: logout }, 'Sair')))));
    ov = h('div', { id: 'com-compose', class: 'cx', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Novo comunicado' },
      h('header', { class: 'cx-top' },
        h('button', { type: 'button', class: 'cx-x', 'aria-label': 'Fechar', onclick: tentarFechar }, ico('x')),
        h('span', { class: 'cx-sp' }),
        h('button', { id: 'staff-drafts', type: 'button', class: 'cx-draft', onclick: abrirRascunhos }, 'Rascunho'),
        send),
      form,
      h('div', { class: 'cx-foot' },
        h('p', { id: 'staff-msg', class: 'staff-msg cx-status', role: 'status' }),
        h('div', { class: 'cx-bar' }, tGal, tCam, tCal, tPoll)),
      fGal, fCam, fOpg, fOpc);
    document.body.appendChild(ov);
    const grow = () => { crescer(); };
    msg.addEventListener('input', grow);
    [titulo, msg, cat, prio, fix.firstChild, linkIn, valIn].forEach(n => { n.addEventListener('input', atualizar); n.addEventListener('change', atualizar); });
    const prioTxt = () => { el('cx-prio-txt').textContent = { normal: 'Prioridade normal', importante: 'Importante', urgente: 'Urgente' }[prio.value]; };
    prio.addEventListener('change', prioTxt); prioTxt();
    // teclado virtual: a tela acompanha a área realmente visível
    vvFn = () => { const vv = window.visualViewport; if (!vv || !ov) return; ov.style.height = vv.height + 'px'; ov.style.top = vv.offsetTop + 'px'; };
    if (window.visualViewport) { visualViewport.addEventListener('resize', vvFn); visualViewport.addEventListener('scroll', vvFn); vvFn(); }
    document.addEventListener('keydown', onEsc, true);
    preencherInicio();
    if (!reduzido()) { ov.classList.add('is-pre'); void ov.offsetWidth; requestAnimationFrame(() => ov && ov.classList.remove('is-pre')); }
    setTimeout(() => { if (ov && !S.editing) titulo.focus({ preventScroll: true }); }, reduzido() ? 0 : 280);
  }

  function fecharTudo() { const o = ov; if (o && !reduzido()) { o.classList.add('is-pre'); const r = el('com-rascunhos'); if (r) r.remove(); setTimeout(close, 200); } else close(); }
  function tentarFechar() {
    if (!ov) return;
    if (vazio() || !sujo()) return fecharTudo();
    const st = S.editing && S.editing.status, itens = [];
    if (!S.editing || st === 'rascunho') itens.push({ texto: S.editing ? 'Salvar alterações no rascunho' : 'Salvar rascunho', icone: ico('plus'), fazer: () => enviar('draft') });
    itens.push({ texto: S.editing ? 'Descartar alterações' : 'Descartar', icone: ico('x'), fazer: fecharTudo });
    PAFolhas.menu({ titulo: S.editing ? 'Sair sem salvar?' : 'Salvar este comunicado?', itens });
  }

  // ---------- validar, montar e enviar ----------
  function readForm() {
    const v = id => { const n = el(id); return n ? n.value : ''; };
    return { titulo: v('staff-titulo').trim(), mensagem: v('staff-mensagem').trim(), categoria: v('staff-cat') || 'avisos', prioridade: v('staff-prio') || 'normal', fixado: !!(el('staff-fixado') && el('staff-fixado').checked), link_url: v('staff-link').trim(), when: v('staff-when'), validade: v('staff-validade') };
  }
  function validate(f) {
    if (f.titulo.length < 3) return 'O título precisa ter pelo menos 3 caracteres.';
    if (f.titulo.length > 180) return 'O título pode ter no máximo 180 caracteres.';
    if (!f.mensagem) return 'Escreva a mensagem do aviso.';
    if (f.link_url && !/^https:\/\/[^\s]+$/.test(f.link_url)) return 'O link precisa começar com https:// e não ter espaços.';
    let pub = Date.now();
    if (S.mode === 'schedule') {
      const iso = brtToIso(f.when);
      if (!iso) return 'Escolha o dia e a hora da publicação.';
      if (Date.parse(iso) < Date.now() + 60000) return 'A data agendada precisa estar no futuro (horário de Brasília).';
      pub = Date.parse(iso);
    }
    if (f.validade) { const vi = brtToIso(f.validade); if (!vi) return 'Data de validade inválida.'; if (Date.parse(vi) <= pub) return 'A validade precisa ser depois da publicação.'; }
    if (S.poll && !S.enqueteFixa) {
      const ops = S.poll.ops.map(o => o.texto.trim());
      if (ops.filter(Boolean).length < 2) return 'A enquete precisa de pelo menos 2 opções preenchidas.';
      if (ops.some(t => t.length > 80)) return 'Cada opção da enquete pode ter no máximo 80 caracteres.';
      if (!(S.poll.dur >= 60 && S.poll.dur <= 7 * 86400 + 23 * 3600 + 59 * 60)) return 'A duração da enquete vai de 1 minuto a 7 dias, 23 horas e 59 minutos.';
    }
    return null;
  }
  function payload(f) {
    const body = { titulo: f.titulo, mensagem: f.mensagem, categoria: f.categoria, prioridade: f.prioridade, fixado: f.fixado, link_url: f.link_url || null, validade: f.validade ? brtToIso(f.validade) : null };
    if (S.mode === 'schedule') { body.status = 'agendado'; body.publicar_em = brtToIso(f.when); }
    else { body.status = S.mode === 'draft' ? 'rascunho' : 'publicado'; body.publicar_em = null; }
    return body;
  }
  async function enviar(modo) {
    if (S.busy || !ov) return;
    S.mode = modo; const f = readForm(), err = validate(f);
    if (err) { setStatus(err, 'err'); return; }
    const editando = S.editing, rotulo = { now: 'Aviso publicado.', schedule: 'Aviso agendado.', draft: 'Rascunho salvo.' }[modo];
    S.busy = true; atualizar(); setStatus(modo === 'draft' ? 'Salvando…' : 'Enviando…');
    let criado = null;
    try {
      const body = payload(f), P = S.poll && !S.enqueteFixa ? S.poll : null;
      if (S.img && S.img.blob) { setStatus('Enviando a foto…'); S.img = { url: await upload(S.img.blob) }; }
      body.imagem_url = S.img ? S.img.url : null;
      if (P) for (const o of P.ops) if (o.blob && o.texto.trim()) { setStatus('Enviando as fotos da enquete…'); o.url = await upload(o.blob); delete o.blob; }
      let id;
      if (editando) { id = editando.id; await api('comunicados?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body, prefer: 'return=representation' }); }
      else { const r = await api('comunicados', { method: 'POST', body, prefer: 'return=representation' }); id = r && r[0] && r[0].id; if (!id) throw new Error('sem id'); criado = id; }
      if (!S.enqueteFixa) {
        if (editando && S.pollExistia) await api('enquetes?comunicado_id=eq.' + encodeURIComponent(id), { method: 'DELETE', prefer: 'return=minimal' });
        if (P) {
          await api('enquetes', { method: 'POST', body: { comunicado_id: id, duracao_seg: P.dur }, prefer: 'return=minimal' });
          const ops = P.ops.filter(o => o.texto.trim()).map((o, i) => ({ comunicado_id: id, ordem: i, texto: o.texto.trim().slice(0, 80), imagem_url: o.url || null }));
          await api('enquete_opcoes', { method: 'POST', body: ops, prefer: 'return=minimal' });
        }
      }
      S.base = snapshot(); aviso(editando ? (modo === 'draft' ? 'Rascunho salvo.' : 'Alterações salvas.') : rotulo);
      C.refresh(); S.busy = false; fecharTudo();
    } catch (e) {
      if (criado) { try { await api('comunicados?id=eq.' + encodeURIComponent(criado), { method: 'DELETE', prefer: 'return=minimal' }); } catch (_) {} }
      S.busy = false;
      if (e.status === 401 && !e.storage) { saveSession(null); fecharTela(); showLogin('Sua sessão expirou. Entre de novo.'); return; }
      setStatus(e.storage ? 'Não foi possível enviar a foto agora (limite de 3 MB; JPG, PNG ou WebP). Tente de novo.' : friendly(e), 'err');
    } finally { S.busy = false; if (ov) atualizar(); }
  }

  // ---------- Rascunho: guardados · agendados · publicados ----------
  const STATUS_COR = { rascunho: 'st-rascunho', agendado: 'st-agendado', publicado: 'st-publicado', arquivado: 'st-arquivado' };
  function statusText(it) {
    if (it.status === 'agendado' && it.publicar_em && Date.parse(it.publicar_em) <= Date.now()) return 'Publicado (agendado)';
    if (it.status === 'agendado') return 'Agendado para ' + C.fmt(it.publicar_em);
    if (it.status === 'publicado' && it.validade && Date.parse(it.validade) <= Date.now()) return 'Publicado (vencido)';
    return STATUS_LABEL[it.status] || it.status;
  }
  function aba(it) { if (it.status === 'rascunho') return 0; if (it.status === 'agendado' && Date.parse(it.publicar_em) > Date.now()) return 1; return 2; }
  function dataItem(it) { return it.status === 'agendado' ? it.publicar_em : (it.status === 'rascunho' ? (it.atualizado_em || it.criado_em) : (it.publicado_em || it.publicar_em || it.criado_em)); }

  function abrirRascunhos() {
    if (!ov || el('com-rascunhos')) return;
    const tabs = ['Guardado', 'Agendados', 'Publicados'];
    const nav = h('nav', { class: 'rs-tabs', role: 'tablist', 'aria-label': 'Tipos de comunicado' },
      tabs.map((t, i) => h('button', { type: 'button', role: 'tab', id: 'rs-tab' + i, class: 'rs-tab' + (i === 0 ? ' is-on' : ''), 'aria-selected': i === 0 ? 'true' : 'false', 'aria-controls': 'rs-p' + i, onclick: () => ir(i) }, t)), h('i', { class: 'rs-ind' }));
    const busca = h('input', { id: 'rs-search', type: 'search', class: 'rs-search-in', inputmode: 'search', autocomplete: 'off', placeholder: 'Buscar nos publicados', 'aria-label': 'Buscar nos comunicados publicados' });
    const buscaBox = h('div', { class: 'rs-search' }, busca);
    const lupa = document.createElementNS(NS, 'svg'); lupa.setAttribute('viewBox', '0 0 24 24'); lupa.setAttribute('fill', 'none'); lupa.setAttribute('stroke', 'currentColor'); lupa.setAttribute('stroke-width', '2'); lupa.setAttribute('stroke-linecap', 'round'); lupa.setAttribute('aria-hidden', 'true');
    const c1 = document.createElementNS(NS, 'circle'); c1.setAttribute('cx', '11'); c1.setAttribute('cy', '11'); c1.setAttribute('r', '7'); const p1 = document.createElementNS(NS, 'path'); p1.setAttribute('d', 'm20 20-4-4'); lupa.appendChild(c1); lupa.appendChild(p1);
    buscaBox.insertBefore(lupa, busca);
    const panes = [0, 1, 2].map(i => h('section', { id: 'rs-p' + i, class: 'rs-page', role: 'tabpanel', 'aria-labelledby': 'rs-tab' + i }, i === 2 ? buscaBox : null, h('div', { class: 'rs-list', 'data-aba': String(i) })));
    const pages = h('div', { id: 'staff-list', class: 'rs-pages' }, panes);
    const tela = h('div', { id: 'com-rascunhos', class: 'rs is-pre', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Rascunho' },
      h('header', { class: 'rs-top' }, h('button', { type: 'button', class: 'rs-back', 'aria-label': 'Voltar ao compositor', onclick: fecharRascunhos }, ico('back')), h('h2', { class: 'rs-h', text: 'Rascunho' })), nav, pages);
    ov.appendChild(tela);
    function ir(i) { pages.scrollTo({ left: i * pages.clientWidth, behavior: reduzido() ? 'auto' : 'smooth' }); }
    function prog() {
      const w = pages.clientWidth || 1, p = pages.scrollLeft / w; tela.style.setProperty('--p', p.toFixed(3));
      const a = Math.round(p); nav.querySelectorAll('.rs-tab').forEach((b, i) => { b.classList.toggle('is-on', i === a); b.setAttribute('aria-selected', i === a ? 'true' : 'false'); });
    }
    pages.addEventListener('scroll', prog, { passive: true });
    busca.addEventListener('input', () => desenharLista());
    tela.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); fecharRascunhos(); } });
    requestAnimationFrame(() => { tela.classList.remove('is-pre'); prog(); });
    carregarLista();
  }
  function fecharRascunhos() {
    const t = el('com-rascunhos'); if (!t) return;
    if (reduzido()) { t.remove(); return; }
    t.classList.add('is-pre'); setTimeout(() => t.remove(), 230);
  }

  async function carregarLista() {
    const pane = el('staff-list'); if (!pane) return;
    pane.querySelectorAll('.rs-list').forEach(l => { l.textContent = ''; l.appendChild(h('p', { class: 'staff-hint', text: 'Carregando…' })); });
    try { S.items = (await api('comunicados?select=' + COLS + '&order=criado_em.desc&limit=200')) || []; }
    catch (e) {
      if (e.status === 401) { saveSession(null); fecharTela(); showLogin('Sua sessão expirou. Entre de novo.'); return; }
      pane.querySelectorAll('.rs-list').forEach(l => { l.textContent = ''; l.appendChild(h('p', { class: 'staff-msg is-err', text: friendly(e) })); }); return;
    }
    desenharLista();
  }
  function desenharLista() {
    const pane = el('staff-list'); if (!pane) return;
    const L = [0, 1, 2].map(i => pane.querySelector('.rs-list[data-aba="' + i + '"]')); L.forEach(l => { l.textContent = ''; });
    const q = norm((el('rs-search') || {}).value).split(/\s+/).filter(Boolean);
    const grupos = [[], [], []];
    S.items.forEach(it => grupos[aba(it)].push(it));
    grupos[0].sort((a, b) => Date.parse(dataItem(b)) - Date.parse(dataItem(a)));
    grupos[1].sort((a, b) => Date.parse(a.publicar_em) - Date.parse(b.publicar_em));
    grupos[2].sort((a, b) => Date.parse(dataItem(b)) - Date.parse(dataItem(a)));
    if (q.length) grupos[2] = grupos[2].filter(it => { const t = norm(it.titulo + ' ' + it.mensagem + ' ' + (C.CATS[it.categoria] || '')); return q.every(w => t.includes(w)); });
    const vazios = [['Nenhum rascunho guardado', 'Ao sair do compositor com um texto pela metade, você pode guardá-lo aqui para continuar depois.'],
      ['Nenhum post agendado', 'Use o calendário do compositor para escolher o dia e a hora: o comunicado é publicado sozinho.'],
      [q.length ? 'Nada encontrado' : 'Nada publicado ainda', q.length ? 'Confira a grafia ou tente outra palavra.' : 'Os comunicados publicados e arquivados aparecem aqui para você editar.']];
    grupos.forEach((g, i) => { if (!g.length) L[i].appendChild(h('div', { class: 'rs-empty' }, h('strong', { text: vazios[i][0] }), h('span', { text: vazios[i][1] }))); else g.forEach(it => L[i].appendChild(row(it))); });
  }

  function row(it) {
    const act = (label, fn, cls) => h('button', { type: 'button', class: 'staff-mini' + (cls ? ' ' + cls : ''), onclick: fn }, label);
    const actions = [act('Editar', () => editar(it))];
    if (it.status === 'rascunho' || it.status === 'agendado' && Date.parse(it.publicar_em) > Date.now()) actions.push(act('Publicar agora', () => patch(it, { status: 'publicado', publicar_em: null }, 'Aviso publicado.')));
    if (it.status === 'publicado' || it.status === 'agendado') actions.push(act('Arquivar', () => patch(it, { status: 'arquivado' }, 'Aviso arquivado.')));
    if (it.status === 'arquivado') actions.push(act('Voltar a rascunho', () => patch(it, { status: 'rascunho' }, 'Voltou a rascunho.')));
    let armed = null;
    const del = act('Excluir', () => {
      if (!armed) { armed = true; del.textContent = 'Confirmar exclusão'; del.classList.add('is-danger'); setTimeout(() => { if (armed && del.isConnected) { armed = null; del.textContent = 'Excluir'; del.classList.remove('is-danger'); } }, 4000); return; }
      remove(it);
    }, 'is-del');
    actions.push(del);
    const snip = it.mensagem.replace(/\s+/g, ' ').slice(0, 150);
    const main = h('button', { type: 'button', class: 'rs-main', 'aria-label': 'Abrir para editar: ' + it.titulo, onclick: () => editar(it) },
      h('span', { class: 'rs-text' },
        h('span', { class: 'rs-top2' }, h('span', { class: 'staff-st ' + STATUS_COR[it.status], text: it.status === 'agendado' && Date.parse(it.publicar_em) > Date.now() ? 'Agendado' : statusText(it) }), h('span', { class: 'rs-date', text: C.fmt(dataItem(it)) })),
        h('span', { class: 'rs-title', text: it.titulo }), h('span', { class: 'rs-snip', text: snip })),
      it.imagem_url ? h('img', { class: 'rs-thumb', alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', src: it.imagem_url }) : null);
    return h('div', { class: 'rs-item', 'data-id': it.id }, main, h('div', { class: 'staff-actions' }, actions));
  }
  async function patch(it, body, ok) {
    try { await api('comunicados?id=eq.' + encodeURIComponent(it.id), { method: 'PATCH', body, prefer: 'return=representation' }); aviso(ok); await carregarLista(); C.refresh(); }
    catch (e) { if (e.status === 401) { saveSession(null); fecharTela(); showLogin('Sua sessão expirou. Entre de novo.'); } else aviso(friendly(e), true); }
  }
  function caminhoImagemStorage(url) {
    if (typeof url !== 'string' || !url.trim()) return null;
    try {
      const alvo = new URL(url, URL_BASE);
      const base = new URL(URL_BASE);
      if (alvo.origin !== base.origin) return null;
      const prefixos = [
        '/storage/v1/object/public/comunicados/',
        '/storage/v1/object/sign/comunicados/',
        '/storage/v1/object/comunicados/'
      ];
      const prefixo = prefixos.find(p => alvo.pathname.startsWith(p));
      if (!prefixo) return null;
      const caminho = decodeURIComponent(alvo.pathname.slice(prefixo.length));
      const partes = caminho.split('/');
      if (!caminho || partes.some(p => !p || p === '.' || p === '..')) return null;
      return caminho;
    } catch (_) { return null; }
  }

  async function excluirImagensComunicado(it) {
    const opcoes = await api('enquete_opcoes?select=imagem_url&comunicado_id=eq.' + encodeURIComponent(it.id));
    const caminhos = Array.from(new Set([
      caminhoImagemStorage(it.imagem_url),
      ...(opcoes || []).map(o => caminhoImagemStorage(o.imagem_url))
    ].filter(Boolean)));
    if (!caminhos.length) return true;

    const res = await authedRaw(URL_BASE + '/storage/v1/object/comunicados', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefixes: caminhos })
    });
    if (!res.ok) {
      const erro = new Error('Não foi possível remover as imagens do Storage.');
      erro.status = res.status;
      erro.storageCleanup = true;
      throw erro;
    }
    return true;
  }

  async function remove(it) {
    try {
      // Captura os caminhos antes do DELETE: as opções da enquete são removidas
      // por CASCADE, mas seus textos e a contagem de votos ficam no histórico.
      const opcoes = await api('enquete_opcoes?select=imagem_url&comunicado_id=eq.' + encodeURIComponent(it.id));
      const caminhos = Array.from(new Set([
        caminhoImagemStorage(it.imagem_url),
        ...(opcoes || []).map(o => caminhoImagemStorage(o.imagem_url))
      ].filter(Boolean)));

      // Primeiro registra a exclusão e preserva o texto no histórico.
      await api('comunicados?id=eq.' + encodeURIComponent(it.id), { method: 'DELETE', prefer: 'return=minimal' });

      // Depois remove apenas arquivos do bucket de comunicados, usando a sessão
      // autenticada da equipe e a política RLS já existente.
      let imagensRemovidas = true;
      if (caminhos.length) {
        const res = await authedRaw(URL_BASE + '/storage/v1/object/comunicados', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prefixes: caminhos })
        });
        imagensRemovidas = res.ok;
      }

      aviso(imagensRemovidas
        ? 'Comunicado excluído. O texto ficou no histórico e as imagens foram removidas.'
        : 'Comunicado excluído e texto preservado, mas não foi possível remover todas as imagens do Storage.', !imagensRemovidas);
      await carregarLista();
      C.refresh();
    } catch (e) {
      if (e.status === 401) { saveSession(null); fecharTela(); showLogin('Sua sessão expirou. Entre de novo.'); }
      else aviso(friendly(e), true);
    }
  }

  // Abrir um comunicado já salvo no compositor (com a foto e a enquete, se houver).
  function editar(it) {
    if (!ov) return;
    const abrir = () => carregar(it);
    if (!vazio() && sujo()) {
      const itens = [{ texto: 'Descartar e abrir o outro', icone: ico('x'), fazer: abrir }];
      return PAFolhas.menu({ titulo: 'Há um texto em andamento', itens });
    }
    abrir();
  }
  async function carregar(it) {
    S.editing = it; S.pollExistia = false; S.enqueteFixa = false; S.poll = null;
    el('staff-titulo').value = it.titulo; el('staff-mensagem').value = it.mensagem; el('staff-cat').value = it.categoria; el('staff-prio').value = it.prioridade;
    el('staff-fixado').checked = !!it.fixado; el('staff-link').value = it.link_url || ''; el('staff-validade').value = it.validade ? isoToBrt(it.validade) : '';
    el('staff-when').value = it.status === 'agendado' && it.publicar_em ? isoToBrt(it.publicar_em) : '';
    el('cx-link-row').hidden = !it.link_url; el('cx-val-row').hidden = !it.validade;
    el('staff-prio').dispatchEvent(new Event('change'));
    S.img = it.imagem_url ? { url: it.imagem_url } : null;
    desenharFoto(); desenharEnquete(); crescer(); atualizar(); S.base = snapshot(); setStatus('');
    fecharRascunhos();
    try {
      const r = await api('enquetes?select=duracao_seg,opcoes:enquete_opcoes(id,ordem,texto,imagem_url)&comunicado_id=eq.' + encodeURIComponent(it.id));
      const e = r && r[0];
      if (e && S.editing === it) {
        S.pollExistia = true; S.enqueteFixa = it.status === 'publicado' || it.status === 'arquivado' || (it.status === 'agendado' && Date.parse(it.publicar_em) <= Date.now());
        S.poll = { dur: e.duracao_seg, ops: (e.opcoes || []).sort((a, b) => a.ordem - b.ordem).map(o => ({ texto: o.texto, url: o.imagem_url || undefined })) };
        desenharEnquete(); atualizar(); S.base = snapshot();
      }
    } catch (_) { setStatus('Não foi possível carregar a enquete deste comunicado.', 'err'); }
  }

  async function logout() {
    const tok = S.session && S.session.access_token;
    saveSession(null); S.perfil = null; fecharTela();
    if (tok) { try { await fetch(URL_BASE + '/auth/v1/logout', { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + tok } }); } catch (_) {} }
    showLogin('Você saiu da conta.');
  }

  window.ComunicadosAdmin = { open, _brtToIso: brtToIso, _isoToBrt: isoToBrt, _state: S };
})();
