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
    var n=norm(raw),h=hojeSP(),m;
    if(/\b(ultima semana|ultimos 7 dias|ultimos sete dias|sete dias anteriores)\b/.test(n)){var fim=new Date(h+'T00:00:00Z');fim.setUTCDate(fim.getUTCDate()-6);return {de:fim.toISOString().slice(0,10),ate:h};}
    m=/\b(?:(?:entre|de)\s+)?(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\s+(?:a|ate|e)\s+(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\s+(?:de\s+)?(20\d{2})\b/.exec(n);
    if(m){var a=MESES[m[1]],b=MESES[m[2]],y=Number(m[3]),y2=y;if(b<a)y2++;return {de:y+'-'+pad(a)+'-01',ate:y2+'-'+pad(b)+'-'+pad(new Date(Date.UTC(y2,b,0)).getUTCDate())};}
    m=/\b(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\s+(?:de\s+)?(20\d{2})\b/.exec(n);
    if(m){var mm=MESES[m[1]],yy=Number(m[2]);return {de:yy+'-'+pad(mm)+'-01',ate:yy+'-'+pad(mm)+'-'+pad(new Date(Date.UTC(yy,mm,0)).getUTCDate())};}
    m=/\b(20\d{2})-(\d{2})-(\d{2})\s*(?:a|ate|\-|ate)\s*(20\d{2})-(\d{2})-(\d{2})\b/.exec(n);
    if(m)return {de:m[1]+'-'+m[2]+'-'+m[3],ate:m[4]+'-'+m[5]+'-'+m[6]};
    return {de:h.slice(0,7)+'-01',ate:h};
  }
  function detectar(raw){
    var n=norm(raw);
    if(!/(jae|passageir|linha|linhas|servico|onibus|brt|metro|estac|terminal|integrac|parador|expresso|mobi?\s*rio)/.test(n))return null;
    var p=periodo(raw),modo=/\bbrt\b/.test(n)?'BRT':/\b(metro|metropolitano)\b/.test(n)?'METRO':null;
    var operadora=/\bmobi?\s*rio\b/.test(n)?'MobRio':null;
    if(/\bterminal\b/.test(n)&&/(media|média|passageir|moviment|quant)/.test(n))
      return {tipo:'metricas_terminal',terminal:/\bfundao\b/.test(n)?'Fundão':null,de:p.de,ate:p.ate};
    if(/\b(top|ranking|rank|mais movimentad|mais passageir|que mais|maiores)\b/.test(n)&&/\b(terminal|terminais)\b/.test(n))
      return {tipo:'ranking_terminais',limite:(/\btop\s+(\d{1,2})\b/.exec(n)||[])[1]||10,operadora:operadora,modo:'BRT',de:p.de,ate:p.ate};
    var comparacao=/(?:linha\s*)?(\d{1,5}[a-z]?)\s*(?:ou|versus|vs\.?)\s*(?:linha\s*)?(\d{1,5}[a-z]?)/i.exec(n);
    if(comparacao&&/(quem|qual|mais|passageir|carreg|transport)/.test(n))
      return {tipo:'comparar_servicos',servicos:[comparacao[1],comparacao[2]],operadora:operadora,modo:modo,de:p.de,ate:p.ate};
    var linha=/\b(?:linha|servico)\s*(?:numero\s*)?(\d{1,5}[a-z]?)\b/i.exec(raw)||/\b(?:a\s+)?(\d{1,5}[a-z]?)\s+(?:do|da)\s+(?:brt|metro|metropolitano)\b/i.exec(n)||/^\s*(?:a\s+)?(\d{1,5}[a-z]?)\s+(?:e|é)\b/i.exec(n);
    if(linha&&/\b(paradora?|parador|expressa?|expresso)\b/.test(n))
      return {tipo:'classificar_servico',servico:linha[1],modo:modo};
    if(/estac/.test(n)){
      if(!/\b(brt|metro|metropolitano)\b/.test(n))return {tipo:'clarificar_estacao'};
      if(/\bbrt\b/.test(n))return {tipo:'ranking_terminais',limite:(/\btop\s+(\d{1,2})\b/.exec(n)||[])[1]||10,operadora:operadora,modo:'BRT',de:p.de,ate:p.ate};
      return {tipo:'ranking_estacoes',sistema:'metro',de:p.de,ate:p.ate};
    }
    var ranking=/\b(top|ranking|rank|mais movimentad|mais passageir|que mais|maiores)\b/.test(n);
    if(linha&&!ranking)return {tipo:'resumo_servico',servico:linha[1],operadora:operadora,modo:modo,categorias:/\b(transac|usuario|pagamento|produto|categor|meio de pagamento)\b/.test(n),integracoes:/\bintegrac/.test(n),de:p.de,ate:p.ate};
    if(ranking||/\b(quais|liste|listar)\s+linhas\b/.test(n))return {tipo:'ranking_servicos',entidade:/\blinhas?\b/.test(n)?'linha':'servico',limite:(/\btop\s+(\d{1,2})\b/.exec(n)||/\b(\d{1,2})\s+(?:linhas|servicos)\b/.exec(n)||[])[1]||5,operadora:operadora,modo:modo,de:p.de,ate:p.ate};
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
      if(!data.found){var fichaSemDados=root.FarmaTransporteLinhas&&root.FarmaTransporteLinhas.responder?root.FarmaTransporteLinhas.responder('linha '+q.servico):null;return {id:'topic',html:html('Não encontrei registros de passageiros para a linha '+esc(q.servico)+' no período informado. A ficha operacional cadastrada está abaixo:')+(fichaSemDados?fichaSemDados.html:''),chips:[]};}
      var op=data.operators&&data.operators.length?data.operators.map(function(x){return esc(x.name);}).join(', '):'Não identificada';
      var linhaEstatica=root.FarmaTransporteLinhas&&root.FarmaTransporteLinhas.linhas?root.FarmaTransporteLinhas.linhas.find(function(x){return String(x.id)===String(q.servico);}):null;
      var metaLinha='';if(linhaEstatica){var corredorEst=root.FarmaTransporteLinhas.corredores[linhaEstatica.corredor],horasEst=linhaEstatica.horarios.split(' | ').map(function(x){return '<div>'+esc(x)+'</div>';}).join('');metaLinha='<div class="ft-route-meta" style="display:flex;gap:12px;align-items:flex-start;padding:12px 0"><img src="'+esc(corredorEst.logo)+'" alt="Logo '+esc(corredorEst.nome)+'" loading="lazy" style="width:54px;height:54px;object-fit:contain" onerror="this.style.display=\'none\'"><div><strong>'+esc(corredorEst.nome)+' · '+esc(linhaEstatica.servico)+'</strong><div>'+esc(linhaEstatica.origem)+' → '+esc(linhaEstatica.destino)+'</div><div class="ft-footnote">Horários cadastrados: '+horasEst+'</div></div></div>';}
      var b=data.breakdowns||{}, bloco=function(titulo,itens){if(!itens||!itens.length)return '';return '<div class="ft-detail-group"><strong>'+titulo+'</strong><div class="ft-detail-list">'+itens.slice(0,6).map(function(x){return '<div class="ft-detail-row"><span>'+esc(x.category)+'</span><strong>'+fmt(x.passengers)+' <small>('+fmt(x.share*100)+'%)</small></strong></div>';}).join('')+'</div></div>';};
      var integ=data.integrations||{}, fluxo=function(titulo,x){if(!x||!x.total)return '';return '<div class="ft-detail-group"><strong>'+titulo+'</strong><div class="ft-detail-total">'+fmt(x.total)+' integrações</div>'+(x.averageMinutes!==null?'<div class="ft-detail-muted">Tempo médio ponderado: '+fmt(x.averageMinutes)+' min</div>':'')+(x.partners&&x.partners.length?'<div class="ft-detail-muted">Principais conexões: '+x.partners.slice(0,5).map(function(y){return esc(y.service)+' ('+fmt(y.integrations)+')';}).join(' · ')+'</div>':'')+'</div>';};
      var detalhes=bloco('Tipos de transação',b.transaction)+bloco('Tipos de usuário',b.userType)+bloco('Meios de pagamento',b.paymentMethod)+bloco('Produtos',b.product)+fluxo('Integrações com a linha como origem',integ.asOrigin)+fluxo('Integrações com a linha como destino',integ.asDestination);
      var dias=Number(data.operatingDays)||0,totalDias=Number(data.period.diasCalendario)||0,percentual=totalDias?Math.round(dias/totalDias*100):0;
      var periodoLabel=function(p){var meses=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];var a=String(p.de||'').split('-'),z=String(p.ate||'').split('-');if(a.length<2||z.length<2)return esc(p.de)+' a '+esc(p.ate);var ma=meses[Number(a[1])-1]||a[1],mz=meses[Number(z[1])-1]||z[1];return ma===mz?ma+' de '+z[0]:ma+' a '+mz+' de '+z[0];};
      var observacao=dias===totalDias&&totalDias>0?'A linha teve registros em todos os dias do período analisado.': 'Foram identificados registros em '+fmt(dias)+' dos '+fmt(totalDias)+' dias do período.';
      var painel='<section class="ft-report" aria-label="Resumo de passageiros da linha">'+
        '<div class="ft-report-head"><div><div class="ft-eyebrow">ANÁLISE DE TRANSPORTE · BRT</div><div class="ft-report-title">Linha '+esc(data.service)+'</div><div class="ft-period">'+esc(periodoLabel(data.period))+'</div></div><span class="ft-source-tag">Dados do Power BI</span></div>'+
        '<div class="ft-total-card"><div class="ft-total-label">PASSAGEIROS NO PERÍODO</div><div class="ft-total-value">'+fmt(data.totalPassengers)+'</div><div class="ft-total-caption">Total registrado na linha durante o intervalo selecionado</div></div>'+metaLinha+
        '<div class="ft-kpi-grid">'+
          '<div class="ft-kpi"><span class="ft-kpi-label">Média por dia com operação</span><strong class="ft-kpi-value">'+fmt(data.averagePerOperatingDay)+'</strong><span class="ft-kpi-caption">Considera apenas dias com registros</span></div>'+
          '<div class="ft-kpi"><span class="ft-kpi-label">Média por dia corrido</span><strong class="ft-kpi-value">'+fmt(data.averagePerCalendarDay)+'</strong><span class="ft-kpi-caption">Considera todos os dias do período</span></div>'+
        '</div>'+
        '<div class="ft-coverage"><div class="ft-coverage-head"><span>Dias com registros</span><strong>'+fmt(dias)+' de '+fmt(totalDias)+'</strong></div><div class="ft-coverage-track"><span style="width:'+percentual+'%"></span></div><div class="ft-coverage-caption">'+percentual+'% dos dias do período tiveram registros</div></div>'+
        '<div class="ft-operator"><span class="ft-operator-label">Operadora / consórcio</span><strong>'+op+'</strong></div>'+
        '<div class="ft-insight"><span class="ft-insight-mark">i</span><span>'+observacao+'</span></div>'+
        (detalhes?'<div class="ft-details">'+detalhes+'</div>':'')+
        '<div class="ft-footnote">Fonte: cubo diário do Power BI. As médias são calculadas a partir dos registros disponíveis. Integrações de origem e destino são apresentadas separadamente para evitar dupla contagem.</div>'+
      '</section>';
      return {id:'topic',html:html(painel),chips:[]};
    }

    if(q.tipo==='metricas_terminal'){
      if(!data.found)return {id:'topic',html:html(esc(data.reason||'Não encontrei dados para esse terminal no período.')),chips:[]};
      var painelTerminal='<section class="ft-report"><div class="ft-eyebrow">ANÁLISE DE TERMINAL · BRT</div><div class="ft-report-title">'+esc(data.terminal)+'</div><div class="ft-period">'+esc(data.period.de)+' a '+esc(data.period.ate)+'</div><div class="ft-total-card"><div class="ft-total-label">PASSAGEIROS REGISTRADOS</div><div class="ft-total-value">'+fmt(data.totalPassengers)+'</div></div><div class="ft-kpi-grid"><div class="ft-kpi"><span class="ft-kpi-label">Média por dia com registros</span><strong class="ft-kpi-value">'+fmt(data.averagePerOperatingDay)+'</strong></div><div class="ft-kpi"><span class="ft-kpi-label">Média por dia corrido</span><strong class="ft-kpi-value">'+fmt(data.averagePerCalendarDay)+'</strong></div></div><div class="ft-coverage"><div class="ft-coverage-head"><span>Dias com registros</span><strong>'+fmt(data.operatingDays)+' de '+fmt(data.period.diasCalendario)+'</strong></div></div><div class="ft-footnote">Fonte: cubo diário do Power BI, associado ao catálogo de serviços BRT. O valor representa registros atribuídos ao ponto identificado no catálogo.</div></section>';
      return {id:'topic',html:html(painelTerminal),chips:[]};
    }
    if(q.tipo==='ranking_terminais'){
      var termRows=(data.ranking||[]).map(function(x,i){return '<div class="ft-rank-row"><span class="ft-rank-position">'+String(i+1).padStart(2,'0')+'</span><div class="ft-rank-main"><strong>'+esc(x.terminal)+'</strong><small>Código '+esc(x.code)+' · '+fmt(x.operatingDays)+' dias com registros</small></div><strong class="ft-rank-value">'+fmt(x.passengers)+' <small>passageiros</small></strong></div>';}).join('');
      return {id:'topic',html:html('<section class="ft-report"><div class="ft-eyebrow">ANÁLISE DE TRANSPORTE · BRT</div><div class="ft-report-title">Pontos do BRT com maior movimento</div><div class="ft-period">'+esc(data.period.de)+' a '+esc(data.period.ate)+'</div><div class="ft-ranking">'+termRows+'</div><div class="ft-footnote">Fonte: cubo diário do Power BI associado ao catálogo de serviços. Este ranking é de pontos/estações, não de linhas de ônibus.</div></section>'),chips:[]};
    }
    if(q.tipo==='comparar_servicos'){
      var itens=(data.comparison||[]).map(function(x){
        var vencedor=data.winner===x.service;
        return '<div class="ft-rank-row"><span class="ft-rank-position">'+(vencedor?'★':'·')+'</span><div class="ft-rank-main"><strong>Linha '+esc(x.service)+'</strong><small>'+(x.found?fmt(x.operatingDays)+' dias com registros':'Sem registros no período')+'</small></div><strong class="ft-rank-value">'+fmt(x.totalPassengers)+' <small>passageiros</small></strong></div>';
      }).join('');
      var nomeVencedor=data.winner?'A linha '+esc(data.winner)+' transportou mais passageiros no período.':'Não há registros suficientes para apontar uma vencedora.';
      return {id:'topic',html:html('<section class="ft-report"><div class="ft-eyebrow">COMPARATIVO DE LINHAS</div><div class="ft-report-title">Quem transportou mais passageiros?</div><div class="ft-period">'+esc(data.period.de)+' a '+esc(data.period.ate)+'</div><div class="ft-ranking">'+itens+'</div><div class="ft-insight">'+nomeVencedor+'</div><div class="ft-footnote">Comparação pelo total de passageiros no período, usando o cubo diário do Power BI.</div></section>'),chips:[]};
    }
    var rows=(data.ranking||[]).map(function(x,i){return '<div class="ft-rank-row"><span class="ft-rank-position">'+String(i+1).padStart(2,'0')+'</span><div class="ft-rank-main"><strong>Linha '+esc(x.service)+'</strong><small>'+esc(x.description||x.operator||'Descrição não disponível')+(x.description&&x.operator?' · '+esc(x.operator):'')+'</small></div><strong class="ft-rank-value">'+fmt(x.passengers)+' <small>passageiros</small></strong></div>';});
    return {id:'topic',html:html('<section class="ft-report"><div class="ft-eyebrow">ANÁLISE DE TRANSPORTE</div><div class="ft-report-title">Linhas com maior movimento</div><div class="ft-period">'+esc(data.period.de)+' a '+esc(data.period.ate)+'</div><div class="ft-ranking">'+rows.join('')+'</div><div class="ft-footnote">Fonte: cubo diário do Power BI. Ranking por soma de passageiros no período.'+((data.requestedLimit&&(data.ranking||[]).length<data.requestedLimit)?' Foram pedidas '+data.requestedLimit+' linhas, mas só '+(data.ranking||[]).length+' tiveram registros válidos neste filtro e período.':'')+((data.invalidValuesDiscarded>0)?' '+fmt(data.invalidValuesDiscarded)+' registro(s) com valor inválido foram ignorados.':'')+'</div></section>'),chips:[]};
  }
  function interceptar(raw){
    if(root.FarmaTransporteLinhas&&typeof root.FarmaTransporteLinhas.responder==='function'){var local=root.FarmaTransporteLinhas.responder(raw);if(local)return Promise.resolve(local);}
    var q=detectar(raw);if(!q)return null;
    if(q.tipo==='clarificar_estacao'){var brt=String(raw).replace(/estaç(?:ão|ões)|estac(?:ao|oes)/i,'estações do BRT'),metro=String(raw).replace(/estaç(?:ão|ões)|estac(?:ao|oes)/i,'estações do metrô');return Promise.resolve({id:'topic',html:html('Você quer dados das estações do <strong>BRT</strong> ou do <strong>metrô</strong>?'),chips:[{label:'BRT',q:brt},{label:'Metrô',q:metro}]});}
    if(q.tipo==='ranking_estacoes')return consultar(q).catch(function(e){return {id:'topic',html:html('Não consegui consultar esse dado: '+esc(e.message)),chips:[]};});
    return consultar(q).catch(function(e){return {id:'topic',html:html('Não consegui consultar os dados do transporte: '+esc(e.message)),chips:[]};});
  }
  var api={detectar:detectar,interceptar:interceptar,periodo:periodo};
  root.FarmaTransporte=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
