// Posições ao vivo de ônibus e BRT do Rio (SMTR / data.rio, CC BY 4.0).
// Proxy sem chave e sem banco: decodifica o GTFS-Realtime, cruza com o GTFS estático e devolve JSON compacto.
// Publicar:  supabase functions deploy veiculos-aovivo --no-verify-jwt
import { unzipSync } from "npm:fflate@0.8.2";
import { criarCache, decodificarFeed, extrair, FEEDS, GTFS_ESTATICO, indiceGtfs, montar } from "./nucleo.mjs";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, apikey, content-type",
  "access-control-allow-methods": "GET, OPTIONS",
};
const MAX_TRIPS = 30 * 1024 * 1024; // acima disso o destino da viagem fica de fora (memória da função)

async function baixar(url: string, ms: number): Promise<Uint8Array> {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms) });
  if (!r.ok) {
    const erro = new Error("HTTP " + r.status) as Error & { esperarMs?: number };
    erro.esperarMs = Number(r.headers.get("retry-after")) * 1000 || (r.status === 429 ? 60000 : 0);
    throw erro;
  }
  return new Uint8Array(await r.arrayBuffer());
}

const feed = (modo: "brt" | "onibus") => criarCache(async () => {
  return decodificarFeed(await baixar(FEEDS[modo], 12000));
});
const feeds = { brt: feed("brt"), onibus: feed("onibus") };

const gtfs = criarCache(async () => {
  const zip = await baixar(GTFS_ESTATICO, 45000);
  const arquivos = unzipSync(zip, {
    filter: (f: { name: string; originalSize: number }) =>
      /(^|\/)routes\.txt$/.test(f.name) || (/(^|\/)trips\.txt$/.test(f.name) && f.originalSize <= MAX_TRIPS),
  });
  const ler = (nome: string) => {
    const k = Object.keys(arquivos).find((n) => n === nome || n.endsWith("/" + nome));
    return k ? new TextDecoder().decode(arquivos[k]) : "";
  };
  const indice = indiceGtfs(ler("routes.txt"), ler("trips.txt"));
  if (!indice.rotas.size) throw new Error("GTFS estático sem linhas");
  return indice;
}, { ttl: 24 * 3600 * 1000 });

function responder(req: Request, corpo: unknown, status = 200) {
  const headers: Record<string, string> = { ...CORS, "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
  let body: BodyInit = JSON.stringify(corpo);
  if (/\bgzip\b/.test(req.headers.get("accept-encoding") || "")) {
    body = new Blob([body]).stream().pipeThrough(new CompressionStream("gzip"));
    headers["content-encoding"] = "gzip";
  }
  return new Response(body, { status, headers });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "GET") return responder(req, { erro: "Método não permitido." }, 405);
  const q = new URL(req.url).searchParams;

  // O GTFS é grande: o pedido espera até 6 s e, se não der, segue sem os nomes das linhas.
  const carga = gtfs();
  (globalThis as any).EdgeRuntime?.waitUntil(carga);
  const [estatico, brt, onibus] = await Promise.all([
    Promise.race([carga, new Promise<null>((r) => setTimeout(() => r(null), 6000))]),
    feeds.brt(), feeds.onibus(),
  ]);

  const agora = Math.floor(Date.now() / 1000);
  const estado: Record<string, unknown> = {};
  const todos: unknown[] = [];
  for (const [modo, r] of [["brt", brt], ["onibus", onibus]] as const) {
    const lido = r.dado ? extrair(r.dado, modo, agora) : null;
    estado[modo] = { horario: lido?.horario ?? null, erro: r.erro, total: lido?.veiculos.length ?? 0, fora: lido?.fora ?? null };
    if (lido) todos.push(...lido.veiculos);
  }
  const indice = estatico?.dado ?? null;
  return responder(req, {
    agora,
    feeds: estado,
    gtfs: indice ? "ok" : estatico === null ? "carregando" : "indisponivel",
    ...montar(todos as any[], indice, { modo: q.get("modo") ?? "", linha: (q.get("linha") ?? "").slice(0, 12) }),
  }, !brt.dado && !onibus.dado ? 503 : 200);
});
