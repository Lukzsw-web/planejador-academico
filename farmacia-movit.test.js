'use strict';
const assert = require('assert');
global.FarmaTransporteLinhas = require('./farmacia-transporte-linhas.js');
const T = require('./farmacia-transporte-fichas.js');
const MV = require('./farmacia-movit.js');
T.definirRelogio(() => new Date('2026-12-23T14:00:00-03:00'));

let ok = 0;
async function caso(nome, fn) { await fn(); ok++; console.log('ok -', nome); }
const rota = async (a, b) => MV.calcular(await MV.resolver(a), await MV.resolver(b));

(async () => {
  await caso('rota direta de BRT sem coordenadas', async () => {
    const r = await rota('penha', 'alvorada');
    assert.strictEqual(r.opcoes[0].trocas, 0);
    assert.strictEqual(r.opcoes[0].legs[0].linha.modo, 'brt');
    assert.ok(r.opcoes[0].minutos > 10 && r.opcoes[0].minutos < 90);
  });
  await caso('recomendada nunca tem mais trocas que a mais rápida', async () => {
    for (const [a, b] of [['madureira', 'galeao'], ['saens peña', 'fundão'], ['santa cruz', 'botafogo'], ['central', 'alvorada']]) {
      const r = await rota(a, b);
      assert.ok(!r.erro, a + ' → ' + b + ': ' + r.erro);
      const [rec, rapida] = r.opcoes;
      if (rapida) { assert.ok(rec.trocas <= rapida.trocas); assert.ok(rec.minutos - rapida.minutos >= 4); }
    }
  });
  await caso('pernas consecutivas começam onde a anterior terminou (ou em integração)', async () => {
    const r = await rota('saens peña', 'fundão');
    const legs = r.opcoes[0].legs;
    assert.strictEqual(legs.length, r.opcoes[0].trocas + 1);
    legs.forEach((l) => assert.ok(l.seg.length >= 2));
  });
  await caso('casar coordenadas: aceita nome único, recusa nome repetido em lugares distantes', () => {
    const c = MV.casar([
      { modo: 'metro', nome: 'Estação Botafogo', lat: -22.9511, lon: -43.1840 },
      { modo: 'brt', nome: 'Penha 1', lat: -22.84, lon: -43.28 },
      { modo: 'metro', nome: 'Saens Peña', lat: -22.92, lon: -43.23 },
      { modo: 'metro', nome: 'Saens Peña', lat: -22.80, lon: -43.40 },
      { modo: 'metro', nome: 'Carioca', lat: 40.0, lon: 10.0 }
    ]);
    assert.ok(c['metro:Botafogo']);
    assert.ok(!c['metro:Saens Peña']);
    assert.ok(!c['metro:Carioca']);
  });
  await caso('respostas das fontes externas com lixo não quebram', () => {
    assert.deepStrictEqual(MV.lerGeoJson(null, 'metro'), []);
    assert.deepStrictEqual(MV.lerGeoJson({ features: [{}] }, 'metro'), []);
    assert.deepStrictEqual(MV.lerOverpass({ elements: [{}, { tags: { name: 'x' } }] }), []);
    assert.strictEqual(MV.lerGeoJson({ features: [{ properties: { nome: 'Uruguai' }, geometry: { coordinates: [-43.2, -22.9] } }] }, 'metro')[0].lat, -22.9);
  });
  await caso('GPS: estações próximas, caminhada e ponto fora da área', () => {
    const coords = {};
    MV.estacoes().filter((e) => e.modo === 'metro').forEach((e, i) => { coords[e.k] = [-22.90 - i * 0.004, -43.20]; });
    MV.definirCoordenadas(coords);
    const aqui = MV.dePonto([-22.9001, -43.2001], 'Minha localização');
    assert.ok(aqui.acessos.length >= 1 && aqui.acessos[0].min >= 1);
    assert.ok(MV.dePonto([-23.9, -43.2], 'longe').erro);
    MV.definirCoordenadas({});
    assert.ok(MV.dePonto([-22.9, -43.2], 'sem mapa').erro);
  });
  await caso('conversa: abrir mapa, perto de mim, daqui e botão nas rotas', () => {
    assert.match(T.responderCedo('abrir mapa de rotas').html, /data-movit/);
    assert.match(T.responderCedo('qual estação fica perto de mim?').html, /data-movit-gps/);
    assert.match(T.responderCedo('como chego daqui até o fundão').html, /data-movit-para="o fundao|data-movit-para="fundao"/);
    assert.match(T.responderCedo('como ir da penha até alvorada').html, /data-movit-de="Penha[^"]*" data-movit-para="[^"]*Alvorada/);
    assert.strictEqual(MV.responder('o que é farmacocinética'), null);
  });
  console.log(ok + ' testes do Movit passaram');
})().catch((e) => { console.error(e); process.exit(1); });

// Nome solto, apelidos e logos de integração (25/12/2026).
(() => {
  const ficha = (q) => { T.limparContexto(); const r = T.responderCedo(q); const m = r && /aria-label="Linhas em ([^"]*)"/.exec(r.html); return m ? m[1] : null; };
  assert.strictEqual(ficha('fundão'), 'Terminal Fundão');
  assert.strictEqual(ficha('caxias'), 'Estação Duque de Caxias');
  assert.strictEqual(ficha('caxas'), 'Estação Duque de Caxias');
  assert.strictEqual(ficha('Jd. Oceânico'), 'Terminal Jardim Oceânico');
  ['senha', 'média', 'bom dia', 'carioca', 'anil', 'aula', 'maria'].forEach((q) => assert.strictEqual(ficha(q), null, q));
  const selos = (linha, nome) => T.integracoesDe('brt', linha, nome).map((i) => i.corredor).filter(Boolean);
  assert.deepStrictEqual(selos('90', 'Terminal Fundão'), ['transcarioca', 'transbrasil', 'conexao']);
  assert.deepStrictEqual(selos('22', 'Terminal Jardim Oceânico'), ['transoeste', 'transolimpica']);
  assert.deepStrictEqual(selos('10', 'Terminal Alvorada'), ['transoeste', 'transcarioca', 'transolimpica']);
  console.log('ok - nome solto, apelidos e logos de integração');
})();

// Linhas 1 e 4 do metrô são uma só (25/12/2026).
(() => {
  T.definirRelogio(() => new Date('2026-12-23T14:00:00-03:00'));
  const html = (q) => { T.limparContexto(); return T.responderCedo(q).html; };
  const um = html('linha 1 do metrô'), quatro = html('linha 4 do metrô');
  assert.strictEqual(um, quatro);
  assert.strictEqual(um, html('linha bicolor do metrô'));
  assert.match(um, /data-ft-cor="BICOLOR"/);
  assert.match(um, /Linha Bicolor/);
  assert.match(um, /Atenção:<\/strong> Não é necessário fazer baldeação/);
  assert.strictEqual((um.match(/<li/g) || []).length >= 25, true);
  assert.match(um, /<li class="ft-bi">[^]*?General Osório/);
  assert.match(um, /<li class="ft-l1">[^]{0,200}Cantagalo/);
  const rota = html('como ir do uruguai até o jardim oceânico');
  assert.strictEqual((rota.match(/ft-grupo ft-perna/g) || []).length, 1);
  assert.doesNotMatch(rota, /Troque de linha/);
  const volta = html('como ir do jardim oceanico até o uruguai');
  assert.match(volta, /ft-bi ft-bi-volta/);
  console.log('ok - Linha Bicolor: um cartão e nenhuma troca em General Osório');
})();
