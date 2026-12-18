/* Benchmark do OCR da FarmácIA: precisão, tempo e memória em imagens de referência geradas por canvas (sem arquivos binários).
 * Precisa de Playwright e de servidor local (python3 -m http.server 8765).
 *   node farmacia-ocr.bench.js            -> mede o estado atual e imprime a tabela
 *   node farmacia-ocr.bench.js --json     -> também grava ocr-bench-resultado.json (para comparar antes/depois)
 * Métricas: similaridade de caracteres (1 - Levenshtein/tamanho, sem caixa nem espaços repetidos), recall dos "trechos críticos"
 * (números, unidades, fórmulas, que precisam sair EXATAMENTE como no original), tempo por imagem e memória (RSS do Chrome). */
const { chromium } = require('playwright'); const { execSync } = require('child_process'); const fs = require('fs');
const URL = 'http://localhost:8765/index.html';
const CASOS = [
  { id: 'calculo', desc: 'cálculo farmacêutico (dose)', tipo: 'texto', linhas: ['Prescrição: amoxicilina 500 mg a cada 8 horas.', 'Disponível: suspensão 250 mg/5 mL.', 'Quantos mL devem ser administrados por dose?'],
    criticos: ['500 mg', '8 horas', '250 mg/5 mL'] },
  { id: 'diluicao', desc: 'diluição e concentração', tipo: 'texto', linhas: ['Diluir 20 mL de solução a 0,9% em água', 'para 250 mL. Qual a concentração final em mg/mL?'], criticos: ['20 mL', '0,9%', '250 mL', 'mg/mL'] },
  { id: 'quimica', desc: 'fórmulas com subscritos e cargas reais', tipo: 'quimica', criticos: ['H2O', 'NaCl', 'C6H12O6', 'Ca(OH)2'] },
  { id: 'tabela', desc: 'tabela com linhas de grade', tipo: 'tabela', criticos: ['Dipirona', '500 mg', '6 h', 'Paracetamol', '750 mg', '8 h'] },
  { id: 'alternativas', desc: 'questão com alternativas', tipo: 'texto', linhas: ['Questão 7. Qual o volume de soro a 0,9% para 4,5 g de NaCl?', 'a) 250 mL', 'b) 500 mL', 'c) 750 mL', 'd) 1000 mL'], criticos: ['0,9%', '4,5 g', 'NaCl', 'a)', 'b)', 'c)', 'd)', '500 mL'] },
  { id: 'inclinada8', desc: 'foto inclinada 8°', tipo: 'texto', rot: 8, linhas: ['Calcule a dose de 15 mg/kg para um paciente de 60 kg.', 'Resposta em miligramas por dose, a cada 12 horas.'], criticos: ['15 mg/kg', '60 kg', '12 horas'] },
  { id: 'inclinada15', desc: 'foto inclinada 15° com sombra', tipo: 'texto', rot: 15, sombra: true, linhas: ['Calcule a dose de 15 mg/kg para um paciente de 60 kg.', 'Resposta em miligramas por dose, a cada 12 horas.'], criticos: ['15 mg/kg', '60 kg', '12 horas'] },
  { id: 'baixares', desc: 'baixa resolução (texto de 9 px)', tipo: 'texto', px: 9, linhas: ['Dissolver 2,5 g de NaCl em 500 mL de água.', 'Qual a concentração em % (m/v)?'], criticos: ['2,5 g', 'NaCl', '500 mL'] },
  { id: 'baixaluz', desc: 'pouca luz e ruído', tipo: 'texto', escuro: true, linhas: ['Administrar 40 mg de furosemida por via oral', 'uma vez ao dia, pela manhã, durante 7 dias.'], criticos: ['40 mg', '7 dias'] }
];
const GERADOR = `window.__caso = async function (c) {
  const cv = document.createElement('canvas'), x = cv.getContext('2d'); const px = c.px || 30;
  const fundo = () => { x.fillStyle = c.escuro ? '#2b2a27' : '#fbfaf6'; x.fillRect(0, 0, cv.width, cv.height); };
  const tinta = c.escuro ? '#8d8a82' : '#1a1a1a';
  if (c.tipo === 'texto') {
    cv.width = Math.round(px * 36); cv.height = Math.round(px * (c.linhas.length * 1.7 + 1.6)); fundo(); x.fillStyle = tinta; x.font = px + 'px Arial, Helvetica, sans-serif';
    c.linhas.forEach((l, i) => x.fillText(l, px * .8, px * (1.5 + i * 1.7)));
  } else if (c.tipo === 'quimica') {
    cv.width = 1100; cv.height = 360; fundo(); x.fillStyle = tinta;
    const f = 34, sub = 22; let X = 40, Y = 70;
    const t = (s, dy, tam) => { x.font = (tam || f) + 'px Arial, Helvetica, sans-serif'; x.fillText(s, X, Y + (dy || 0)); X += x.measureText(s).width; };
    t('Reação:  2 H', 0); t('2', 9, sub); t(' + O', 0); t('2', 9, sub); t('  →  2 H', 0); t('2', 9, sub); t('O', 0);
    X = 40; Y = 150; t('Sal:  Na', 0); t('+', -14, sub); t(' + Cl', 0); t('−', -14, sub); t('  →  NaCl', 0);
    X = 40; Y = 230; t('Glicose: C', 0); t('6', 9, sub); t('H', 0); t('12', 9, sub); t('O', 0); t('6', 9, sub);
    X = 40; Y = 310; t('Base: Ca(OH)', 0); t('2', 9, sub);
  } else if (c.tipo === 'tabela') {
    cv.width = 900; cv.height = 300; fundo(); x.fillStyle = tinta; x.strokeStyle = tinta; x.lineWidth = 2; x.font = '30px Arial, Helvetica, sans-serif';
    const cols = [30, 330, 600, 870], rows = [20, 80, 150, 220, 280], dados = [['Fármaco', 'Dose', 'Intervalo'], ['Dipirona', '500 mg', '6 h'], ['Paracetamol', '750 mg', '8 h']];
    for (const r of rows) { x.beginPath(); x.moveTo(cols[0], r); x.lineTo(cols[3], r); x.stroke(); }
    for (const q of cols) { x.beginPath(); x.moveTo(q, rows[0]); x.lineTo(q, rows[3]); x.stroke(); }
    dados.forEach((l, i) => l.forEach((s, j) => x.fillText(s, cols[j] + 16, rows[i] + 48)));
  }
  let out = cv;
  if (c.sombra || c.rot || c.escuro) {
    const o = document.createElement('canvas'), w = cv.width, h = cv.height, d = Math.ceil(Math.hypot(w, h)) + 40; o.width = d; o.height = d; const y = o.getContext('2d');
    y.fillStyle = c.escuro ? '#14130f' : '#6b6a64'; y.fillRect(0, 0, d, d); y.translate(d / 2, d / 2); y.rotate((c.rot || 0) * Math.PI / 180); y.drawImage(cv, -w / 2, -h / 2);
    y.setTransform(1, 0, 0, 1, 0, 0);
    if (c.sombra) { const g = y.createLinearGradient(0, 0, d, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.5, 'rgba(0,0,0,.1)'); g.addColorStop(1, 'rgba(0,0,0,.6)'); y.fillStyle = g; y.fillRect(0, 0, d, d); }
    if (c.escuro || c.sombra) { const im = y.getImageData(0, 0, d, d), a = im.data; let s = 7; for (let i = 0; i < a.length; i += 4) { s = (s * 16807) % 2147483647; const n = ((s % 41) - 20); a[i] += n; a[i + 1] += n; a[i + 2] += n; } y.putImageData(im, 0, 0); }
    out = o;
  }
  const b = await new Promise(r => out.toBlob(r, 'image/jpeg', .85)); return new File([b], c.id + '.jpg', { type: 'image/jpeg' });
};`;
const norm = s => String(s).toLowerCase().replace(/[\u2212\u2013\u2014]/g, '-').replace(/\s+/g, ' ').trim();
function lev(a, b) { const m = a.length, n = b.length; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const q = [i]; for (let j = 1; j <= n; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[n]; }
const rssMB = () => { try { return Math.round(execSync("ps -eo rss,comm | grep -i 'chrom' | awk '{s+=$1} END {print s}'").toString().trim() / 1024); } catch (_) { return 0; } };
function referencia(c) {
  if (c.tipo === 'texto') return c.linhas.join('\n');
  if (c.tipo === 'quimica') return 'Reação: 2 H2 + O2 → 2 H2O\nSal: Na+ + Cl- → NaCl\nGlicose: C6H12O6\nBase: Ca(OH)2';
  return 'Fármaco Dose Intervalo\nDipirona 500 mg 6 h\nParacetamol 750 mg 8 h';
}
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 400, height: 820 }, serviceWorkers: 'block' });
  await ctx.route('**/*', r => /^(http:\/\/localhost|data:|blob:)/.test(r.request().url()) ? r.continue() : r.abort());
  const pg = await ctx.newPage(); await pg.addInitScript(GERADOR); await pg.addInitScript(() => { try { localStorage.setItem('planejador_onboarded_v1', '1'); } catch (_) {} });
  await pg.goto(URL); await pg.waitForTimeout(1200);
  const rss0 = rssMB();
  await pg.evaluate(async () => { await window.FarmaOCR.ler([await window.__caso({ id: 'aquecer', tipo: 'texto', linhas: ['Aquecimento do leitor'] })]); });   // carrega o motor (não entra na medição)
  const rssPronto = rssMB();
  const linhas = []; let somaSim = 0, somaCrit = 0, nCrit = 0, tempoTotal = 0;
  for (const c of CASOS) {
    const t0 = Date.now();
    const r = await pg.evaluate(async c => { const rs = await window.FarmaOCR.ler([await window.__caso(c)]); return rs[0]; }, c);
    const ms = Date.now() - t0, ref = norm(referencia(c)), got = norm(r.texto || '');
    const sim = got ? Math.max(0, 1 - lev(ref, got) / Math.max(ref.length, 1)) : 0;
    const textoCrit = (r.texto || '').replace(/\s+/g, ' ').replace(/[\u2212\u2013]/g, '-');
    const acertos = c.criticos.filter(k => textoCrit.includes(k) || (k.length > 3 && norm(textoCrit).includes(norm(k)) && false)).length;
    somaSim += sim; somaCrit += acertos; nCrit += c.criticos.length; tempoTotal += ms;
    linhas.push({ id: c.id, desc: c.desc, similaridade: +sim.toFixed(3), criticos: acertos + '/' + c.criticos.length, motivo: r.motivo || 'ok', conf: r.confianca, passadas: r.passadas, ms, texto: r.texto });
  }
  const rssFim = rssMB(); await pg.evaluate(() => window.FarmaOCR.parar()); await pg.waitForTimeout(1500); const rssLiberado = rssMB();
  console.log('\nCASO'.padEnd(14) + 'SIMILAR.  CRÍTICOS  STATUS   CONF  PASS   TEMPO   DESCRIÇÃO');
  for (const l of linhas) console.log(l.id.padEnd(13) + String(l.similaridade).padEnd(10) + l.criticos.padEnd(10) + String(l.motivo).padEnd(9) + String(l.conf).padEnd(6) + String(l.passadas).padEnd(7) + (l.ms + ' ms').padEnd(8) + l.desc);
  const res = { similaridadeMedia: +(somaSim / CASOS.length).toFixed(3), recallCriticos: +(somaCrit / nCrit).toFixed(3), tempoMedioMs: Math.round(tempoTotal / CASOS.length), memoriaMB: { chromeAntes: rss0, motorCarregado: rssPronto, apósLeituras: rssFim, apósEncerrarWorker: rssLiberado }, casos: linhas };
  console.log('\nRESUMO: similaridade média ' + res.similaridadeMedia + ' | recall de trechos críticos ' + res.recallCriticos + ' (' + somaCrit + '/' + nCrit + ') | tempo médio ' + res.tempoMedioMs + ' ms/imagem');
  console.log('MEMÓRIA (RSS de todos os processos do Chrome, MB): antes ' + rss0 + ' | com o motor carregado ' + rssPronto + ' | após leituras ' + rssFim + ' | após encerrar o Worker ' + rssLiberado);
  if (process.argv.includes('--json')) fs.writeFileSync(process.env.BENCH_OUT || 'ocr-bench-resultado.json', JSON.stringify(res, null, 1));
  await b.close();
})();
