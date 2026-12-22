import { unzipSync, gunzipSync } from "npm:fflate@0.8.2";

const BUCKET = "powerbi-jae-backups";
const MAX_ZIP = 100 * 1024 * 1024;
const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, apikey, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...cors, "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
});
const record = (v: unknown): v is Record<string, any> => typeof v === "object" && v !== null && !Array.isArray(v);
const opMatch = (actual: string, wanted: string) => !wanted || (wanted === "mobrio" || wanted === "mobirio" ? actual.includes("mobrio") || actual.includes("mobirio") : actual === wanted);
const norm = (v: unknown) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const validDate = (v: unknown): v is string => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v;
};
function env() {
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Configuração interna indisponível.");
  return { url: url.replace(/\/$/, ""), key };
}
function headers(key: string) { return { apikey: key, authorization: `Bearer ${key}` }; }
async function latest(url: string, key: string) {
  const r = await fetch(`${url}/rest/v1/powerbi_jae_coletas?select=id,coletado_em,periodo_inicio,periodo_fim,storage_prefix,arquivos,manifest&order=id.desc&limit=1`, { headers: headers(key) });
  if (!r.ok) throw new Error("Não foi possível consultar a coleta mais recente.");
  const rows = await r.json();
  if (!Array.isArray(rows) || !rows.length) throw new Error("Ainda não há coleta Power BI salva.");
  const row = rows[0];
  if (!record(row.manifest) || row.manifest.status !== "concluido" || !Array.isArray(row.arquivos)) throw new Error("A última coleta não está marcada como concluída.");
  return row;
}
async function loadZip(url: string, key: string, row: Record<string, any>) {
  const files = row.arquivos as Array<Record<string, any>>;
  if (!files.length || files.length > 3) throw new Error("Lista de partes do backup inválida.");
  const parts: Uint8Array[] = []; let total = 0;
  for (const f of files) {
    if (!record(f) || typeof f.path !== "string" || !f.path.startsWith(row.storage_prefix + "/")) throw new Error("Caminho de backup inválido.");
    const r = await fetch(`${url}/storage/v1/object/${BUCKET}/${f.path}`, { headers: headers(key) });
    if (!r.ok) throw new Error("Não foi possível baixar o backup Power BI.");
    const bytes = new Uint8Array(await r.arrayBuffer()); total += bytes.length;
    if (bytes.length !== Number(f.bytes) || total > MAX_ZIP) throw new Error("Tamanho do backup não confere com o manifesto.");
    parts.push(bytes);
  }
  const zip = new Uint8Array(total); let offset = 0;
  for (const part of parts) { zip.set(part, offset); offset += part.length; }
  const filesMap = unzipSync(zip);
  return filesMap;
}
let zipCache: { id: number; files: Record<string, Uint8Array> } | null = null;
let zipLoading: Promise<{ id: number; files: Record<string, Uint8Array> }> | null = null;
async function cachedZip(url: string, key: string, row: Record<string, any>) {
  const id = Number(row.id);
  if (zipCache?.id === id) return zipCache.files;
  if (zipLoading) {
    const pending = await zipLoading;
    if (pending.id === id) return pending.files;
  }
  const task = loadZip(url, key, row).then(files => ({ id, files }));
  zipLoading = task;
  try {
    const loaded = await task;
    zipCache = loaded;
    return loaded.files;
  } finally {
    if (zipLoading === task) zipLoading = null;
  }
}
function cubeFrom(files: Record<string, Uint8Array>, name: string) {
  const path = Object.keys(files).find(k => k.endsWith(`/cubos/${name}.json.gz`));
  if (!path) throw new Error(`O cubo ${name} não existe no backup.`);
  const bytes = gunzipSync(files[path]);
  const data = JSON.parse(new TextDecoder().decode(bytes));
  if (!record(data) || !Array.isArray(data.colunas) || !record(data.dados) || !record(data.dicionarios)) throw new Error(`O cubo ${name} está corrompido.`);
  return data;
}
function cubeValue(cube: Record<string, any>, key: string, i: number) {
  const values = cube.dados[key]; if (!Array.isArray(values)) return null;
  const v = values[i]; if (v === -1 || v === null || v === undefined) return null;
  const col = cube.colunas.find((c: Record<string, any>) => c.chave === key);
  if (col?.tipo === "num") return Number.isFinite(Number(v)) ? Number(v) : null;
  const dict = cube.dicionarios[key]; return Array.isArray(dict) && Number.isInteger(v) && v >= 0 && v < dict.length ? dict[v] : null;
}
function eachRow(cube: Record<string, any>, fn: (row: Record<string, any>) => void) {
  const keys = cube.colunas.map((c: Record<string, any>) => c.chave);
  const first = keys[0]; const n = first && Array.isArray(cube.dados[first]) ? cube.dados[first].length : 0;
  for (let i = 0; i < n; i++) { const row: Record<string, any> = {}; for (const k of keys) row[k] = cubeValue(cube, k, i); fn(row); }
}
function period(body: Record<string, any>, row: Record<string, any>) {
  const de = body.de, ate = body.ate;
  if (!validDate(de) || !validDate(ate) || de > ate) throw new Error("Período inválido. Use datas AAAA-MM-DD.");
  if (de < row.periodo_inicio || ate > row.periodo_fim) throw new Error(`A coleta disponível cobre ${row.periodo_inicio} a ${row.periodo_fim}.`);
  const days = (Date.parse(ate + "T00:00:00Z") - Date.parse(de + "T00:00:00Z")) / 86400000 + 1;
  if (days > 400) throw new Error("Limite de consulta: 400 dias por pedido.");
  return { de, ate, diasCalendario: days };
}
function serviceMatch(r: Record<string, any>, q: string) {
  const n = norm(q);
  return [r.id_servico_jae, r.servico, r.descricao_servico, r.nome_completo_servico].some(v => norm(v) === n);
}
function monthlyBreakdown(files: Record<string, Uint8Array>, cubeName: string, body: Record<string, any>, p: Record<string, any>, dimension: string) {
  const cube = cubeFrom(files, cubeName), map = new Map<string, number>();
  const from = p.de.slice(0, 7), to = p.ate.slice(0, 7), service = String(body.servico ?? ""), operator = norm(body.operadora).replace(/\s/g, "");
  eachRow(cube, r => {
    if (typeof r.mes !== "string" || r.mes < from || r.mes > to || !serviceMatch(r, service)) return;
    if (operator) { const op = norm(r.consorcio).replace(/\s/g, ""); const aliases = operator === "mobrio" ? ["mobrio", "mobirio"] : [operator]; if (!aliases.some(alias => op.includes(alias))) return; }
    const category = String(r[dimension] ?? "Não informado");
    const value = Number(r["Qtde Passageiros"]); if (!Number.isFinite(value)) return;
    map.set(category, (map.get(category) ?? 0) + value);
  });
  const total = Array.from(map.values()).reduce((a,b) => a+b, 0);
  return Array.from(map.entries()).map(([category, passengers]) => ({ category, passengers, share: total ? passengers / total : 0 }))
    .sort((a,b) => b.passengers-a.passengers).slice(0, 20);
}
function integrationSummary(files: Record<string, Uint8Array>, body: Record<string, any>, p: Record<string, any>) {
  const cube = cubeFrom(files, "integracoes_origem_destino"), service = String(body.servico ?? ""), from = p.de.slice(0, 7), to = p.ate.slice(0, 7), operator = norm(body.operadora).replace(/\s/g, "");
  const result = {
    asOrigin: { total: 0, weightedMinutes: 0, partners: new Map<string, number>() as Map<string, number> },
    asDestination: { total: 0, weightedMinutes: 0, partners: new Map<string, number>() as Map<string, number> },
  };
  eachRow(cube, r => {
    if (typeof r.mes !== "string" || r.mes < from || r.mes > to) return;
    const count = Number(r["Qtde Integrações"]), minutes = Number(r["Tempo Médio de Integração em min"]);
    if (!Number.isFinite(count) || count <= 0) return;
    if (serviceMatch({ id_servico_jae: r.servico_origem, servico: r.servico_origem }, service) && (!operator || [operator === "mobrio" ? "mobrio" : operator, operator === "mobrio" ? "mobirio" : operator].some(alias => norm(r.consorcio_origem).replace(/\s/g, "").includes(alias)))) {
      result.asOrigin.total += count;
      if (Number.isFinite(minutes)) result.asOrigin.weightedMinutes += minutes * count;
      const partner = String(r.servico_destino ?? "Não informado");
      result.asOrigin.partners.set(partner, (result.asOrigin.partners.get(partner) ?? 0) + count);
    }
    if (serviceMatch({ id_servico_jae: r.servico_destino, servico: r.servico_destino }, service) && (!operator || [operator === "mobrio" ? "mobrio" : operator, operator === "mobrio" ? "mobirio" : operator].some(alias => norm(r.consorcio_destino).replace(/\s/g, "").includes(alias)))) {
      result.asDestination.total += count;
      if (Number.isFinite(minutes)) result.asDestination.weightedMinutes += minutes * count;
      const partner = String(r.servico_origem ?? "Não informado");
      result.asDestination.partners.set(partner, (result.asDestination.partners.get(partner) ?? 0) + count);
    }
  });
  const format = (x: typeof result.asOrigin) => ({
    total: x.total,
    averageMinutes: x.total ? x.weightedMinutes / x.total : null,
    partners: Array.from(x.partners.entries()).map(([service, integrations]) => ({ service, integrations })).sort((a,b) => b.integrations-a.integrations).slice(0, 10),
  });
  return { asOrigin: format(result.asOrigin), asDestination: format(result.asDestination), note: "Fluxos de origem e destino são apresentados separadamente para evitar dupla contagem." };
}
function serviceSummary(cube: Record<string, any>, files: Record<string, Uint8Array>, body: Record<string, any>, p: Record<string, any>) {
  const service = String(body.servico ?? "").trim(), operator = norm(body.operadora);
  if (!service) throw new Error("Informe a linha ou o serviço.");
  let total = 0, rows = 0; const byDay: Record<string, number> = {}, byOperator: Record<string, number> = {};
  eachRow(cube, r => {
    if (typeof r.Data !== "string" || r.Data < p.de || r.Data > p.ate || !serviceMatch(r, service)) return;
    if (body.modo && !norm(r.modo).includes(norm(body.modo))) return;
    if (operator) { const op = norm(r.consorcio).replace(/\s/g, ""); const wanted = operator.replace(/\s/g, ""); const aliases = wanted === "mobrio" ? ["mobrio", "mobirio"] : [wanted]; if (!aliases.some(alias => op.includes(alias))) return; }
    const n = Number(r["Qtde Passageiros"]); if (!Number.isFinite(n)) return;
    total += n; rows++; byDay[r.Data] = (byDay[r.Data] ?? 0) + n;
    const op = String(r.consorcio ?? "Não informado"); byOperator[op] = (byOperator[op] ?? 0) + n;
  });
  const days = Object.keys(byDay).length;
  if (!rows) return { found: false, service, period: p, reason: "Nenhum registro corresponde ao serviço e ao período informados." };
  const breakdowns = body.categorias === true ? {
    transaction: monthlyBreakdown(files, "mensal_servico_transacao", body, p, "tipo_transacao"),
    userType: monthlyBreakdown(files, "mensal_servico_usuario", body, p, "tipo_usuario"),
    paymentMethod: monthlyBreakdown(files, "mensal_servico_pagamento", body, p, "meio_pagamento"),
    product: monthlyBreakdown(files, "mensal_servico_produto", body, p, "produto"),
  } : {};
  const integrations = body.integracoes === true ? integrationSummary(files, body, p) : null;
  return {
    found: true, service, period: p, totalPassengers: total, operatingDays: days,
    averagePerOperatingDay: total / days, averagePerCalendarDay: total / p.diasCalendario,
    operators: Object.entries(byOperator).map(([name, value]) => ({ name, passengers: value })).sort((a,b) => b.passengers-a.passengers),
    breakdowns, integrations, rows,
    denominator: { averagePerOperatingDay: "total ÷ dias com registros", averagePerCalendarDay: "total ÷ dias corridos" },
  };
}
function catalogEntries(catalog: Record<string, any>, p: Record<string, any>, tableType: "routes" | "stops") {
  const map = new Map<string, Record<string, any>>();
  eachRow(catalog, r => {
    if (r.tabela_origem_gtfs !== tableType) return;
    const id = String(r.id_servico_jae ?? "").trim();
    if (!id) return;
    const from = typeof r.data_inicio_vigencia === "string" ? r.data_inicio_vigencia : "0000-01-01";
    const to = typeof r.data_fim_vigencia === "string" ? r.data_fim_vigencia : "9999-12-31";
    if (from > p.ate || to < p.de) return;
    const previous = map.get(id);
    if (!previous || String(previous.data_inicio_vigencia ?? "") < from) map.set(id, r);
  });
  return map;
}
function rankServices(cube: Record<string, any>, catalog: Record<string, any>, body: Record<string, any>, p: Record<string, any>) {
  const limit = Math.max(1, Math.min(20, Number(body.limite) || 5));
  const routeCatalog = catalogEntries(catalog, p, "routes"), stopCatalog = catalogEntries(catalog, p, "stops");
  const map = new Map<string, Record<string, any>>();
  let invalidValues = 0;
  eachRow(cube, r => {
    if (typeof r.Data !== "string" || r.Data < p.de || r.Data > p.ate) return;
    if (body.modo && !norm(r.modo).includes(norm(body.modo))) return;
    if (body.operadora) {
      const wanted = norm(body.operadora).replace(/\s/g, "");
      const actual = norm(r.consorcio).replace(/\s/g, "");
      const aliases = wanted === "mobrio" || wanted === "mobirio" ? ["mobrio", "mobirio"] : [wanted];
      if (!aliases.some(alias => actual.includes(alias))) return;
    }
    const id = String(r.id_servico_jae ?? "").trim(), catalogRow = routeCatalog.get(id);
    // Linha ausente do cadastro de rotas só é descartada se for ponto/estação; não some do ranking por falta de cadastro.
    if (body.entidade === "linha" && !catalogRow && (stopCatalog.has(id) || !String(r.servico ?? "").trim())) return;
    const service = String(catalogRow?.servico_jae ?? r.servico ?? r.id_servico_jae ?? "").trim();
    if (!service) return;
    const description = String(catalogRow?.descricao_servico ?? catalogRow?.descricao_servico_gtfs ?? catalogRow?.descricao_servico_jae ?? "").trim();
    const n = Number(r["Qtde Passageiros"]); if (!Number.isFinite(n)) return;
    // Passageiros são contagens inteiras: fração indica leitura errada do dado, e não entra na soma.
    if (!Number.isInteger(n) || n < 0) { invalidValues++; return; }
    const k = [r.modo, r.consorcio, id, service].join("|");
    if (!map.has(k)) map.set(k, { service, serviceId: id || null, description, mode: r.modo ?? null, operator: r.consorcio ?? null, passengers: 0, days: new Set<string>() });
    const item = map.get(k)!; item.passengers += n; item.days.add(r.Data);
  });
  const ranking = Array.from(map.values()).map(x => ({ service: x.service, serviceId: x.serviceId, description: x.description || null, mode: x.mode, operator: x.operator, passengers: x.passengers, operatingDays: x.days.size })).sort((a,b) => b.passengers-a.passengers).slice(0, limit);
  return { period: p, ranking, totalServices: map.size, requestedLimit: limit, invalidValuesDiscarded: invalidValues, source: "diario_servico + cat_cadastro_servicos" };
}
function rankTerminals(cube: Record<string, any>, catalog: Record<string, any>, body: Record<string, any>, p: Record<string, any>) {
  const stops = catalogEntries(catalog, p, "stops"), operatorInput = norm(body.operadora).replace(/\s/g, ""), wantedOperator = operatorInput === "mobrio" ? "mobirio" : operatorInput;
  const map = new Map<string, { name: string; code: string; operator: string; total: number; days: Set<string> }>();
  eachRow(cube, r => {
    if (typeof r.Data !== "string" || r.Data < p.de || r.Data > p.ate || norm(r.modo) !== "brt") return;
    const operator = String(r.consorcio ?? "").trim(), actualOperator = norm(operator).replace(/\s/g, "");
    if (!opMatch(actualOperator, operatorInput)) return;
    const id = String(r.id_servico_jae ?? "").trim(), label = stops.get(id);
    if (!label) return;
    const name = String(label.descricao_servico ?? label.descricao_servico_gtfs ?? label.descricao_servico_jae ?? label.servico_jae ?? "").trim();
    const code = String(label.servico_jae ?? label.servico ?? "").trim();
    if (!name) return;
    const value = Number(r["Qtde Passageiros"]); if (!Number.isFinite(value)) return;
    const key = [actualOperator, id].join("|");
    if (!map.has(key)) map.set(key, { name, code, operator, total: 0, days: new Set<string>() });
    const item = map.get(key)!; item.total += value; item.days.add(r.Data);
  });
  const ranking = Array.from(map.entries()).map(([id, x]) => ({ id, terminal: x.name, code: x.code, operator: x.operator, passengers: x.total, operatingDays: x.days.size }))
    .sort((a,b) => b.passengers-a.passengers).slice(0, Math.max(1, Math.min(20, Number(body.limite) || 10)));
  return { period: p, ranking, totalTerminals: map.size, source: "diario_servico + cat_cadastro_servicos (stops)" };
}
function terminalSummary(cube: Record<string, any>, catalog: Record<string, any>, body: Record<string, any>, p: Record<string, any>) {
  const query = norm(body.terminal), operatorInput = norm(body.operadora).replace(/\s/g, ""), wantedOperator = operatorInput === "mobrio" ? "mobirio" : operatorInput;
  if (!query) throw new Error("Informe o terminal que deseja consultar.");
  const stops = catalogEntries(catalog, p, "stops");
  const candidates: Array<{ id: string; code: string; name: string }> = [];
  stops.forEach((r, id) => {
    const code = String(r.servico_jae ?? r.servico ?? "").trim();
    const name = String(r.descricao_servico ?? r.descricao_servico_gtfs ?? r.descricao_servico_jae ?? "").trim();
    if (name && (norm(name).includes(query) || norm(code) === query)) candidates.push({ id, code, name });
  });
  if (!candidates.length) return { found: false, terminal: body.terminal, period: p, reason: "Não encontrei um terminal/estação correspondente no catálogo de pontos do BRT." };
  candidates.sort((a,b) => Number(norm(b.name).includes(query)) - Number(norm(a.name).includes(query)) || a.name.localeCompare(b.name));
  const selected = candidates[0];
  let total = 0; const days = new Set<string>(), operators = new Map<string, number>();
  eachRow(cube, r => {
    if (typeof r.Data !== "string" || r.Data < p.de || r.Data > p.ate || norm(r.modo) !== "brt" || String(r.id_servico_jae ?? "").trim() !== selected.id) return;
    const operator = String(r.consorcio ?? "").trim(), actualOperator = norm(operator).replace(/\s/g, "");
    if (!opMatch(actualOperator, operatorInput)) return;
    const value = Number(r["Qtde Passageiros"]); if (!Number.isFinite(value)) return;
    total += value; days.add(r.Data); operators.set(operator, (operators.get(operator) ?? 0) + value);
  });
  if (!days.size) return { found: false, terminal: selected.name, period: p, reason: "O ponto existe no catálogo, mas não possui registros no período solicitado." };
  return { found: true, terminal: selected.name, code: selected.code, period: p, totalPassengers: total, operatingDays: days.size,
    averagePerOperatingDay: total / days.size, averagePerCalendarDay: total / p.diasCalendario,
    operators: Array.from(operators.entries()).map(([name, passengers]) => ({ name, passengers })).sort((a,b) => b.passengers-a.passengers) };
}
function compareServices(cube: Record<string, any>, body: Record<string, any>, p: Record<string, any>) {
  const requested = Array.isArray(body.servicos) ? body.servicos.map((x: unknown) => String(x).trim()).filter(Boolean).slice(0, 5) : [];
  if (requested.length < 2) throw new Error("Informe pelo menos duas linhas para comparar.");
  const map = new Map<string, { total: number; days: Set<string>; operators: Map<string, number> }>();
  requested.forEach((s: string) => map.set(s, { total: 0, days: new Set<string>(), operators: new Map<string, number>() }));
  eachRow(cube, r => {
    if (typeof r.Data !== "string" || r.Data < p.de || r.Data > p.ate) return;
    if (body.modo && !norm(r.modo).includes(norm(body.modo))) return;
    if (body.operadora) {
      const wanted = norm(body.operadora).replace(/\s/g, ""), actual = norm(r.consorcio).replace(/\s/g, "");
      const aliases = wanted === "mobrio" ? ["mobrio", "mobirio"] : [wanted];
      if (!aliases.some(alias => actual.includes(alias))) return;
    }
    const service = requested.find((s: string) => serviceMatch(r, s));
    if (!service) return;
    const n = Number(r["Qtde Passageiros"]); if (!Number.isFinite(n)) return;
    const item = map.get(service)!; item.total += n; item.days.add(r.Data);
    const op = String(r.consorcio ?? "Não informado"); item.operators.set(op, (item.operators.get(op) ?? 0) + n);
  });
  const comparison = requested.map((service: string) => {
    const x = map.get(service)!;
    return { service, found: x.days.size > 0, totalPassengers: x.total, operatingDays: x.days.size,
      averagePerOperatingDay: x.days.size ? x.total / x.days.size : null,
      operators: Array.from(x.operators.entries()).map(([name, passengers]) => ({ name, passengers })).sort((a,b) => b.passengers-a.passengers) };
  });
  const valid = comparison.filter((x: any) => x.found).sort((a: any,b: any) => b.totalPassengers-a.totalPassengers);
  return { period: p, comparison, winner: valid.length ? valid[0].service : null, metric: "totalPassengers" };
}
Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);
  try {
    const body = await req.json(); if (!record(body)) return json({ error: "Pedido inválido." }, 400);
    const { url, key } = env(), row = await latest(url, key), p = period(body, row);
    if (body.tipo === "ranking_estacoes") { const sistema = String(body.sistema ?? ""); const mensagem = sistema === "metro" ? "A coleta atual não possui dados de passageiros por estação do metrô." : sistema === "brt" ? "A coleta atual possui um catálogo de estações BRT, mas não possui contagem de passageiros por estação. Não é possível gerar um ranking confiável." : "A coleta atual não possui contagem de passageiros por terminal ou estação."; return json({ ok: true, disponivel: false, codigo: "DADO_NAO_COLETADO", mensagem }); }
    if (body.tipo === "classificar_servico") return json({ ok: true, disponivel: false, codigo: "DIMENSAO_NAO_COLETADA", mensagem: "A coleta atual não contém um campo confiável que classifique cada linha como expressa ou paradora. Não vou inferir essa classificação apenas pelo número da linha." });
    const files = await cachedZip(url, key, row);
    let resultado: Record<string, any>;
    const diario = cubeFrom(files, "diario_servico");
    const catalogo = cubeFrom(files, "cat_cadastro_servicos");
    if (body.tipo === "resumo_servico") resultado = serviceSummary(diario, files, body, p);
    else if (body.tipo === "ranking_servicos") resultado = rankServices(diario, catalogo, body, p);
    else if (body.tipo === "comparar_servicos") resultado = compareServices(diario, body, p);
    else if (body.tipo === "ranking_terminais") resultado = rankTerminals(diario, catalogo, body, p);
    else if (body.tipo === "metricas_terminal") resultado = terminalSummary(diario, catalogo, body, p);
    else return json({ error: "Tipo de consulta não suportado." }, 400);
    return json({ ok: true, collectedAt: row.coletado_em, coverage: { from: row.periodo_inicio, to: row.periodo_fim }, ...resultado });
  } catch (e) {
    console.error("powerbi-jae-consultar:", e);
    return json({ error: e instanceof Error ? e.message : "Falha ao consultar dados Power BI." }, 400);
  }
});
