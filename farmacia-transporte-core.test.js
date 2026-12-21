'use strict';
const assert=require('node:assert/strict');
const C=require('./farmacia-transporte-core.js');
function cube(rows){
 const keys=['Data','modo','consorcio','id_servico_jae','servico','Qtde Passageiros'];
 const tipos={Data:'texto',modo:'texto',consorcio:'texto',id_servico_jae:'texto',servico:'texto','Qtde Passageiros':'num'};
 const dicionarios={},dados={};keys.forEach(k=>{dados[k]=[];if(tipos[k]!=='num')dicionarios[k]=[];});
 rows.forEach(r=>keys.forEach(k=>{const v=r[k]??null;if(tipos[k]==='num')dados[k].push(v);else if(v===null)dados[k].push(-1);else{let i=dicionarios[k].indexOf(v);if(i<0){i=dicionarios[k].length;dicionarios[k].push(v);}dados[k].push(i);}}));
 return {colunas:keys.map(chave=>({chave,tipo:tipos[chave]})),dicionarios,dados};
}
const c=cube([
 {Data:'2026-11-01',modo:'Ônibus',consorcio:'MobRio',id_servico_jae:'46',servico:'46', 'Qtde Passageiros':100},
 {Data:'2026-11-02',modo:'Ônibus',consorcio:'MobRio',id_servico_jae:'46',servico:'46', 'Qtde Passageiros':150},
 {Data:'2026-11-02',modo:'Ônibus',consorcio:'Outro',id_servico_jae:'46',servico:'46', 'Qtde Passageiros':30},
 {Data:'2026-11-03',modo:'Ônibus',consorcio:'MobRio',id_servico_jae:'47',servico:'47', 'Qtde Passageiros':900}
]);
const r=C.resumirServico(c,{servico:'46',operadora:'MobRio',de:'2026-11-01',ate:'2026-11-30'});
assert.equal(r.totalPassageiros,250);assert.equal(r.diasComOperacao,2);assert.equal(r.mediaPorDiaOperado,125);assert.equal(r.mediaPorDiaCalendario,250/30);
const rank=C.ranquearServicos(c,{de:'2026-11-01',ate:'2026-11-30',limite:2});
assert.equal(rank.ranking[0].servico,'47');assert.equal(rank.ranking[0].totalPassageiros,900);
assert.equal(C.rankingEstacoes().disponivel,false);
assert.throws(()=>C.validarPeriodo('2026-02-30','2026-03-01'));
assert.throws(()=>C.resumirServico(c,{servico:'46',de:'2026-11-30',ate:'2026-11-01'}));
console.log('farmacia-transporte-core: 6 verificações aprovadas.');
