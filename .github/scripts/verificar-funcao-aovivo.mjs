// Chama a função publicada duas vezes (a primeira pode ainda estar carregando o GTFS) e resume a resposta.
const URL_FUNCAO = "https://tbmjgnaaehyqbridlqil.supabase.co/functions/v1/veiculos-aovivo";
let ok = false;
for (const consulta of ["?modo=brt", "?modo=brt", "", ""]) {
  const inicio = Date.now();
  try {
    const r = await fetch(URL_FUNCAO + consulta, { signal: AbortSignal.timeout(60000) });
    const texto = await r.text();
    let d = null;
    try { d = JSON.parse(texto); } catch { /* resposta de erro do próprio Supabase */ }
    const resumo = d?.veiculos
      ? `gtfs=${d.gtfs}, veículos=${d.veiculos.length}, sem linha=${d.veiculos.filter((v) => v[2] < 0).length}, feeds=${JSON.stringify(d.feeds)}`
      : texto.slice(0, 300);
    console.log(`::notice::função ${consulta || "(todos)"}: HTTP ${r.status} em ${Date.now() - inicio} ms, ${texto.length} caracteres. ${resumo}`);
    if (r.ok && d?.veiculos?.length) ok = true;
  } catch (e) {
    console.log(`::notice::função ${consulta || "(todos)"}: ${e.message}`);
  }
  await new Promise((r) => setTimeout(r, 15000));
}
if (!ok) process.exit(1);
