// Linhas de ônibus do GTFS, tarifas, rota porta a porta e conversa sobre endereços.
const assert = require('assert');
const O = require('./farmacia-onibus.js');
const T = require('./farmacia-transporte-fichas.js');
const dados = require('./transporte-onibus.json');
O.usar(dados);
T.definirRelogio(() => new Date('2026-12-23T14:00:00-03:00'));
const texto = r => r.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const conversa = (...q) => { T.limparContexto(); return q.map(x => T.responderCedo(x)).pop(); };
let n = 0; const teste = (nome, f) => { f(); n++; console.log('ok -', nome); };

teste('dados: índices, horários e tarifas coerentes', () => {
  assert.ok(dados.linhas.length > 400);
  dados.linhas.forEach(l => {
    assert.ok(l.n && l.d.length && (l.t > 0 || (l.t === null && l.c !== 'e')), l.n);   // sem tarifa no GTFS: vale a municipal
    l.d.forEach(d => {
      assert.strictEqual(d.p.length, d.m.length, l.n);
      assert.ok(d.p.every(i => dados.paradas[i]), l.n);
      assert.ok(d.m.every((v, i) => !i || v >= d.m[i - 1]), l.n + ': tempo anda para trás');
    });
  });
});
teste('linha comum: ficha, primeira saída e tarifa', () => {
  assert.match(texto(O.textoLinha('474', 'inicio')), /primeira saída às 04h/);
  assert.match(texto(O.textoLinha('2342', 'tarifa')), /R\$ 21,65/);
  assert.match(texto(O.textoLinha('9999')), /Não encontrei/);
});
teste('tarifas e integrações', () => {
  const l = (tipo, tarifa = 5) => ({ tipo, tarifa });
  assert.deepStrictEqual([O.tarifaDe([l('onibus'), l('onibus')]).comBeneficio, O.tarifaDe([l('onibus'), l('onibus')]).cheio], [5, 10]);
  assert.strictEqual(O.tarifaDe([l('onibus'), l('brt'), l('onibus')]).comBeneficio, 5);
  assert.strictEqual(O.tarifaDe([l('onibus'), l('vlt'), l('onibus')]).comBeneficio, 10);
  assert.deepStrictEqual([O.tarifaDe([l('trem'), l('metro')]).cheio, O.tarifaDe([l('trem'), l('metro')]).comBeneficio], [15.5, 9.4]);
});
teste('rota porta a porta com ônibus', () => {
  const r = O.calcular({ nome: 'A', ponto: [-22.9711, -43.1822] }, { nome: 'B', ponto: [-22.8417, -43.2769] });
  assert.ok(r.opcoes[0].legs.length >= 1 && r.opcoes[0].minutos > 20 && r.opcoes[0].minutos < 180);
  assert.ok(!r.opcoes[0].legs.some(x => x.executivo), 'executivo caro não é a primeira opção');
});
teste('rota com metrô, trem e VLT quando há a posição das estações', () => {
  const MV = require('./farmacia-movit.js'), coords = {}, por = {};
  // Posições fictícias, em fila, longe dos pontos de ônibus do centro: só o metrô liga as pontas.
  MV.estacoes().filter(e => e.modo === 'metro').forEach((e, i) => { coords[e.k] = [-22.55 - i * 0.008, -43.75]; por[e.nome] = coords[e.k]; });
  MV.definirCoordenadas(coords);
  const nomes = T.motor.rede(false).find(l => l.modo === 'metro').p;
  const r = O.calcular({ nome: 'A', ponto: por[nomes[0]] }, { nome: 'B', ponto: por[nomes[6]] });
  assert.ok(r.opcoes[0].legs.every(l => l.tipo === 'metro'), JSON.stringify(r.erro));
  assert.match(O.linhaDoTempo(r.opcoes[0]), /mv-perna/);
  assert.strictEqual(r.opcoes[0].tarifa.cheio, 7.9);
  MV.definirCoordenadas({});
});
teste('conversa: endereço sem "rua", origem e lugares que não são lugares', () => {
  assert.match(texto(conversa('quero ir para Voluntários da Pátria 100')), /De onde você sai/);
  assert.match(conversa('me leva até o Norte Shopping').html, /data-chat-gps="norte shopping"/);
  assert.ok(conversa('quero ir para Voluntários da Pátria 100', 'estou na Rua do Catete 200').assincrono);
  assert.ok(conversa('como vou da Rua do Catete 200 pra Voluntários da Pátria 100').assincrono);
  const dormir = conversa('quero ir dormir'); assert.ok(!dormir || !/De onde você sai/.test(dormir.html));
});
teste('conversa: linhas e preços', () => {
  assert.ok(conversa('que horas a 474 começa?').assincrono);
  assert.ok(conversa('de quanto em quanto tempo passa a 46?').assincrono);
  assert.match(texto(conversa('quanto custa o metrô?')), /7,90/);
  assert.match(texto(conversa('o trem aceita jaé?')), /só RioCard/);
  const conta = conversa('quanto é 20% de 500?'); assert.ok(!conta || !conta.assincrono, 'conta não é linha de ônibus');
  assert.ok(!conversa('que horas a linha 46 para de passar?').assincrono, 'BRT continua com as fichas');
});
teste('ficha da linha: um quadro e uma lista por sentido, pontos clicáveis', () => {
  const h = O.textoLinha('474').html;
  assert.strictEqual((h.match(/ft-ficha-direction"/g) || []).length, 2);
  assert.strictEqual((h.match(/data-mv-sentido=/g) || []).length, 2);
  assert.match(h, /data-aovivo-linha="474"/);
  assert.ok(!/Ponto Final:|::/.test(h), 'nome de ponto sem o formato bruto do GTFS');
  assert.ok(conversa('ficha da linha 2342').assincrono);
});
console.log(n + ' testes passaram');
