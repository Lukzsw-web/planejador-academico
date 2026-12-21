/* FarmacIA — interpretação e consulta dos dados Jaé/Power BI.
 * A análise numérica é feita pelo endpoint determinístico; a IA não calcula nem inventa métricas.
 */
(function(root){
  'use strict';
  var MESES={janeiro:1,fevereiro:2,marco:3,abril:4,maio:5,junho:6,julho:7,agosto:8,setembro:9,outubro:10,novembro:11,dezembro:12};
  function norm(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
  function pad(n){return String(n).padStart(2,'0');}
  function hojeSP(){var a=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()),o={};a.forEach(function(x){o[x.type]=x.value;});return o.year+'-'+o.month+'-'+o.day;}
  function periodo(raw){
    var n=norm(raw),h=hojeSP(),m=/\b(?:(?:entre|de)\s+)?(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\s+(?:a|ate|e)\s+(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\s+(?:de\s+)?(20\d{2})\b/.exec(n);
    if(m){var a=MESES[m[1]],b=MESES[m[2]],y=Number(m[3]),y2=y;if(b<a)y2++;return {de:y+'-'+pad(a)+'-01',ate:y2+'-'+pad(b)+'-'+pad(new Date(Date.UTC(y2,b,0)).getUTCDate())};}
    m=/\b(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\s+(?:de\s+)?(20\d{2})\b/.exec(n);
    if(m){var mm=MESES[m[1]],yy=Number(m[2]);return {de:yy+'-'+pad(mm)+'-01',ate:yy+'-'+pad(mm)+'-'+pad(new Date(Date.UTC(yy,mm,0)).getUTCDate())};}
    m=/\b(20\d{2})-(\d{2})-(\d{2})\s*(?:a|ate|\-|ate)\s*(20\d{2})-(\d{2})-(\d{2})\b/.exec(n);
    if(m)return {de:m[1]+'-'+m[2]+'-'+m[3],ate:m[4]+'-'+m[5]+'-'+m[6]};
    return {de:h.slice(0,7)+'-01',ate:h};
  }
  function detectar(raw){
    var n=norm(raw);
    if(!/(jae|passageir|linha|linhas|servico|onibus|brt|metro|estac|terminal|integrac)/.test(n))return null;
    if(/estac|terminal/.test(n)){
      if(!/\b(brt|metro|metropolitano)\b/.test(n))return {tipo:'clarificar_estacao'};
      var ep=periodo(raw);return {tipo:'ranking_estacoes',sistema:/\b(brt)\b/.test(n)?'brt':/\b(metro|metropolitano)\b/.test(n)?'metro':'terminal',de:ep.de,ate:ep.ate};
    }
    var p=periodo(raw),linha=/\b(?:linha|servico)\s*(?:numero\s*)?(\d{1,5}[a-z]?)\b/i.exec(raw)||/\b(?:a\s+)?(\d{1,5}[a-z]?)\s+(?:do|da)\s+(?:brt|metro|metropolitano)\b/i.exec(n),modo=/\bbrt\b/.test(n)?'BRT':/\b(metro|metropolitano)\b/.test(n)?'METRO':null;
    var ranking=/\b(top|ranking|rank|mais movimentad|mais passageir|que mais|maiores)\b/.test(n);
    if(linha&&!ranking)return {tipo:'resumo_servico',servico:linha[1],operadora:/\bmob\s*rio\b/.test(n)?'MobRio':null,modo:modo,categorias:/\b(transac|usuario|pagamento|produto|categor|meio de pagamento)\b/.test(n),integracoes:/\bintegrac/.test(n),de:p.de,ate:p.ate};
    if(ranking||/\b(quais|liste|listar)\s+linhas\b/.test(n))return {tipo:'ranking_servicos',limite:(/\b(\d{1,2})\s+(?:linhas|servicos)\b/.exec(n)||[])[1]||5,de:p.de,ate:p.ate};
    return null;
  }
  function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
  function fmt(n){return Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:1});}
  function html(p){return '<p>'+p+'</p>';}
  function endpoint(){
    var cfg=root.Comunicados&&root.Comunicados.cfg;
    return cfg&&cfg.url&&cfg.key?{url:String(cfg.url).replace(/\/+$/,'')+'/functions/v1/powerbi-jae-consultar',key:String(cfg.key)}:null;
  }
  async function consultar(q){
    var c=endpoint();if(!c)return {id:'topic',html:html('A conexão com a consulta do Power BI ainda não está configurada.'),chips:[]};
    var res=await fetch(c.url,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',apikey:c.key},body:JSON.stringify(q)});
    var raw=await res.text(),data={};try{data=raw?JSON.parse(raw):{};}catch(_){}
    if(!res.ok||!data.ok){var code=res.headers.get('sb-error-code')||res.headers.get('x-sb-error-code')||'';var msg=data.error||(code==='WORKER_RESOURCE_LIMIT'?'A consulta ultrapassou o limite de processamento do Supabase (546).':('Falha HTTP '+res.status+(code?' · '+code:'')));throw new Error(msg);}
    if(data.disponivel===false)return {id:'topic',html:html(esc(data.mensagem)),chips:[]};
    if(q.tipo==='resumo_servico'){
      if(!data.found)return {id:'topic',html:html('Não encontrei registros para a linha '+esc(q.servico)+' no período informado. Verifique o número, a operadora e a cobertura da coleta.'),chips:[]};
      var op=data.operators&&data.operators.length?data.operators.map(function(x){return esc(x.name)+' ('+fmt(x.passengers)+')';}).join(', '):'não identificada';
      var b=data.breakdowns||{}, bloco=function(titulo,itens){if(!itens||!itens.length)return '';return '<br><strong>'+titulo+'</strong><br>'+itens.slice(0,6).map(function(x){return esc(x.category)+': '+fmt(x.passengers)+' ('+fmt(x.share*100)+'%)';}).join('<br>');};
      var integ=data.integrations||{}, fluxo=function(titulo,x){if(!x||!x.total)return '';return '<br><strong>'+titulo+':</strong> '+fmt(x.total)+' integrações'+(x.averageMinutes!==null?' · média ponderada de '+fmt(x.averageMinutes)+' min':'')+(x.partners&&x.partners.length?'<br>Principais conexões: '+x.partners.slice(0,5).map(function(y){return esc(y.service)+' ('+fmt(y.integrations)+')';}).join(', '):'');};
      var detalhes=bloco('Tipos de transação',b.transaction)+bloco('Tipos de usuário',b.userType)+bloco('Meios de pagamento',b.paymentMethod)+bloco('Produtos',b.product)+fluxo('Integrações com a linha como origem',integ.asOrigin)+fluxo('Integrações com a linha como destino',integ.asDestination);
      return {id:'topic',html:html('<strong>Linha '+esc(data.service)+'</strong> — '+esc(data.period.de)+' a '+esc(data.period.ate)+'.<br><strong>'+fmt(data.totalPassengers)+' passageiros</strong> no período.<br>Média por dia com operação: '+fmt(data.averagePerOperatingDay)+'.<br>Média por dia corrido: '+fmt(data.averagePerCalendarDay)+'.<br>Dias com registros: '+fmt(data.operatingDays)+' de '+fmt(data.period.diasCalendario)+'.<br>Operadora/consórcio: '+op+'.'+detalhes+'<br><small>Fonte: cubo diário e cubos mensais do Power BI. A média por dia operacional considera apenas dias com registros; fluxos de origem e destino não são somados entre si.</small>'),chips:[]};
    }
    var rows=(data.ranking||[]).map(function(x,i){return (i+1)+'. <strong>'+esc(x.service)+'</strong> — '+fmt(x.passengers)+' passageiros ('+esc(x.operator||'operadora não identificada')+')';});
    return {id:'topic',html:html('<strong>Linhas com maior movimento</strong> — '+esc(data.period.de)+' a '+esc(data.period.ate)+'.<br>'+rows.join('<br>')+'<br><small>Fonte: cubo diário do Power BI. Ranking por soma de passageiros no período.</small>'),chips:[]};
  }
  function interceptar(raw){
    var q=detectar(raw);if(!q)return null;
    if(q.tipo==='clarificar_estacao'){var brt=String(raw).replace(/estaç(?:ão|ões)|estac(?:ao|oes)/i,'estações do BRT'),metro=String(raw).replace(/estaç(?:ão|ões)|estac(?:ao|oes)/i,'estações do metrô');return Promise.resolve({id:'topic',html:html('Você quer dados das estações do <strong>BRT</strong> ou do <strong>metrô</strong>?'),chips:[{label:'BRT',q:brt},{label:'Metrô',q:metro}]});}
    if(q.tipo==='ranking_estacoes')return consultar(q).catch(function(e){return {id:'topic',html:html('Não consegui consultar esse dado: '+esc(e.message)),chips:[]};});
    return consultar(q).catch(function(e){return {id:'topic',html:html('Não consegui consultar os dados do transporte: '+esc(e.message)),chips:[]};});
  }
  var api={detectar:detectar,interceptar:interceptar,periodo:periodo};
  root.FarmaTransporte=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
