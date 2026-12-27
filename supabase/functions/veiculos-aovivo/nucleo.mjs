// Regras puras da localização ao vivo: sem rede e sem biblioteca, para serem testadas no Node.
export const FEEDS = {
  brt: "https://dados.mobilidade.rio/gtfs/realtime/brt/vehicle-positions",
  onibus: "https://dados.mobilidade.rio/gtfs/realtime/onibus/vehicle-positions",
};
export const GTFS_ESTATICO = "https://dados.mobilidade.rio/gtfs/schedule";
export const DESCARTE_S = 600;          // posição mais velha que isso não é enviada
export const VEL_MAX_KMH = 120;         // acima disso o valor é erro de GPS
const AREA = { sul: -23.2, norte: -22.6, oeste: -44.0, leste: -42.9 };

const tem = (o, k) => o != null && Object.prototype.hasOwnProperty.call(o, k) && o[k] != null;
const texto = (v) => (typeof v === "string" ? v.trim() : "");

// Leitor mínimo de Protobuf para os campos usados do GTFS-Realtime (números do gtfs-realtime.proto).
// Sem biblioteca: a oficial arrasta pacotes de linha de comando que o Supabase não consegue instalar.
const ESQUEMA = {
  feed: { 1: ["header", "cabecalho"], 2: ["entity", "entidade", true] },
  cabecalho: { 3: ["timestamp", "n"] },
  entidade: { 2: ["isDeleted", "n"], 4: ["vehicle", "veiculo"] },
  veiculo: { 1: ["trip", "viagem"], 2: ["position", "posicao"], 5: ["timestamp", "n"], 8: ["vehicle", "descritor"] },
  viagem: { 1: ["tripId", "s"], 5: ["routeId", "s"] },
  posicao: { 1: ["latitude", "f"], 2: ["longitude", "f"], 5: ["speed", "f"] },
  descritor: { 1: ["id", "s"], 2: ["label", "s"], 3: ["licensePlate", "s"] },
};
const utf8 = new TextDecoder();

export function decodificarFeed(bytes) {
  const vista = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let i = 0;
  const varint = () => {
    let v = 0, peso = 1, b;
    do {
      if (i >= bytes.length) throw new Error("feed truncado");
      b = bytes[i++]; v += (b & 127) * peso; peso *= 128;
    } while (b & 128);
    return v;
  };
  const ler = (tipo, fim) => {
    const campos = ESQUEMA[tipo], saida = tipo === "feed" ? { entity: [] } : {};
    while (i < fim) {
      const chaveCampo = varint(), numero = Math.floor(chaveCampo / 8), fio = chaveCampo % 8;
      const campo = campos[numero];
      if (fio === 0) { const v = varint(); if (campo?.[1] === "n") saida[campo[0]] = v; }
      else if (fio === 5) { if (campo?.[1] === "f") saida[campo[0]] = vista.getFloat32(i, true); i += 4; }
      else if (fio === 1) i += 8;
      else if (fio === 2) {
        const ate = varint() + i;
        if (ate > fim) throw new Error("feed truncado");
        if (campo) {
          const [nome, sub, lista] = campo;
          if (sub === "s") saida[nome] = utf8.decode(bytes.subarray(i, ate));
          else if (lista) saida[nome].push(ler(sub, ate));
          else if (ESQUEMA[sub]) saida[nome] = ler(sub, ate);
        }
        i = ate;
      } else throw new Error("feed ilegível");
    }
    if (i !== fim) throw new Error("feed truncado");
    return saida;
  };
  const feed = ler("feed", bytes.length);
  if (!feed.header) throw new Error("resposta que não é GTFS-Realtime");
  return feed;
}

// Recebe o FeedMessage já decodificado. A velocidade vem em m/s, como manda o GTFS-Realtime: medido
// nos feeds reais em 27/12/2026 (publicado / deslocamento em km/h = 0,30 em 190 veículos).
export function extrair(mensagem, modo, agoraS) {
  const porId = new Map();
  const fora = { semHorario: 0, antigas: 0, semPosicao: 0 };
  for (const e of mensagem?.entity ?? []) {
    const v = e?.vehicle, p = v?.position;
    if (!v || e.isDeleted) continue;
    const lat = Number(p?.latitude), lon = Number(p?.longitude);
    if (!(lat >= AREA.sul && lat <= AREA.norte && lon >= AREA.oeste && lon <= AREA.leste)) { fora.semPosicao++; continue; }
    const ts = Number(v.timestamp ?? 0);
    if (!(ts > 0) || ts > agoraS + 90) { fora.semHorario++; continue; }
    if (agoraS - ts > DESCARTE_S) { fora.antigas++; continue; }
    const id = texto(v.vehicle?.label) || texto(v.vehicle?.id) || texto(v.vehicle?.licensePlate);
    if (!id) continue;
    const vel = tem(p, "speed") ? Number(p.speed) * 3.6 : NaN;
    const atual = porId.get(id);
    if (atual && atual.ts >= ts) continue;
    porId.set(id, {
      id, modo, lat: Math.round(lat * 1e5) / 1e5, lon: Math.round(lon * 1e5) / 1e5, ts,
      vel: Number.isFinite(vel) && vel >= 0 && vel <= VEL_MAX_KMH ? Math.round(vel) : null,
      routeId: texto(v.trip?.routeId), tripId: texto(v.trip?.tripId),
    });
  }
  return { veiculos: [...porId.values()], horario: Number(mensagem?.header?.timestamp ?? 0) || null, fora };
}

// CSV do GTFS: campos entre aspas, aspas dobradas, BOM e CRLF.
export function lerCsv(conteudo, colunas, cadaLinha) {
  let campos = [], campo = "", aspas = false, cabecalho = null, indices = null;
  const fim = () => {
    campos.push(campo); campo = "";
    if (!cabecalho) { cabecalho = campos.map((c) => c.replace(/^\uFEFF/, "").trim()); indices = colunas.map((c) => cabecalho.indexOf(c)); }
    else if (campos.length > 1 || campos[0]) cadaLinha(indices.map((i) => (i < 0 ? "" : (campos[i] ?? "").trim())));
    campos = [];
  };
  for (let i = 0; i < conteudo.length; i++) {
    const c = conteudo[i];
    if (aspas) { if (c !== '"') campo += c; else if (conteudo[i + 1] === '"') { campo += '"'; i++; } else aspas = false; }
    else if (c === '"') aspas = true;
    else if (c === ",") { campos.push(campo); campo = ""; }
    else if (c === "\n") fim();
    else if (c !== "\r") campo += c;
  }
  if (campo || campos.length) fim();
}

export function indiceGtfs(routesTxt, tripsTxt) {
  const rotas = new Map(), viagens = new Map();
  lerCsv(routesTxt, ["route_id", "route_short_name", "route_long_name"], ([id, curto, longo]) => { if (id && curto) rotas.set(id, { curto, longo }); });
  if (tripsTxt) lerCsv(tripsTxt, ["trip_id", "route_id", "trip_headsign"], ([id, rota, destino]) => { if (id) viagens.set(id, { rota, destino }); });
  return { rotas, viagens };
}

const chave = (s) => String(s ?? "").trim().toUpperCase();

// Sem correspondência no GTFS o veículo sai sem linha: nada é deduzido do formato do código.
export function montar(veiculos, gtfs, filtro = {}) {
  const linhas = [], posicao = new Map(), catalogo = new Map(), saida = [];
  const querLinha = chave(filtro.linha), querModo = filtro.modo === "brt" || filtro.modo === "onibus" ? filtro.modo : "";
  for (const v of veiculos) {
    const viagem = gtfs?.viagens.get(v.tripId);
    const rota = gtfs ? gtfs.rotas.get(v.routeId) ?? (v.routeId ? undefined : gtfs.rotas.get(viagem?.rota)) : undefined;
    if (rota) {
      const k = v.modo + "|" + rota.curto;
      const item = catalogo.get(k) ?? [rota.curto, v.modo, 0]; item[2]++; catalogo.set(k, item);
    }
    if (querModo && v.modo !== querModo) continue;
    if (querLinha && chave(rota?.curto) !== querLinha) continue;
    let i = -1;
    if (rota) {
      const k = v.modo + "|" + rota.curto;
      if (!posicao.has(k)) { posicao.set(k, linhas.length); linhas.push([rota.curto, rota.longo]); }
      i = posicao.get(k);
    }
    saida.push([v.id, v.modo === "brt" ? 1 : 0, i, v.lat, v.lon, v.vel, v.ts, rota ? viagem?.destino ?? "" : ""]);
  }
  return { linhas, veiculos: saida, catalogo: [...catalogo.values()].sort((a, b) => a[0].localeCompare(b[0], "pt-BR", { numeric: true })) };
}

// Uma consulta por feed a cada `ttl`, partilhada entre todos os pedidos; em falha, espera mais antes de tentar.
export function criarCache(buscar, { ttl = 25000, agora = Date.now } = {}) {
  let dado = null, erro = null, proxima = 0, emCurso = null, falhas = 0;
  return async function obter() {
    if (agora() >= proxima && !emCurso) {
      emCurso = (async () => {
        try { dado = await buscar(); erro = null; falhas = 0; proxima = agora() + ttl; }
        catch (e) {
          falhas++; erro = e?.message || "falha";
          proxima = agora() + Math.max(Number(e?.esperarMs) || 0, Math.min(300000, ttl * 2 ** (falhas - 1)));
        } finally { emCurso = null; }
      })();
    }
    if (emCurso) await emCurso;
    return { dado, erro };
  };
}
