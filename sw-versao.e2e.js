/* Offline depois de uma publicação: o Service Worker deve devolver a versão MAIS NOVA de CSS/JS, nunca uma antiga.
 * (Bug real: o offline ignorava o "?v=" e entregava a 1ª cópia guardada → CSS velho com JS novo.)
 * Roda sozinho: copia o app para uma pasta temporária, sobe um servidor na porta 8766 e usa um Chrome com SW real.
 *   node sw-versao.e2e.js   (precisa de Playwright; código 1 se algo falhar) */
const { chromium } = require('playwright'); const fs = require('fs'), cp = require('child_process'), os = require('os'), path = require('path');
const SRC = __dirname, DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-versao-')), PORT = 8766;
fs.readdirSync(SRC).forEach(f => { if (/^(node_modules|\.git|\.github)$/.test(f)) return; const s = path.join(SRC, f); if (fs.statSync(s).isFile()) fs.copyFileSync(s, path.join(DIR, f)); });
const srv = cp.spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: DIR, stdio: 'ignore' });
let ok = 0, falhas = 0; const t = (n, c, x) => { if (c) ok++; else { falhas++; console.log('FALHOU:', n, x !== undefined ? JSON.stringify(x) : ''); } };
(async () => {
  await new Promise(r => setTimeout(r, 800));
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 400, height: 800 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('planejador_onboarded_v1', '1'); } catch (_) {} });
  const pg = await ctx.newPage(), U = `http://localhost:${PORT}/index.html`;
  await pg.goto(U); await pg.evaluate(() => navigator.serviceWorker.ready); await pg.waitForTimeout(3000); await pg.reload(); await pg.waitForTimeout(800);
  const rodar = async n => { fs.appendFileSync(DIR + '/paginas.css', `\n.marcador-v${n}{color:rgb(${n},2,3)}\n`); const h = fs.readFileSync(DIR + '/index.html', 'utf8'); fs.writeFileSync(DIR + '/index.html', h.replace(/paginas\.css\?v=[^"]+/, 'paginas.css?v=T' + n)); await pg.reload(); await pg.waitForTimeout(1000); };
  const cor = n => pg.evaluate(n => { const e = document.createElement('i'); e.className = 'marcador-v' + n; document.body.appendChild(e); const c = getComputedStyle(e).color; e.remove(); return c; }, n);
  await rodar(7); await rodar(8);   // duas publicações seguidas, cada uma com "?v=" novo
  t('online: CSS da publicação 2', await cor(8) === 'rgb(8, 2, 3)');
  await ctx.setOffline(true); await pg.reload(); await pg.waitForTimeout(1000);
  t('offline: devolve a publicação MAIS NOVA do CSS', await cor(8) === 'rgb(8, 2, 3)', await cor(8));
  const chaves = await pg.evaluate(async () => { const c = await caches.open('planejador-farmacia'); return (await c.keys()).map(r => r.url).filter(u => /paginas\.css/.test(u)); });
  t('uma única cópia do CSS no cache', chaves.length === 1, chaves);
  await b.close(); srv.kill(); fs.rmSync(DIR, { recursive: true, force: true });
  console.log(`sw-versao: ${ok} ok, ${falhas} falhas`); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); srv.kill(); process.exit(1); });
