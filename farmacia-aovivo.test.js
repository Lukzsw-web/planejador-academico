'use strict';
const assert = require('assert');
const A = require('./farmacia-aovivo.js');
global.FarmaTransporteLinhas = require('./farmacia-transporte-linhas.js');
require('./farmacia-transporte-fichas.js');
const MV = require('./farmacia-movit.js');

let ok = 0;
function caso(nome, fn) { return Promise.resolve().then(fn).then(() => { ok++; console.log('ok -', nome); }); }
const AGORA = 1798329600;
const ent = (id, extra = {}, pos = {}) => ({ id, vehicle: Object.assign({
  vehicle: { id }, timestamp: AGORA - 20, trip: { routeId: 'R1', tripId: 'T1' },
  position: Object.assign({ latitude: -22.9, longitude: -43.2 }, pos) }, extra) });

(async () => {
  const N = await import('./supabase/functions/veiculos-aovivo/nucleo.mjs');
  const gtfs = N.indiceGtfs('\uFEFFroute_id,route_short_name,route_long_name\r\nR1,474,"Jacaré - ""Jardim"", Alah"\r\nR2,50,Centro\r\n',
    'route_id,trip_id,trip_headsign\nR1,T1,Jardim de Alah\n');

  await caso('velocidade: m/s do feed vira km/h, ausente vira nula, absurda é descartada', () => {
    const r = N.extrair({ entity: [ent('a', {}, { speed: 10 }), ent('b'), ent('c', {}, { speed: 90 }), ent('d', {}, { speed: 0 })] }, 'onibus', AGORA);
    assert.deepStrictEqual(r.veiculos.map((v) => v.vel), [36, null, null, 0]);
  });
  await caso('posição antiga, futura, sem horário ou fora do Rio não é enviada', () => {
    const r = N.extrair({ entity: [ent('velho', { timestamp: AGORA - 3600 }), ent('futuro', { timestamp: AGORA + 3600 }), ent('sem', { timestamp: 0 }),
      ent('zero', {}, { latitude: 0, longitude: 0 }), ent('bom')] }, 'brt', AGORA);
    assert.deepStrictEqual(r.veiculos.map((v) => v.id), ['bom']);
    assert.deepStrictEqual(r.fora, { semHorario: 2, antigas: 1, semPosicao: 1 });
  });
  await caso('veículo repetido fica com a posição mais nova', () => {
    const r = N.extrair({ entity: [ent('a', { timestamp: AGORA - 100 }), ent('a', { timestamp: AGORA - 10 }), ent('a', { timestamp: AGORA - 50 })] }, 'onibus', AGORA);
    assert.strictEqual(r.veiculos.length, 1); assert.strictEqual(r.veiculos[0].ts, AGORA - 10);
  });
  await caso('sem correspondência no GTFS não há número de linha inventado', () => {
    const lidos = N.extrair({ entity: [ent('a'), ent('b', { trip: { routeId: 'O0804AAA0A0' } })] }, 'onibus', AGORA).veiculos;
    const m = N.montar(lidos, gtfs);
    assert.deepStrictEqual(m.linhas, [['474', 'Jacaré - "Jardim", Alah']]);
    assert.strictEqual(m.veiculos[1][2], -1);
    assert.strictEqual(m.veiculos[0][7], 'Jardim de Alah');
    assert.strictEqual(N.montar(lidos, null).veiculos[0][2], -1);
  });
  await caso('sem route_id a linha vem da viagem', () => {
    const lidos = N.extrair({ entity: [ent('a', { trip: { tripId: 'T1' } })] }, 'onibus', AGORA).veiculos;
    assert.strictEqual(N.montar(lidos, gtfs).linhas[0][0], '474');
  });
  await caso('filtros por modalidade e linha; catálogo continua completo', () => {
    const lidos = [...N.extrair({ entity: [ent('o')] }, 'onibus', AGORA).veiculos,
      ...N.extrair({ entity: [ent('b', { trip: { routeId: 'R2' } })] }, 'brt', AGORA).veiculos];
    assert.deepStrictEqual(N.montar(lidos, gtfs, { modo: 'brt' }).veiculos.map((v) => v[0]), ['b']);
    assert.deepStrictEqual(N.montar(lidos, gtfs, { linha: '474' }).veiculos.map((v) => v[0]), ['o']);
    assert.strictEqual(N.montar(lidos, gtfs, { linha: '999' }).veiculos.length, 0);
    assert.strictEqual(N.montar(lidos, gtfs, { linha: '999' }).catalogo.length, 2);
  });
  await caso('cache: uma consulta por janela, compartilhada; falha espera mais e guarda o último dado', async () => {
    let t = 0, n = 0, falhar = false;
    const obter = N.criarCache(async () => { n++; if (falhar) throw new Error('HTTP 429'); return n; }, { ttl: 25000, agora: () => t });
    await Promise.all(Array.from({ length: 150 }, obter));
    assert.strictEqual(n, 1);
    t = 24000; await obter(); assert.strictEqual(n, 1);
    falhar = true; t = 26000; let r = await obter();
    assert.deepStrictEqual(r, { dado: 1, erro: 'HTTP 429' });
    t = 50000; await obter(); assert.strictEqual(n, 2);
    t = 51001; await obter(); assert.strictEqual(n, 3);
    t = 90000; await obter(); assert.strictEqual(n, 3);   // segunda falha: 50 s de espera
  });
  await caso('no app: posição some depois de 10 min e avisos aparecem quando a fonte para', () => {
    const d = { agora: AGORA, linhas: [['474', '']], veiculos: [['a', 0, 0, -22.9, -43.2, 30, AGORA - 20, '']], gtfs: 'ok',
      feeds: { onibus: { horario: AGORA - 10 }, brt: { horario: AGORA - 10 } } };
    const l = A.ler(d);
    assert.strictEqual(A.visiveis(l, AGORA + 500, '', '474').length, 1);
    assert.strictEqual(A.visiveis(l, AGORA + 700, '', '').length, 0);
    assert.strictEqual(A.visiveis(l, AGORA, 'brt', '').length, 0);
    assert.deepStrictEqual(A.avisos(d, AGORA, '', ''), []);
    assert.match(A.avisos(d, AGORA + 300, '', 'brt')[0], /desatualizadas/);
    assert.match(A.avisos(d, AGORA, 'Sem internet.', '')[0], /últimas posições/);
    assert.throws(() => A.ler({ erro: 'x' }));
  });
  await caso('dados de um filtro não respondem por outro (nada de "nenhum veículo" falso)', () => {
    assert.ok(A.cobre({ modo: '', linha: '' }, 'brt', '50'));
    assert.ok(!A.cobre({ modo: '', linha: '474' }, '', '50'));
    assert.ok(!A.cobre({ modo: 'brt', linha: '' }, '', ''));
    assert.ok(!A.cobre(null, '', ''));
  });
  await caso('conversa: reconhece pedido ao vivo sem roubar outras perguntas', () => {
    const h = (t) => (MV.responder(t) || { html: '' }).html;
    assert.match(h('cadê o ônibus 474?'), /data-aovivo-linha="474" data-aovivo-modo="onibus"/);
    assert.match(h('BRT 50 ao vivo'), /data-aovivo-linha="50" data-aovivo-modo="brt"/);
    assert.match(h('onde estão os ônibus agora'), /Abrir mapa ao vivo/);
    for (const t of ['onde fica o ponto do ônibus 474', 'quantos passageiros a linha 50 do brt teve', 'como chego da penha até alvorada', 'show ao vivo hoje', 'onde está o meu livro'])
      assert.ok(!/data-aovivo/.test(h(t)), t);
  });
  await caso('leitor de Protobuf: confere com bytes da biblioteca oficial', () => {
    // Gerado com google.protobuf (Python): todos os tipos de campo, um item apagado e um sem identificação.
    const bytes = new Uint8Array(Buffer.from('CgsKAzIuMBiw/sHZBhJdCgExIlgKGgoJdmlhZ2VtLcOnEggxMDowMDowMCoDUjQ2Eh0Nw/W2wRXsUS3CHQAAtEIhAAAAAAAAKUAtAAAIQhisAiim/sHZBjoCcDFCDgoEaWQtMRIGRTkwMDAxEgUKATIQARIXCgEzIhISCg0zM7fBFc3MLMIozP3B2QY=', 'base64'));
    const f = N.decodificarFeed(bytes);
    assert.strictEqual(f.header.timestamp, 1798340400);
    assert.strictEqual(f.entity.length, 3);
    assert.strictEqual(f.entity[1].isDeleted, 1);
    const v = f.entity[0].vehicle;
    assert.deepStrictEqual(v.trip, { tripId: 'viagem-ç', routeId: 'R46' });
    assert.deepStrictEqual(v.vehicle, { id: 'id-1', label: 'E90001' });
    assert.ok(Math.abs(v.position.latitude + 22.87) < 1e-4 && v.position.speed === 34);
    const r = N.extrair(f, 'brt', 1798340400);
    assert.deepStrictEqual(r.veiculos.map((x) => [x.id, x.vel, x.ts]), [['E90001', null, 1798340390]]);
    assert.throws(() => N.decodificarFeed(bytes.subarray(0, bytes.length - 3)), /truncado/);
    assert.throws(() => N.decodificarFeed(new TextEncoder().encode('<html>erro</html>')));
  });
  console.log(ok + ' testes ok');
})().catch((e) => { console.error(e); process.exit(1); });
