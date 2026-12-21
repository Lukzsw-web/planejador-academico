/* FarmacIA — cadastro estático de linhas BRT e glossário de serviços.
 * Horários e itinerários fornecidos pelo usuário em 21/12/2026.
 * Logos de corredor referenciados no Wikimedia Commons.
 */
(function(root){
 'use strict';
 var logos={
  transoeste:'https://commons.wikimedia.org/wiki/Special:FilePath/BRT_TransOeste_logo.svg',
  transcarioca:'https://commons.wikimedia.org/wiki/Special:FilePath/BRT_TransCarioca_logo.svg',
  transolimpica:'https://commons.wikimedia.org/wiki/Special:FilePath/BRT_TransOlimpica_logo.svg',
  transbrasil:'https://commons.wikimedia.org/wiki/Special:FilePath/TransBrasil_icon.png',
  conexao:'https://commons.wikimedia.org/wiki/Special:FilePath/BRT_Rio_Logo_(fundo_branco).svg'
 };
 var corredores={
  transoeste:{nome:'TransOeste',logo:logos.transoeste,cor:'#2878b8'},
  transcarioca:{nome:'Transcarioca',logo:logos.transcarioca,cor:'#25a66a'},
  transolimpica:{nome:'Transolímpica',logo:logos.transolimpica,cor:'#279b58'},
  transbrasil:{nome:'TransBrasil',logo:logos.transbrasil,cor:'#d94b43'},
  conexao:{nome:'Conexão BRT',logo:logos.conexao,cor:'#2878b8'}
 };
 function r(id,corridor,from,to,type,schedule){
  return {id:String(id),corredor:corridor,origem:from,destino:to,servico:type,horarios:schedule};
 }
 var linhas=[
 r('10','transoeste','Terminal Santa Cruz','Terminal Alvorada','Expresso','Seg–sex: Santa Cruz 04h–22h45; Alvorada 04h40–00h. | Sábado: Santa Cruz 04h–22h50; Alvorada 04h35–00h. | Domingo: Santa Cruz 04h–22h45; Alvorada 04h35–00h.'),
 r('11','transoeste','Terminal Santa Cruz','Terminal Alvorada','Parador','Diariamente, operação noturna: Santa Cruz 20h30–03h30; Alvorada 22h–04h.'),
 r('12','transoeste','Terminal Pingo d’Água','Terminal Alvorada','Expresso','Seg–sex: Pingo d’Água 04h–22h10; Alvorada 04h20–23h10. | Sábado e domingo: Pingo d’Água 04h–22h; Alvorada 05h–23h.'),
 r('13','transoeste','Terminal Mato Alto','Terminal Alvorada','Expresso','Seg–sex: Mato Alto 04h–19h10; Alvorada 04h50–20h05. | Sábado: Mato Alto 04h–10h; Alvorada 04h50–09h10.'),
 r('14','transoeste','Santa Eugênia','Terminal Recreio','Semidireto','Dias úteis: Santa Eugênia 04h–09h e 17h05–19h55; Terminal Recreio 05h05–07h55 e 16h–21h.'),
 r('15','transoeste','Terminal Curral Falso','Terminal Alvorada','Expresso','Seg–sex: Curral Falso 04h–09h e 17h05–19h55; Alvorada 05h05–07h55 e 16h–21h. | Sábado: Curral Falso 04h–10h e 16h05–20h; Alvorada 05h05–09h e 15h–21h.'),
 r('16','transoeste','Magarça','Terminal Alvorada','Expresso','Dias úteis: Magarça 05h–08h; Alvorada 06h–07h45.'),
 r('17','transoeste','Terminal Campo Grande','Terminal Santa Cruz','Parador','Diariamente, 24 horas.'),
 r('18','transoeste','Pontal','Terminal Jardim Oceânico','Expresso','Dias úteis: Pontal 04h10–10h e 16h50–20h10; Jardim Oceânico 05h–09h10 e 16h–21h.'),
 r('19','transoeste','Terminal Pingo d’Água','Salvador Allende','Expresso','Dias úteis: Pingo d’Água 04h–08h e 16h50–20h05; Salvador Allende 04h55–07h10 e 16h–21h.'),
 r('20','transoeste','Terminal Santa Cruz','Salvador Allende','Expresso','Seg–sex: Santa Cruz 15h10–22h; Salvador Allende 14h05–23h. | Sábado: Santa Cruz 16h–20h; Salvador Allende 15h–23h.'),
 r('22','transoeste','Terminal Jardim Oceânico','Terminal Alvorada','Parador','Diariamente, 24 horas.'),
 r('25','transoeste','Terminal Mato Alto','Terminal Alvorada','Parador','Seg–sex: Mato Alto 04h–21h; Alvorada 04h–22h. | Sábado: Mato Alto 04h–21h; Alvorada 04h20–22h. | Domingo: Mato Alto 04h–21h05; Alvorada 04h20–22h05.'),
 r('31','transcarioca','Terminal Alvorada','Vicente de Carvalho','Semidireto','Dias úteis: Vicente de Carvalho 05h–09h e 17h–19h; Alvorada 06h–08h e 16h–20h.'),
 r('35','transcarioca','Terminal Paulo da Portela','Terminal Alvorada','Parador','Diariamente, 24 horas. À noite e na madrugada, o itinerário apresenta alterações de paradas.'),
 r('40','transcarioca','Terminal Paulo da Portela','Terminal Alvorada','Expresso','Seg–sex: Paulo da Portela 05h–10h e 14h50–20h15; Alvorada 05h50–09h10 e 14h–21h05. | Sábado: Paulo da Portela 05h–20h20; Alvorada 05h50–21h10.'),
 r('41','transcarioca','Terminal Paulo da Portela','Terminal Recreio','Expresso','Dias úteis: Paulo da Portela 05h–20h05; Terminal Recreio 05h50–21h.'),
 r('42','transcarioca','Madureira (Manaceia)','Aeroporto Internacional Tom Jobim (Galeão)','Parador','Diariamente, 24 horas.'),
 r('43','transcarioca','Santa Efigênia','Terminal Aroldo Melodia (Fundão)','Expresso','Dias úteis: Santa Efigênia 05h–09h e 16h–20h; Terminal Aroldo Melodia 05h–09h e 16h–20h.'),
 r('46','transcarioca','Penha','Terminal Alvorada','Expresso','Seg–sex: Penha 04h–22h10; Alvorada 04h05–23h25. | Sábado: Penha 04h–22h50; Alvorada 04h05–00h. | Domingo: Penha 04h–22h45; Alvorada 04h10–00h.'),
 r('50','transolimpica','Terminal Centro Olímpico','Terminal Jardim Oceânico','Parador','Seg–sex: 04h–00h, nos dois sentidos. | Sábado: Centro Olímpico 04h–23h15; Jardim Oceânico 04h15–00h. | Domingo: Centro Olímpico 04h–23h20; Jardim Oceânico 04h–00h.'),
 r('51','transolimpica','Terminal Recreio','Terminal Deodoro','Parador','Diariamente, 24 horas.'),
 r('52','transolimpica','Terminal Deodoro','Terminal Alvorada','Parador','Seg–sex: Deodoro 04h–10h e 15h50–22h10; Alvorada 04h50–09h10 e 15h–23h. | Sábado: Deodoro 04h–09h05 e 16h50–22h10; Alvorada 04h55–08h10 e 16h–23h. | Domingo: Deodoro 04h–09h e 16h50–22h10; Alvorada 04h50–08h10 e 16h–23h05.'),
 r('53','transolimpica','Terminal Sulacap','Terminal Alvorada','Expresso','Seg–sex: Sulacap 05h–23h; Alvorada 05h35–23h35. | Sábado: Sulacap 05h–19h35; Alvorada 05h35–20h10.'),
 r('54','transolimpica','Terminal Centro Olímpico','Anil','Parador','Diariamente, 04h–23h.'),
 r('ESP01','transbrasil','Aeroporto Internacional do Galeão','Terminal Gentileza','Direto · semiexecutivo','Seg–sex: Gentileza 06h–23h40; Galeão 06h–00h. | Sábado e domingo: Gentileza 06h–23h40; Galeão 06h10–00h.'),
 r('60','transbrasil','Terminal Deodoro','Terminal Gentileza','Parador','Diariamente, 24 horas.'),
 r('61','transbrasil','Terminal Deodoro','Terminal Gentileza','Expresso','Dias úteis: Gentileza 05h–09h e 16h–19h05; Deodoro 05h–09h e 16h–19h25.'),
 r('70','transbrasil','Terminal BRT Metropolitano Pedro Fernandes','Terminal Gentileza','Parador','Diariamente, 24 horas.'),
 r('73','transbrasil','Terminal Margaridas','Terminal Gentileza','Expresso','Dias úteis: Margaridas 05h–09h e 16h–19h; Gentileza 05h30–09h e 16h–19h30.'),
 r('80','transbrasil','Penha','Terminal Gentileza','Parador','Diariamente, 24 horas.'),
 r('90','transbrasil','Terminal Aroldo Melodia (Fundão)','Terminal Gentileza','Parador','Seg–sex: 04h05–00h, nos dois sentidos. | Sábado e domingo: 04h–00h, nos dois sentidos.'),
 r('67','conexao','Terminal Campo Grande','Terminal Deodoro','Parador — Conexão BRT','Diariamente, 24 horas.'),
 r('68','conexao','Terminal Deodoro','Terminal Bangu','Parador — Conexão BRT','Diariamente, 24 horas.'),
 r('91','conexao','Del Castilho','Bananal','Parador — Conexão BRT','Diariamente, 04h–23h.'),
 r('95','conexao','Del Castilho','Aeroporto Internacional','Parador — Conexão BRT','Diariamente, 04h–23h.')
 ];
 var glossario={
  parador:'O serviço Parador realiza paradas em todas as estações do itinerário.',
  expresso:'O serviço Expresso realiza paradas somente em estações selecionadas, reduzindo o número de paradas em relação ao Parador.',
  semidireto:'O serviço Semidireto sai do ponto de origem, realiza uma parada intermediária e segue até o destino.',
  direto:'O serviço Direto liga os terminais sem paradas intermediárias.',
  'conexao brt':'Conexão BRT é um serviço complementar que integra bairros e regiões aos corredores do sistema BRT. Não é um quinto tipo de parada: identifica a função de ligação do serviço.',
  semiexecutivo:'Semiexecutivo é a classificação complementar registrada para a linha ESP01. A base fornecida não detalha regras operacionais próprias dessa modalidade; por isso, o chatbot informa a classificação sem presumir conforto, tarifa ou padrão de paradas.'
 };
 function norm(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
 function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
 function fmtLine(l){
  var c=corredores[l.corredor],nome=c.nome,horarios=l.horarios.split(' | ').map(function(x){return '<li>'+esc(x)+'</li>';}).join('');
  return '<section class="ft-report ft-route-card"><header class="ft-route-top"><div class="ft-route-brand"><span class="ft-route-symbol" style="background:'+esc(c.cor)+'"></span><span>'+esc(nome)+'</span></div><span class="ft-route-system">BRT RIO</span></header><div class="ft-route-main"><div><div class="ft-eyebrow">CADASTRO DE LINHA · BRT</div><div class="ft-report-title">'+esc(l.id)+'</div></div><span class="ft-route-service">'+esc(l.servico)+'</span></div><div class="ft-route-path"><div class="ft-route-point"><span class="ft-route-point-label">SAÍDA</span><strong>'+esc(l.origem)+'</strong></div><span class="ft-route-arrow" aria-hidden="true">→</span><div class="ft-route-point ft-route-point-end"><span class="ft-route-point-label">DESTINO</span><strong>'+esc(l.destino)+'</strong></div></div><div class="ft-route-schedule"><div class="ft-route-section-title">Horários de operação</div><ul class="ft-route-hours">'+horarios+'</ul></div><div class="ft-footnote">Horários conforme a base cadastrada. Podem ocorrer ajustes operacionais; confirme nos canais oficiais do BRT.</div></section>';
 }
 // Memória curta específica do transporte: uma consulta de linha pode ser continuada
 // com "e a 46?", "e da 46?" ou "e o horário da 46?". Não persiste entre sessões.
 var ultimaLinha=null, ultimaLinhaTs=0, TTL_LINHA=15*60*1000;
 var PASSAGEIROS=/\b(passageir|transportou|transportad|movimento|moviment|quantos|quantas|carreg|embarque|desembarque|ranking|top\s+\d+|media|m[eé]dia)\b/;
 function idValido(id){return linhas.some(function(x){return x.id===String(id).toUpperCase();});}
 function responder(raw){
  var n=norm(raw);
  var defs=Object.keys(glossario).filter(function(k){return new RegExp('\\b'+k+'\\b').test(n);});
  var querDef=/\b(o que e|que significa|significado|explique|defina|diferenca|como funciona|quais sao os tipos)\b/.test(n);
  if(querDef&&/servico|parador|expresso|semidireto|direto|conexao|semiexecutivo/.test(n)&&!defs.length)defs=Object.keys(glossario);
  if(querDef&&defs.length){
   var items=defs.map(function(k){return '<div class="ft-detail-group"><strong>'+esc(k.charAt(0).toUpperCase()+k.slice(1))+'</strong><p>'+esc(glossario[k])+'</p></div>';}).join('');
   return {id:'topic',html:'<section class="ft-report"><div class="ft-eyebrow">GUIA DE SERVIÇOS · BRT</div><div class="ft-report-title">Tipos de serviço</div><div class="ft-details">'+items+'</div></section>',chips:[]};
  }
  if(PASSAGEIROS.test(n))return null; // consultas de demanda seguem para o Power BI, nunca para a ficha estática.
  var m=/\b(?:linha|servico)\s*(?:numero\s*)?(esp0?1|\d{1,3})\b/i.exec(n)||
        /\b(?:horarios?|funcionamento|partidas?)\s+(?:de\s+)?(?:a|o|da|do)?\s*(?:linha\s*)?(esp0?1|\d{1,3})\b/i.exec(n)||
        /\b(esp0?1|\d{1,3})\s+(?:do|da)\s+brt\b/i.exec(n);
  // Frases elípticas: só resolvemos número isolado quando existe uma consulta operacional recente.
  var follow=/^(?:e\s+)?(?:(?:o|a)\s+)?(?:(?:horario|funcionamento)\s+)?(?:(?:da|do|de|a|o)\s+)?(?:linha\s*)?(esp0?1|\d{1,3})\s*[?!.]*$/i.exec(n);
  if(!m&&follow&&ultimaLinha&&Date.now()-ultimaLinhaTs<TTL_LINHA&&idValido(follow[1]))m=follow;
  if(m){
   var id=m[1].toUpperCase(),l=linhas.find(function(x){return x.id===id;});
   if(l){
    ultimaLinha=id;ultimaLinhaTs=Date.now();
    return {id:'topic',html:fmtLine(l),chips:[]};
   }
  }
  return null;
 }
 var api={linhas:linhas,corredores:corredores,glossario:glossario,responder:responder,limparContexto:function(){ultimaLinha=null;ultimaLinhaTs=0;}};
 root.FarmaTransporteLinhas=api;
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
