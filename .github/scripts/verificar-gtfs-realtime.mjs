// Confere os feeds reais: acesso, CORS, correspondência com o GTFS estático e unidade da velocidade.
// Uso: npm install gtfs-realtime-bindings@1.1.1 fflate@0.8.2 && node .github/scripts/verificar-gtfs-realtime.mjs
// Os resultados saem também como anotações (::notice::), visíveis na página da execução.
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { FEEDS, GTFS_ESTATICO, decodificarFeed, extrair, indiceGtfs, montar } from "../../supabase/functions/veiculos-aovivo/nucleo.mjs";

const log = console.log;
console.log = (t) => log("::notice::" + t);
const require = createRequire(pathToFileURL(process.cwd() + "/"));
const Gtfs = require("gtfs-realtime-bindings");
const { unzipSync } = require("fflate");

async function baixar(url) {
  const r = await fetch(url, { headers: { origin: "https://lukzsw-web.github.io" }, signal: AbortSignal.timeout(90000) });
  if (!r.ok) throw new Error(url + " respondeu HTTP " + r.status);
  return { cors: r.headers.get("access-control-allow-origin"), bytes: new Uint8Array(await r.arrayBuffer()) };
}
const ler = async (modo) => {
  const { cors, bytes } = await baixar(FEEDS[modo]);
  const agora = Date.now() / 1000;
  const r = extrair(decodificarFeed(bytes), modo, agora);
  // O leitor próprio da função precisa dar o mesmo resultado que a biblioteca oficial.
  const oficial = extrair(Gtfs.transit_realtime.FeedMessage.decode(bytes), modo, agora);
  if (JSON.stringify(r.veiculos) !== JSON.stringify(oficial.veiculos)) throw new Error(modo + ": leitor próprio diverge da biblioteca oficial");
  console.log(`${modo}: ${bytes.length} bytes, CORS=${cors ?? "ausente"}, ${r.veiculos.length} veículos, descartados=${JSON.stringify(r.fora)}`);
  return r.veiculos;
};

const zip = (await baixar(GTFS_ESTATICO)).bytes;
const arq = unzipSync(zip, { filter: (f) => /(^|\/)(routes|trips)\.txt$/.test(f.name) });
for (const [nome, dados] of Object.entries(arq)) console.log(`GTFS ${nome}: ${(dados.length / 1048576).toFixed(1)} MB`);
const texto = (n) => new TextDecoder().decode(arq[Object.keys(arq).find((k) => k.endsWith(n))] ?? new Uint8Array());
const indice = indiceGtfs(texto("routes.txt"), texto("trips.txt"));

const antes = [...await ler("brt"), ...await ler("onibus")];
const m = montar(antes, indice);
const semLinha = m.veiculos.filter((v) => v[2] < 0).length;
console.log(`sem linha correspondente: ${semLinha} de ${m.veiculos.length}`);

// Velocidade: compara o valor publicado com o deslocamento entre duas leituras.
await new Promise((r) => setTimeout(r, 60000));
const depois = new Map([...await ler("brt"), ...await ler("onibus")].map((v) => [v.id, v]));
const razoes = [];
for (const a of antes) {
  const b = depois.get(a.id);
  if (!b || b.ts - a.ts < 20 || !a.vel || !b.vel) continue;
  const metros = Math.hypot((b.lat - a.lat) * 111195, (b.lon - a.lon) * 102400);
  const kmh = metros / (b.ts - a.ts) * 3.6;
  if (kmh > 8) razoes.push((a.vel + b.vel) / 2 / kmh);
}
razoes.sort((x, y) => x - y);
const med = razoes[Math.floor(razoes.length / 2)];
console.log(razoes.length < 30 ? "velocidade: amostra pequena demais"
  : `velocidade: publicado / observado (mediana) = ${med.toFixed(2)} em ${razoes.length} veículos. Já convertida para km/h: o esperado é perto de 1.`);
