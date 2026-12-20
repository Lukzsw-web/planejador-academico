/* Descoberta do relatório público do Power BI (Mobilidade/Transporte).
 *
 * O que faz: abre o relatório num Chromium, percorre todas as páginas do relatório e
 * grava, SEM interpretar, tudo o que o próprio relatório pede ao Power BI:
 *   - modelsAndExtensions / conceptualschema  -> tabelas, colunas e medidas do modelo
 *   - exploration                              -> páginas, filtros e definição dos visuais
 *   - querydata                                -> consultas reais e respostas (dados)
 *
 * Não escreve nada fora de ./powerbi-descoberta e não envia dados a lugar nenhum.
 * Status: ainda NÃO foi executado contra o relatório real (o ambiente onde foi escrito
 * não alcança o Power BI). A primeira execução serve justamente para validar isto. */
'use strict';

const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const URL_RELATORIO = process.env.POWERBI_URL;
const SAIDA = path.resolve(process.env.SAIDA || 'powerbi-descoberta');
const MAX_CORPO = 25 * 1024 * 1024;
const ESPERA_PAGINA_MS = 20000;

const INTERESSANTES = [
  'modelsAndExtensions', 'conceptualschema', 'exploration', 'querydata', 'resourcekey', 'routing/cluster'
];

const capturas = [];
let contador = 0;

function interessante(url) {
  return /powerbi\.com|analysis\.windows\.net|pbidedicated\.windows\.net/i.test(url) &&
    INTERESSANTES.some(function (k) { return url.indexOf(k) !== -1; });
}

function nomeSeguro(s) {
  return String(s).replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 60);
}

function achar(obj, chave, saida) {
  if (!obj || typeof obj !== 'object') return saida;
  if (Array.isArray(obj)) { obj.forEach(function (x) { achar(x, chave, saida); }); return saida; }
  Object.keys(obj).forEach(function (k) {
    if (k === chave && Array.isArray(obj[k])) saida.push(obj[k]);
    achar(obj[k], chave, saida);
  });
  return saida;
}

async function registrar(resp, rotulo) {
  const url = resp.url();
  if (!interessante(url)) return;
  const req = resp.request();
  const n = ++contador;
  const base = String(n).padStart(3, '0') + '_' + nomeSeguro(rotulo) + '_' + nomeSeguro(url.split('?')[0].split('/').slice(-2).join('_'));
  const item = { n: n, rotulo: rotulo, url: url, metodo: req.method(), status: resp.status(), arquivo: base };
  try {
    const post = req.postData();
    if (post) fs.writeFileSync(path.join(SAIDA, base + '.requisicao.json'), post);
    const corpo = await resp.body();
    if (corpo.length > MAX_CORPO) { item.aviso = 'corpo maior que o limite; não gravado (' + corpo.length + ' bytes)'; }
    else fs.writeFileSync(path.join(SAIDA, base + '.resposta.json'), corpo);
    item.bytes = corpo.length;
  } catch (e) {
    item.erro = String(e && e.message || e);
  }
  capturas.push(item);
}

async function abrir(browser, url, rotulo) {
  const ctx = await browser.newContext({ locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', viewport: { width: 1600, height: 1000 } });
  const page = await ctx.newPage();
  const pend = [];
  page.on('response', function (r) { pend.push(registrar(r, rotulo)); });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  try { await page.waitForLoadState('networkidle', { timeout: 60000 }); } catch (_) {}
  await page.waitForTimeout(ESPERA_PAGINA_MS);
  await Promise.all(pend);
  return { ctx: ctx, page: page };
}

async function main() {
  if (!URL_RELATORIO) throw new Error('Defina POWERBI_URL.');
  fs.mkdirSync(SAIDA, { recursive: true });
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const paginas = [];
  try {
    // 1) Primeira página: captura modelo, definição do relatório e consultas.
    const a = await abrir(browser, URL_RELATORIO, 'inicial');
    await a.page.screenshot({ path: path.join(SAIDA, 'inicial.png'), fullPage: false });
    await a.ctx.close();

    // 2) Descobre as páginas do relatório a partir da definição capturada.
    capturas.filter(function (c) { return c.url.indexOf('exploration') !== -1 && c.arquivo; }).forEach(function (c) {
      try {
        const j = JSON.parse(fs.readFileSync(path.join(SAIDA, c.arquivo + '.resposta.json'), 'utf8'));
        achar(j, 'sections', []).forEach(function (arr) {
          arr.forEach(function (s) {
            if (s && s.name && paginas.every(function (p) { return p.name !== s.name; })) {
              paginas.push({ name: s.name, displayName: s.displayName || '' });
            }
          });
        });
      } catch (_) {}
    });

    // 3) Abre cada página pelo nome interno e captura as consultas dela.
    for (const p of paginas) {
      const sep = URL_RELATORIO.indexOf('?') === -1 ? '?' : '&';
      const alvo = URL_RELATORIO + sep + 'pageName=' + encodeURIComponent(p.name);
      const b = await abrir(browser, alvo, 'pagina_' + (p.displayName || p.name));
      await b.page.screenshot({ path: path.join(SAIDA, 'pagina_' + nomeSeguro(p.displayName || p.name) + '.png') });
      await b.ctx.close();
    }
  } finally {
    await browser.close();
  }

  const resumo = {
    geradoEm: new Date().toISOString(),
    paginasEncontradas: paginas,
    totalCapturas: capturas.length,
    capturas: capturas
  };
  fs.writeFileSync(path.join(SAIDA, 'resumo.json'), JSON.stringify(resumo, null, 2));
  console.log('Páginas encontradas: ' + paginas.length);
  console.log('Respostas capturadas: ' + capturas.length);
  if (!paginas.length) console.log('AVISO: nenhuma página foi extraída da definição do relatório; confira resumo.json e as capturas.');
  if (!capturas.some(function (c) { return c.url.indexOf('querydata') !== -1; })) {
    console.log('AVISO: nenhuma consulta querydata foi capturada.');
    process.exitCode = 2;
  }
}

main().catch(function (e) { console.error(e); process.exit(1); });
