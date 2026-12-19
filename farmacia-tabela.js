/* FarmacIA · tabela interativa de disciplinas e gráficos de barras (100% local).
 *
 *   FarmaTabela.tabela({ titulo, codigos | lista, rodape })  -> HTML de uma tabela "planilha": uma linha por disciplina
 *        (nome, créditos, carga horária); tocar na linha abre o resumo: período, pré e co-requisitos, o que ela TRANCA
 *        e o que ela LIBERA para o aluno ao ser concluída.
 *   FarmaTabela.barras({ titulo, unidade, itens:[{ rotulo, valor, titulo?, nota? }] }) -> HTML de barras horizontais;
 *        o maior valor ganha destaque e todas as barras partem do mesmo zero (comprimento proporcional).
 *
 * O HTML que sai daqui é só classes + data-* (é o que sobrevive à sanitização do histórico); a interatividade vem de
 * um único ouvinte delegado e as larguras das barras são aplicadas por hidratar(), que roda também sobre mensagens
 * restauradas do histórico (MutationObserver). Os dados vêm das mesmas funções do planejador (somente leitura).
 */
(function (root) {
  'use strict';
  var doc = root.document;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function nome(d) { try { return typeof formatName === 'function' ? formatName(d) : d.nome; } catch (_) { return d.nome; } }
  function porCod(c) { try { return typeof getDisciplinaByCode === 'function' ? getDisciplinaByCode(c) : null; } catch (_) { return null; } }
  function cred(d) { try { return typeof creditsOf === 'function' ? creditsOf(d) : (d.cred || 0); } catch (_) { return d.cred || 0; } }
  function horas(d) { try { return typeof hoursOf === 'function' ? hoursOf(d) : (d.ch || 0); } catch (_) { return d.ch || 0; } }
  function ehCond(d) { try { return typeof PERIODO_COND !== 'undefined' && d.periodo === PERIODO_COND; } catch (_) { return false; } }
  function periodo(d) { return ehCond(d) ? 'Escolha condicionada' : d.periodo + 'º período'; }
  function status(d) { try { return typeof getSubjectStatus === 'function' ? getSubjectStatus(d) : ''; } catch (_) { return ''; } }
  var STATUS_TXT = { passed: 'cursada', eligible: 'disponível', blocked: 'bloqueada' };
  function concluidas() { try { return typeof appState !== 'undefined' && appState.concludedCodes ? appState.concludedCodes : new Set(); } catch (_) { return new Set(); } }
  function codigosDe(str) { return str ? (String(str).match(/[A-Z]{3}[A-Z0-9]{3}|MACF/g) || []) : []; }

  /* ---------- tabela ---------- */
  function tabela(o) {
    o = o || {};
    var lista = (o.lista || (o.codigos || []).map(porCod)).filter(Boolean);
    if (!lista.length) return '';
    var tc = 0, th = 0;
    var linhas = lista.map(function (d) {
      tc += +cred(d) || 0; th += +horas(d) || 0;
      var st = status(d);
      return '<div class="fg-item"><button type="button" class="fg-r" data-fg-cod="' + esc(d.codigo) + '">' +
        (st ? '<span class="farma-dot is-' + esc(st) + '" title="' + esc(STATUS_TXT[st] || '') + '"></span>' : '<span class="farma-dot"></span>') +
        '<span class="fg-n"><b>' + esc(nome(d)) + '</b><small>' + esc(d.codigo) + ' · ' + esc(periodo(d)) + '</small></span>' +
        '<span class="fg-num">' + esc(cred(d)) + '</span><span class="fg-num">' + esc(horas(d)) + '</span>' +
        '<span class="fg-seta" aria-hidden="true"></span></button></div>';
    }).join('');
    return '<div class="fg" role="table" aria-label="' + esc(o.titulo || 'Disciplinas') + '">' +
      '<div class="fg-cap"><strong>' + esc(o.titulo || 'Disciplinas') + '</strong><span>Toque numa linha para ver o resumo</span></div>' +
      '<div class="fg-head" role="row"><span>Disciplina</span><span class="fg-num">Créd.</span><span class="fg-num">CH</span><span></span></div>' +
      linhas +
      (o.rodape === false ? '' : '<div class="fg-foot" role="row"><span>' + lista.length + (lista.length === 1 ? ' disciplina' : ' disciplinas') + '</span><span class="fg-num">' + tc + '</span><span class="fg-num">' + th + '</span><span></span></div>') +
      '</div>';
  }

  /* ---------- barras ---------- */
  function barras(o) {
    o = o || {};
    var it = (o.itens || []).filter(function (x) { return x && isFinite(+x.valor); });
    if (it.length < 2) return '';
    var max = Math.max.apply(null, it.map(function (x) { return +x.valor; }));
    var linhas = it.map(function (x) {
      var v = +x.valor, pct = max > 0 ? Math.round((v / max) * 100) : 0, topo = max > 0 && v === max;
      return '<div class="fg-b"><span class="fg-bl" title="' + esc(x.titulo || x.rotulo) + '">' + esc(x.rotulo) + '</span>' +
        '<span class="fg-bt"><span class="fg-bar' + (topo ? ' is-top' : '') + '" data-pct="' + pct + '"></span></span>' +
        '<span class="fg-bv">' + esc(v) + (x.nota ? '<small>' + esc(x.nota) + '</small>' : '') + '</span></div>';
    }).join('');
    return '<div class="fg-chart" role="group" aria-label="' + esc(o.titulo || 'Gráfico') + '"><div class="fg-cap"><strong>' + esc(o.titulo || '') + '</strong>' + (o.unidade ? '<span>' + esc(o.unidade) + '</span>' : '') + '</div>' + linhas + '</div>';
  }

  /* ---------- resumo (aberto ao tocar na linha) ---------- */
  function tag(d, extra) {
    return '<button type="button" class="fg-tag" data-farma-ask="Sobre ' + esc(d.codigo) + '" data-farma-label="Sobre ' + esc(nome(d)) + '" title="' + esc(nome(d)) + '">' + esc(nome(d)) + (extra ? '<i>' + esc(extra) + '</i>' : '') + '</button>';
  }
  function bloco(rotulo, html) { return '<div class="fg-f"><dt>' + esc(rotulo) + '</dt><dd>' + html + '</dd></div>'; }
  function tags(lista, max) {
    if (!lista.length) return '<span class="fg-vazio">nenhuma</span>';
    var m = max || 6, out = lista.slice(0, m).map(function (d) { return tag(d); }).join('');
    return out + (lista.length > m ? '<span class="fg-mais">+' + (lista.length - m) + '</span>' : '');
  }
  function resumo(d) {
    var con = concluidas(), fez = con.has(d.codigo);
    var pre = codigosDe(d.pre).map(porCod).filter(Boolean), co = codigosDe(d.co).map(porCod).filter(Boolean);
    var tranca = []; try { tranca = typeof getPrereqLockedSubjects === 'function' ? getPrereqLockedSubjects(d.codigo) : []; } catch (_) { tranca = []; }
    var libera = [];
    if (!fez) {
      var com = new Set(Array.from(con)); com.add(d.codigo);
      libera = tranca.filter(function (t) { try { return !con.has(t.codigo) && checkReqs(t.pre, com) && !checkReqs(t.pre, con); } catch (_) { return false; } });
    }
    var op = /\bOU\b/i.test(d.pre || '');
    return '<dl class="fg-dl fg-dl-3">' +
      bloco('Créditos', esc(cred(d))) + bloco('Carga horária', esc(horas(d)) + ' h') +
      bloco('Situação', esc(STATUS_TXT[status(d)] || '—')) +
      '</dl><dl class="fg-dl fg-dl-1">' +
      bloco('Pré-requisitos' + (op ? ' (há alternativas)' : ''), tags(pre, 8)) +
      (co.length ? bloco('Co-requisitos', tags(co, 6)) : '') +
      bloco('Tranca (' + tranca.length + ')', tags(tranca, 6)) +
      bloco(fez ? 'Libera' : 'Libera para você', fez ? '<span class="fg-vazio">você já cursou</span>' : tags(libera, 6)) +
      '</dl><button type="button" class="fg-mais-det" data-farma-ask="Sobre ' + esc(d.codigo) + '" data-farma-label="Sobre ' + esc(nome(d)) + '">Perguntar mais sobre ela</button>';
  }
  function alternar(btn) {
    var item = btn.closest('.fg-item'); if (!item) return;
    var det = item.querySelector('.fg-d'), abrir = !item.classList.contains('is-open');
    if (!det) {
      var d = porCod(btn.getAttribute('data-fg-cod')); if (!d) return;
      det = doc.createElement('div'); det.className = 'fg-d';
      var dentro = doc.createElement('div'); dentro.className = 'fg-di'; dentro.innerHTML = resumo(d);
      det.appendChild(dentro); item.appendChild(det);
      void det.offsetHeight;   // a transição parte do fechado
    }
    item.classList.toggle('is-open', abrir);
    btn.setAttribute('aria-expanded', abrir ? 'true' : 'false');
  }

  /* ---------- hidratação (larguras das barras, estado dos botões) ---------- */
  function hidratar(raiz) {
    if (!raiz || !raiz.querySelectorAll) return;
    Array.prototype.forEach.call(raiz.querySelectorAll('.fg-bar[data-pct]'), function (b) {
      if (b.getAttribute('data-ok')) return;
      b.setAttribute('data-ok', '1');
      var pct = Math.max(0, Math.min(100, +b.getAttribute('data-pct') || 0));
      b.style.width = '0%';
      var reduz = doc.documentElement.classList.contains('no-anim');
      if (reduz) b.style.width = pct + '%';
      else root.requestAnimationFrame(function () { root.requestAnimationFrame(function () { b.style.width = pct + '%'; }); });
    });
    Array.prototype.forEach.call(raiz.querySelectorAll('.fg-r:not([aria-expanded])'), function (r) { r.setAttribute('aria-expanded', 'false'); });
  }
  function iniciar() {
    doc.addEventListener('click', function (e) {
      var r = e.target.closest && e.target.closest('.fg-r'); if (r) alternar(r);
    }, true);   // captura: nenhum ouvinte do chat precisa deixar o clique passar
    var alvo = doc.getElementById('modal-farmacia') || doc.body;
    hidratar(alvo);
    if (root.MutationObserver) new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) { var n = ms[i].addedNodes[j]; if (n.nodeType === 1) hidratar(n); }
    }).observe(alvo, { childList: true, subtree: true });
  }

  root.FarmaTabela = { tabela: tabela, barras: barras, hidratar: hidratar, _resumo: resumo };
  if (doc) { if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', iniciar); else iniciar(); }
})(typeof window !== 'undefined' ? window : globalThis);
