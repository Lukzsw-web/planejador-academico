/* Fichas operacionais BRT — reconstrução HTML/CSS das 26 fichas do PDF enviado.
 * Conteúdo e horários estruturados a partir das fichas; sem imagens rasterizadas.
 * Módulo independente: não altera o cadastro histórico de linhas nem consultas de passageiros.
 */
(function(root){
 'use strict';
 var fichas=[
  {id:'28',corredor:'CONEXÃO BRT',origem:'Curral Falso',destino:"Pingo d'Água",tipo:'CONEXÃO BRT',direcoes:[["Curral Falso x Pingo d'Água",["Diariamente: 24 horas"]],["Pingo d'Água x Curral Falso",["Diariamente: 24 horas"]]]},
  {id:'54',corredor:'CONEXÃO BRT',origem:'C. Olímpico',destino:'Anil',tipo:'CONEXÃO BRT',direcoes:[["C. Olímpico x Anil",["Diariamente: 04h–23h"]],["Anil x C. Olímpico",["Diariamente: 04h–23h"]]]},
  {id:'67',corredor:'CONEXÃO BRT',origem:'Cpo. Grande',destino:'Deodoro',tipo:'CONEXÃO BRT',direcoes:[["Cpo. Grande x Deodoro",["Diariamente: 24 horas"]],["Deodoro x Cpo. Grande",["Diariamente: 24 horas"]]]},
  {id:'68',corredor:'CONEXÃO BRT',origem:'Bangu',destino:'Deodoro',tipo:'CONEXÃO BRT',direcoes:[["Bangu x Deodoro",["Diariamente: 24 horas"]],["Deodoro x Bangu",["Diariamente: 24 horas"]]]},
  {id:'50',corredor:'TRANSOLÍMPICA',origem:'C. Olímpico',destino:'Jd. Oceânico',tipo:'PARADOR',direcoes:[["C. Olímpico x Jd. Oceânico",["Segunda a sexta: 04h–00h","Sábado: 04h–23h15","Domingo: 04h–23h20"]],["Jd. Oceânico x C. Olímpico",["Segunda a sexta: 04h–00h","Sábado: 04h15–00h","Domingo: 04h–00h"]]]},
  {id:'51',corredor:'TRANSOLÍMPICA',origem:'Deodoro',destino:'Recreio',tipo:'PARADOR',direcoes:[["Deodoro x Recreio",["Diariamente: 24 horas"]],["Recreio x Deodoro",["Diariamente: 24 horas"]]]},
  {id:'52',corredor:'TRANSOLÍMPICA',origem:'Deodoro',destino:'Alvorada',tipo:'PARADOR',direcoes:[["Deodoro x Alvorada",["Segunda a sexta: 04h–10h e 15h50–22h10","Sábado: 04h–09h05 e 16h50–22h10","Domingo: 04h–09h e 16h50–22h10"]],["Alvorada x Deodoro",["Segunda a sexta: 04h50–09h10 e 15h–23h","Sábado: 04h55–08h10 e 16h–23h","Domingo: 04h50–08h10 e 16h–23h05"]]]},
  {id:'53',corredor:'TRANSOLÍMPICA',origem:'Sulacap',destino:'Alvorada',tipo:'EXPRESSO',direcoes:[["Sulacap x Alvorada",["Segunda a sexta: 05h–23h","Sábado: 05h–19h35"]],["Alvorada x Sulacap",["Segunda a sexta: 05h35–23h35","Sábado: 05h35–20h10"]]]},
  {id:'60',corredor:'TRANSBRASIL',origem:'Gentileza',destino:'Deodoro',tipo:'PARADOR',direcoes:[["Gentileza x Deodoro",["Diariamente: 24 horas"]],["Deodoro x Gentileza",["Diariamente: 24 horas"]]]},
  {id:'70',corredor:'TRANSBRASIL',origem:'Gentileza',destino:'Margaridas',tipo:'PARADOR',direcoes:[["Gentileza x Margaridas",["Diariamente: 24 horas"]],["Margaridas x Gentileza",["Diariamente: 24 horas"]]]},
  {id:'80',corredor:'TRANSBRASIL',origem:'Gentileza',destino:'Penha',tipo:'PARADOR',direcoes:[["Gentileza x Penha",["Diariamente: 24 horas"]],["Penha x Gentileza",["Diariamente: 24 horas"]]]},
  {id:'90',corredor:'TRANSBRASIL',origem:'Gentileza',destino:'Fundão',tipo:'PARADOR',direcoes:[["Gentileza x Fundão",["Segunda a sexta: 04h05–00h","Sábado e domingo: 04h–00h"]],["Fundão x Gentileza",["Segunda a sexta: 04h05–00h","Sábado e domingo: 04h–00h"]]]},
  {id:'TIGxGIG',corredor:'TRANSBRASIL',origem:'Terminal Gentileza',destino:'Galeão',tipo:'EXPRESSO',direcoes:[["Terminal Gentileza x Galeão",["Segunda a sexta: 06h–23h40","Sábado e domingo: 06h–23h40"]],["Galeão x Terminal Gentileza",["Segunda a sexta: 06h–00h","Sábado e domingo: 06h10–00h"]]],nota:'Serviço executivo · tarifa diferenciada'},
  {id:'10',corredor:'TRANSOESTE',origem:'Sta. Cruz',destino:'Alvorada',tipo:'EXPRESSO',direcoes:[["Sta. Cruz x Alvorada",["Segunda a sexta: 04h–22h45","Sábado: 04h–22h50","Domingo: 04h–22h45"]],["Alvorada x Sta. Cruz",["Segunda a sexta: 04h40–00h","Sábado: 04h35–00h","Domingo: 04h35–00h"]]]},
  {id:'11',corredor:'TRANSOESTE',origem:'Sta. Cruz',destino:'Alvorada',tipo:'PARADOR',direcoes:[["Sta. Cruz x Alvorada",["Diariamente: 20h30–03h30"]],["Alvorada x Sta. Cruz",["Diariamente: 22h–04h"]]]},
  {id:'12',corredor:'TRANSOESTE',origem:"Pingo d'Água",destino:'Alvorada',tipo:'EXPRESSO',direcoes:[["Pingo d'Água x Alvorada",["Segunda a sexta: 04h–22h10","Sábado e domingo: 04h–22h"]],["Alvorada x Pingo d'Água",["Segunda a sexta: 04h20–23h10","Sábado e domingo: 05h–23h"]]]},
  {id:'13',corredor:'TRANSOESTE',origem:'Mato Alto',destino:'Alvorada',tipo:'EXPRESSO',direcoes:[["Mato Alto x Alvorada",["Segunda a sexta: 04h–19h10","Sábado: 04h–10h"]],["Alvorada x Mato Alto",["Segunda a sexta: 04h50–20h05","Sábado: 04h50–09h10"]]]},
  {id:'15',corredor:'TRANSOESTE',origem:'Curral Falso',destino:'Alvorada',tipo:'EXPRESSO',direcoes:[["Curral Falso x Alvorada",["Segunda a sexta: 04h–09h e 17h05–19h55","Sábado: 04h–10h e 16h05–20h"]],["Alvorada x Curral Falso",["Segunda a sexta: 05h05–07h55 e 16h–21h","Sábado: 05h05–09h e 15h–21h"]]]},
  {id:'17',corredor:'TRANSOESTE',origem:'Sta. Cruz',destino:'Cpo. Grande',tipo:'PARADOR',direcoes:[["Sta. Cruz x Cpo. Grande",["Diariamente: 24 horas"]],["Cpo. Grande x Sta. Cruz",["Diariamente: 24 horas"]]]},
  {id:'20',corredor:'TRANSOESTE',origem:'Sta. Cruz',destino:'S. Allende',tipo:'EXPRESSO',direcoes:[["Sta. Cruz x S. Allende",["Segunda a sexta: 15h10–22h","Sábado: 16h–20h"]],["S. Allende x Sta. Cruz",["Segunda a sexta: 14h05–23h","Sábado: 15h–23h"]]]},
  {id:'22',corredor:'TRANSOESTE',origem:'Jd. Oceânico',destino:'Alvorada',tipo:'PARADOR',direcoes:[["Jd. Oceânico x Alvorada",["Diariamente: 24 horas"]],["Alvorada x Jd. Oceânico",["Diariamente: 24 horas"]]]},
  {id:'25',corredor:'TRANSOESTE',origem:'Mato Alto',destino:'Alvorada',tipo:'PARADOR',direcoes:[["Mato Alto x Alvorada",["Segunda a sexta: 04h–21h","Sábado: 04h–21h","Domingo: 04h–21h05"]],["Alvorada x Mato Alto",["Segunda a sexta: 04h–22h","Sábado: 04h20–22h","Domingo: 04h20–22h05"]]]},
  {id:'35',corredor:'TRANSCARIOCA',origem:'P. da Portela',destino:'Alvorada',tipo:'PARADOR',direcoes:[["P. da Portela x Alvorada",["Diariamente: 24 horas"]],["Alvorada x P. da Portela",["Diariamente: 24 horas"]]]},
  {id:'40',corredor:'TRANSCARIOCA',origem:'P. da Portela',destino:'Alvorada',tipo:'EXPRESSO',direcoes:[["P. da Portela x Alvorada",["Segunda a sexta: 05h–10h e 14h50–20h15","Sábado: 05h–20h20"]],["Alvorada x P. da Portela",["Segunda a sexta: 05h50–09h10 e 14h–21h05","Sábado: 05h50–21h10"]]]},
  {id:'42',corredor:'TRANSCARIOCA',origem:'Manaceia',destino:'Galeão',tipo:'PARADOR',direcoes:[["Manaceia x Galeão",["Diariamente: 24 horas"]],["Galeão x Manaceia",["Diariamente: 24 horas"]]]},
  {id:'46',corredor:'TRANSCARIOCA',origem:'Penha',destino:'Alvorada',tipo:'EXPRESSO',direcoes:[["Penha x Alvorada",["Segunda a sexta: 04h–22h10","Sábado: 04h–22h50","Domingo: 04h–22h45"]],["Alvorada x Penha",["Segunda a sexta: 04h05–23h25","Sábado: 04h05–00h","Domingo: 04h10–00h"]]]}
 ];
 // Fichas das linhas que não constavam no PDF original, no mesmo modelo textual da ficha da 46:
 // nomes curtos de origem/destino e "Segunda a sexta: ..." (o cadastro dizia "Dias úteis").
 // Horários copiados do cadastro de farmacia-transporte-linhas.js, sem alteração de valores.
 var complementares=[
  {id:'14',corredor:'TRANSOESTE',origem:'Santa Eugênia',destino:'Recreio',tipo:'SEMIDIRETO',direcoes:[["Santa Eugênia x Recreio",["Segunda a sexta: 04h–09h e 17h05–19h55"]],["Recreio x Santa Eugênia",["Segunda a sexta: 05h05–07h55 e 16h–21h"]]]},
  {id:'16',corredor:'TRANSOESTE',origem:'Magarça',destino:'Alvorada',tipo:'EXPRESSO',direcoes:[["Magarça x Alvorada",["Segunda a sexta: 05h–08h"]],["Alvorada x Magarça",["Segunda a sexta: 06h–07h45"]]]},
  {id:'18',corredor:'TRANSOESTE',origem:'Pontal',destino:'Jd. Oceânico',tipo:'EXPRESSO',direcoes:[["Pontal x Jd. Oceânico",["Segunda a sexta: 04h10–10h e 16h50–20h10"]],["Jd. Oceânico x Pontal",["Segunda a sexta: 05h–09h10 e 16h–21h"]]]},
  {id:'19',corredor:'TRANSOESTE',origem:"Pingo d'Água",destino:'S. Allende',tipo:'EXPRESSO',direcoes:[["Pingo d'Água x S. Allende",["Segunda a sexta: 04h–08h e 16h50–20h05"]],["S. Allende x Pingo d'Água",["Segunda a sexta: 04h55–07h10 e 16h–21h"]]]},
  {id:'31',corredor:'TRANSCARIOCA',origem:'V. de Carvalho',destino:'Alvorada',tipo:'SEMIDIRETO',direcoes:[["V. de Carvalho x Alvorada",["Segunda a sexta: 05h–09h e 17h–19h"]],["Alvorada x V. de Carvalho",["Segunda a sexta: 06h–08h e 16h–20h"]]]},
  {id:'41',corredor:'TRANSCARIOCA',origem:'P. da Portela',destino:'Recreio',tipo:'EXPRESSO',direcoes:[["P. da Portela x Recreio",["Segunda a sexta: 05h–20h05"]],["Recreio x P. da Portela",["Segunda a sexta: 05h50–21h"]]]},
  {id:'43',corredor:'TRANSCARIOCA',origem:'Sta. Efigênia',destino:'Fundão',tipo:'EXPRESSO',direcoes:[["Sta. Efigênia x Fundão",["Segunda a sexta: 05h–09h e 16h–20h"]],["Fundão x Sta. Efigênia",["Segunda a sexta: 05h–09h e 16h–20h"]]]},
  {id:'61',corredor:'TRANSBRASIL',origem:'Gentileza',destino:'Deodoro',tipo:'EXPRESSO',direcoes:[["Gentileza x Deodoro",["Segunda a sexta: 05h–09h e 16h–19h05"]],["Deodoro x Gentileza",["Segunda a sexta: 05h–09h e 16h–19h25"]]]},
  {id:'73',corredor:'TRANSBRASIL',origem:'Gentileza',destino:'Margaridas',tipo:'EXPRESSO',direcoes:[["Gentileza x Margaridas",["Segunda a sexta: 05h30–09h e 16h–19h30"]],["Margaridas x Gentileza",["Segunda a sexta: 05h–09h e 16h–19h"]]]},
  {id:'91',corredor:'CONEXÃO BRT',origem:'Del Castilho',destino:'Bananal',tipo:'CONEXÃO BRT',direcoes:[["Del Castilho x Bananal",["Diariamente: 04h–23h"]],["Bananal x Del Castilho",["Diariamente: 04h–23h"]]]},
  {id:'95',corredor:'CONEXÃO BRT',origem:'Del Castilho',destino:'Aeroporto',tipo:'CONEXÃO BRT',direcoes:[["Del Castilho x Aeroporto",["Diariamente: 04h–23h"]],["Aeroporto x Del Castilho",["Diariamente: 04h–23h"]]]}
 ];
 var todas=fichas.concat(complementares);
 function achar(id){return todas.find(function(x){return x.id===id;})||null;}
 // Estações/pontos em que cada linha para, na ordem do percurso (n: c=confirmado em fonte, e=estimado;
 // i=1 sentido contrário é a mesma sequência invertida; t=observação). Pesquisa de 21/12/2026 em Moovit,
 // Diário do Transporte, Wikipedia e Super Rádio Tupi; sem fonte oficial acessível. Linhas ausentes: sem lista confirmada.
 var paradas={"10":{"p":["Terminal Santa Cruz","General Olímpio","Gastão Rangel","Cajueiros","Terminal Curral Falso","Santa Veridiana","Vendas de Varanda","Terminal Pingo d'Água","Magarça","Terminal Mato Alto","Recreio Shopping","Gláucio Gil","Salvador Allende","Terminal Alvorada"],"n":"c","i":1},"11":{"p":["Terminal Santa Cruz","General Olímpio","Gastão Rangel","Cajueiros","Terminal Curral Falso","Santa Veridiana","Vendas de Varanda","Terminal Pingo d'Água","Magarça","Terminal Mato Alto","Embrapa","Ctex","Ilha de Guaratiba","Pontal","Dom Bosco","Notre Dame","Recanto das Garças","Recreio Shopping","Guiomar Novaes","Gilka Machado","Nova Barra","Benvindo de Novaes","Gláucio Gil","Guignard","Gelson Fonseca","Salvador Allende","Pontões / Barra Sul","Pedra de Itaúna","Interlagos","Golfe Olímpico","Riomar","Santa Mônica Jardins","Américas Park","Novo Leblon","Bosque da Barra","Terminal Alvorada"],"n":"e","t":"Operação noturna: o trajeto noturno pode ter paradas adicionais.","i":0},"12":{"p":["Terminal Pingo d'Água","Magarça","Terminal Mato Alto","Recreio Shopping","Gláucio Gil","Salvador Allende","Terminal Alvorada"],"n":"e","i":0},"13":{"p":["Terminal Mato Alto","Ilha de Guaratiba","Recreio Shopping","Gláucio Gil","Salvador Allende","Terminal Alvorada"],"n":"e","i":0},"14":{"p":["Santa Eugênia","31 de Outubro","Cesarinho","Três Pontes","Vila Paciência","Cesarão III","Cesarão II","Cesarão I","Curral Falso","Recreio Shopping","Gláucio Gil","Salvador Allende","Terminal Recreio"],"n":"e","i":0},"15":{"p":["Terminal Curral Falso","Santa Veridiana","Vendas de Varanda","Pingo d'Água","Magarça","Terminal Mato Alto","Recreio Shopping","Gláucio Gil","Salvador Allende","Terminal Alvorada"],"n":"c","i":0},"16":{"p":["Magarça","Terminal Mato Alto","Recreio Shopping","Gláucio Gil","Salvador Allende","Terminal Alvorada"],"n":"c","i":0},"18":{"p":["Pontal","Notre Dame","Recreio Shopping","Gilka Machado","Nova Barra","Gláucio Gil","Salvador Allende","Pedra de Itaúna","Américas Park","Novo Leblon","Barra Shopping","Parque das Rosas","Bosque Marapendi","Terminal Jardim Oceânico"],"n":"c","i":0},"19":{"p":["Terminal Pingo d'Água","Magarça","Terminal Mato Alto","Recreio Shopping","Gláucio Gil","Salvador Allende"],"n":"e","t":"Mato Alto pode não fazer parte do itinerário; confirme no site oficial.","i":0},"20":{"p":["Terminal Santa Cruz","General Olímpio","Gastão Rangel","Cajueiros","Terminal Curral Falso","Santa Veridiana","Vendas de Varanda","Pingo d'Água","Magarça","Recreio Shopping","Gláucio Gil","Salvador Allende"],"n":"c","t":"Fonte lista 12 paradas; a Wikipedia indica 13 (provavelmente Mato Alto). Confirme no site oficial.","i":0},"25":{"p":["Terminal Mato Alto","Embrapa","Ctex","Ilha de Guaratiba","Pontal","Dom Bosco","Notre Dame","Recanto das Garças","Recreio Shopping","Guiomar Novaes","Gilka Machado","Nova Barra","Benvindo de Novaes","Gláucio Gil","Guignard","Gelson Fonseca","Salvador Allende","Pontões / Barra Sul","Pedra de Itaúna","Interlagos","Golfe Olímpico","Riomar","Santa Mônica Jardins","Américas Park","Novo Leblon","Bosque da Barra","Terminal Alvorada"],"n":"c","i":0},"53":{"p":["Terminal Sulacap","Marechal Fontenelle","Morro do Outeiro","Terminal Centro Olímpico","Rio 2","Via Parque","Terminal Alvorada"],"n":"c","i":1},"67":{"p":["Terminal Campo Grande","Ítalo Del Cima","Rochinha Almir Dutton","Senador Vasconcelos","Joaquim Magalhães","Jardim Oriental","Nova Esperança","Nossa Senhora de Fátima","Ivan Pessoa","Torre","Coqueiros","Vila Kennedy","Quafá","Catiri","Vigilante Fortunato","Mocidade","Jardim Água Branca","Batan","Marechal Alencastro","Terminal Deodoro"],"n":"c","t":"Pontos de ônibus convencionais (via Estrada do Lameirão); o sentido contrário pode usar outros pontos.","i":0},"35":{"p":["Terminal Paulo da Portela","Campinho","Pinto Teles","Capitão Menezes","Praça Seca","IPASE","Tanque","Aracy Cabral","Taquara","André Rocha","Merck","Divina Providência","Recanto das Palmeiras","Vila Sapê","Arroio Pavuna","Praça do Bandolim","Curicica","Pedro Correia","Rio 2","Rede Sarah","Centro Metropolitano","Via Parque","Aeroporto de Jacarepaguá","Lourenço Jorge","Terminal Alvorada"],"n":"c","t":"Lista diurna. Das 22h às 4h a linha também para em Madureira (Manaceia), Mercadão, Asa Branca e Morro do Outeiro, e deixa de passar por Pedro Correia; a lista exata da noite não foi confirmada.","i":1},"40":{"p":["Terminal Paulo da Portela","Praça Seca","Tanque","Taquara","Santa Efigênia","Curicica","Rio 2","Via Parque","Terminal Alvorada"],"n":"c","i":1},"41":{"p":["Terminal Paulo da Portela","Campinho","Praça Seca","Tanque","Taquara","Santa Efigênia","Curicica","Asa Branca","Morro do Outeiro","Terminal Recreio"],"n":"c","i":1},"42":{"p":["Madureira (Manaceia)","Mercadão","Otaviano","Vila Queiroz","Vaz Lobo","Marambaia","Vicente de Carvalho","Vila Kosmos","Pedro Taques","Praça do Carmo","Guaporé","Pastor José Santos","Penha 2","Ibiapina","Olaria","Cardoso de Moraes","Santa Luzia","Maré","Terminal Fundão (Aroldo Melodia)","Galeão I / Galeão II"],"n":"c","t":"Sentido Galeão: usa Penha 1 no lugar de Penha 2. A lista é de uma única fonte (Wikipedia) e algumas estações constam como fora de uso. De madrugada a linha faz menos paradas.","i":2},"43":{"p":["Terminal Fundão (Aroldo Melodia)","Santa Luzia","Penha 1","Vicente de Carvalho","Mercadão","Madureira (Manaceia)","Campinho","Praça Seca","Tanque","Taquara","Santa Efigênia"],"n":"c","t":"Fundão → Santa Efigênia embarca em Penha 1; no sentido contrário a parada é Penha 2. Fonte: Super Rádio Tupi (2023) e Wikipedia.","i":2},"46":{"p":["Penha 1","Vicente de Carvalho","Mercadão","Madureira (Manaceia)","Campinho","Praça Seca","Tanque","Taquara","Santa Efigênia","Rio 2","Terminal Alvorada"],"n":"c","t":"Penha → Alvorada embarca em Penha 1; Alvorada → Penha termina em Penha 2. Fonte: Wikipedia (lista por linha).","i":2},"60":{"p":["Terminal Deodoro","Guadalupe","Jardim Guadalupe","Fazenda Botafogo","Irajá","Vigário Geral","Cidade Alta","Mercado São Sebastião","Lobo Júnior","Marinha Mercante","Piscinão de Ramos","Rubens Vaz","Baixa do Sapateiro","Hospital de Bonsucesso","Fiocruz","Benfica","Vasco da Gama","INTO","Terminal Gentileza"],"n":"c","i":1},"61":{"p":["Terminal Deodoro","Guadalupe","Jardim Guadalupe","Fazenda Botafogo","Ceasa - Irajá","Fiocruz","Terminal Gentileza"],"n":"c","t":"Em dias de jogo no Vasco, também pode parar em Vasco da Gama.","i":1},"70":{"p":["Terminal Margaridas","Vigário Geral - Praça Dois","Cidade Alta","Mercado São Sebastião","Lobo Júnior","Marinha Mercante","Piscinão de Ramos","Rubens Vaz","Baixa do Sapateiro","Hospital de Bonsucesso","Fiocruz","Benfica","Vasco da Gama","INTO","Terminal Gentileza"],"n":"c","t":"Versão noturna para em menos pontos.","i":1},"73":{"p":["Terminal Margaridas","Vigário Geral - Praça Dois","Mercado São Sebastião","Rubens Vaz","Fiocruz","Terminal Gentileza"],"n":"c","t":"Em dias de jogo no Vasco, também pode parar em Vasco da Gama.","i":1},"80":{"p":["Penha","Ibiapina","Olaria","Cardoso de Moraes","Santa Luzia","Baixa do Sapateiro","Hospital de Bonsucesso","Fiocruz","Benfica","Vasco da Gama","INTO","Terminal Gentileza"],"n":"c","i":1},"90":{"p":["Terminal Fundão","Maré","Baixa do Sapateiro","Hospital de Bonsucesso","Fiocruz","Benfica","Vasco da Gama","INTO","Terminal Gentileza"],"n":"c","i":1},"TIGxGIG":{"p":["Galeão (Terminal 2)","Terminal Gentileza"],"n":"c","i":1}};
 function norm(s){
  var n=String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’']/g,"'").replace(/[^a-z0-9]+/g,' ').replace(/\s+/g,' ').trim();
  var abrevs={ql:'qual',hr:'horario',hrs:'horarios',h:'hora',func:'funcionamento',funcion:'funcionamento',q:'que',p:'para', hj:'hoje',amanh:'amanha',sab:'sabado',dom:'domingo',seg:'segunda',ter:'terca',qua:'quarta',qui:'quinta',sex:'sexta',onib:'onibus'};
  return n.split(' ').map(function(w){return abrevs[w]||w;}).join(' ');
 }
 function romanToInt(s){
  if(!/^[ivxlcdm]+$/i.test(s))return 0;
  var v={i:1,v:5,x:10,l:50,c:100,d:500,m:1000},sum=0,prev=0;
  s.toLowerCase().split('').reverse().forEach(function(ch){var n=v[ch];sum+=n<prev?-n:n;prev=Math.max(prev,n);});
  return sum>0&&sum<=3999?sum:0;
 }
 function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
 function isPassengerQuery(n){return /\b(passageir|transportou|transportad|movimento|moviment|quantos|quantas|carreg|embarque|desembarque|ranking|top\s+\d+|validac|validacao|integrac|receita|arrecad|faturamento)\b/.test(n);}
 function isScheduleQuery(n){return /\b(horari\w*|funcion\w*|roda\w*|circul\w*|opera\w*|passa\w*|primeir\w*|ultim\w*|madrugada|noite|manha|tarde|hoje|amanha|agora|abre|fecha|ate que horas|que horas|qual horario|quais horarios|ficha|grade|tabela|programacao|disponivel|tem onibus|tem brt|esta ativo|esta operando|vai ate)\b/.test(n);}
 function getRoute(n){
  if(/\b(tig\s*(?:x|\/|para)\s*gig|gentileza\s*(?:x|para)\s*galeao|galeao\s*(?:x|para)\s*gentileza)\b/.test(n))return achar('TIGxGIG');
  var m=/\b(?:linha|linhas|servico|onibus|brt|numero)\s*(?:de numero\s*)?(esp0?1|\d{1,3}|[ivxlcdm]{1,8})\b/.exec(n);
  if(!m&&isScheduleQuery(n))m=/\b(?:horarios?|funcionamento|partidas?)\s+(?:(?:da|do|de)\s+)?(?:linha\s*)?(\d{1,3}|[ivxlcdm]{1,8})\b/.exec(n);
  if(!m&&isScheduleQuery(n))m=/\b(?:a|da|do|numero)\s*(\d{1,3}|[ivxlcdm]{1,8})\b/.exec(n);
  // Em perguntas de circulação, o número pode aparecer sem a palavra linha:
  // "hoje passa 46", "46 roda domingo", "tem 46 agora".
  if(!m&&isScheduleQuery(n))m=/\b(?:passa|passam|tem|ha|existe|circula|roda|opera|funciona|vai)\s+(?:a\s+)?(\d{1,3}|[ivxlcdm]{1,8})\b/.exec(n);
  if(!m&&isScheduleQuery(n))m=/\b(\d{1,3}|[ivxlcdm]{1,8})\s+(?:passa|passam|circula|roda|opera|funciona|esta)\b/.exec(n);
  if(!m&&/^\s*\d{1,3}\s*$/.test(n))return null;
  if(!m)return null;
  var rawId=m[1].toUpperCase();
  var id=rawId.replace(/^ESP0?1$/,'TIGxGIG');
  if(/^[IVXLCDM]+$/.test(id))id=String(romanToInt(id));
  return achar(id);
 }
 function weekdayLabel(d){return ['domingo','segunda a sexta','segunda a sexta','segunda a sexta','segunda a sexta','segunda a sexta','sábado'][d.getDay()];}
 function todayNote(n){
  if(!/\b(hoje|agora|atualmente|neste momento|nesse momento)\b/.test(n))return '';
  var d=new Date(),day=weekdayLabel(d),date=d.toLocaleDateString('pt-BR');
  return '<p class="ft-ficha-today"><strong>Referência para hoje ('+esc(date)+'):</strong> '+(day==='segunda a sexta'?'dia útil':day)+'. A ficha mostra a programação prevista; não confirma a circulação em tempo real nem alterações extraordinárias.</p>';
 }
 function accentFor(c){
  var n=String(c||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  if(n.indexOf('transcarioca')>=0)return '#EC6D24';
  if(n.indexOf('transbrasil')>=0)return '#AE252B';
  if(n.indexOf('transoeste')>=0)return '#1C8FCD';
  if(n.indexOf('transolimpica')>=0)return '#17A249';
  return '#F7AB18';
 }
 function fichaShell(id,corridor,service,directions,note,stops){
  var accent=accentFor(corridor),darkText=accent==='#F7AB18';
  return '<article class="ft-ficha-card" style="--ficha-accent:'+accent+';--ficha-number-ink:'+(darkText?'#202020':'#fff')+'" aria-label="Ficha de funcionamento da linha '+esc(id)+'">'+
   '<header class="ft-ficha-top"><div class="ft-ficha-heading"><span>FUNCIONAMENTO</span></div></header>'+
   '<div class="ft-ficha-corridor">'+esc(corridor)+'</div>'+
   '<div class="ft-ficha-layout"><div class="ft-ficha-number"><strong>'+esc(id)+'</strong><span>'+esc(service||'BRT')+'</span></div>'+
   '<div class="ft-ficha-directions">'+directions+(note?'<p class="ft-ficha-note">'+esc(note)+'</p>':'')+'</div></div>'+(stops||'')+
   '</article>';
 }
 // ---------- Trens, metrô, VLT e integrações ----------
 // Estações transcritas dos mapas enviados em 23/12/2026 (mapa de ramais de trem, linhas 1, 2 e 4 do metrô e linhas 1 a 4 do VLT).
 // Horários desses modais não são cadastrados: o cartão diz isso em vez de inventar.
 var ICONES_METRO={'1':'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEgAAABICAMAAABiM0N1AAAAwFBMVEXrWQAAAAD9/Pzudy7pTQD3VwP/AAD0rYLsWwLtWgH0YgrrWwPsWgH/PwDpWwT/fwDtbyHwhkfvZQ3tWwH3xKa/PwDxk1nynGn0qXv65tmqVQDvYQb//wDeWhj52MP////aSCTMZgDyYAb/f3/1sIb40bkAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAArUbYcAAAAQHRSTlP+AP///wgB/3LO/1CvBDMC//8RjP8E/////wMnAQv/AQcFUgL//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACXWdmwAAArxJREFUeNrtmNmWoyAQhgsVwhbtQHeWSXqZ6Zn3f8Up0URUUEJyN/Nf5JyIfhbI8lcBCYltGf4axbWAXkJzZW5Nc0EIQ/HnzDXMpHmNTZQlgVoM5QIkBCRBcBNEzUCIMRYWZam7bRGE4RgOq8KopkGNQT8IUQISJJS7OQZ6I9RCouw73h4BbUktZCoIRI0PBEFbouAuKZ8EHofDneIeCR7gjEjwCMcnwfV7KciSun476OdPDZmq+/nkQKwxIhckTMNuIEq0zAVJ3a07cBxvgCqn2GOhVuVI4DrmXd7tUbvY6/ehVtc5aAOyQ8fKwqkMhlOeQq3StiEBYYx6VxdA1a4owq2UMQS9EZsEqg5FDGQRAoz4I7QA+l1EQWAIg2a8NqKg12IBxEkD7CISQPKjWAKJC4PJ4giDrp8rBsKFAoTLVZDsAaddBCQ5gnRCRH86jpSxiDQBCgkgeXKcKv5NKagUUHv5hEPwEgUp4Emg6vDRDmUcxEEngXrFQRrEc0CzjTEXBP9B/zJIPG9CPm2J8OeAONTPAdVpG9s6iKZttasgnbb5r7a6zT94HMmqdzAjD1NdN/8qcBw1JHRAvg5yr5c7p33XenB/vJ4IPGknNr0spjrg66tjMdex8q07jF1NJgh9TWtr+KMg3tqasNGagjYB0OYGMs5ojUOSx81EbrDLzVylH1BnRhsx9a2eIpeHeSF+9mYUrWS27+/mEB0Mu8037HYw7JgSN/kpREOHFII0hOaCDD7spVnZw1RfKwBAHkrY1DTxy0iNJ+kxkAdIKpQcu7T/3vHZxgoIND0BlJrGCgiuBMPT8+txxWZcZMFFU+sUjK5xiS7Wj2hKvaat1dC1QhQG9cUXUYK/T8MJ19jwXRcV7aBW34F61kKxjio7i0vYXya9WNehWtbnGeuHXQFRaKwenj9bCg2XD/8CeqIhYPccu9IAAAAASUVORK5CYII=','2':'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEgAAABICAMAAABiM0N1AAAAwFBMVEUvpk4AAAD8/PxQtGozsVQvp0+LzJzT69lVqlUvpk8A/wAvpU4xpk8vpU4/vz8wp08vpk4/fz+q2bYA/39ErmBywoea06ktm0tkvHoAf38AfwAgn0FCrV644MIwlzfb7uDd8OI2sU1qv4CRz6K338Ednj8fn0EniU5//38AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACuqWNjAAAAQHRSTlP+AP///9D//wNuAU0RLwSxkQT/Av///xD/AgL///8H//8L//////8NAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA2eXcoAAAAvxJREFUeNqtmNuWqyAMhpMqrQgU1N1qT9M57cP7P+FGrBYRK+r8F12zFL9JIsQkgD6l+1T/ckEVIWBEiKKMd7eGAh8m0T+CShhIUqFvJWkYSGM4JRDHQ5C+RmhplkyCaowCD6SDgeIeFAy8KukrTIOifOBfH1QgMjKBMSjCzOIxUIZvCgKl/urlI6A9ihBzWqOEfsAL2iODWWI2CSwOhZmiFgksTjwXFFN8c0FLOIa074OSufF5ximxQQUKWCjx2E/Q7GdOloIIb/Y4NI6peCkoVo1zsCZAdpg0KD2VoY5FVRVFA+c+TqkBZfabr3a1jj7K521j9J5H7h7IalCacuvqV7PYY8xu85Tzj3iaalDWi/TWLNwNOIdNT99OvDOEFG2DxkAOx7WpxBScszEC2rqgTeScFDgjCbAImggdq+pw85hE8AzO4RgDXfXVHC76r9+5WXJ3Dgo4p34MpKP01b4/r2+AMgwEzwc9IInAAcJAT72bNYf+VgL2MyAGdD6oca3qp2+Qs0GeYOvyAshc0OXoO45kPujhWe6CYC7o5gvRUFOg1rEdrAQdN75QzwflD84WVoGubZbMYRUo8ubHkff2AtRlydyLCQZtRzJ/C1KBoM4ef5xV6KHt4vN58ddcIMJAu4n9IwITWzW1Dz8CU+1jIx4uIyWJDE3+d3P59qIEDPscXR+O/RkjcYQC5RB0v/5q1UuKtnr5EQv9yWbx5Lc52gxl7e9Yl+66rOGwFqTrGlPW0HgdyFRadaFVrrWoNIVW36QFoLb0Q/yXWCkgcuW/ar01khRdeby47m9KmuSnC3bdQhRkISkmhdVC4An5Uou4frjXZok1AbIav2xZP8K6VhsWt8ZOewy4gsR8zfHMtr8ebAh/u17HqZThAwRZ9kYR4ExqaHjP35/Y9Ics5zOKEKNiKTA9v5wfZQHzGjOrSaYGUbqtfGNkfIRUz7S4bl/DRmPI5NhoTDIMG421KM7UoFIlygz+ktCpX73WLBaMKlkPEAmRkjLxvDPUf+bHIh/tUny6AAAAAElFTkSuQmCC','4':'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEgAAABICAMAAABiM0N1AAAAwFBMVEXy5AAAAAD+/vz//wDz6C3+8gD485Xw2QD04wDw1wD160zzugDvyQD24QD797L38HX27mf8+tby1ACqqgDx3gDw2wDw3gD14gC/vwD04gDuzgD31ADw3wDXpgDopgDXnADXsAD34AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAY/bLPAAAAQHRSTlP+AP8C////cNFK/wsUcv////8rA6yPyI8EsS4T8Q0LDQ1DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAhPMBIwAAAnFJREFUeNqtmOuaoyAMhj88W7RV67TTw8zu3v9NLgergKig5EcfnxLfJikJISA2iWnMPl9l/SgwSPGoy9e4NBfYMFy1qx9AmmIU/vyou8/6NoirVXWhQRRYUVdW1AzEMXdYICMM90qorYLYT9F6DSNR9e/MKJjmlMUGRqCKkpDrMuib/L3DUe4/TH0BFJOnizkfo55aoKBySnhJqZKgcHJ4Sq6QoHBSX1CqkHCAo5GwMz6zOEnQlXTYKd2wnwQovtJiL6h4XeMJRL7SvaD0i4yg3QFSwwSeqKpjJyFezlU8gWH880kkJFl5MTtLSbQ9AGZQpWhtg05RZOpwk8ByWI30NqidgVi8vwlYJYOPRVk0twgViWHkxhYoiSwgHiUGuvlY1NpAuDEQecIDNDmm63Qs2HrWr4MUxzQd5htI7wESjrXtHNQTULi7dhFrzRyEd4XSHSTXWlhADGMUxjXQWSydYAk2cvTOoEasnGEDpT1uzq7JFVhBDPN2BX0cs4OWdkqykPRnLIJcLRodO2iRdKw5DFIcO+aa9u0Bi2TSX3AUpDkGa4rAaUPKN7PmImWwKGOPyYRxSJFTtCiXKUVyHAE1Y2VzKSMOIIah7yCgyqXUboN4qfUq/toJcDKKf2fTWt1rrfU4sh+Q2SRLhcA8IO1Hti2ey6DhyKY4CgLlR3Zsa2tWQe28rYmXGi0/i2SjZTT9mSnzYA8LMFo/oxnd0WnToRkN1h6Ha9iPXSGocoUIdqkJd80Kd/ELdxUNdzkOd10PN0DgI40/7iMNujzSCDdkEWOf39xh7POzMfYJN4gKOBoLN6zTxof9ND7s639r48P/Ua0eH75GA5IAAAAASUVORK5CYII='};
 function lista(s){return s.split('|');}
 var TRONCO_SARACURUNA=lista('Central do Brasil|São Cristóvão|Maracanã|Triagem|Manguinhos|Bonsucesso|Ramos|Olaria|Penha|Penha Circular|Brás de Pina|Cordovil|Parada de Lucas|Vigário Geral|Duque de Caxias|Corte Oito|Gramacho|Campos Elíseos|Jardim Primavera|Saracuruna');
 var trens=[
  {id:'deodoro',corNome:'Vermelha',nome:'Ramal Deodoro',cor:'#C8102E',p:lista('Central do Brasil|Praça da Bandeira|São Cristóvão|Maracanã|Mangueira/Jamelão|São Francisco Xavier|Riachuelo|Sampaio|Engenho Novo|Méier|Engenho de Dentro|Piedade|Quintino|Cascadura|Madureira|Oswaldo Cruz|Prefeito Bento Ribeiro|Marechal Hermes|Deodoro'),nota:'Mangueira/Jamelão: somente saída, através da estação Maracanã.'},
  {id:'santa-cruz',corNome:'Verde',nome:'Ramal Santa Cruz',cor:'#6A9E1F',p:lista('Central do Brasil|São Cristóvão|Maracanã|Engenho de Dentro|Madureira|Deodoro|Vila Militar|Magalhães Bastos|Realengo|Mocidade/Padre Miguel|Guilherme da Silveira|Bangu|Senador Camará|Santíssimo|Augusto Vasconcelos|Campo Grande|Benjamim do Monte|Inhoaíba|Cosmos|Paciência|Tancredo Neves|Santa Cruz')},
  {id:'japeri',corNome:'Azul',nome:'Ramal Japeri',cor:'#1F7FC4',p:lista('Central do Brasil|São Cristóvão|Maracanã|Silva Freire|Engenho de Dentro|Madureira|Deodoro|Ricardo de Albuquerque|Anchieta|Olinda|Nilópolis|Edson Passos|Mesquita|Presidente Juscelino|Nova Iguaçu|Comendador Soares|Austin|Queimados|Engenheiro Pedreira|Japeri'),nota:'Silva Freire: dias úteis, das 10h às 15h.'},
  {id:'paracambi',corNome:'Azul-clara',nome:'Extensão Paracambi',cor:'#7CC4F2',escuro:true,p:lista('Japeri|Lages|Paracambi')},
  {id:'belford-roxo',corNome:'Roxa',nome:'Ramal Belford Roxo',cor:'#4B1A7E',p:lista('Central do Brasil|São Cristóvão|Maracanã|Triagem|Jacarezinho|Del Castilho|Pilares|Tomás Coelho|Cavalcanti|Mercadão de Madureira|Rocha Miranda|Honório Gurgel|Barros Filho|Costa Barros|Pavuna/São João de Meriti|Vila Rosali|Agostinho Porto|Coelho da Rocha|Belford Roxo')},
  {id:'saracuruna',corNome:'Laranja',nome:'Ramal Saracuruna',cor:'#D9751A',p:TRONCO_SARACURUNA,terminais:['Gramacho']},
  {id:'vila-inhomirim',corNome:'Dourada',nome:'Extensão Vila Inhomirim',cor:'#B5A21A',escuro:true,p:lista('Saracuruna|Morabi|Imbariê|Manoel Belo|Parada Angélica|Piabetá|Fragoso|Vila Inhomirim')},
  {id:'guapimirim',corNome:'Amarela',nome:'Extensão Guapimirim',cor:'#F5C918',escuro:true,p:lista('Saracuruna|Parque Estrela|Santa Dalila|Suruí|Santa Guilhermina|Iriri|Magé|Jardim Nova Marília|Jororó|Citrolândia|Parada Ideal|Jardim Guapimirim|Parada Modelo|Parada Bananal|Guapimirim')}
 ];
 var TRONCO_METRO='Central|Presidente Vargas|Uruguaiana|Carioca|Cinelândia|Glória|Catete|Largo do Machado|Flamengo|Botafogo';
 var metros=[
  {id:'1',corNome:'Laranja',nome:'Linha 1',cor:'#EB5900',p:lista('Uruguai|Saens Peña|São Francisco Xavier|Afonso Pena|Estácio|Praça Onze|'+TRONCO_METRO+'|Cardeal Arcoverde|Siqueira Campos|Cantagalo|General Osório')},
  {id:'2',corNome:'Verde',nome:'Linha 2',cor:'#30A64F',p:lista('Pavuna|Engenheiro Rubens Paiva|Acari / Fazenda Botafogo|Coelho Neto|Colégio|Irajá|Vicente de Carvalho|Thomaz Coelho|Engenho da Rainha|Inhaúma|Del Castilho|Maria da Graça|Triagem|Maracanã|São Cristóvão|Cidade Nova|'+TRONCO_METRO)},
  {id:'4',corNome:'Amarela',nome:'Linha 4',cor:'#F2E300',escuro:true,p:lista('General Osório|Nossa Senhora da Paz|Jardim de Alah|Antero de Quental|São Conrado|Jardim Oceânico')}
 ];
 var vlts=[
  {id:'1',corNome:'Azul',nome:'Linha 1',cor:'#005CB9',p:lista('Terminal Intermodal Gentileza|Rodoviária|Equador|Pereira Reis|Gamboa|Providência|Harmonia|Parada dos Navios / Valongo|Parada dos Museus|São Bento|Candelária|Sete de Setembro|Carioca|Cinelândia|Antônio Carlos - MAM|Santos Dumont')},
  {id:'2',corNome:'Verde',nome:'Linha 2',cor:'#76BC21',escuro:true,p:lista('Praça XV|Colombo|Tiradentes|Saara|Cristiano Ottoni / Pequena África|Central|Gamboa|Santo Cristo|Cordeiro da Graça|Rodoviária|Praia Formosa')},
  {id:'3',corNome:'Amarela',nome:'Linha 3',cor:'#F6BE00',escuro:true,p:lista('Santos Dumont|Antônio Carlos - MAM|Cinelândia|Carioca|Sete de Setembro|Candelária|Santa Rita / Pretos Novos|Camerino / Rosas Negras|Cristiano Ottoni / Pequena África|Central')},
  {id:'4',corNome:'Laranja',nome:'Linha 4',cor:'#FA7832',escuro:true,p:lista('Praça XV|Colombo|Tiradentes|Saara|Cristiano Ottoni / Pequena África|Central|Vila Olímpica|Pereira Reis|Equador|Rodoviária|Terminal Intermodal Gentileza')}
 ];
 var MODAIS={trem:{rotulo:'Trem',operadora:'Trens RJ',linhas:trens},metro:{rotulo:'Metrô',operadora:'MetrôRio',linhas:metros},vlt:{rotulo:'VLT',operadora:'Motiva',linhas:vlts},brt:{rotulo:'BRT',operadora:'Mobi Rio',linhas:[]}};
 // Cada ponto de integração lista o nome da estação em cada modal. Nome igual não basta (Irajá, Vigário Geral e
 // Fazenda Botafogo do BRT ficam longe das estações homônimas), por isso a relação é explícita.
 // "tambem" marca modais indicados nos mapas sem estação correspondente identificada.
 var integracoes=[
  {trem:['Central do Brasil'],metro:['Central'],vlt:['Central','Cristiano Ottoni / Pequena África']},
  {trem:['São Cristóvão'],metro:['São Cristóvão']},
  {trem:['Maracanã'],metro:['Maracanã']},
  {trem:['Triagem'],metro:['Triagem']},
  {trem:['Del Castilho'],metro:['Del Castilho'],brt:['Del Castilho']},
  {trem:['Pavuna/São João de Meriti'],metro:['Pavuna']},
  {metro:['Vicente de Carvalho'],brt:['Vicente de Carvalho']},
  {metro:['Jardim Oceânico'],brt:['Terminal Jardim Oceânico']},
  {metro:['General Osório']},
  {metro:['Carioca'],vlt:['Carioca']},
  {metro:['Cinelândia'],vlt:['Cinelândia']},
  {vlt:['Saara'],tambem:['metro']},
  {vlt:['Camerino / Rosas Negras'],tambem:['metro']},
  {vlt:['Sete de Setembro','Colombo']},
  // Pares indicados pelos quadros de linha nas imagens do VLT (mesma parada, nomes diferentes por linha).
  {vlt:['Gamboa','Vila Olímpica']},
  {vlt:['Pereira Reis','Santo Cristo']},
  {vlt:['Equador','Cordeiro da Graça']},
  {vlt:['Terminal Intermodal Gentileza'],brt:['Terminal Gentileza']},
  {trem:['Santa Cruz'],brt:['Terminal Santa Cruz']},
  {trem:['Campo Grande'],brt:['Terminal Campo Grande']},
  {trem:['Deodoro'],brt:['Terminal Deodoro']},
  {trem:['Madureira'],brt:['Madureira (Manaceia)']},
  {trem:['Mercadão de Madureira'],brt:['Mercadão']},
  {trem:['Penha'],brt:['Penha','Penha 1','Penha 2']},
  {trem:['Olaria'],brt:['Olaria']},
  {trem:['Paciência'],tambem:['brt']},{trem:['Cosmos'],tambem:['brt']},{trem:['Inhoaíba'],tambem:['brt']},
  {trem:['Magalhães Bastos'],tambem:['brt']},{trem:['Vila Militar'],tambem:['brt']},
  {trem:['Penha Circular'],tambem:['brt']},{trem:['Ramos'],tambem:['brt']}
 ];
 function hubDe(modo,estacao){return integracoes.find(function(h){return h[modo]&&h[modo].indexOf(estacao)>=0;})||null;}
 function integracoesDe(modo,linhaId,estacao){
  var h=hubDe(modo,estacao),out=[];
  ['trem','metro','vlt','brt'].forEach(function(m){
   var nomes=h&&h[m]?h[m].slice():[];
   if(m===modo&&nomes.indexOf(estacao)<0)nomes.push(estacao);
   // Trens, metrô e VLT: outras linhas que param na mesma estação.
   var achou=false;
   MODAIS[m].linhas.forEach(function(l){
    if(m===modo&&l.id===linhaId)return;
    if(nomes.some(function(n){return l.p.indexOf(n)>=0;})){out.push({modo:m,linha:l});achou=true;}
   });
   if(!achou&&m!==modo&&((m==='brt'&&h&&h.brt)||(h&&h.tambem&&h.tambem.indexOf(m)>=0)))out.push({modo:m,linha:null});
  });
  return out;
 }
 // Traçado do ícone enviado no PDF dos ramais (cor de cada página).
 function iconeTrem(cor){
  return '<svg viewBox="120 120 570 570" aria-hidden="true" focusable="false"><circle cx="405" cy="405" r="285" fill="'+cor+'"/><path fill="#fff" fill-rule="evenodd" d="M309 199H479C509 199 533 223 533 253V472C532 494 515 513 492 516L555 612H517L506 596H306L294 612H255L319 516C296 514 278 495 277 472V253C275 230 288 208 309 199ZM342 544L327 565H484L471 544Z"/><g fill="'+cor+'"><rect x="369" y="211" width="73" height="35" rx="7"/><rect x="309" y="258" width="193" height="93" rx="30"/><circle cx="332" cy="460" r="25.5"/><circle cx="476" cy="460" r="25.5"/></g></svg>';
 }
 function icone(modo,l){
  if(!l)return '<span class="ft-int-texto">'+MODAIS[modo].rotulo+'</span>';
  var nome=esc(MODAIS[modo].rotulo+' · '+l.nome),dentro;
  if(modo==='trem')dentro=iconeTrem(l.cor);
  else if(modo==='metro')dentro='<img src="'+ICONES_METRO[l.id]+'" alt="">';
  else dentro='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="1" y="1" width="22" height="22" fill="'+l.cor+'"/><text x="12" y="16.2" text-anchor="middle" font-size="12" font-weight="800" fill="'+(l.id==='3'?'#1a1a1a':'#fff')+'">'+l.id+'</text></svg>';
  return '<span class="ft-int-icone" role="img" aria-label="'+nome+'" title="'+nome+'">'+dentro+'</span>';
 }
 function nomeNaLegenda(modo,l){
  if(!l)return MODAIS[modo].rotulo;
  if(modo==='trem')return l.nome;
  return l.nome+(modo==='metro'?' do metrô':' do VLT');
 }
 // Uma linha do trajeto: bolinha centrada no trilho, nome e integrações. A legenda nomeia cada ícone usado.
 function trajetoHtml(modo,linhaId,estacoes,terminais){
  var usados=[];
  var itens=estacoes.map(function(s,i){
   var ints=integracoesDe(modo,linhaId,s);
   ints.forEach(function(x){if(!usados.some(function(u){return u.modo===x.modo&&u.linha===x.linha;}))usados.push(x);});
   var cheia=i===0||i===estacoes.length-1||(terminais||[]).indexOf(s)>=0;
   return '<li'+(cheia?' class="is-end"':'')+'><span class="ft-parada">'+esc(s)+'</span>'+
    (ints.length?'<span class="ft-int"><span class="ft-sr">Integração: </span>'+ints.map(function(x){return icone(x.modo,x.linha);}).join('')+'</span>':'')+'</li>';
  }).join('');
  var ordem=['trem','metro','vlt','brt'];
  usados.sort(function(a,b){
   return ordem.indexOf(a.modo)-ordem.indexOf(b.modo)||MODAIS[a.modo].linhas.indexOf(a.linha)-MODAIS[b.modo].linhas.indexOf(b.linha);
  });
  var legenda=usados.map(function(x){
   return '<div class="ft-legenda-item">'+(x.linha?icone(x.modo,x.linha):'<span class="ft-int-texto" aria-hidden="true">'+MODAIS[x.modo].rotulo+'</span>')+'<span>'+esc(nomeNaLegenda(x.modo,x.linha))+'</span></div>';
  }).join('');
  return {ol:'<ol>'+itens+'</ol>',legenda:legenda?'<div class="ft-legenda"><h4>Legenda das integrações</h4>'+legenda+'</div>':''};
 }
 // Sanfona de estações, igual para todos os modais.
 function sanfonaHtml(rotulo,estacoes,t,notas){
  return '<details class="ft-ficha-stops"'+(estacoes.length<=14?' open':'')+'><summary><span>'+rotulo+'</span><b>'+estacoes.length+'</b></summary>'+
   '<p class="ft-ficha-stops-dir">'+esc(estacoes[0])+' → '+esc(estacoes[estacoes.length-1])+'</p>'+t.ol+t.legenda+
   (notas?'<p class="ft-ficha-stops-note">'+esc(notas)+'</p>':'')+'</details>';
 }
 // Mesma ficha do BRT: faixa com o nome da linha pela cor, bloco do número (ou do ramal) e os dois sentidos.
 function cartaoTrilho(modo,l){
  var m=MODAIS[modo],ini=l.p[0],fim=l.p[l.p.length-1],tinta=l.escuro?'#1a1a1a':'#fff';
  var tipo=modo!=='trem'?'Linha':/^Extensão /.test(l.nome)?'Extensão':'Ramal';
  var destaque=modo==='trem'?l.nome.replace(/^(Ramal|Extensão) /,''):'0'+l.id;
  var sentidos=[ini+' x '+fim,fim+' x '+ini].map(function(x,i){
   return '<section class="ft-ficha-direction" aria-label="Sentido '+(i+1)+'"><h3>'+esc(x)+'</h3><ul><li>Horários não cadastrados</li></ul></section>';
  }).join('');
  var sanfona=sanfonaHtml('Estações em que para',l.p,trajetoHtml(modo,l.id,l.p,l.terminais),l.nota||'');
  return '<article class="ft-ficha-card ft-trilho" style="--ficha-accent:'+l.cor+';--ficha-number-ink:'+tinta+';--ficha-orange:'+l.cor+'" aria-label="'+esc(m.rotulo+', '+l.nome)+'">'+
   '<header class="ft-ficha-top"><div class="ft-ficha-heading"><span>FUNCIONAMENTO</span></div></header>'+
   '<div class="ft-ficha-corridor">Linha '+esc(l.corNome)+'</div>'+
   '<div class="ft-ficha-layout"><div class="ft-ficha-number"><span>'+tipo+'</span><strong'+(modo==='trem'?' class="is-nome"':'')+'>'+esc(destaque)+'</strong><span>'+esc(m.operadora)+'</span></div>'+
   '<div class="ft-ficha-directions">'+sentidos+'</div></div>'+sanfona+'</article>';
 }
 var NOMES_TREM=[['paracambi',/\bparacambi\b/],['vila-inhomirim',/\b(vila )?i(n?h)?omirim\b/],['guapimirim',/\bguapimirim\b/],['deodoro',/\bdeodoro\b/],['santa-cruz',/\bsanta cruz\b/],['japeri',/\bjaperi\b/],['belford-roxo',/\bbelford rox[oa]\b/],['saracuruna',/\bsaracuruna\b/]];
 function chipsDe(modo){return MODAIS[modo].linhas.map(function(l){return {label:l.nome,q:modo==='trem'?l.nome:l.nome+' do '+(modo==='metro'?'metrô':'VLT')};});}
 function responderTrilho(raw){
  var n=norm(raw);
  if(n.split(' ').length>12)return null; // relato longo que só menciona o transporte segue para a conversa
  if(/\b(passageir\w*|transportou|transportad\w*|movimento|quantos|quantas|ranking|validac\w*|receita|arrecad\w*|faturamento|media|top \d+)\b/.test(n))return null;
  if(/\bintegrac\w*/.test(n)&&/\b(mes|ano|semana|20\d\d|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/.test(n))return null;
  var modo=/\bvlt\b/.test(n)?'vlt':/\bmetro(rio)?\b/.test(n)?'metro':/\bbrt\b/.test(n)?null:/\b(trem|trens|ramal|ramais|extensao)\b/.test(n)?'trem':null;
  if(!modo)return null;
  var achadas=[];
  if(modo==='trem'){
   // "trem de Deodoro a Santa Cruz" cita duas pontas: o ramal pedido é o destino (o último nome).
   var pos=NOMES_TREM.map(function(x){var r=x[1].exec(n);return r?{id:x[0],i:r.index}:null;}).filter(Boolean).sort(function(a,b){return a.i-b.i;});
   if(pos.length){var id=pos[pos.length-1].id;achadas=[trens.find(function(l){return l.id===id;})];}
  }else{
   var r=/\b(?:linha|l|vlt)\s*([1-4])\b/.exec(n)||/^(?:o )?metro ([124])$/.exec(n);
   if(r)achadas=MODAIS[modo].linhas.filter(function(l){return l.id===r[1];});
  }
  if(achadas.length)return {id:'topic',html:cartaoTrilho(modo,achadas[0]),chips:[]};
  // Sem linha identificada: só oferece a escolha em pedidos curtos e genéricos sobre o modal.
  if(/^(?:(?:quais|qual|me|mostr\w*|ver|mapa|sao|as|os|a|o|de|do|da|dos|das|linhas?|ramal|ramais|estacoes|paradas|trem|trens|metro|metrorio|vlt|rio) ?)+$/.test(n))
   return {id:'topic',html:'<p>Qual '+(modo==='trem'?'ramal de trem':'linha do '+(modo==='metro'?'metrô':'VLT'))+'?</p>',chips:chipsDe(modo)};
  return null;
 }
 function stopsHtml(f){
  var d=paradas[f.id],conexao=/CONEX/.test(f.corredor),rotulo=conexao?'Pontos de parada':'Estações em que para';
  if(!d||!d.p||!d.p.length)return '<section class="ft-ficha-stops is-empty" aria-label="'+rotulo+'"><h3>'+rotulo+'</h3><p>Lista de paradas ainda não confirmada em fonte consultada; consulte o site oficial do BRT.</p></section>';
  var rodape=[];
  if(d.n==='e')rodape.push('Lista estimada a partir do corredor e do tipo de serviço; não confirmada em fonte específica da linha.');
  if(d.t)rodape.push(d.t);
  if(d.i===1)rodape.push('No sentido contrário, a mesma sequência invertida.');else if(!d.i)rodape.push('Sentido contrário: não consultado separadamente; em geral segue a ordem inversa.');
  return sanfonaHtml(rotulo,d.p,trajetoHtml('brt',f.id,d.p),rodape.join(' '));
 }
 function card(f){
  var directions=f.direcoes.map(function(d,i){
   var items=d[1].map(function(x){return '<li>'+esc(x)+'</li>';}).join('');
   return '<section class="ft-ficha-direction" aria-label="Sentido '+(i+1)+'"><h3>'+esc(d[0])+'</h3><ul>'+items+'</ul></section>';
  }).join('');
  return fichaShell(f.id==='TIGxGIG'?'TIG x GIG':f.id,f.corredor,f.tipo,directions,f.nota||'',stopsHtml(f));
 }
 function stopKey(s){
  var n=norm(s).replace(/\bterminal\b/g,'').trim(),p=/\(([^)]+)\)/.exec(n);
  return p?p[1].trim():n;
 }
 function cardFromCatalog(l){
  var api=root.FarmaTransporteLinhas||{},c=api.corredores&&api.corredores[l.corredor];
  var corredor=c?c.nome:String(l.corredor||'BRT').toUpperCase();
  var origem=stopKey(l.origem),destino=stopKey(l.destino),sentidos=[[],[]];
  String(l.horarios||'Horários não cadastrados.').split(/\s*\|\s*/).forEach(function(grupo){
   grupo.split(/\s*;\s*/).forEach(function(item){
    var n=norm(item),a=origem&&n.indexOf(origem)>=0,b=destino&&n.indexOf(destino)>=0;
    if(a&&!b)sentidos[0].push(item);
    else if(b&&!a)sentidos[1].push(item);
    else {sentidos[0].push(item);sentidos[1].push(item);}
   });
  });
  return card({id:l.id,corredor:corredor,tipo:l.servico,direcoes:[
   [l.origem+' x '+l.destino,sentidos[0].length?sentidos[0]:['Horários não cadastrados.']],
   [l.destino+' x '+l.origem,sentidos[1].length?sentidos[1]:['Horários não cadastrados.']]
  ]});
 }
 var ultimaLinhaOperacional=null,ultimaLinhaOperacionalTs=0,TTL_OPERACIONAL=15*60*1000;
 function responder(raw){
  var n=norm(raw);
  if(isPassengerQuery(n))return null;
  var ficha=getRoute(n),linha=null,api=root.FarmaTransporteLinhas||{};
  var follow=/^(?:e\s+)?(?:(?:o|a)\s+)?(?:(?:horario|funcionamento)\s+)?(?:(?:da|do|de|a|o)\s+)?(?:linha\s*)?(esp0?1|\d{1,3})\s*[?!.]*$/.exec(n);
  if(!ficha&&follow&&ultimaLinhaOperacional&&Date.now()-ultimaLinhaOperacionalTs<TTL_OPERACIONAL){
   var idFollow=follow[1].toUpperCase();
   ficha=achar(idFollow);
   if(!ficha)linha=(api.linhas||[]).find(function(x){return x.id===idFollow;})||null;
  }
  if(!ficha&&!linha&&!isScheduleQuery(n)&&! /\b(linha|servico|onibus|brt|ficha)\b/.test(n))return null;
  if(!ficha&&!linha){
   var m=/\b(?:linha|linhas|servico|onibus|brt|numero)\s*(?:de numero\s*)?(esp0?1|\d{1,3})\b/.exec(n)||
         /\b(?:horarios?|funcionamento|partidas?)\s+(?:(?:da|do|de)\s+)?(?:linha\s*)?(esp0?1|\d{1,3})\b/.exec(n)||
         /\b(?:a|da|do|numero)\s*(esp0?1|\d{1,3})\b/.exec(n)||
         /\b(?:passa|passam|tem|ha|existe|circula|roda|opera|funciona|vai)\s+(?:a\s+)?(esp0?1|\d{1,3})\b/.exec(n)||
         /\b(esp0?1|\d{1,3})\s+(?:passa|passam|circula|roda|opera|funciona|esta)\b/.exec(n);
   if(m)linha=(api.linhas||[]).find(function(x){return x.id===m[1].toUpperCase();})||null;
  }
  if(ficha||linha){
   var routeId=String(ficha?ficha.id:linha.id).toUpperCase();
   ultimaLinhaOperacional=routeId;ultimaLinhaOperacionalTs=Date.now();
   return {id:'topic',html:todayNote(n)+(ficha?card(ficha):cardFromCatalog(linha)),chips:[]};
  }
  return null;
 }
 var previous=root.FarmaTransporteLinhas||{};
 var previousResponder=typeof previous.responder==='function'?previous.responder:function(){return null;};
 function responderAmplo(raw){
  var n=norm(raw);
  var trilho=responderTrilho(raw);
  if(trilho){previousResponder(raw);return trilho;}
  if(isPassengerQuery(n))return previousResponder(raw);
  var own=responder(raw);
  if(own){previousResponder(raw);return own;}
  // Consultas operacionais não retornam mais os cartões genéricos antigos.
  // Se não houver linha reconhecida, não há fallback para o renderizador legado.
  if(isScheduleQuery(n)){previousResponder(raw);return null;}
  return previousResponder(raw);
 }
 previous.responder=responderAmplo;
 previous.fichasOperacionais=fichas;
 previous.fichasComplementares=complementares;
 previous.paradasPorLinha=paradas;
 previous.responderFichaPDF=responder;
 previous.responderTrilho=responderTrilho;
 previous.trilhos=MODAIS;
 previous.integracoes=integracoes;
 previous.integracoesDe=integracoesDe;
 root.FarmaTransporteLinhas=previous;
 if(typeof module!=='undefined'&&module.exports)module.exports=previous;
})(typeof window!=='undefined'?window:globalThis);
