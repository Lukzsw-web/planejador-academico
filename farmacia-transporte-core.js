/* FarmacIA — núcleo determinístico de análise do transporte Jaé/Power BI.
 * Não interpreta linguagem natural nem inventa dados: recebe cubos já decodificados.
 * Formato de entrada: {colunas:[{chave,tipo}],dicionarios:{},dados:{chave:[]},meta:{...}}.
 */
(function(root){
  'use strict';
  function norm(v){return String(v==null?'':v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();}
  function validarPeriodo(de,ate){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(String(de))||!/^\d{4}-\d{2}-\d{2}$/.test(String(ate))||de>ate) throw new Error('Período inválido.');
    var a=new Date(de+'T00:00:00Z'),b=new Date(ate+'T00:00:00Z');
    if(!Number.isFinite(a.getTime())||!Number.isFinite(b.getTime())||a.toISOString().slice(0,10)!==de||b.toISOString().slice(0,10)!==ate) throw new Error('Data inválida.');
    return {de:de,ate:ate};
  }
  function colunas(cube){
    if(!cube||!Array.isArray(cube.colunas)||!cube.dados||!cube.dicionarios) throw new Error('Cubo ausente ou inválido.');
    var out={}; cube.colunas.forEach(function(c){if(!c||!c.chave||!Array.isArray(cube.dados[c.chave]))throw new Error('Esquema do cubo inválido.');out[c.chave]=c.tipo;});
    return out;
  }
  function valor(cube,tipos,chave,i){
    var a=cube.dados[chave]; if(!a||i>=a.length)return null;
    var v=a[i]; if(v===-1||v===null||v===undefined)return null;
    if(tipos[chave]==='num')return Number.isFinite(Number(v))?Number(v):null;
    var d=cube.dicionarios[chave]; return Array.isArray(d)&&Number.isInteger(v)&&v>=0&&v<d.length?d[v]:null;
  }
  function linhas(cube,fn){
    var tipos=colunas(cube),chaves=Object.keys(tipos),n=chaves.length?cube.dados[chaves[0]].length:0;
    for(var i=0;i<n;i++){var row={};chaves.forEach(function(k){row[k]=valor(cube,tipos,k,i);});fn(row,i);}
  }
  function diasInclusivos(de,ate){return Math.floor((Date.parse(ate+'T00:00:00Z')-Date.parse(de+'T00:00:00Z'))/86400000)+1;}
  function combinarServico(row,termo){
    var q=norm(termo); if(!q)return false;
    return [row.id_servico_jae,row.servico,row.descricao_servico,row.nome_completo_servico].some(function(v){return norm(v)===q;});
  }
  function resumirServico(cube,op){
    op=op||{};var p=validarPeriodo(op.de,op.ate),servico=String(op.servico||'').trim();
    if(!servico)throw new Error('Informe a linha ou serviço.');
    var total=0,dias={},operadoras={},servicos={},linhasLidas=0;
    linhas(cube,function(r){
      if(!r.Data||r.Data<p.de||r.Data>p.ate||!combinarServico(r,servico))return;
      if(op.operadora&&norm(r.consorcio).indexOf(norm(op.operadora))<0)return;
      var n=Number(r['Qtde Passageiros']); if(!Number.isFinite(n))return;
      total+=n;dias[r.Data]=(dias[r.Data]||0)+n;linhasLidas++;
      if(r.consorcio)operadoras[r.consorcio]=(operadoras[r.consorcio]||0)+n;
      if(r.servico)servicos[r.servico]=(servicos[r.servico]||0)+n;
    });
    var diasOperados=Object.keys(dias).length, diasCalendario=diasInclusivos(p.de,p.ate);
    if(!linhasLidas)return {encontrado:false,servico:servico,periodo:p,linhasLidas:0,motivo:'Nenhum registro corresponde ao serviço e ao período informados.'};
    return {encontrado:true,servico:servico,periodo:p,totalPassageiros:total,diasComOperacao:diasOperados,diasCalendario:diasCalendario,mediaPorDiaOperado:total/diasOperados,mediaPorDiaCalendario:total/diasCalendario,operadoras:ordenarMapa(operadoras),variantesServico:ordenarMapa(servicos),linhasLidas:linhasLidas,denominadores:{mediaPorDiaOperado:'total ÷ dias com registros de operação',mediaPorDiaCalendario:'total ÷ dias corridos do período'}};
  }
  function ordenarMapa(m){return Object.keys(m).map(function(k){return {nome:k,total:m[k]};}).sort(function(a,b){return b.total-a.total||a.nome.localeCompare(b.nome);});}
  function ranquearServicos(cube,op){
    op=op||{};var p=validarPeriodo(op.de,op.ate),limite=Math.max(1,Math.min(50,Number(op.limite)||5)),map={};
    linhas(cube,function(r){
      if(!r.Data||r.Data<p.de||r.Data>p.ate)return;
      var nome=String(r.servico||r.id_servico_jae||'').trim();if(!nome)return;
      if(op.modo&&norm(r.modo)!==norm(op.modo))return;
      var k=[r.modo||'',r.consorcio||'',r.id_servico_jae||'',nome].join('|');
      var n=Number(r['Qtde Passageiros']);if(!Number.isFinite(n))return;
      if(!map[k])map[k]={servico:nome,id_servico_jae:r.id_servico_jae||null,modo:r.modo||null,consorcio:r.consorcio||null,totalPassageiros:0,dias:{}};
      map[k].totalPassageiros+=n;map[k].dias[r.Data]=1;
    });
    var out=Object.keys(map).map(function(k){var x=map[k];x.diasComOperacao=Object.keys(x.dias).length;delete x.dias;return x;});
    out.sort(function(a,b){return b.totalPassageiros-a.totalPassageiros||a.servico.localeCompare(b.servico);});
    return {periodo:p,totalServicos:out.length,ranking:out.slice(0,limite),fonte:'diario_servico'};
  }
  function rankingEstacoes(){return {disponivel:false,codigo:'DADO_NAO_COLETADO',mensagem:'A coleta atual não contém um cubo de passageiros embarcados/desembarcados por estação. O catálogo de estações BRT, sozinho, não permite calcular esse ranking.'};}
  var api={validarPeriodo:validarPeriodo,linhas:linhas,resumirServico:resumirServico,ranquearServicos:ranquearServicos,rankingEstacoes:rankingEstacoes};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.FarmaTransporteCore=api;
})(typeof window!=='undefined'?window:globalThis);
