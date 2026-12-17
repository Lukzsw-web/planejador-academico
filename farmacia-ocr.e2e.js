/* Teste de ponta a ponta da leitura de imagens (motor WebAssembly real, no Chrome).
 * Precisa de Playwright e de um servidor na raiz do projeto:  python3 -m http.server 8765   e depois   node farmacia-ocr.e2e.js
 * As imagens são geradas dentro da página (canvas): nenhum arquivo de imagem é necessário. Sai com código 1 se algo falhar. */
const { chromium } = require('playwright');
const URL = 'http://localhost:8765/index.html';
let ok = 0, falhas = 0;
function T(nome, cond, extra) { if (cond) ok++; else { falhas++; console.log('FALHOU:', nome, extra !== undefined ? '\n   ' + JSON.stringify(extra).slice(0, 300) : ''); } }

// gera imagens de teste no navegador
const GERADOR = `window.__img = async function (kind) {
  const ENUN = ['Questão 3. Um farmacêutico precisa preparar 250 mL de solução', 'de NaCl a 0,9%. Qual a massa de NaCl necessária, em gramas?'];
  const c = document.createElement('canvas'), x = c.getContext('2d'); let tipo = 'image/png', q;
  const texto = (linhas, px, cor, x0, y0, lh) => { x.fillStyle = cor; x.font = px + 'px Arial, Helvetica, sans-serif'; linhas.forEach((t, i) => x.fillText(t, x0, y0 + i * lh)); };
  if (kind === 'enunciado') { c.width = 1000; c.height = 240; x.fillStyle = '#fff'; x.fillRect(0, 0, 1000, 240); texto(ENUN, 30, '#111', 40, 90, 54); }
  else if (kind === 'foto') {
    c.width = 1100; c.height = 420; x.fillStyle = '#555'; x.fillRect(0, 0, 1100, 420); x.save(); x.translate(550, 210); x.rotate(2.2 * Math.PI / 180); x.translate(-450, -140);
    const g = x.createLinearGradient(0, 0, 900, 0); g.addColorStop(0, '#f2efe6'); g.addColorStop(.55, '#d6d2c6'); g.addColorStop(1, '#9d9a90'); x.fillStyle = g; x.fillRect(0, 0, 900, 280);
    texto(ENUN, 27, '#222', 30, 100, 54); x.restore();
    const d = x.getImageData(0, 0, c.width, c.height); for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() * 28 - 14) | 0; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } x.putImageData(d, 0, 0); tipo = 'image/jpeg'; q = .5;
  } else if (kind === 'sombra') {
    c.width = 1100; c.height = 220; const g = x.createLinearGradient(0, 0, 1100, 0); g.addColorStop(0, '#efeadc'); g.addColorStop(.38, '#e4dfd0'); g.addColorStop(.52, '#5b594f'); g.addColorStop(1, '#4a483f'); x.fillStyle = g; x.fillRect(0, 0, 1100, 220);
    texto(['Questão 5. A dose de um fármaco é 15 mg/kg. Para um paciente de 60 kg,', 'quantos miligramas devem ser administrados por dia, em três tomadas?'], 27, '#222', 40, 80, 54); tipo = 'image/jpeg'; q = .6;
  } else if (kind === 'slide') {
    c.width = 1280; c.height = 520; x.fillStyle = '#102a43'; x.fillRect(0, 0, 1280, 520); texto(['Farmacocinética'], 54, '#fff', 90, 120, 0);
    texto(['•  Absorção e distribuição', '•  Metabolismo hepático', '•  Excreção renal'], 36, '#fff', 90, 220, 58);
  } else if (kind === 'vazio') { c.width = 800; c.height = 500; const g = x.createLinearGradient(0, 0, 800, 500); g.addColorStop(0, '#22cc77'); g.addColorStop(.6, '#2277cc'); g.addColorStop(1, '#cc7722'); x.fillStyle = g; x.fillRect(0, 0, 800, 500); }
  else if (kind === 'borrada') { c.width = 320; c.height = 90; x.fillStyle = '#fff'; x.fillRect(0, 0, 320, 90); x.filter = 'blur(2.2px)'; texto(['Um farmacêutico precisa preparar', '250 mL de solução de NaCl'], 13, '#777', 10, 28, 20); }
  const b = await new Promise(r => c.toBlob(r, tipo, q)); return new File([b], kind + (tipo === 'image/jpeg' ? '.jpg' : '.png'), { type: tipo });
};`;

async function abrir(ctx, opcoes) {
  const pg = await ctx.newPage(); pg.on('pageerror', e => { if (/importScripts/.test(e.message)) return; falhas++; console.log('ERRO NA PÁGINA:', e.message); });
  await pg.addInitScript(() => { try { localStorage.setItem('farmacia_nome', 'Teste'); localStorage.setItem('planejador_onboarded_v1', '1'); } catch (_) {} });
  await pg.addInitScript(GERADOR);
  await pg.goto(URL); await pg.waitForTimeout(1500);
  if (!(opcoes && opcoes.semChat)) { await pg.click('#bottom-nav-farmacia'); await pg.waitForTimeout(1200); for (const q of ['Maria', 'ela']) { await pg.evaluate(q => window.FarmacIA.ask(q), q); await pg.waitForTimeout(700); } }
  return pg;
}
const ler = (pg, kinds, extra) => pg.evaluate(async ([kinds, extra]) => { const fs = []; for (const k of kinds) fs.push(k === 'corrompido' ? new File([new Uint8Array([1, 2, 3, 4, 5])], 'x.png', { type: 'image/png' }) : await window.__img(k)); return await window.FarmaOCR.ler(fs, extra || {}); }, [kinds, extra]);
async function enviarPeloChat(pg, kinds, texto) {   // anexa pelo input real e envia pelo botão; mais de 1 arquivo não passa pelo editor de imagem
  const arqs = await pg.evaluate(async (kinds) => { const o = []; for (const k of kinds) { const f = await window.__img(k); o.push({ name: f.name, mimeType: f.type, buffer: Array.from(new Uint8Array(await f.arrayBuffer())) }); } return o; }, kinds);
  await pg.evaluate(() => window.FarmacIA.reset()); await pg.waitForTimeout(300);
  await pg.setInputFiles('#farma-file-fotos', arqs.map(a => ({ name: a.name, mimeType: a.mimeType, buffer: Buffer.from(a.buffer) })));
  if (kinds.length === 1) { await pg.waitForSelector('.fed-ok', { timeout: 8000 }); await pg.waitForTimeout(600); await pg.click('.fed-ok'); }
  await pg.waitForFunction(n => document.querySelectorAll('#farma-anexos .farma-anexo').length >= n, kinds.length, { timeout: 8000 });
  if (texto) await pg.fill('#farma-input', texto);
  await pg.click('#farma-send');
  await pg.waitForFunction(() => !window.FarmacIA.ocupado(), null, { timeout: 90000, polling: 200 }); await pg.waitForTimeout(300);
  return pg.evaluate(() => { const m = [...document.querySelectorAll('#farma-messages .farma-msg.is-bot')], u = m[m.length - 1]; return { txt: u.innerText.replace(/\s+/g, ' '), lido: !!u.querySelector('.farma-lido'), chips: [...document.querySelectorAll('#farma-chips button, .farma-chips button')].map(x => x.innerText) }; });
}

(async () => {
  const b = await chromium.launch(); const externos = [];
  // ---------- 1. leitura (API) e nenhuma requisição para fora ----------
  const ctx = await b.newContext({ viewport: { width: 400, height: 820 }, serviceWorkers: 'block' });
  await ctx.route('**/*', r => { const u = r.request().url(); if (/^(http:\/\/localhost|data:|blob:)/.test(u)) r.continue(); else { externos.push(u); r.abort(); } });
  const pg = await abrir(ctx);
  T('FarmaOCR.disponivel() no Chrome', await pg.evaluate(() => window.FarmaOCR.disponivel()) === true);
  const nExt0 = externos.length;
  let r = (await ler(pg, ['enunciado']))[0];
  T('enunciado limpo: lido', r.ok && /Qual a massa de NaCl/.test(r.texto) && /0,9\s?%/.test(r.texto) && /250 mL/.test(r.texto), r);
  r = (await ler(pg, ['foto']))[0];
  T('foto com sombra, rotação e ruído: lida', r.ok && /250 mL/.test(r.texto) && /NaCl/.test(r.texto) && /massa/.test(r.texto), r);
  r = (await ler(pg, ['sombra']))[0];
  T('sombra forte: lê a página inteira, não só a metade clara', /quantos miligramas/.test(r.texto) && /60 kg/.test(r.texto), r);
  r = (await ler(pg, ['slide']))[0];
  T('slide escuro: lido, com marcadores removidos', /Farmacocinética/.test(r.texto) && /Absorção/.test(r.texto) && /Excreção renal/.test(r.texto) && !/^(e|\*|•)\s/m.test(r.texto), r);
  r = (await ler(pg, ['vazio']))[0];
  T('imagem sem texto: reconhecida como vazia', !r.ok && r.motivo === 'sem-texto', r);
  r = (await ler(pg, ['borrada']))[0];
  T('imagem borrada: não finge que leu', !r.ok && /^(baixa|ilegivel|sem-texto)$/.test(r.motivo), r);
  r = (await ler(pg, ['corrompido']))[0];
  T('arquivo que não é imagem: motivo "formato"', !r.ok && r.motivo === 'formato', r);
  T('lista vazia', (await ler(pg, [])).length === 0);
  T('no máximo 3 imagens por envio', (await ler(pg, ['enunciado', 'enunciado', 'enunciado', 'enunciado'])).length === 3);
  const prog = await pg.evaluate(async () => { const ev = []; await window.FarmaOCR.ler([await window.__img('enunciado')], { aoProgresso: p => ev.push(p.etapa + ':' + Math.round(p.fracao * 100)) }); return ev; });
  T('progresso informado e termina em "lendo"', prog.length > 0 && /^lendo:/.test(prog[prog.length - 1]), prog.slice(-3));
  T('nenhuma requisição saiu do aparelho durante as leituras', externos.length === nExt0, externos.slice(nExt0));

  // ---------- 2. dentro do chat, como o aluno usa ----------
  let c = await enviarPeloChat(pg, ['enunciado']);
  T('chat: mostra o que leu', c.lido && /LI NA IMAGEM/i.test(c.txt) && /250 mL/.test(c.txt), c.txt);
  T('chat: pede para conferir números', /Confira se os números/.test(c.txt), c.txt);
  T('chat: a leitura vira pergunta e é resolvida pelo motor de problemas', /solução percentual|0,9 ?%/i.test(c.txt) && /DESENVOLVIMENTO|Dados/i.test(c.txt), c.txt);
  c = await enviarPeloChat(pg, ['sombra']);
  T('chat: imagem de dose é lida e resolvida', c.lido && /15 mg\/kg/.test(c.txt) && /(900|dose)/i.test(c.txt), c.txt);
  c = await enviarPeloChat(pg, ['slide', 'enunciado']);
  T('chat: duas imagens de uma vez', c.lido && /Farmacocinética/.test(c.txt) && /NaCl/.test(c.txt), c.txt);
  c = await enviarPeloChat(pg, ['vazio']);
  T('chat: imagem sem texto explica o limite com honestidade', !c.lido && /Não achei texto legível/.test(c.txt) && /não interpreto desenhos/.test(c.txt), c.txt);
  c = await enviarPeloChat(pg, ['vazio'], 'o que é farmacocinética?');
  T('chat: pergunta escrita é respondida mesmo se a imagem não tiver texto', /Não achei texto legível/.test(c.txt) && /Farmacocinética/.test(c.txt), c.txt);
  // texto incerto: não responde em cima de palpite, mostra para conferir e oferece usar
  await pg.evaluate(() => { window.__lerReal = window.FarmaOCR.ler; window.FarmaOCR.ler = async () => [{ nome: 'x', ok: false, motivo: 'baixa', texto: 'Calcule 5 mg de dose', confianca: 50 }]; });
  c = await enviarPeloChat(pg, ['enunciado']);
  T('chat: leitura incerta é mostrada para conferir, sem responder em cima dela', c.lido && /pouca certeza/.test(c.txt) && c.chips.some(t => /Usar este texto/.test(t)) && !/DESENVOLVIMENTO/.test(c.txt), { t: c.txt, chips: c.chips });
  await pg.evaluate(() => { window.FarmaOCR.ler = window.__lerReal; });
  await ctx.close();

  // ---------- 3. falha de rede ao baixar o motor, e recuperação ----------
  const ctx2 = await b.newContext({ viewport: { width: 400, height: 820 }, serviceWorkers: 'block' });
  let bloquear = true;
  await ctx2.route(/tesseract-core|por\.traineddata/, r => bloquear ? r.abort() : r.continue());
  const p2 = await abrir(ctx2);
  r = (await ler(p2, ['enunciado']))[0];
  T('sem o motor (rede): motivo "rede"', !r.ok && r.motivo === 'rede', r);
  c = await enviarPeloChat(p2, ['enunciado']);
  T('chat: sem rede explica e diz que só precisa na primeira vez', /Não consegui carregar o leitor de imagens/.test(c.txt) && /só na primeira vez/.test(c.txt), c.txt);
  bloquear = false;
  r = (await ler(p2, ['enunciado']))[0];
  T('depois que a rede volta, a próxima leitura funciona (sem recarregar a página)', r.ok && /NaCl/.test(r.texto), r);
  await ctx2.close();

  // ---------- 4. offline de verdade: Service Worker guarda o motor na primeira leitura ----------
  const ctx3 = await b.newContext({ viewport: { width: 400, height: 820 } });
  const p3 = await ctx3.newPage(); p3.on('pageerror', e => { falhas++; console.log('ERRO NA PÁGINA (offline):', e.message); });
  await p3.addInitScript(GERADOR);
  await p3.addInitScript(() => { try { localStorage.setItem('farmacia_nome', 'Teste'); localStorage.setItem('planejador_onboarded_v1', '1'); } catch (_) {} });
  await p3.goto(URL); await p3.evaluate(() => navigator.serviceWorker.ready); await p3.waitForTimeout(2500);
  await p3.reload(); await p3.waitForTimeout(1500);
  T('Service Worker controla a página', await p3.evaluate(() => !!navigator.serviceWorker.controller));
  r = (await ler(p3, ['enunciado']))[0];
  T('primeira leitura (online) funciona', r.ok, r);
  const guardados = await p3.evaluate(async () => { const o = {}; for (const f of ['tesseract-ocr.min.js', 'tesseract-ocr-worker.min.js', 'por.traineddata']) o[f] = !!(await caches.match('./' + f)); o.core = !!(await caches.match('./tesseract-core-simd-lstm.wasm.js')) || !!(await caches.match('./tesseract-core-lstm.wasm.js')); return o; });
  T('o motor e o idioma ficaram no cache do aparelho', Object.values(guardados).every(Boolean), guardados);
  await ctx3.setOffline(true);
  await p3.reload(); await p3.waitForTimeout(2000);
  r = (await ler(p3, ['enunciado']))[0];
  T('OFFLINE: lê a imagem sem nenhuma rede', r.ok && /Qual a massa de NaCl/.test(r.texto), r);
  await ctx3.close();

  console.log('e2e leitura de imagens: ' + ok + ' ok, ' + falhas + ' falhas, de ' + (ok + falhas));
  await b.close(); process.exit(falhas ? 1 : 0);
})().catch(e => { console.log('ERRO NO TESTE:', e.message); process.exit(1); });
