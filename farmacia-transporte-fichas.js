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
 function stopsHtml(f){
  var d=paradas[f.id],conexao=/CONEX/.test(f.corredor),rotulo=conexao?'Pontos de parada':'Estações em que para';
  if(!d||!d.p||!d.p.length)return '<section class="ft-ficha-stops is-empty" aria-label="'+rotulo+'"><h3>'+rotulo+'</h3><p>Lista de paradas ainda não confirmada em fonte consultada; consulte o site oficial do BRT.</p></section>';
  var itens=d.p.map(function(s,i){return '<li'+(i===0||i===d.p.length-1?' class="is-end"':'')+'>'+esc(s)+'</li>';}).join('');
  var rodape=[];
  if(d.n==='e')rodape.push('Lista estimada a partir do corredor e do tipo de serviço; não confirmada em fonte específica da linha.');
  if(d.t)rodape.push(d.t);
  if(d.i===1)rodape.push('No sentido contrário, a mesma sequência invertida.');else if(!d.i)rodape.push('Sentido contrário: não consultado separadamente; em geral segue a ordem inversa.');
  return '<details class="ft-ficha-stops"'+(d.p.length<=14?' open':'')+'><summary><span>'+rotulo+'</span><b>'+d.p.length+'</b></summary>'+
   '<p class="ft-ficha-stops-dir">'+esc(d.p[0])+' → '+esc(d.p[d.p.length-1])+'</p><ol>'+itens+'</ol>'+
   '<p class="ft-ficha-stops-note">'+esc(rodape.join(' '))+'</p></details>';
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
 root.FarmaTransporteLinhas=previous;
 if(typeof module!=='undefined'&&module.exports)module.exports=previous;
})(typeof window!=='undefined'?window:globalThis);
