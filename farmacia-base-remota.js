/* farmacia-base-remota.js — consulta segura da base de conhecimento Supabase.
 * Complementa o conhecimento local; não substitui os motores determinísticos.
 * Só envia termos acadêmicos extraídos (conceitos/fármacos), nunca a mensagem, histórico ou perfil.
 * Perguntas classificadas como risco farmacêutico não saem do aparelho.
 */
(function (root) {
  'use strict';
  var M = root.FarmaMod = root.FarmaMod || {};
  var CACHE_KEY = 'planejador_farma_base_remota_v1';
  var CACHE_TTL = 7 * 24 * 60 * 60 * 1000;
  var MAX_CACHE = 24;
  var MAX_RESULTS = 8;
  var TIMEOUT_MS = 4500;
  var remotoPorConsulta = Object.create(null);
  var estado = { ultimaConsulta: '', ultimaAtualizacao: 0, origem: 'local', erro: '' };

  function normalizar(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9 -]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240);
  }

  // O identificador é formado somente por entidades acadêmicas já reconhecidas pelo interpretador.
  // Nunca usamos o texto bruto, mensagens anteriores, nome, foto, período ou turno.
  function consultaDe(interp) {
    if (!interp || !interp.v3 || interp.v3.seguranca || interp.v3.risco !== 'none' ||
        interp.v3.id === 'academico' || (!interp.pedagogica && !interp.seguimento)) return '';
    var termos = [];
    (interp.conceitos || []).forEach(function (c) { if (c && c.termo) termos.push(c.termo); });
    (interp.farmacos || []).forEach(function (f) { if (f) termos.push(f); });
    if (!termos.length && interp.seguimento && M.contexto && M.contexto.topico) {
      var t = M.contexto.topico();
      if (t && t.rotulo) termos.push(t.rotulo);
      (t && t.termos || []).forEach(function (x) { if (x) termos.push(x); });
    }
    var vistos = Object.create(null);
    termos = termos.map(normalizar).filter(function (x) {
      if (!x || x.length < 2 || vistos[x]) return false;
      vistos[x] = 1; return true;
    }).slice(0, 5);
    return termos.join(' ').slice(0, 240);
  }

  function lerCache() {
    try {
      var v = JSON.parse(root.localStorage.getItem(CACHE_KEY) || '{}');
      return v && typeof v === 'object' && v.consultas && typeof v.consultas === 'object' ? v.consultas : {};
    } catch (_) { return {}; }
  }
  function gravarCache(chave, itens) {
    try {
      var c = lerCache(), agora = Date.now();
      c[chave] = { salvoEm: agora, itens: itens.slice(0, MAX_RESULTS) };
      var ks = Object.keys(c).sort(function (a, b) { return (c[b].salvoEm || 0) - (c[a].salvoEm || 0); }).slice(0, MAX_CACHE);
      var novo = {}; ks.forEach(function (k) { novo[k] = c[k]; });
      root.localStorage.setItem(CACHE_KEY, JSON.stringify({ consultas: novo }));
    } catch (_) { /* armazenamento indisponível: a consulta online continua */ }
  }
  function cacheDa(chave) {
    var c = lerCache()[chave];
    return c && Date.now() - Number(c.salvoEm || 0) <= CACHE_TTL && Array.isArray(c.itens) ? c.itens : null;
  }

  function configSupabase() {
    var c = root.Comunicados && root.Comunicados.cfg;
    return c && typeof c.url === 'string' && typeof c.key === 'string' && c.url && c.key ? c : null;
  }

  function limparLinha(r) {
    if (!r || typeof r !== 'object') return null;
    var tipos = ['resposta', 'termo', 'conceito', 'documento'];
    if (tipos.indexOf(r.tipo) < 0 || typeof r.conteudo !== 'string' || !r.conteudo.trim()) return null;
    var meta = r.metadados && typeof r.metadados === 'object' ? r.metadados : {};
    var fontes = Array.isArray(meta.fontes) ? meta.fontes.filter(function (x) { return typeof x === 'string'; }).join('; ') : '';
    var url = typeof r.url === 'string' && /^https?:\/\//i.test(r.url) ? r.url.slice(0, 500) : '';
    return {
      id: String(r.id || '').slice(0, 80),
      chave: String(r.chave || '').slice(0, 180),
      titulo: String(r.titulo || r.chave || 'Material da FarmacIA').slice(0, 180),
      categoria: String(r.categoria || 'academico').slice(0, 60),
      conteudo: r.conteudo.slice(0, 5000),
      url: url,
      relevancia: Math.max(0, Math.min(2, Number(r.relevancia) || 0)),
      fonte: fontes || (r.tipo === 'documento' ? 'Documento publicado na base da FarmacIA' : 'Base de conhecimento da FarmacIA'),
      tipo: r.tipo
    };
  }

  async function buscar(consulta) {
    var chave = normalizar(consulta);
    if (!chave) return [];
    var cfg = configSupabase();
    var cached = cacheDa(chave);
    if (!root.navigator || !root.navigator.onLine || !cfg) {
      estado.origem = cached ? 'cache' : 'local';
      estado.erro = !cfg ? 'configuracao_indisponivel' : 'offline';
      return cached || [];
    }
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctl ? root.setTimeout(function () { ctl.abort(); }, TIMEOUT_MS) : null;
    try {
      var response = await root.fetch(cfg.url.replace(/\/+$/, '') + '/rest/v1/rpc/farmacia_consultar_base', {
        method: 'POST',
        headers: { apikey: cfg.key, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ p_consulta: chave, p_limite: MAX_RESULTS }),
        cache: 'no-store',
        signal: ctl ? ctl.signal : undefined
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      var rows = await response.json();
      if (!Array.isArray(rows)) throw new Error('Resposta inválida da base');
      var itens = rows.map(limparLinha).filter(Boolean).slice(0, MAX_RESULTS);
      gravarCache(chave, itens);
      estado.origem = 'supabase'; estado.erro = ''; estado.ultimaAtualizacao = Date.now();
      return itens;
    } catch (e) {
      estado.erro = e && e.name === 'AbortError' ? 'timeout' : 'indisponivel';
      estado.origem = cached ? 'cache' : 'local';
      return cached || [];
    } finally {
      if (timer) root.clearTimeout(timer);
    }
  }

  function instalar() {
    if (!M.orquestrador || typeof M.orquestrador.interceptar !== 'function' ||
        !M.rag || typeof M.rag.preparar !== 'function' || !M.interpretador) return false;

    var interceptarOriginal = M.orquestrador.interceptar;
    var prepararOriginal = M.rag.preparar;

    M.rag.preparar = function (interp, texto) {
      var base = prepararOriginal(interp, texto) || { resultados: [], cobertura: 0, suficiente: false, vazio: true };
      var chave = consultaDe(interp), itens = chave ? remotoPorConsulta[chave] : null;
      if (!itens || !itens.length) return base;
      var extras = itens.filter(function (x) { return x.tipo !== 'termo'; }).map(function (x) {
        return {
          id: 'supabase:' + x.id, itemId: 'supabase:' + x.id, titulo: x.titulo,
          trecho: x.conteudo, score: x.relevancia * 5, cobertura: 1,
          tipo: 'base-remota', oficial: false, fonte: x.fonte, url: x.url,
          data: '', categoria: x.categoria, revisado: false
        };
      });
      base.resultados = (base.resultados || []).concat(extras)
        .sort(function (a, b) { return (b.score || 0) - (a.score || 0); }).slice(0, 12);
      var temRespostaRemota = extras.some(function (x) {
        var original = itens.filter(function (z) { return 'supabase:' + z.id === x.itemId; })[0];
        return original && original.relevancia >= 0.20;
      });
      base.suficiente = !!base.suficiente || temRespostaRemota;
      base.vazio = base.resultados.length === 0;
      return base;
    };

    M.orquestrador.interceptar = function (raw, local) {
      var interp;
      try { interp = M.interpretador.interpretar(raw); } catch (_) { return interceptarOriginal.call(M.orquestrador, raw, local); }
      var consulta = consultaDe(interp);
      if (!consulta) return interceptarOriginal.call(M.orquestrador, raw, local);
      var chave = normalizar(consulta);
      return buscar(chave).then(function (itens) {
        remotoPorConsulta[chave] = itens || [];
        estado.ultimaConsulta = chave;
        return interceptarOriginal.call(M.orquestrador, raw, local);
      }, function () {
        remotoPorConsulta[chave] = cacheDa(chave) || [];
        return interceptarOriginal.call(M.orquestrador, raw, local);
      });
    };
    return true;
  }

  if (!instalar()) {
    // Scripts clássicos são carregados em ordem; se algum módulo ainda não existir, não altera o fluxo original.
    estado.erro = 'modulos_indisponiveis';
  }
  M.baseRemota = {
    buscar: buscar,
    status: function () { return { origem: estado.origem, erro: estado.erro, ultimaConsulta: estado.ultimaConsulta, ultimaAtualizacao: estado.ultimaAtualizacao }; },
    limparCache: function () { try { root.localStorage.removeItem(CACHE_KEY); } catch (_) {} remotoPorConsulta = Object.create(null); }
  };
})(window);
