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
 // A 28 foi desativada (substituída pela 828): continua no arquivo como registro, mas não é mais oferecida.
 var todas=fichas.concat(complementares).filter(function(f){return f.id!=='28';});
 function achar(id){return todas.find(function(x){return x.id===id;})||null;}
 // Estações/pontos em que cada linha para, na ordem do percurso (n: c=confirmado em fonte, e=estimado;
 // i=1 sentido contrário é a mesma sequência invertida; t=observação). Pesquisa de 21/12/2026 em Moovit,
 // Diário do Transporte, Wikipedia e Super Rádio Tupi; sem fonte oficial acessível. Linhas ausentes: sem lista confirmada.
 var paradas={"10":{"p":["Terminal Santa Cruz","General Olímpio","Gastão Rangel","Cajueiros","Terminal Curral Falso","Santa Veridiana","Vendas de Varanda","Terminal Pingo d'Água","Magarça","Terminal Mato Alto","Recreio Shopping","Gláucio Gil","Salvador Allende","Terminal Alvorada"],"n":"c","i":1},"11":{"p":["Terminal Santa Cruz","General Olímpio","Gastão Rangel","Cajueiros","Terminal Curral Falso","Santa Veridiana","Vendas de Varanda","Terminal Pingo d'Água","Magarça","Terminal Mato Alto","Embrapa","Ctex","Ilha de Guaratiba","Pontal","Dom Bosco","Notre Dame","Recanto das Garças","Recreio Shopping","Guiomar Novaes","Gilka Machado","Nova Barra","Benvindo de Novaes","Gláucio Gil","Guignard","Gelson Fonseca","Salvador Allende","Pontões / Barra Sul","Pedra de Itaúna","Interlagos","Golfe Olímpico","Riomar","Santa Mônica Jardins","Américas Park","Novo Leblon","Bosque da Barra","Terminal Alvorada"],"n":"e","t":"Operação noturna: o trajeto noturno pode ter paradas adicionais.","i":0},"12":{"p":["Terminal Pingo d'Água","Magarça","Terminal Mato Alto","Recreio Shopping","Gláucio Gil","Salvador Allende","Terminal Alvorada"],"n":"e","i":0},"13":{"p":["Terminal Mato Alto","Ilha de Guaratiba","Recreio Shopping","Gláucio Gil","Salvador Allende","Terminal Alvorada"],"n":"e","i":0},"14":{"p":["Santa Eugênia","31 de Outubro","Cesarinho","Três Pontes","Vila Paciência","Cesarão III","Cesarão II","Cesarão I","Curral Falso","Recreio Shopping","Gláucio Gil","Salvador Allende","Terminal Recreio"],"n":"e","i":0},"15":{"p":["Terminal Curral Falso","Santa Veridiana","Vendas de Varanda","Pingo d'Água","Magarça","Terminal Mato Alto","Recreio Shopping","Gláucio Gil","Salvador Allende","Terminal Alvorada"],"n":"c","i":0},"16":{"p":["Magarça","Terminal Mato Alto","Recreio Shopping","Gláucio Gil","Salvador Allende","Terminal Alvorada"],"n":"c","i":0},"18":{"p":["Pontal","Notre Dame","Recreio Shopping","Gilka Machado","Nova Barra","Gláucio Gil","Salvador Allende","Pedra de Itaúna","Américas Park","Novo Leblon","Barra Shopping","Parque das Rosas","Bosque Marapendi","Terminal Jardim Oceânico"],"n":"c","i":0},"19":{"p":["Terminal Pingo d'Água","Magarça","Terminal Mato Alto","Recreio Shopping","Gláucio Gil","Salvador Allende"],"n":"e","t":"Mato Alto pode não fazer parte do itinerário; confirme no site oficial.","i":0},"20":{"p":["Terminal Santa Cruz","General Olímpio","Gastão Rangel","Cajueiros","Terminal Curral Falso","Santa Veridiana","Vendas de Varanda","Pingo d'Água","Magarça","Recreio Shopping","Gláucio Gil","Salvador Allende"],"n":"c","t":"Fonte lista 12 paradas; a Wikipedia indica 13 (provavelmente Mato Alto). Confirme no site oficial.","i":0},"25":{"p":["Terminal Mato Alto","Embrapa","Ctex","Ilha de Guaratiba","Pontal","Dom Bosco","Notre Dame","Recanto das Garças","Recreio Shopping","Guiomar Novaes","Gilka Machado","Nova Barra","Benvindo de Novaes","Gláucio Gil","Guignard","Gelson Fonseca","Salvador Allende","Pontões / Barra Sul","Pedra de Itaúna","Interlagos","Golfe Olímpico","Riomar","Santa Mônica Jardins","Américas Park","Novo Leblon","Bosque da Barra","Terminal Alvorada"],"n":"c","i":0},"53":{"p":["Terminal Sulacap","Marechal Fontenelle","Morro do Outeiro","Terminal Centro Olímpico","Rio 2","Via Parque","Terminal Alvorada"],"n":"c","i":1},"67":{"p":["Terminal Campo Grande","Ítalo Del Cima","Rochinha Almir Dutton","Senador Vasconcelos","Joaquim Magalhães","Jardim Oriental","Nova Esperança","Nossa Senhora de Fátima","Ivan Pessoa","Torre","Coqueiros","Vila Kennedy","Quafá","Catiri","Vigilante Fortunato","Mocidade","Jardim Água Branca","Batan","Marechal Alencastro","Terminal Deodoro"],"n":"c","t":"Pontos de ônibus convencionais (via Estrada do Lameirão); o sentido contrário pode usar outros pontos.","i":0},"35":{"p":["Terminal Paulo da Portela","Campinho","Pinto Teles","Capitão Menezes","Praça Seca","IPASE","Tanque","Aracy Cabral","Taquara","André Rocha","Merck","Divina Providência","Recanto das Palmeiras","Vila Sapê","Arroio Pavuna","Praça do Bandolim","Curicica","Pedro Correia","Rio 2","Rede Sarah","Centro Metropolitano","Via Parque","Aeroporto de Jacarepaguá","Lourenço Jorge","Terminal Alvorada"],"n":"c","t":"Lista diurna. Das 22h às 4h a linha também para em Madureira (Manaceia), Mercadão, Asa Branca e Morro do Outeiro, e deixa de passar por Pedro Correia; a lista exata da noite não foi confirmada.","i":1},"40":{"p":["Terminal Paulo da Portela","Praça Seca","Tanque","Taquara","Santa Efigênia","Curicica","Rio 2","Via Parque","Terminal Alvorada"],"n":"c","i":1},"41":{"p":["Terminal Paulo da Portela","Campinho","Praça Seca","Tanque","Taquara","Santa Efigênia","Curicica","Asa Branca","Morro do Outeiro","Terminal Recreio"],"n":"c","i":1},"42":{"p":["Madureira (Manaceia)","Mercadão","Otaviano","Vila Queiroz","Vaz Lobo","Marambaia","Vicente de Carvalho","Vila Kosmos","Pedro Taques","Praça do Carmo","Guaporé","Pastor José Santos","Penha 2","Ibiapina","Olaria","Cardoso de Moraes","Santa Luzia","Maré","Terminal Fundão (Aroldo Melodia)","Galeão I / Galeão II"],"n":"c","t":"Sentido Galeão: usa Penha 1 no lugar de Penha 2. A lista é de uma única fonte (Wikipedia) e algumas estações constam como fora de uso. De madrugada a linha faz menos paradas.","i":2},"43":{"p":["Terminal Fundão (Aroldo Melodia)","Santa Luzia","Penha 1","Vicente de Carvalho","Mercadão","Madureira (Manaceia)","Campinho","Praça Seca","Tanque","Taquara","Santa Efigênia"],"n":"c","t":"Fundão → Santa Efigênia embarca em Penha 1; no sentido contrário a parada é Penha 2. Fonte: Super Rádio Tupi (2023) e Wikipedia.","i":2},"46":{"p":["Penha 1","Vicente de Carvalho","Mercadão","Madureira (Manaceia)","Campinho","Praça Seca","Tanque","Taquara","Santa Efigênia","Rio 2","Terminal Alvorada"],"n":"c","t":"Penha → Alvorada embarca em Penha 1; Alvorada → Penha termina em Penha 2. Fonte: Wikipedia (lista por linha).","i":2},"60":{"p":["Terminal Deodoro","Guadalupe","Jardim Guadalupe","Fazenda Botafogo","Irajá","Vigário Geral","Cidade Alta","Mercado São Sebastião","Lobo Júnior","Marinha Mercante","Piscinão de Ramos","Rubens Vaz","Baixa do Sapateiro","Hospital de Bonsucesso","Fiocruz","Benfica","Vasco da Gama","INTO","Terminal Gentileza"],"n":"c","i":1},"61":{"p":["Terminal Deodoro","Guadalupe","Jardim Guadalupe","Fazenda Botafogo","Ceasa - Irajá","Fiocruz","Terminal Gentileza"],"n":"c","t":"Em dias de jogo no Vasco, também pode parar em Vasco da Gama.","i":1},"70":{"p":["Terminal Margaridas","Vigário Geral - Praça Dois","Cidade Alta","Mercado São Sebastião","Lobo Júnior","Marinha Mercante","Piscinão de Ramos","Rubens Vaz","Baixa do Sapateiro","Hospital de Bonsucesso","Fiocruz","Benfica","Vasco da Gama","INTO","Terminal Gentileza"],"n":"c","t":"Versão noturna para em menos pontos.","i":1},"73":{"p":["Terminal Margaridas","Vigário Geral - Praça Dois","Mercado São Sebastião","Rubens Vaz","Fiocruz","Terminal Gentileza"],"n":"c","t":"Em dias de jogo no Vasco, também pode parar em Vasco da Gama.","i":1},"80":{"p":["Penha","Ibiapina","Olaria","Cardoso de Moraes","Santa Luzia","Baixa do Sapateiro","Hospital de Bonsucesso","Fiocruz","Benfica","Vasco da Gama","INTO","Terminal Gentileza"],"n":"c","i":1},"90":{"p":["Terminal Fundão","Maré","Baixa do Sapateiro","Hospital de Bonsucesso","Fiocruz","Benfica","Vasco da Gama","INTO","Terminal Gentileza"],"n":"c","i":1},"TIGxGIG":{"p":["Galeão (Terminal 2)","Terminal Gentileza"],"n":"c","i":1}};
 paradas["17"]={"p": ["Terminal Santa Cruz", "General Olímpio", "Gastão Rangel", "Cajueiros", "Terminal Curral Falso", "Cesarão I", "Cesarão II", "Cesarão III", "Vila Paciência", "Três Pontes", "Cesarinho", "31 de Outubro", "Santa Eugênia", "Júlia Miguel", "Parque São Paulo", "Cosmos", "Icurana", "Vilar Carioca", "Inhoaíba (Parque Oeste)", "Ana Gonzaga", "São Jorge", "Pina Rangel", "Parque Esperança", "Cândido Magalhães", "Terminal Campo Grande"], "n": "c", "t": "Trajeto transcrito da captura do Moovit enviada em 24/12/2026.", "i": 0};
 paradas["22"]={"p": ["Terminal Alvorada", "Barra Shopping", "Parque das Rosas", "Ricardo Marinho", "Riviera", "Afrânio Costa (Teatro Nathalia Timberg)", "Paulo Malta Rezende", "Bosque Marapendi", "Terminal Jardim Oceânico"], "n": "c", "t": "Trajeto transcrito da captura do Moovit enviada em 24/12/2026.", "i": 0};
 paradas["50"]={"p": ["Terminal Centro Olímpico", "Parque Olímpico", "Rio 2", "Rede Sarah", "Centro Metropolitano", "Via Parque", "Aeroporto de Jacarepaguá", "Lourenço Jorge", "Terminal Alvorada", "Barra Shopping", "Parque das Rosas", "Ricardo Marinho", "Riviera", "Afrânio Costa (Teatro Nathalia Timberg)", "Paulo Malta Rezende", "Bosque Marapendi", "Terminal Jardim Oceânico"], "n": "c", "t": "Trajeto transcrito da captura do Moovit enviada em 24/12/2026.", "i": 0};
 paradas["51"]={"p": ["Terminal Deodoro", "Vila Militar", "São José de Magalhães Bastos", "Padre João Chribbin (Marechal Mallet)", "Marechal Fontenelle", "Boiúna", "Outeiro Santo", "Colônia (Museu Bispo do Rosário)", "Ventura", "Leila Diniz", "Asa Branca", "Minha Praia", "Morro do Outeiro", "Riocentro", "Olof Palme", "Ilha Pura", "Tapebuias", "Catedral do Recreio", "Terminal Recreio"], "n": "c", "t": "Trajeto transcrito da captura do Moovit enviada em 24/12/2026.", "i": 0};
 paradas["52"]={"p": ["Terminal Deodoro", "Vila Militar", "São José de Magalhães Bastos", "Padre João Chribbin (Marechal Mallet)", "Marechal Fontenelle", "Boiúna", "Outeiro Santo", "Colônia (Museu Bispo do Rosário)", "Ventura", "Leila Diniz", "Asa Branca", "Minha Praia", "Morro do Outeiro", "Terminal Centro Olímpico", "Parque Olímpico", "Rio 2", "Rede Sarah", "Centro Metropolitano", "Via Parque", "Aeroporto de Jacarepaguá", "Lourenço Jorge", "Terminal Alvorada"], "n": "c", "t": "Trajeto transcrito da captura do Moovit enviada em 24/12/2026.", "i": 0};
 paradas["54"]={"p": ["Anil - Jardim Clarice", "Estr. de Jacarepaguá | Jardim Clarice", "Estr. de Jacarepaguá | Academia Água Viva", "Estr. de Jacarepaguá | Mirante da Barra / Em. Octávio Frias de Oliveira", "Estr. de Jacarepaguá | Ambev / Parkjacarepaguá", "Estr. de Jacarepaguá | Largo do Anil", "Estr. de Jacarepaguá | Praça Geysa Boscoli (Praça do Anil)", "Estr. de Jacarepaguá | Colégio Alfa Cem | Legacy School", "Estr. de Jacarepaguá | Intellectus Freguesia", "Estr. de Jacarepaguá | Mundial Freguesia", "Unicenter", "Droga Raia", "Rua Tirol, 664", "Rua Tirol, 912", "Estrada do Bananal, 400", "Rua Geminiano Góis, 758", "Rua Geminiano Góis | Pallas Residence", "Acesso 1a Linha Amarela", "18º Batalhão de Polícia Militar", "Condomínio Rainbow Park", "Estrada do Pau-Ferro, 255", "Estrada do Pau-Ferro, 121", "Estrada do Pau-Ferro | Supermercado Princesa", "Av. Geremário Dantas | Largo do Pechincha", "Avenida Geremário Dantas, 526-532", "Rua Lopo Saraiva | Camim", "Estrada do Tindiba | Posto Shell Pechincha", "Estrada do Tindiba, 1040", "Rua Marechal José Beviláqua | Colégio Nacional Júnior", "Rua Apiacás, 334 | Unisuam", "Terminal Taquara (Linhas Externas)", "Estr. Rodrigues Caldas | Shopping Taquara Plaza", "Estr. Rodrigues Caldas | Rua Pedra Branca", "Estrada Rodrigues Caldas, 700-798", "Estrada Rodrigues Caldas, 1040-1098", "Estrada Mapuá | Condomínio Vivendas do Mapuá", "Estrada Mapuá | Residencial Ville Roma", "Estrada Mapuá | Paróquia São José", "Estrada do Guerenguê | Mills", "Associação Vitória em Cristo - Curicica", "Estrada do Guerenguê, 2008-2072", "Estrada do Guerenguê | Rua do Verde", "Estrada do Guerenguê | Largo da Preguiça", "Rua Iperó | Rua Campinas do Sul", "Bar do Lopes / Hortifrúti / Trio G", "Praça Delfos (Praça B)", "Estrada dos Bandeirantes | Praça do Bandolim", "Estrada dos Bandeirantes | Colégio Queen", "Estrada dos Bandeirantes | BRT Curicica", "Estrada dos Bandeirantes | Supermercado Mundial - Curicica", "Estrada dos Bandeirantes | Garagem Útil - Curicica", "Estrada dos Bandeirantes, 7590", "Supermercados Unidos - Camorim", "Estr. dos Bandeirantes | GlaxoSmithKline", "Shopping Map Band", "Riocentro", "Rua Abrahão Jabour | Riocentro - Portão H / Pavilhão 3", "Rua Abrahão Jabour | Espigão", "Avenida Salvador Allende | Riocentro / Lagune / Parque dos Atletas", "Terminal Centro Olímpico"], "n": "c", "t": "Trajeto transcrito da captura do Moovit enviada em 24/12/2026.", "i": 0};
 paradas["31"]={"p": ["Terminal Alvorada", "Madureira (Manaceia)", "Vicente de Carvalho"], "n": "c", "t": "Trajeto transcrito da captura do Moovit enviada em 23/12/2026.", "i": 0};
 paradas["68"]={"p": ["Terminal Bangu - Buraco do Faim", "Praça das Juras", "IAPI Padre Miguel", "Perebebui", "Albert Schweitzer", "Marechal Modestino", "Fundação Leão XIII | Conjunto Fumacê", "Jardim Monte Alegre", "Magalhães Bastos", "Vila Militar", "Nazaré", "Terminal Deodoro"], "n": "c", "t": "Trajeto transcrito da captura do Moovit enviada em 23/12/2026.", "i": 0};
 paradas["91"]={"p": ["Del Castilho – Nova América", "Saída 5 da Linha Amarela", "Saída 7 - Linha Amarela (sentido Av. Brasil)", "Rua Dona Isabel, 106", "Avenida Nova York, 98", "Avenida Teixeira de Castro, 58 | Guanabara / Bonsucesso F.C.", "Avenida Teixeira de Castro, 122", "Avenida Teixeira de Castro, 102", "Avenida Teixeira de Castro, 304", "Terminal Fundão (Aroldo Melodia) - Plataforma Externa A, sentido Ilha", "Av. Brigadeiro Trompowski - Entrada da Ilha", "Estrada do Galeão - Base Aérea", "Estrada do Galeão | Prefeitura Aeronáutica/Peixaria", "Estrada do Galeão - Direng", "Estrada do Galeão, 4591", "Estrada do Galeão, 4015-4089", "Estrada do Galeão, 3361-3589", "Estrada do Galeão | Casa Show (Ilha)", "Rua Luís Belart, 110-192", "Rua Cambaúba, 529-653", "Rua Cambaúba, 740", "Rua Gaspar Magalhães, 551", "Rua Cambaúba, 1258", "Rua Cambaúba, 1554", "Rua Uçá, 107", "Praça Jerusalém", "Praia da Bica, 8", "Praia da Bica, 435", "Praia da Bica, 572", "Praia da Bica, 788", "Rua Ipiru, 291", "Estrada da Bica, 380-398", "Estrada da Bica, 575", "Estrada do Rio Jequiá, 1674", "Estrada do Rio Jequiá, 582", "Estrada do Rio Jequiá, 1216", "Estrada do Rio Jequiá, 551-729", "Estrada do Rio Jequiá, 148", "Estrada do Rio Jequiá, 34a", "Estrada do Rio Jequiá, 2-160", "Terminal da Ribeira", "Rua Fernandes da Fonseca, 80-100", "Praça do Zumbi", "Praia do Zumbi, 122", "Praia das Pitangueiras, 2-92", "Praia das Pitangueiras, 280-368", "Praia das Pitangueiras, 32-102", "Praia da Bandeira, 211", "Rua Capitão Barbosa, 257", "Rua Capitão Barbosa, 534-614", "Rua Mareante, 1-53", "Praça Poeta Manuel Bandeira (Estação das Barcas)", "Avenida Paranapuã, 1861", "Avenida Paranapuã, 1609", "Avenida Paranapuã, 1371b", "Avenida Paranapuã, 937 | Conselho Tutelar", "Avenida Paranapuã, 811-851", "Avenida Paranapuã, 471", "Avenida Paranapuã, 251", "Praça Calcutá", "Rua Comendador Bastos, 99-129", "Rua Comendador Bastos, 330", "Rua Comendador Bastos, 580-676", "Bananal"], "n": "c", "t": "Trajeto transcrito da captura do Moovit enviada em 23/12/2026.", "i": 0};
 paradas["95"]={"p": ["Aeroporto do Galeão (Área de Apoio)", "Rua D (Área de Apoio)", "Rua A (Área de Apoio)", "Rua I (Área de Apoio)", "Galeão - Terminal 1 | Portão E", "Galeão - Terminal 2 (Desembarque)", "Base Aérea do Galeão", "Estrada do Galeão - Base Aérea", "Av. Brigadeiro Trompowski - Saída da Ilha", "Av. Brigadeiro Trompowski - 2ª Força Aérea", "Terminal Fundão (Aroldo Melodia) - Plataforma Externa B, sentido Av. Brasil / Linha Vermelha", "Hospital do Fundão", "Saída da Ilha", "Avenida Brasil | Passarela BRT - Rubens Vaz", "Rua Teixeira Ribeiro, 258", "Avenida Teixeira de Castro, 304", "Rua Barreiros, 277", "Rua Barreiros, 450", "Rua João Romariz, 179", "Rua Cardoso de Morais, 533", "Rua Cardoso de Morais, 487", "Rua Cardoso de Morais, 337", "Rua Cardoso de Morais, 193 | Largo de Bonsucesso", "Rua Cardoso de Morais, 125", "Rua Cardoso de Morais, 71", "Bonsucesso (ponto final)", "Saída 7 - Linha Amarela (sentido Barra)", "Passarela do Metrô Nova América / Del Castilho", "Del Castilho – Nova América"], "n": "c", "t": "Trajeto transcrito da captura do Moovit enviada em 23/12/2026.", "i": 0};
 // Caju (Bonfim), informada em 24/12/2026: entre Vasco da Gama e INTO, atendida só pela 60.
 (function(){var p=paradas['60'].p;if(p.indexOf('Caju (Bonfim)')<0)p.splice(p.indexOf('INTO'),0,'Caju (Bonfim)');})();
 function norm(s){
  var n=String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’']/g,"'").replace(/[^a-z0-9]+/g,' ').replace(/\s+/g,' ').trim();
  var abrevs={ql:'qual',oq:'o que',hr:'hora',hrs:'horas',h:'hora',func:'funcionamento',funcion:'funcionamento',q:'que',p:'para', hj:'hoje',amanh:'amanha',sab:'sabado',dom:'domingo',seg:'segunda',ter:'terca',qua:'quarta',qui:'quinta',sex:'sexta',onib:'onibus'};
  // "Dom Pedro II" é a Central; só o "dom" solto é domingo.
  return n.replace(/\b(?:dom|d) pedro (?:ii|2|segundo)\b/g,'central do brasil').replace(/\b(qual(?: e)?(?: [oa])?) hr(s?)\b/g,'$1 horario$2').split(' ').map(function(w){return abrevs[w]||w;}).join(' ');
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
 function getRoute(n){var id=lineIdFrom(n);return id?achar(id):null;}
 function lineIdFrom(n){
  if(/\b(tig\s*(?:x|\/|para)\s*gig|gentileza\s*(?:x|para)\s*galeao|galeao\s*(?:x|para)\s*gentileza)\b/.test(n))return 'TIGxGIG';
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
  return id;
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
  return '<article class="ft-ficha-card" data-ft-cor="'+accent.slice(1)+'" style="--ficha-accent:'+accent+';--ficha-number-ink:'+(darkText?'#202020':'#fff')+'" aria-label="Ficha de funcionamento da linha '+esc(id)+'">'+
   '<header class="ft-ficha-top"><div class="ft-ficha-heading"><span>FUNCIONAMENTO</span></div></header>'+
   '<div class="ft-ficha-corridor">'+esc(corridor)+'</div>'+
   '<div class="ft-ficha-layout"><div class="ft-ficha-number"><strong>'+esc(id)+'</strong><span>'+esc(service||'BRT')+'</span></div>'+
   '<div class="ft-ficha-directions">'+directions+(note?'<p class="ft-ficha-note">'+esc(note)+'</p>':'')+'</div></div>'+(stops||'')+
   '</article>';
 }
 // ---------- Trens, metrô, VLT e integrações ----------
 // Estações transcritas dos mapas enviados em 23/12/2026 (mapa de ramais de trem, linhas 1, 2 e 4 do metrô e linhas 1 a 4 do VLT).
 // Horários informados em 23/12/2026 (ver HORARIOS abaixo).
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
 // ---------- Horários de trem, metrô e VLT (informados em 23/12/2026) ----------
 function dias(util,sab,dom,rotuloSab){return [['Seg–sex',util],[rotuloSab||'Sábado',sab],['Domingo',dom]];}
 // Trens: horário da estação terminal de cada ramal.
 var H_TREM={'santa-cruz':['Santa Cruz','03h30–22h00','04h00–22h15','04h40–19h45'],japeri:['Japeri','03h15–21h50','04h00–20h20','04h15–20h30'],
  'belford-roxo':['Belford Roxo','04h15–21h20','05h40–19h00','05h45–16h35'],saracuruna:['Saracuruna','03h50–21h50','04h15–20h35','04h50–19h15'],
  paracambi:['Paracambi','03h15–21h35','04h15–20h00','04h45–20h05'],'vila-inhomirim':['Vila Inhomirim','04h30–20h15','04h45–17h15','04h45–18h15'],
  guapimirim:['Guapimirim','03h40–16h45','04h00–17h00','04h40–17h40']};
 trens.forEach(function(l){var h=H_TREM[l.id];if(h){l.terminalHorario=h[0];l.horario=dias(h[1],h[2],h[3],'Sáb e feriados');}});
 var DEODORO=trens[0];
 DEODORO.horario=[['Deodoro → Central','05h05–14h52'],['Central → Deodoro','04h23–19h36']];
 DEODORO.intervalo='Os horários são da operação com trens de quatro carros; fora deles, o atendimento é feito pelos paradores de Santa Cruz e Japeri.';
 metros.forEach(function(l){
  l.horario=[['Seg–sáb','05h00–00h00'],['Dom e feriados','07h00–23h00']];
  if(l.id==='2')l.trechoHorario=['Pavuna','Botafogo'];
  else {l.trechoHorario=['Uruguai','Jardim Oceânico'];l.alerta='Não é necessário fazer baldeação entre as linhas 1 e 4, pois ambas fazem parte da mesma linha.';}
 });
 // Linhas 1 e 4: um trem só, de Uruguai a Jardim Oceânico. Um cartão, um trajeto e nenhuma troca em General Osório.
 var L1=metros[0],L4=metros[2];
 var BICOLOR={id:'1',nome:'Linha Bicolor (1/4)',cor:L1.cor,horario:L1.horario,trechoHorario:L1.trechoHorario,alerta:L1.alerta,p:L1.p.concat(L4.p.slice(1))};
 function ehBicolor(modo,id){return modo==='metro'&&(id==='1'||id==='4');}
 // Em qual das duas cores a estação fica, dentro da lista mostrada. General Osório é meio a meio quando a lista passa por ela.
 function ladosDe(estacoes){
  var so1=estacoes.some(function(s){return s!=='General Osório'&&L1.p.indexOf(s)>=0;}),so4=estacoes.some(function(s){return s!=='General Osório'&&L4.p.indexOf(s)>=0;});
  return {cruza:so1&&so4,classe:function(s,i){
   if(s!=='General Osório')return L1.p.indexOf(s)>=0?'ft-l1':'ft-l4';
   if(!(so1&&so4))return so4?'ft-l4':'ft-l1';
   var antes=estacoes[i-1];return antes&&L4.p.indexOf(antes)>=0?'ft-bi ft-bi-volta':'ft-bi';
  }};
 }
 var HV={'1':[[['Seg–sex','05h00–23h02'],['Sábado','05h02–23h12'],['Domingo','05h02–23h12'],['Feriados','05h00–23h00']],'Intervalo: 8 min em dias úteis; 15 min nos fins de semana.'],
  '2':[[['Seg–sex','06h33–22h33','Praia Formosa'],['Sábado','06h28–22h28'],['Domingo','06h28–22h28'],['Feriados','05h00–23h00']],'Intervalo informado: 56 min.'],
  '3':[[['Todos os dias e feriados','05h00–23h00']],'Intervalo: até 8 min em operação normal.'],
  '4':[[['Seg–sex','05h05–23h10'],['Sábado','05h08–22h56'],['Domingo','05h10–23h00'],['Feriados','05h00–23h00']],'Intervalo: 8 min em dias úteis; 15 min aos sábados; 17 min aos domingos.']};
 vlts.forEach(function(l){l.horario=HV[l.id][0];l.intervalo=HV[l.id][1];});
 // ---------- Horário próprio de cada estação (informado em 24/12/2026) ----------
 // Trem: abertura e fechamento em [úteis, sábados/feriados, domingos] (fichas do site da TrensRJ).
 var EST_TREM={"Central do Brasil":["03h50–22h50","04h55–21h20","05h45–20h30"],"Praça da Bandeira":["03h55–22h55","05h35–21h55","05h50–22h00"],"São Cristóvão":["04h00–23h25","05h00–21h50","05h50–22h00"],"Maracanã":["04h00–23h25","05h00–21h50","05h50–22h00"],"Deodoro":["04h30–23h25","05h00–22h00","05h20–21h25"],"Marechal Hermes":["04h25–23h25","05h00–22h00","05h20–21h30"],"Prefeito Bento Ribeiro":["04h20–23h25","05h05–21h55","05h20–21h30"],"Oswaldo Cruz":["04h20–23h20","05h15–21h55","05h40–21h05"],"Madureira":["04h20–23h20","05h10–21h50","05h30–21h35"],"Cascadura":["04h20–23h20","05h10–21h50","05h30–21h40"],"Quintino":["04h15–23h15","05h10–21h50","05h35–21h40"],"Piedade":["04h15–23h15","05h15–21h45","05h35–21h40"],"Engenho de Dentro":["04h15–23h10","05h15–21h45","05h35–21h45"],"Engenho Novo":["04h10–23h15","05h20–21h40","05h40–21h50"],"Méier":["04h10–23h15","05h15–21h40","05h40–21h45"],"Riachuelo":["04h05–23h20","05h20–21h45","05h45–21h55"],"Sampaio":["04h05–23h15","05h20–21h45","05h45–21h50"],"Santa Cruz":["03h30–22h00","04h00–22h15","04h40–19h45"],"Paciência":["03h45–00h00","04h20–22h35","04h45–21h45"],"Tancredo Neves":["03h45–00h00","04h15–22h35","04h45–21h45"],"Cosmos":["03h45–23h50","04h20–22h30","04h45–21h40"],"Inhoaíba":["04h00–23h50","04h30–22h30","04h45–21h35"],"Campo Grande":["04h00–23h40","04h30–22h20","05h00–21h30"],"Augusto Vasconcelos":["04h00–23h40","04h40–22h20","05h00–21h30"],"Santíssimo":["04h00–23h40","04h40–22h15","05h00–21h25"],"Bangu":["04h15–23h30","04h45–22h10","05h15–21h15"],"Senador Camará":["04h15–23h30","04h40–22h10","05h15–21h20"],"Realengo":["04h15–23h20","04h50–22h05","05h15–21h10"],"Vila Militar":["04h30–23h20","05h00–21h55","05h30–21h10"],"Guilherme da Silveira":["04h15–23h30","04h45–22h05","05h15–21h15"],"Mocidade/Padre Miguel":["04h00–23h30","05h00–22h00","05h30–21h00"],"Benjamim do Monte":["04h00–23h50","04h30–22h25","05h00–21h35"],"Magalhães Bastos":["04h30–23h20","04h50–22h00","05h30–21h10"],"Japeri":["03h15–21h50","04h00–20h20","04h15–20h30"],"Engenheiro Pedreira":["03h45–00h20","04h00–22h50","04h30–22h00"],"Queimados":["04h00–00h10","04h15–22h45","04h30–21h50"],"Nova Iguaçu":["04h15–23h55","04h30–22h25","04h45–21h35"],"Comendador Soares":["04h00–00h00","04h30–22h30","04h45–21h40"],"Mesquita":["04h15–23h50","04h30–22h20","05h00–21h30"],"Nilópolis":["04h15–23h45","04h45–22h15","05h00–21h25"],"Edson Passos":["04h15–23h45","04h30–22h20","05h00–21h25"],"Presidente Juscelino":["04h15–23h50","04h30–22h25","05h00–21h30"],"Anchieta":["04h30–23h40","04h45–22h10","05h00–21h20"],"Olinda":["04h30–23h40","04h45–22h10","05h15–21h20"],"Austin":["04h00–00h05","04h15–22h35","04h45–21h45"],"Belford Roxo":["04h15–21h20","05h40–19h00","05h45–16h35"],"Agostinho Porto":["04h40–21h50","06h10–19h50","06h00–18h00"],"Vila Rosali":["04h45–22h00","06h15–19h50","06h00–18h00"],"Pavuna/São João de Meriti":["04h40–22h00","06h15–19h45","06h00–17h55"],"Coelho da Rocha":["04h35–22h00","06h00–19h50","06h00–18h00"],"Barros Filho":["04h45–22h00","06h15–19h40","06h00–17h50"],"Costa Barros":["04h45–21h50","06h15–19h40","06h00–17h55"],"Honório Gurgel":["04h50–21h50","06h15–19h40","06h15–17h45"],"Rocha Miranda":["05h00–21h50","06h10–19h40","06h15–17h45"],"Cavalcanti":["05h00–21h50","06h00–19h40","06h15–17h40"],"Mercadão de Madureira":["05h00–21h50","06h10–19h45","06h15–17h40"],"Pilares":["04h45–22h00","06h00–19h40","06h30–17h35"],"Del Castilho":["04h45–22h00","06h00–19h45","06h30–17h30"],"Jacarezinho":["04h40–21h50","05h50–19h40","06h30–17h25"],"Tomás Coelho":["04h45–22h00","06h00–19h40","06h15–17h35"],"Saracuruna":["03h50–21h50","04h15–20h35","04h50–19h15"],"Gramacho":["04h10–22h10","04h30–21h05","05h10–21h00"],"Duque de Caxias":["04h15–23h05","04h40–21h00","05h20–20h50"],"Jardim Primavera":["03h55–23h30","04h15–21h20","05h00–21h15"],"Campos Elíseos":["04h00–23h25","04h25–21h15","05h05–21h10"],"Corte 8":["04h15–23h15","04h35–21h15","05h20–21h00"],"Cordovil":["04h30–23h00","04h50–21h10","05h30–20h40"],"Parada de Lucas":["04h30–23h00","04h45–21h05","05h30–20h45"],"Vigário Geral":["04h25–23h05","",""],"Brás de Pina":["04h30–22h55","04h50–21h10","05h30–20h40"],"Penha Circular":["04h30–22h55","04h50–21h15","05h35–20h40"],"Penha":["04h30–22h50","04h55–21h15","05h35–20h35"],"Olaria":["04h40–22h50","04h55–21h15","05h35–20h35"],"Ramos":["04h45–22h45","05h00–21h15","05h30–20h30"],"Bonsucesso":["04h45–22h45","05h05–21h20","05h40–20h30"],"Manguinhos":["04h40–22h45","05h05–21h25","05h45–20h25"],"Triagem":["04h40–22h45","05h05–21h25","05h45–20h25"],"Vila Inhomirim":["04h30–20h15","04h45–17h15","04h45–18h15"],"Piabetá":["05h00–21h00","05h17–17h55","05h17–18h28"],"Fragoso":["04h30–22h15","04h45–19h15","04h45–20h30"],"Imbariê":["05h00–21h00","05h20–18h20","05h20–18h30"],"Manoel Belo":["05h00–21h00","05h00–18h00","05h00–18h10"],"Morabi":["05h00–21h10","05h20–18h20","05h30–18h30"],"Parada Angélica":["05h00–21h00","05h00–18h00","05h00–18h10"],"Guapimirim":["03h40–16h45","04h00–17h00","04h40–17h40"],"Magé":["04h00–23h59","",""],"Citrolândia":["04h00–23h59","",""],"Jardim Guapimirim":["04h00–23h59","",""],"Jardim Nova Marília":["04h00–23h59","",""],"Parada Bananal":["03h50–19h30","04h00–21h30","04h50–21h30"],"Parada Modelo":["03h50–19h40","04h00–21h20","04h55–21h30"],"Parada Ideal":["04h00–20h00","04h10–21h10","05h00–21h15"],"Parque Estrela":["05h00–20h15","05h20–20h00","06h00–20h15"],"Jororó":["04h10–20h05","04h30–21h00","05h10–21h00"],"Iriri":["04h40–20h30","04h45–20h35","03h30–20h40"],"Paracambi":["03h15–21h35","04h15–20h00","04h45–20h05"],"Lages":["03h15–21h30","04h30–20h00","05h00–20h05"]};
 // Funcionamento pelo Mapa do Sistema de BRT (Prefeitura/Mobi Rio): bolinha vazada = 24h; cheia = 04h–00h.
 var EST_BRT_24=["Terminal Santa Cruz","Gastão Rangel","Terminal Curral Falso","Santa Veridiana","Terminal Pingo d'Água","Magarça","Terminal Mato Alto","Ilha de Guaratiba","Pontal","Recreio Shopping","Guiomar Novaes","Gláucio Gil","Salvador Allende","Terminal Recreio","Pontões / Barra Sul","Riomar","Novo Leblon","Terminal Alvorada","Barra Shopping","Parque das Rosas","Riviera","Afrânio Costa","Bosque Marapendi","Terminal Jardim Oceânico","Cesarão I","Cesarão III","Cesarinho","Santa Eugênia","Cosmos","Vilar Carioca","São Jorge","Pina Rangel","Cândido Magalhães","Prefeito Alim Pedro","Terminal Campo Grande","Lourenço Jorge","Via Parque","Rio 2","Curicica","Praça do Bandolim","Vila Sapê","Merck","Taquara","Tanque","Ipase","Praça Seca","Campinho","Madureira (Manaceia)","Terminal Paulo da Portela","Mercadão","Vicente de Carvalho","Praça do Carmo","Pastor José Santos","Penha","Penha 1","Penha 2","Olaria","Santa Luzia","Terminal Fundão","Terminal Deodoro","Vila Militar","Magalhães Bastos","Marechal Fontenelle","Boiúna","Colônia","Leila Diniz","Asa Branca","Morro do Outeiro","Terminal Centro Olímpico","Riocentro","Ilha Pura","Tapebuias","Guadalupe","Jardim Guadalupe","Fazenda Botafogo","Irajá","Terminal Margaridas","Vigário Geral","Mercado São Sebastião","Lobo Júnior","Piscinão de Ramos","Rubens Vaz","Baixa do Sapateiro","Fiocruz","Vasco da Gama","Terminal Gentileza","Ítalo Del Cima","Senador Vasconcelos","Rochinha Almir Dutton","Joaquim Magalhães","Jardim Oriental","Nova Esperança","Nossa Senhora de Fátima","Ivan Pessoa","Torre","Coqueiros","Vila Kennedy","Quafá","Catiri","Vigilante Fortunato","Mocidade","Jardim Água Branca","Batan","Marechal Alencastro","Nazaré","Terminal Bangu - Buraco do Faim","Praça das Juras","IAPI Padre Miguel","Perebebui","Albert Schweitzer","Marechal Modestino","Fundação Leão XIII | Conjunto Fumacê","Jardim Monte Alegre"];
 var EST_BRT_04=["General Olímpio","Cajueiros","Vendas de Varanda","Embrapa","CTEX","Dom Bosco","Notre Dame","Recanto das Garças","Gilka Machado","Nova Barra","Benvindo de Novaes","Guignard","Gelson Fonseca","Pedra de Itaúna","Interlagos","Golfe Olímpico","Santa Mônica Jardins","Américas Park","Bosque da Barra","Ricardo Marinho","Paulo Malta Rezende","Cesarão II","Vila Paciência","Três Pontes","31 de Outubro","Júlia Miguel","Parque São Paulo","Icurana","Inhoaíba","Ana Gonzaga","Parque Esperança","Aeroporto de Jacarepaguá","Centro Metropolitano","Rede Sarah","Pedro Correia","Arroio Pavuna","Recanto das Palmeiras","Divina Providência","Santa Efigênia","André Rocha","Aracy Cabral","Capitão Menezes","Pinto Teles","Otaviano","Vila Queiroz","Vaz Lobo","Marambaia","Vila Kosmos","Pedro Taques","Guaporé","Ibiapina","Cardoso de Moraes","Maré","Padre João Cribbin","Terminal Sulacap","Outeiro Santo","Ventura","Minha Praia","Olof Palme","Catedral do Recreio","Parque Olímpico","Cidade Alta","Marinha Mercante","Hospital de Bonsucesso","Benfica","Caju","INTO"];
 // Último trem saindo da Central para o destino: [úteis, sábados/feriados, domingos].
 var ULTIMO={japeri:['23h01','21h29','20h38'],'santa-cruz':['22h46','21h14','20h18'],'belford-roxo':['21h21','19h09','17h20'],saracuruna:['22h38','20h29','20h21']};
 var DIAS=['Seg–sex','Sáb e feriados','Domingo'];
 var chavesBrt=null;
 var GALEAO='I 04h–00h · II 24h';
 function horarioBrt(nome){
  if(!chavesBrt){chavesBrt={galeao:GALEAO};EST_BRT_04.forEach(function(n){chavesBrt[brtKey(n)]='04h–00h';});EST_BRT_24.forEach(function(n){chavesBrt[brtKey(n)]='24h';});}
  var k=brtKey(nome);
  if(chavesBrt[k])return chavesBrt[k];
  return /^penha [12]$/.test(k)?chavesBrt.penha:null;
 }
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
  {vlt:['Saara'],tambem:['metro'],passam:{metro:['1','4','2']}},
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
  {trem:['Madureira'],brt:['Madureira (Manaceia)','Terminal Paulo da Portela']},
  {brt:['Morro do Outeiro','Terminal Centro Olímpico']},
  {trem:['Penha'],brt:['Penha','Penha 1','Penha 2'],linhas:['42','43','46','80']},
  {trem:['Olaria'],brt:['Olaria']},
  // Sem estação homônima cadastrada: só o corredor que atende o local.
  {trem:['Paciência'],brt:['Santa Eugênia']},
  {trem:['Magalhães Bastos'],brt:['Magalhães Bastos'],corredor:['transolimpica']},{trem:['Vila Militar'],brt:['Vila Militar'],corredor:['transolimpica']},
  {trem:['Ramos'],linhas:['42','80']}
 ];
 // ---------- BRT: corredores e linhas por estação ----------
 var CORREDORES={transoeste:{nome:'TransOeste',de:'da TransOeste',cor:'#1C8FCD'},transcarioca:{nome:'Transcarioca',de:'da Transcarioca',cor:'#EC6D24'},
  transolimpica:{nome:'TransOlímpica',de:'da TransOlímpica',cor:'#17A249'},transbrasil:{nome:'TransBrasil',de:'da TransBrasil',cor:'#AE252B'},
  conexao:{nome:'Conexão BRT',de:'da Conexão BRT',cor:'#F7AB18'}};
 var ORDEM_CORREDORES=['transoeste','transcarioca','transolimpica','transbrasil','conexao'];
 function chaveCorredor(nome){var n=norm(nome);return /conex/.test(n)?'conexao':ORDEM_CORREDORES.find(function(k){return n.replace(/ /g,'').indexOf(k)>=0;})||null;}
 // Mesma estação escrita de formas diferentes nas listas e no cadastro.
 function brtKey(nome){
  var n=norm(nome);
  if(/aroldo melodia|^terminal fundao/.test(n))return 'fundao';
  if(/^galeao|^aeroporto internacional/.test(n))return 'galeao';
  if(/rubens vaz/.test(n))return 'rubens vaz';
  if(/^vigario geral/.test(n))return 'vigario geral';
  if(/del castilho/.test(n))return 'del castilho';
  if(/manaceia/.test(n))return 'manaceia';
  if(/^caju\b/.test(n))return 'caju';
  var apelidos=[[/alvorada/,'alvorada'],[/curral falso/,'curral falso'],[/^terminal deodoro/,'deodoro'],[/c?h?ribbin/,'joao cribbin'],[/magalhaes bastos/,'magalhaes bastos'],
   [/^barra ?shopping/,'barra shopping'],[/^boiuna/,'boiuna'],[/^colonia\b/,'colonia'],[/^afranio costa/,'afranio costa'],[/^inhoaiba/,'inhoaiba'],[/^pedro corr/,'pedro correa'],[/^terminal do recreio$/,'recreio'],
   [/^terminal taquara/,'taquara'],[/brt curicica/,'curicica']];
  for(var i=0;i<apelidos.length;i++)if(apelidos[i][0].test(n))return apelidos[i][1];
  return n.replace(/\bterminal\b/g,'').replace(/ buraco do faim$/,'').trim();
 }
 function catalogo(){return (root.FarmaTransporteLinhas||{}).linhas||[];}
 // Linha do cadastro que ainda não tem ficha própria, no mesmo formato das fichas.
 function fichaDe(id){
  var f=achar(id);if(f)return f;
  var l=catalogo().find(function(x){return x.id===id;});return l?fichaDoCadastro(l):null;
 }
 function idsBrt(){
  var ids=todas.map(function(f){return f.id;});
  catalogo().forEach(function(l){var id=l.id==='ESP01'?'TIGxGIG':l.id;if(ids.indexOf(id)<0&&id!=='28')ids.push(id);});
  return ids.sort(function(a,b){return (parseInt(a,10)||999)-(parseInt(b,10)||999);});
 }
 // Sem trajeto cadastrado, a linha só aparece nos pontos finais (que o cadastro confirma).
 function linhasBrtEm(nomes){
  var chaves=nomes.map(brtKey);
  return idsBrt().filter(function(id){
   var d=paradas[id],l=catalogo().find(function(x){return x.id===id;});
   var pontos=d&&d.p?d.p:(l?[l.origem,l.destino]:[]);
   return pontos.some(function(p){return chaves.indexOf(brtKey(p))>=0;});
  });
 }
 // Onde o usuário informou quais linhas atendem a estação, vale essa lista.
 function linhasNaEstacao(modo,estacao){var h=hubDe(modo,estacao);return h&&h.linhas?h.linhas:linhasBrtEm(nomesEm(modo,estacao,'brt'));}
 function corredorDaLinha(id){var f=fichaDe(id);return f?chaveCorredor(f.corredor):null;}
 function hubDe(modo,estacao){
  var k=modo==='brt'?brtKey(estacao):null;
  return integracoes.find(function(h){return h[modo]&&h[modo].some(function(n){return modo==='brt'?brtKey(n)===k:n===estacao;});})||null;
 }
 // Linhas informadas para o ponto, sem estação homônima no outro modal (ex.: metrô no Saara).
 function passamNo(h,m){var ids=h&&h.passam&&h.passam[m];return ids?ids.map(function(id){return MODAIS[m].linhas.find(function(l){return l.id===id;});}):[];}
 // Nomes da estação em cada modal.
 function nomesEm(modo,estacao,m){
  var h=hubDe(modo,estacao),nomes=h&&h[m]?h[m].slice():[];
  if(m===modo&&nomes.indexOf(estacao)<0)nomes.push(estacao);
  return nomes;
 }
 function integracoesDe(modo,linhaId,estacao){
  var h=hubDe(modo,estacao),out=[];
  ['trem','metro','vlt'].forEach(function(m){
   var nomes=nomesEm(modo,estacao,m),achou=false;
   MODAIS[m].linhas.forEach(function(l){
    if(m===modo&&l.id===linhaId)return;
    if(nomes.some(function(n){return l.p.indexOf(n)>=0;})){out.push({modo:m,linha:l});achou=true;}
   });
   if(m!==modo)passamNo(h,m).forEach(function(l){out.push({modo:m,linha:l});achou=true;});
   if(!achou&&m!==modo&&h&&h.tambem&&h.tambem.indexOf(m)>=0)out.push({modo:m,linha:null});
  });
  var proprio=modo==='brt'?corredorDaLinha(linhaId):null;
  var chaves=linhasNaEstacao(modo,estacao).map(corredorDaLinha).concat(h&&h.corredor||[]);
  var fixo={alvorada:'transcarioca',recreio:'transolimpica'}[brtKey(estacao)]||null;
  // Terminal, ou ponto atendido por 2+ corredores, mostra todos eles (inclusive o da própria linha).
  var servem=ORDEM_CORREDORES.filter(function(k){return k===fixo||chaves.indexOf(k)>=0;});
  var todosDaqui=servem.length>1||TERMINAIS.indexOf(brtKey(estacao))>=0;
  var achados=servem.filter(function(k){return k===fixo||todosDaqui||k!==proprio;});
  achados.forEach(function(k){out.push({modo:'brt',linha:null,corredor:k});});
  if(modo!=='brt'&&!achados.length&&h&&(h.brt||(h.tambem&&h.tambem.indexOf('brt')>=0)))out.push({modo:'brt',linha:null,corredor:null});
  return out;
 }
 // ---------- Ícones ----------
 // Entram por CSS (uma regra por ícone): a ficha não repete imagens em cada estação e cabe no histórico.
 var LOGOS={"transoeste": "data:image/png;base64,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", "transcarioca": "data:image/png;base64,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", "transolimpica": "data:image/png;base64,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", "transbrasil": "data:image/png;base64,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"};
 var BRANCO_TREM='M309 199H479C509 199 533 223 533 253V472C532 494 515 513 492 516L555 612H517L506 596H306L294 612H255L319 516C296 514 278 495 277 472V253C275 230 288 208 309 199ZM342 544L327 565H484L471 544Z'+
  // janelas e faróis: vazados, deixam aparecer a cor do ramal que está atrás
  'M376 211H435Q442 211 442 218V239Q442 246 435 246H376Q369 246 369 239V218Q369 211 376 211ZM339 258H472Q502 258 502 288V321Q502 351 472 351H339Q309 351 309 321V288Q309 258 339 258Z'+
  'M306.5 460a25.5 25.5 0 1 0 51 0a25.5 25.5 0 1 0-51 0ZM450.5 460a25.5 25.5 0 1 0 51 0a25.5 25.5 0 1 0-51 0Z';
 // Um ramal: círculo cheio. Dois: metades. Três: metade + dois quartos. Quatro: quartos. Mais: fatias iguais.
 function fundoTrem(cores){
  var n=cores.length;
  if(n===1)return '<circle cx="405" cy="405" r="285" fill="'+cores[0]+'"/>';
  var faixas=n===2?[[180,360],[0,180]]:n===3?[[180,360],[0,90],[90,180]]:n===4?[[270,360],[0,90],[180,270],[90,180]]:cores.map(function(_,i){return [i*360/n,(i+1)*360/n];});
  function pt(g){var a=g*Math.PI/180;return (405+285*Math.sin(a)).toFixed(1)+' '+(405-285*Math.cos(a)).toFixed(1);}
  return faixas.map(function(f,i){return '<path fill="'+cores[i]+'" d="M405 405L'+pt(f[0])+'A285 285 0 '+(f[1]-f[0]>180?1:0)+' 1 '+pt(f[1])+'Z"/>';}).join('');
 }
 function svgTrem(cores){return '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="120 120 570 570">'+fundoTrem(cores)+'<path fill="#fff" fill-rule="evenodd" d="'+BRANCO_TREM+'"/></svg>';}
 function svgVlt(l){return '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24"><rect x="1" y="1" width="22" height="22" fill="'+l.cor+'"/><text x="12" y="16.2" text-anchor="middle" font-family="Arial" font-size="12" font-weight="800" fill="'+(l.id==='3'?'#1a1a1a':'#fff')+'">'+l.id+'</text></svg>';}
 var regras={};
 function regra(classe,url){
  if(regras[classe])return;
  regras[classe]='#modal-farmacia .'+classe+'{background-image:url("'+url+'")}';
  var doc=root.document;if(!doc||!doc.head)return;
  var folha=doc.getElementById('ft-icones');
  if(!folha){folha=doc.createElement('style');folha.id='ft-icones';doc.head.appendChild(folha);}
  folha.appendChild(doc.createTextNode(regras[classe]));
 }
 function uri(svg){return 'data:image/svg+xml,'+encodeURIComponent(svg);}
 function listaE(a){return a.length<2?a.join(''):a.slice(0,-1).join(', ')+' e '+a[a.length-1];}
 function nomeTrens(ls){
  if(ls.length===1)return ls[0].nome;
  return ls.every(function(l){return /^Ramal /.test(l.nome);})?'Ramais '+listaE(ls.map(function(l){return l.nome.slice(6);})):listaE(ls.map(function(l){return l.nome;}));
 }
 function span(classe,nome){return '<span class="ft-int-icone '+classe+'" role="img" aria-label="'+esc(nome)+'" title="'+esc(nome)+'"></span>';}
 function nomeNaLegenda(x){
  if(x.modo==='brt')return x.corredor?'Integração com as linhas '+CORREDORES[x.corredor].de:'BRT';
  if(x.trens)return nomeTrens(x.trens);
  if(!x.linha)return MODAIS[x.modo].rotulo;
  return x.linha.nome+(x.modo==='metro'?' do metrô':' do VLT');
 }
 function icone(x){
  var k=x.corredor,l=x.linha;
  if(x.modo==='brt'&&k&&LOGOS[k]){regra('ft-logo-'+k,LOGOS[k]);return span('ft-logo ft-logo-'+k,CORREDORES[k].nome);}
  if(x.modo==='brt'&&k)return '<span class="ft-int-texto is-conexao">Conexão BRT</span>';
  if(x.trens){var c='ft-trem-'+x.trens.map(function(t){return t.id;}).join('_');regra(c,uri(svgTrem(x.trens.map(function(t){return t.cor;}))));return span(c,'Trem · '+nomeTrens(x.trens));}
  if(!l)return '<span class="ft-int-texto">'+MODAIS[x.modo].rotulo+'</span>';
  var classe='ft-'+x.modo+'-'+l.id;
  regra(classe,x.modo==='metro'?ICONES_METRO[l.id]:x.modo==='vlt'?uri(svgVlt(l)):uri(svgTrem([l.cor])));
  return span(classe,MODAIS[x.modo].rotulo+' · '+l.nome);
 }
 // Ramais de trem da mesma estação viram um único ícone dividido.
 function agrupar(ints){
  var t=ints.filter(function(x){return x.modo==='trem'&&x.linha;}).map(function(x){return x.linha;});
  if(!t.length)return ints;
  return [{modo:'trem',trens:t}].concat(ints.filter(function(x){return !(x.modo==='trem'&&x.linha);}));
 }
 function chaveInt(x){return x.modo+':'+(x.corredor||'')+':'+(x.trens?x.trens.map(function(t){return t.id;}).join():x.linha?x.linha.id:'');}
 // Uma linha do trajeto: bolinha centrada no trilho, nome (toque abre o balão) e integrações.
 function trajetoHtml(modo,linhaId,estacoes,terminais){
  var usados=[],lados=ehBicolor(modo,linhaId)?ladosDe(estacoes):null;
  var itens=estacoes.map(function(s,i){
   var ints=agrupar(integracoesDe(modo,linhaId,s).filter(function(x){return !(lados&&x.linha&&ehBicolor(x.modo,x.linha.id));}));
   ints.forEach(function(x){if(!usados.some(function(u){return chaveInt(u)===chaveInt(x);}))usados.push(x);});
   var cheia=i===0||i===estacoes.length-1||(terminais||[]).indexOf(s)>=0;
   var classes=[cheia?'is-end':'',lados?lados.classe(s,i):''].filter(Boolean).join(' ');
   return '<li'+(classes?' class="'+classes+'"':'')+'><button type="button" data-ft-estacao="'+esc(s)+'" data-ft-modo="'+modo+'" aria-expanded="false" class="ft-parada">'+esc(s)+'</button>'+
    (ints.length?'<span class="ft-int"><span class="ft-sr">Integração: </span>'+ints.map(icone).join('')+'</span>':'')+'</li>';
  }).join('');
  var ordem=['trem','metro','vlt','brt'];
  usados.sort(function(a,b){return ordem.indexOf(a.modo)-ordem.indexOf(b.modo)||ORDEM_CORREDORES.indexOf(a.corredor)-ORDEM_CORREDORES.indexOf(b.corredor)||chaveInt(a).localeCompare(chaveInt(b));});
  var legenda=usados.map(function(x){return '<div class="ft-legenda-item">'+icone(x)+'<span>'+esc(nomeNaLegenda(x))+'</span></div>';}).join('');
  return {ol:'<ol data-ft-linha="'+esc(linhaId)+'">'+itens+'</ol>',legenda:legenda?'<div class="ft-legenda"><h4>Legenda das integrações</h4>'+legenda+'</div>':''};
 }
 // Sanfona de estações, igual para todos os modais.
 function sanfonaHtml(rotulo,estacoes,t,notas){
  return '<details class="ft-ficha-stops"'+(estacoes.length<=14?' open':'')+'><summary><span>'+rotulo+'</span><b>'+estacoes.length+'</b></summary>'+
   '<p class="ft-ficha-stops-dir">'+esc(estacoes[0])+' → '+esc(estacoes[estacoes.length-1])+'</p>'+t.ol+t.legenda+'</details>';
 }
 // Mesma ficha do BRT: faixa com o nome da linha pela cor, bloco do número (ou do ramal) e os dois sentidos.
 function cartaoTrilho(modo,l){
  var bi=ehBicolor(modo,l.id);if(bi)l=BICOLOR;
  var m=MODAIS[modo],ini=l.p[0],fim=l.p[l.p.length-1],tinta=l.escuro?'#1a1a1a':'#fff';
  var tipo=modo!=='trem'?'Linha':/^Extensão /.test(l.nome)?'Extensão':'Ramal';
  var destaque=modo==='trem'?l.nome.replace(/^(Ramal|Extensão) /,''):'0'+l.id;
  var trecho=l.trechoHorario||[ini,fim];
  var sentidos=[trecho,[trecho[1],trecho[0]]].map(function(t){
   var d=horarioDoSentido(l,t[0],t[1]);
   return '<section class="ft-ficha-direction" aria-label="'+esc(t[0]+' para '+t[1])+'"><h3>'+esc(t[0]+' x '+t[1])+'</h3>'+(d.r?'<p class="ft-ficha-ref">'+esc(d.r)+'</p>':'')+'<ul>'+d.itens+'</ul></section>';
  }).join('');
  var avisos=[l.intervalo||''].filter(Boolean)
   .map(function(a){return '<p class="ft-ficha-sub">'+esc(a)+'</p>';}).join('');
  if(l.alerta)avisos+='<p class="ft-alerta"><strong>Atenção:</strong> '+esc(l.alerta)+'</p>';
  var sanfona=sanfonaHtml('Estações em que para',l.p,trajetoHtml(modo,l.id,l.p,l.terminais),l.nota||'');
  return '<article class="ft-ficha-card ft-trilho" data-ft-cor="'+(bi?'BICOLOR':l.cor.slice(1))+'" style="--ficha-accent:'+l.cor+';--ficha-number-ink:'+tinta+';--ficha-orange:'+l.cor+'" aria-label="'+esc(m.rotulo+', '+l.nome)+'">'+
   '<header class="ft-ficha-top"><div class="ft-ficha-heading"><span>FUNCIONAMENTO</span></div></header>'+
   '<div class="ft-ficha-corridor">Linha '+esc(bi?'Bicolor':l.corNome)+'</div>'+
   '<div class="ft-ficha-layout"><div class="ft-ficha-number"><span>'+tipo+'</span><strong'+(modo==='trem'?' class="is-nome"':bi?' class="is-bi"':'')+'>'+(bi?'<b>1</b><i>/</i><b>4</b>':esc(destaque))+'</strong><span>'+esc(m.operadora)+'</span></div>'+
   '<div class="ft-ficha-directions">'+sentidos+'</div></div>'+avisos+sanfona+'</article>';
 }
 // Itens de um sentido. Só entra o que foi informado para aquela saída.
function horarioDoSentido(l,de,para){
  function item(r,v){return '<li>'+(r?'<b>'+esc(r)+':</b> ':'')+esc(v)+'</li>';}
  function porDia(h){return DIAS.map(function(d,i){return item(d,h[i]||'não informado');}).join('');}
  if(l===DEODORO){
   var x=l.horario[de==='Deodoro'?0:1];return {r:'',itens:item('',x[1])};
  }
  if(MODAIS.trem.linhas.indexOf(l)>=0){
   if(de==='Central do Brasil'&&ULTIMO[l.id])return {r:'Último trem',itens:porDia(ULTIMO[l.id])};
   return EST_TREM[de]?{r:'Estação '+de+' aberta',itens:porDia(EST_TREM[de])}:{r:'',itens:item('','Horário não informado.')};
  }
  return {r:'',itens:l.horario.map(function(h){return item(h[0],h[2]&&h[2]!==para?'não informado':h[1]);}).join('')};
 }
  var NOMES_TREM=[['paracambi',/\bparacambi\b/],['vila-inhomirim',/\b(vila )?i(n?h)?omirim\b/],['guapimirim',/\bguapimirim\b/],['deodoro',/\bdeodoro\b/],['santa-cruz',/\bsanta cruz\b/],['japeri',/\bjaperi\b/],['belford-roxo',/\bbelford rox[oa]\b/],['saracuruna',/\b(saracuruna|saracruna|gramacho)\b/]];
 function chipsDe(modo){return MODAIS[modo].linhas.filter(function(l){return !(modo==='metro'&&l.id==='4');}).map(function(l){
  return {label:ehBicolor(modo,l.id)?'Linhas 1 e 4':l.nome,q:modo==='trem'?l.nome:l.nome+' do '+(modo==='metro'?'metrô':'VLT')};});}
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
   if(!r&&modo==='metro'&&/\bbicolor\b/.test(n))r=[0,'1'];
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
 function cardFromCatalog(l){return card(fichaDoCadastro(l));}
 function fichaDoCadastro(l){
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
  return {id:l.id,corredor:corredor,tipo:l.servico,direcoes:[
   [l.origem+' x '+l.destino,sentidos[0].length?sentidos[0]:['Horários não cadastrados.']],
   [l.destino+' x '+l.origem,sentidos[1].length?sentidos[1]:['Horários não cadastrados.']]
  ]};
 }
 // ---------- Tabela do corredor (modelo do cartaz "Funcionamento") ----------
 function curto(h){return String(h).replace(/\.$/,'').replace(/^Diariamente[:,] 24 horas.*$/,'24h').replace(/^Segunda a sexta/,'Seg–sex').replace(/^Sábado e domingo/,'Sáb e dom').replace(/^Sábado/,'Sáb').replace(/^Domingo/,'Dom').replace(/^Diariamente[:,] /,'Todos os dias: ');}
 function caixa(f){
  var tig=f.id==='TIGxGIG',nome=tig?'TIG x GIG':f.id;
  return '<button type="button" class="ft-caixa" data-farma-ask="'+esc(tig?'Qual o horário da linha TIG x GIG?':'Qual o horário da linha '+f.id+'?')+'" data-farma-label="'+esc('Linha '+nome)+'">'+
   '<span class="ft-caixa-num"><strong'+(tig?' class="is-longo"':'')+'>'+esc(nome)+'</strong><small>'+esc(f.tipo.replace(/ — Conexão BRT$/i,'').replace(/^CONEXÃO BRT$/,'Conexão'))+'</small></span>'+
   '<span class="ft-caixa-dirs">'+f.direcoes.map(function(d){return '<span class="ft-caixa-dir"><b>'+esc(d[0])+'</b>'+d[1].map(function(h){return '<span class="ft-caixa-h">'+esc(curto(h))+'</span>';}).join('')+'</span>';}).join('')+'</span></button>';
 }
 function tabelaCorredor(k){
  var c=CORREDORES[k],linhas=idsBrt().filter(function(id){return corredorDaLinha(id)===k;}).map(fichaDe);
  return '<article class="ft-ficha-card ft-quadro" data-ft-cor="'+c.cor.slice(1)+'" style="--ficha-accent:'+c.cor+';--ficha-number-ink:'+(k==='conexao'?'#202020':'#fff')+'" aria-label="'+esc('Linhas '+c.de)+'">'+
   '<header class="ft-ficha-top"><div class="ft-ficha-heading"><span>FUNCIONAMENTO</span></div></header>'+
   '<div class="ft-ficha-corridor">'+esc(c.nome)+'</div><div class="ft-caixas">'+linhas.map(caixa).join('')+'</div>'+
   '<p class="ft-ficha-stops-note">Toque em uma linha para abrir a ficha completa.</p></article>';
 }
 var PALAVRAS_QUADRO=/\b(quais|qual|sao|me|mostr\w*|manda\w*|passa|ver|quero|queria|gostaria|de|saber|sobre|as|os|a|o|do|da|dos|das|no|na|em|linhas?|brt|corredor(es)?|tabela|quadro|horarios?|funcionamento|todas|lista\w*|por favor|que|tem|onibus|e|trans ?(brasil|carioca|oeste|olimpic[ao])|conex(ao|oes)( brt)?)\b/g;
 function responderCorredor(raw){
  var n=norm(raw),re=/\btrans ?(brasil|carioca|oeste|olimpic[ao])\b|\bconex(?:ao|oes) brt\b|\blinhas? (?:da|de) conex(?:ao|oes)\b/g,ks=[],m;
  while((m=re.exec(n))){var k=chaveCorredor(m[0]);if(k&&ks.indexOf(k)<0)ks.push(k);}
  // Só pedidos sobre o corredor em si: perguntas com outro assunto seguem para o restante da conversa.
  if(/\b(o que|significa\w*|explique|defina|diferenca|como funciona)\b/.test(n))return null;
  if(!ks.length||n.replace(PALAVRAS_QUADRO,'').replace(/\s+/g,''))return null;
  return {id:'topic',html:ks.map(tabelaCorredor).join(''),chips:[]};
 }
 // ---------- Linha 28 ----------
 function aviso28(){
  return '<article class="ft-ficha-card ft-quadro" data-ft-cor="F7AB18" style="--ficha-accent:#F7AB18;--ficha-number-ink:#202020" aria-label="Linha 28 desativada">'+
   '<div class="ft-ficha-corridor">Linha 28 desativada</div>'+
   '<p class="ft-troca" role="img" aria-label="A linha 28 foi substituída pela 828"><s>28</s><span aria-hidden="true">→</span><strong>828</strong></p>'+
   '<p class="ft-troca-texto">A linha <strong>28</strong>, que fazia Pingo d’Água ↔ Curral Falso, foi desativada. No lugar dela entrou a <strong>828</strong>, com o mesmo trajeto, agora alongado até <strong>Santa Cruz</strong>.</p>'+
   '<p class="ft-ficha-stops-note">Os horários da 828 ainda não estão cadastrados aqui.</p></article>';
 }
 function responder28(raw){
  var n=norm(raw);
  if(isPassengerQuery(n))return null;
  if(!/\b(linha|servico|onibus|brt) (?:numero )?8?28\b/.test(n)&&!(/\b8?28\b/.test(n)&&/\b(linha|onibus|brt|pingo d|curral falso|conexao)\b/.test(n))&&!/^(?:a )?828$/.test(n))return null;
  if(n.split(' ').length>14)return null;
  return {id:'topic',html:aviso28(),chips:[]};
 }
 // ---------- Ficha da estação ou terminal (mesmo desenho do quadro do corredor) ----------
 // Só estes são terminais (lista informada em 24/12/2026); todo o resto é estação.
 var TERMINAIS=['fundao','margaridas','gentileza','curral falso','mato alto','santa cruz','deodoro','sulacap','alvorada','jardim oceanico','recreio'];
 var indice=null;
 function indiceEstacoes(){
  if(indice)return indice;
  indice={};
  function add(modo,nome){
   var k=brtKey(nome);if(!k)return;
   var e=indice[k]||(indice[k]={k:k,nome:nome.replace(/^Terminal /,''),modos:{}});
   var l=e.modos[modo]||(e.modos[modo]=[]);if(l.indexOf(nome)<0)l.push(nome);
  }
  ['trem','metro','vlt'].forEach(function(m){MODAIS[m].linhas.forEach(function(l){l.p.forEach(function(n){add(m,n);});});});
  Object.keys(paradas).forEach(function(id){if(id!=='28')paradas[id].p.forEach(function(n){add('brt',n);});});
  catalogo().forEach(function(l){if(l.id!=='28'){add('brt',l.origem);add('brt',l.destino);}});
  if(indice.fundao)indice.fundao.nome='Fundão';
  if(indice.galeao)indice.galeao.nome='Galeão';
  if(indice.manaceia)indice.manaceia.nome='Madureira (Manaceia)';
  return indice;
 }
 // Como as pessoas escrevem de verdade. Cada troca pode ser aplicada de novo sem alterar o resultado.
 var ABREVIACOES=[
  [/\bjd\b\.?/g,'jardim'],[/\bsta\b\.?/g,'santa'],[/\bsto\b\.?/g,'santo'],[/\b(?:pca|pc)\b\.?/g,'praca'],[/\bvl\b\.?/g,'vila'],[/\bgal\b\.?/g,'general'],
  [/\bterm\b\.?/g,'terminal'],[/\bmal\b\.? (?=hermes|fontenelle|mallet)/g,'marechal '],
  [/\b(?:duque (?:de )?)?caxias\b/g,'duque de caxias'],[/\b(?:jardim )?oceanico\b/g,'jardim oceanico'],[/\bmaraca\b/g,'maracana'],[/\bsao cris\b/g,'sao cristovao'],
  [/\bv\.? de carvalho\b/g,'vicente de carvalho'],[/\bp\.? da portela\b/g,'paulo da portela'],[/\bbelford\b(?! roxo)/g,'belford roxo'],[/\b(?:nova )?iguacu\b/g,'nova iguacu'],
  [/\bbonsuca\b/g,'bonsucesso'],[/\bbarrashopping\b/g,'barra shopping'],
  [/\bvigario(?: geral)?\b/g,'vigario geral'],[/\b(?:parada (?:de )?)?lucas\b/g,'parada de lucas'],[/\bvicente(?: (?:de )?carvalho)?\b/g,'vicente de carvalho'],
  // "Barra" e "Barra da Tijuca" são o Alvorada; Barra Shopping, Barra Sul e Bosque da Barra continuam eles mesmos.
  [/(?<!bosque (?:da )?|pontoes (?:\/ )?)\bbarra(?: (?:da )?tijuca\b|\b(?! (?:shopping|sul|de guaratiba|de)\b))/g,'alvorada'],[/\baeroporto (?:do )?galeao\b/g,'galeao']];
 // Formas curtas que aceitam um erro de digitação ("caxas").
 var CURTOS={caxias:'duque de caxias',oceanico:'jardim oceanico',maraca:'maracana'};
 function apelidar(n){
  ABREVIACOES.forEach(function(x){n=n.replace(x[0],x[1]);});
  return n.replace(/\s+/g,' ').trim();
 }
 // Maior nome de estação citado no texto.
 function acharEstacao(n){
  n=apelidar(n);
  var ix=indiceEstacoes(),t=' '+n.replace(/\bterminal\b/g,' ').replace(/\s+/g,' ').trim()+' ',melhor=null,tam=0,trecho='';
  Object.keys(ix).forEach(function(k){
   var formas=[k];if(k==='manaceia')formas.push('madureira');if(k==='central do brasil')formas.push('central');
   formas.forEach(function(f){if(f.length>tam&&t.indexOf(' '+f+' ')>=0){melhor=ix[k];tam=f.length;trecho=f;}});
  });
  // "Madureira" sozinho é a estação de trem, ligada ao BRT pela integração.
  if(trecho==='madureira'&&ix.madureira)melhor=ix.madureira;
  return melhor?{e:melhor,trecho:trecho}:null;
 }
 // Nomes da estação em cada modal, seguindo as integrações.
 function nomesDaEstacao(e){
  var nomes={trem:[],metro:[],vlt:[],brt:[]};
  Object.keys(e.modos).forEach(function(m){e.modos[m].forEach(function(n){
   Object.keys(nomes).forEach(function(o){nomesEm(m,n,o).forEach(function(x){if(nomes[o].indexOf(x)<0)nomes[o].push(x);});});
  });});
  return nomes;
 }
 // Linhas de cada modal na estação.
 function linhasDaEstacao(e){
  var nomes=nomesDaEstacao(e),hubs=[];
  Object.keys(e.modos).forEach(function(m){e.modos[m].forEach(function(n){var h=hubDe(m,n);if(h&&hubs.indexOf(h)<0)hubs.push(h);});});
  var hub=hubs.length>0;
  var fixas=null;
  integracoes.forEach(function(h){if(h.linhas&&Object.keys(nomes).some(function(m){return h[m]&&h[m].some(function(x){return nomes[m].indexOf(x)>=0;});}))fixas=h.linhas;});
  var out={hub:hub,brt:fixas||(nomes.brt.length?linhasBrtEm(nomes.brt):[])};
  ['trem','metro','vlt'].forEach(function(m){out[m]=MODAIS[m].linhas.filter(function(l){return nomes[m].some(function(x){return l.p.indexOf(x)>=0;})||hubs.some(function(h){return passamNo(h,m).indexOf(l)>=0;});});});
  return out;
 }
 function caixaTrilho(modo,l){
  var bi=ehBicolor(modo,l.id);if(bi)l=BICOLOR;
  var trecho=l.trechoHorario||[l.p[0],l.p[l.p.length-1]];
  var nome=modo==='trem'?l.nome.replace(/^(Ramal|Extensão) /,''):bi?'1/4':'L'+l.id;
  var q=modo==='trem'?l.nome:bi?'Linha 1 do metrô':l.nome+' do '+(modo==='metro'?'metrô':'VLT');
  var dirs=[trecho,[trecho[1],trecho[0]]].map(function(t){
   var h;
   if(modo!=='trem')h=l.horario.map(function(x){return x[0]+': '+x[1];});
   else if(l===DEODORO)h=[l.horario[t[0]==='Deodoro'?0:1][1]];
   else if(t[0]==='Central do Brasil'&&ULTIMO[l.id])h=['Último trem: '+DIAS.map(function(d,i){return d+' '+ULTIMO[l.id][i];}).join(' · ')];
   else h=EST_TREM[t[0]]?['Estação aberta, seg–sex: '+EST_TREM[t[0]][0]]:['Horário não informado.'];
   return '<span class="ft-caixa-dir"><b>'+esc(t[0]+' x '+t[1])+'</b>'+h.map(function(x){return '<span class="ft-caixa-h">'+esc(x)+'</span>';}).join('')+'</span>';
  }).join('');
  return '<button type="button" class="ft-caixa" data-farma-ask="'+esc(q)+'" data-farma-label="'+esc(q)+'"><span class="ft-caixa-num"><strong'+(modo==='trem'?' class="is-longo"':'')+'>'+esc(nome)+'</strong><small>'+(modo==='trem'?'Trem':MODAIS[modo].rotulo)+'</small></span><span class="ft-caixa-dirs">'+dirs+'</span></button>';
 }
 function tituloEstacao(e){
  var nome=e.nome;
  return (TERMINAIS.indexOf(e.k)>=0?'Terminal ':'Estação ')+nome;
 }
 function cartaoEstacao(e){
  var ls=linhasDaEstacao(e),grupos=[];
  ORDEM_CORREDORES.forEach(function(k){
   var ids=ls.brt.filter(function(id){return corredorDaLinha(id)===k;});
   if(ids.length)grupos.push({rotulo:k==='conexao'?'Conexão BRT':'BRT · '+CORREDORES[k].nome,cor:CORREDORES[k].cor,html:ids.map(function(id){return caixa(fichaDe(id));}).join('')});
  });
  ['trem','metro','vlt'].forEach(function(m){var jaBi=false;ls[m].forEach(function(l){
   var bi=ehBicolor(m,l.id);if(bi){if(jaBi)return;jaBi=true;l=BICOLOR;}
   grupos.push({rotulo:MODAIS[m].rotulo+' · '+l.nome,cor:l.cor,data:bi?'BICOLOR':null,escuro:l.escuro,html:caixaTrilho(m,l)});
  });});
  if(!grupos.length)return null;
  var unica=grupos.every(function(g){return g.cor===grupos[0].cor&&g.data===grupos[0].data;}),cor=unica?grupos[0].cor:'#1F5438';
  var tinta=unica&&(cor==='#F7AB18'||grupos[0].escuro)?'#202020':'#fff';
  var titulo=tituloEstacao(e);
  return '<article class="ft-ficha-card ft-quadro ft-estacao" data-ft-cor="'+(unica&&grupos[0].data||cor.slice(1))+'" style="--ficha-accent:'+cor+';--ficha-number-ink:'+tinta+'" aria-label="'+esc('Linhas em '+titulo)+'">'+
   '<header class="ft-ficha-top"><div class="ft-ficha-heading"><span>FUNCIONAMENTO</span></div></header>'+
   '<div class="ft-ficha-corridor">'+esc(titulo)+'</div>'+
   grupos.map(function(g){return '<section class="ft-grupo" data-ft-cor="'+(g.data||g.cor.slice(1))+'"><h3>'+esc(g.rotulo)+'</h3><div class="ft-caixas">'+g.html+'</div></section>';}).join('')+'</article>';
 }
 var RUIDO_ESTACAO=/\b(quais|qual|que|sao|linhas?|onibus|passa\w*|param?|para|tem|atende\w*|no|na|em|da|do|de|dos|das|o|a|os|as|estac(ao|oes)|terminal|brt|metro|trem|trens|vlt|me|mostr\w*|manda\w*|ver|quero|queria|saber|sobre|pela|pelo|por|favor|la|aqui|e|agora|integr\w*|todas|ficha|horarios?)\b/g;
 function responderEstacao(raw,continuacao){
  var n=apelidar(norm(raw));
  if(n.split(' ').length>14)return null;
  var pediu=continuacao||/\b(estac\w*|terminal|linhas?|passa\w*|param?|atende\w*|onibus)\b/.test(n);
  if(!pediu)return nomeSolto(n);
  var a=acharEstacao(n);if(!a)return null;
  var resto=(' '+n.replace(/\bterminal\b/g,' ').replace(/\s+/g,' ')+' ').replace(' '+a.trecho+' ',' ').replace(RUIDO_ESTACAO,'').replace(/[^a-z0-9]/g,'');
  if(resto)return null;
  var html=cartaoEstacao(a.e);
  return html?{id:'topic',html:html,chips:[]}:null;
 }
 // Só o nome ("fundão", "jd oceânico", "caxas") já pede a ficha. Nomes que também são palavras comuns ficam de fora.
 var PALAVRA_COMUM=['lucas','vicente','carioca','tanque','anil','harmonia','providencia','colombo','tiradentes','saara','ventura','minha praia','asa branca'];
 function nomeSolto(n){
  var t=n.replace(/[?!.,]+/g,' ').replace(/^(?:(?:e|o|a|no|na|em|do|da) )+/,'').replace(/\s+/g,' ').trim();
  if(!t||t.split(' ').length>4||PALAVRA_COMUM.indexOf(t)>=0)return null;
  var a=acharEstacao(t),e=a&&a.trecho===t?a.e:null,entendi=false;
  if(!e){
   // Correção só para textos longos o bastante: "senha" não pode virar "Penha".
   var l=t.length>=6?lugar(t):null;
   if(!l){var c=Object.keys(CURTOS).find(function(x){return t.length>=5&&distancia(t,x)===1;});if(c)l=lugar(CURTOS[c]);}
   if(!l||PALAVRA_COMUM.indexOf(l.e.k)>=0)return null;
   var alvos=[l.e.k].concat(Object.keys(CURTOS).filter(function(x){return CURTOS[x]===l.e.k;}));
   if(!alvos.some(function(x){return distancia(t,x)<=(t.length>=9?2:1);}))return null;
   e=l.e;entendi=true;
  }
  var html=cartaoEstacao(e);
  return html?{id:'topic',html:(entendi?p('Entendi '+b(e.nome)+'.'):'')+html,chips:[]}:null;
 }
 // ---------- Paradora, expressa e "a 73 para em…?" ----------
 var relogio=function(){return new Date();};
 function agoraRio(){
  var o={};new Intl.DateTimeFormat('en-US',{timeZone:'America/Sao_Paulo',weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(relogio()).forEach(function(x){o[x.type]=x.value;});
  var dia=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(o.weekday),h=Number(o.hour)%24;
  return {dia:dia,min:h*60+Number(o.minute),hora:h+'h'+o.minute,nome:['domingo','segunda','terça','quarta','quinta','sexta','sábado'][dia]};
 }
 function valeNoDia(txt,dia){
  var n=norm(txt);
  if(/^diariamente|^todos os dias/.test(n))return true;
  if(/^sabado e domingo/.test(n))return dia===0||dia===6;
  if(/^sabado/.test(n))return dia===6;
  if(/^domingo/.test(n))return dia===0;
  if(/^segunda a sexta|^seg sex|^dias uteis/.test(n))return dia>0&&dia<6;
  return true;
 }
 // Janela aberta agora em um sentido: {ate:'09h'} ou null.
 function abertaAgora(linhasTexto,t){
  var achada=null;
  linhasTexto.forEach(function(txt){
   if(achada||!valeNoDia(txt,t.dia))return;
   if(/24 horas|24h/.test(txt)){achada={ate:''};return;}
   var re=/(\d{1,2})h(\d{2})?\s*[–-]\s*(\d{1,2})h(\d{2})?/g,m;
   while((m=re.exec(txt))){
    var de=m[1]*60+Number(m[2]||0),ate=m[3]*60+Number(m[4]||0);if(ate===0)ate=1440;
    if(ate>de?(t.min>=de&&t.min<ate):(t.min>=de||t.min<ate)){achada={ate:m[3]+'h'+(m[4]||'')};return;}
   }
  });
  return achada;
 }
 function idLinha(x){return String(x).toUpperCase();}
 function paradasDe(id){
  var d=paradas[id];if(d&&d.p&&d.p.length)return d.p;
  var l=catalogo().find(function(x){return x.id===id;});return l?[l.origem,l.destino]:[];
 }
 function pontasDe(id){
  var l=catalogo().find(function(x){return x.id===id;}),p=paradasDe(id),out=l?[brtKey(l.origem),brtKey(l.destino)]:[];
  if(p.length){out.push(brtKey(p[0]),brtKey(p[p.length-1]));}
  return out.filter(function(k,i){return out.indexOf(k)===i;});
 }
 function tipoDe(id){var f=fichaDe(id);return f?norm(f.tipo):'';}
 function ehRapida(id){return /expresso|semidireto|direto/.test(tipoDe(id));}
 function nomeTipo(id){var t=tipoDe(id);return /semidireto/.test(t)?'semidireta':/expresso/.test(t)?'expressa':/direto/.test(t)?'direta':'paradora';}
 function p(h){return '<p>'+h+'</p>';}
 function b(x){return '<strong>'+esc(x)+'</strong>';}
 function chipFicha(id){return {label:'Ficha da '+id,q:'Linha '+id};}
 function chipParadas(id){return {label:'Onde a '+id+' para?',q:'Onde a '+id+' para?'};}
 // Expressas do mesmo corredor que fazem o trajeto (ou parte dele) da linha perguntada.
 function alternativas(id){
  var minhas=paradasDe(id).map(brtKey),pontas=pontasDe(id),cor=corredorDaLinha(id);
  var todasAlt=idsBrt().filter(function(o){return o!==id&&o!=='TIGxGIG'&&ehRapida(o)&&corredorDaLinha(o)===cor&&paradasDe(o).map(brtKey).filter(function(k){return minhas.indexOf(k)>=0;}).length>=2;});
  function quantas(o){return pontasDe(o).filter(function(k){return pontas.indexOf(k)>=0;}).length;}
  var max=todasAlt.reduce(function(m,o){return Math.max(m,quantas(o));},0);
  return todasAlt.filter(function(o){return quantas(o)===max;});
 }
 function janelas(f){return f.direcoes.map(function(d){return b(d[0])+': '+esc(d[1].map(curto).join(' · '));}).join('<br>');}
 function responderTipo(id){
  var t=agoraRio(),f=fichaDe(id),tipo=nomeTipo(id);
  return function(perguntou){
   var certo=perguntou===tipo,html=p((certo?'Sim':'Não')+', a '+b(id)+' é '+b(tipo)+(tipo==='paradora'?': para em todas as estações do trajeto dela.':tipo==='expressa'?': para só em algumas estações.':'.'));
   var chips=[chipParadas(id),chipFicha(id)];
   if(tipo!=='paradora'){
    var on=f.direcoes.filter(function(d){return abertaAgora(d[1],t);});
    html+=p('Agora são '+t.hora+' ('+t.nome+'): '+(on.length?'ela está rodando no sentido '+on.map(function(d){return b(d[0]);}).join(' e ')+'.':'ela está fora do horário. Horários:<br>'+janelas(f)));
   }else{
    var alt=alternativas(id),rodando=[],paradasAlt=[];
    alt.forEach(function(o){
     var fo=fichaDe(o),on=fo.direcoes.map(function(d){var a=abertaAgora(d[1],t);return a?b(d[0])+(a.ate?' até '+a.ate:''):null;}).filter(Boolean);
     if(on.length)rodando.push({id:o,on:on});else paradasAlt.push(o);
    });
    if(rodando.length){
     html+=p('Agora são '+t.hora+' ('+t.nome+') e tem opção mais rápida rodando: '+rodando.map(function(r){return 'a '+nomeTipo(r.id)+' '+b(r.id)+' ('+r.on.join(' e ')+')';}).join('; ')+'. Ela para em menos estações, então vale se passar no seu ponto.');
     chips=[chipParadas(rodando[0].id),chipFicha(rodando[0].id),chipFicha(id)];
    }else if(paradasAlt.length){
     html+=p('Agora são '+t.hora+' ('+t.nome+') e não há expressa desse trajeto rodando. A '+b(paradasAlt[0])+' roda em:<br>'+janelas(fichaDe(paradasAlt[0])));
     chips=[chipParadas(paradasAlt[0]),chipFicha(id)];
    }
   }
   html+='<p class="farma-source">Pelos horários cadastrados; não considera feriados nem a operação em tempo real.</p>';
   return {id:'topic',html:html,chips:chips};
  };
 }
 function responderPara(id,a){
  var d=paradas[id],chaves=paradasDe(id).map(brtKey),nome=a.e.nome,k=a.e.k;
  var outras=linhasBrtEm(a.e.modos.brt||[]).filter(function(o){return o!==id;});
  var para=chaves.indexOf(k)>=0,completa=!!(d&&d.p&&d.p.length);
  var html=para?p('Sim, a '+b(id)+' para em '+b(nome)+'.')
   :completa?p('Não, a '+b(id)+' não para em '+b(nome)+'.'):p('Não tenho a lista completa de paradas da '+b(id)+', então não dá para confirmar '+b(nome)+'.');
  if(!para){
   html+=outras.length?p('Para ir a '+b(nome)+' de BRT, pegue: '+outras.map(function(o){return b(o)+' ('+nomeTipo(o)+')';}).join(', ')+'.'):p('Não há linha de BRT cadastrada nessa estação.');
  }
  var hora=horarioBrt(nome);
  if(hora)html+=p(hora===GALEAO?'No Galeão, o Tom Jobim I funciona das 04h à 00h e o II, 24h.':'A estação '+b(nome)+(hora==='24h'?' funciona 24h.':' funciona das 04h à 00h.'));
  var chips=[chipParadas(id)].concat((para?[]:outras.slice(0,3)).map(chipFicha));
  return {id:'topic',html:html,chips:chips};
 }
 function fichaComParadas(id){
  var f=fichaDe(id);return {id:'topic',html:card(f).replace('<details class="ft-ficha-stops">','<details class="ft-ficha-stops" open>'),chips:[]};
 }
 // ---------- Contexto das últimas 5 mensagens (só na memória da aba) ----------
 var janela=[],pendente=null;
 function ultimo(campo){for(var i=janela.length-1;i>=0;i--)if(janela[i][campo])return janela[i][campo];return null;}
 function temLinha(modo,num){return modo==='brt'?idsBrt().indexOf(num)>=0||num==='28':!!(MODAIS[modo]&&MODAIS[modo].linhas.some(function(l){return l.id===num;}));}
 var ROTULO_MODO={brt:'BRT',metro:'Metrô',vlt:'VLT'};
 function fichaDoModo(modo,num){
  if(modo==='brt'){
   if(/^8?28$/.test(num))return {id:'topic',html:aviso28(),chips:[]};
   return {id:'topic',html:card(fichaDe(num)),chips:[]};
  }
  return {id:'topic',html:cartaoTrilho(modo,MODAIS[modo].linhas.find(function(l){return l.id===num;})),chips:[]};
 }
 var SOLTAS=/\b(e|agora|entao|mas|tambem|me|manda\w*|mostr\w*|ver|quero|queria|saber|sobre|a|o|as|os|da|do|de|na|no|em|linha|numero|ficha|qual|horarios?|funcionamento|por|favor|brt|metro|metrorio|vlt|servico|onibus)\b/g;
 function conversa(raw){
  var atual={},n=norm(raw).replace(/\bl ?(\d{1,3})\b/g,'linha $1');
  var antes={modo:ultimo('modo'),linha:ultimo('linha'),estacao:ultimo('estacao'),perg:ultimo('perg')},esperando=pendente;
  janela.push(atual);if(janela.length>5)janela.shift();
  pendente=null;
  if(n.split(' ').length>14||isPassengerQuery(n))return null;
  var dito=/\bbrt\b/.test(n)?'brt':/\bmetro(rio)?\b/.test(n)?'metro':/\bvlt\b/.test(n)?'vlt':/\b(trem|trens|ramal|ramais)\b/.test(n)?'trem':null;
  if(dito)atual.modo=dito;
  var mNum=/\b(?:linha|brt|metro|vlt)\s*(?:numero\s*)?(esp0?1|\d{1,3})\b/.exec(n)||/\b(esp0?1|\d{1,3})\s+(?:do |da )?(?:brt|metro|vlt)\b/.exec(n)||/\b(?:a|da)\s+(esp0?1|\d{1,3})\b/.exec(n);
  var num=mNum?idLinha(mNum[1]).replace(/^ESP0?1$/,'TIGxGIG'):null;
  // "70 é paradora?" também vale sem a palavra linha.
  var tipoPerg=/\b(paradora?|expressa?o?|semidiret[ao])\b/.exec(n);
  if(!num&&(tipoPerg||/\bpara\b/.test(n))){var mm=/\b(\d{2,3})\b/.exec(n);if(mm&&temLinha('brt',mm[1]))num=mm[1];}
  var outroModal=dito&&dito!=='brt';
  if(num&&temLinha(dito||'brt',num)){atual.linha=num;if(!dito&&parseInt(num,10)>=10)atual.modo='brt';}
  if(!/\b(o que|significa\w*|explique|defina|diferenca|como funciona)\b/.test(n)){
   var alvo=num||( /\b(ela|essa|esse|ele|dela)\b/.test(n)||/^(e )?(e )?(paradora|expressa)\b/.test(n)?antes.linha:null);
   var brtOk=alvo&&!outroModal&&alvo!=='28'&&temLinha('brt',alvo)&&(num||antes.modo==='brt');
   var est=brtOk?acharEstacao(n.replace(/\bpara (na|no|em)\b/g,' ')):null;
   if(brtOk&&tipoPerg){
    atual.linha=alvo;atual.modo='brt';
    var t=/parador/.test(tipoPerg[1])?'paradora':/semi/.test(tipoPerg[1])?'semidireta':'expressa';
    atual.perg={tipo:'tipo',t:t};
    return responderTipo(alvo)(t);
   }
   if(brtOk&&/\b(onde|qual|quais|que)\b/.test(n)&&/\b(param?|paradas?|estac\w*|pontos?|passa)\b/.test(n)&&!est){atual.linha=alvo;atual.modo='brt';return fichaComParadas(alvo);}
   if(brtOk&&est&&/\b(para\w*|passa\w*|vai)\b/.test(n)){atual.linha=alvo;atual.modo='brt';atual.perg={tipo:'para',est:est};return responderPara(alvo,est);}
  }
  // Continuação da pergunta anterior: outra linha ("e a 80?") ou outra estação ("e na Fiocruz?").
  if(antes.perg&&antes.perg.tipo!=='hora'&&/^(e|mas|agora|entao)\b/.test(n)&&antes.linha){
   var soLinha=/^(?:e|mas|agora|entao) (?:(?:a|o|na|no|da|do) )*(?:linha )?(\d{2,3})$/.exec(n.replace(/[?!.]+$/,'').trim());
   if(soLinha&&temLinha('brt',soLinha[1])&&soLinha[1]!=='28'){
    atual.linha=soLinha[1];atual.modo='brt';atual.perg=antes.perg;
    return antes.perg.tipo==='para'?responderPara(soLinha[1],antes.perg.est):responderTipo(soLinha[1])(antes.perg.t);
   }
   var outra=antes.perg.tipo==='para'&&!num&&acharEstacao(n);
   if(outra&&!n.replace(outra.trecho,'').replace(RUIDO_ESTACAO,'').replace(/[^a-z0-9]/g,'')){
    atual.linha=antes.linha;atual.modo='brt';atual.perg={tipo:'para',est:outra};
    return responderPara(antes.linha,outra);
   }
  }
  // Fichas de estação, inclusive a continuação "e no Fundão?".
  var seguindo=!!antes.estacao&&/^(e|agora)\b/.test(n);
  var fe=responderEstacao(raw,seguindo);
  if(fe){atual.estacao=true;return fe;}
  // Resposta à pergunta "L1 de onde?" ou "e no VLT?".
  var soModo=/^(?:e |agora )?(?:(?:o|do|da|no|na) )?(metro|vlt|brt)(?: do rio)?$/.exec(n.replace(/[?!.]+$/,'').trim());
  if(soModo){
   var alvoN=esperando||antes.linha,m=soModo[1];
   if(alvoN&&temLinha(m,alvoN)){atual.modo=m;atual.linha=alvoN;return fichaDoModo(m,alvoN);}
  }
  // Ramal citado só pelo nome, quando o assunto já era trem.
  if(antes.modo==='trem'&&!dito){
   var nome=n.replace(/\b(e|agora|o|a|de|do|da|para)\b/g,'').trim();
   var x=NOMES_TREM.find(function(y){var r=y[1].exec(nome);return r&&r[0]===nome;});
   if(x){atual.modo='trem';return {id:'topic',html:cartaoTrilho('trem',trens.find(function(l){return l.id===x[0];})),chips:[]};}
  }
  // Mensagem que é só a referência a uma linha: "46 do BRT", "L1", "e a 2?".
  var resto=n.replace(SOLTAS,' ').replace(/[?!.,]/g,' ').replace(/\s+/g,' ').trim();
  if(!/^(esp0?1|\d{1,3})$/.test(resto))return null;
  num=resto.toUpperCase().replace(/^0(?=\d)/,'').replace(/^ESP0?1$/,'TIGxGIG');
  var falouLinha=/\blinha\b/.test(n),modo=null;
  if(dito&&dito!=='trem')modo=temLinha(dito,num)?dito:null;
  else if(antes.modo&&antes.modo!=='trem'&&temLinha(antes.modo,num))modo=antes.modo;
  else if(falouLinha){
   var candidatos=['metro','vlt','brt'].filter(function(c){return temLinha(c,num);});
   if(candidatos.length===1)modo=candidatos[0];
   else if(candidatos.length){
    pendente=num;atual.linha=num;
    return {id:'topic',html:p(b('L'+num)+' de onde?'),chips:candidatos.map(function(c){return {label:ROTULO_MODO[c],q:ROTULO_MODO[c]};})};
   }
  }else if(antes.modo&&temLinha('brt',num)&&parseInt(num,10)>=10)modo='brt';
  if(!modo)return null;
  atual.modo=modo;atual.linha=num;
  return fichaDoModo(modo,num);
 }
 // ---------- "Estou em X e quero ir até Y": caminho com as paradas de cada trecho ----------
 function distancia(a,b){
  var d=[],i,j;for(i=0;i<=a.length;i++)d[i]=[i];for(j=1;j<=b.length;j++)d[0][j]=j;
  for(i=1;i<=a.length;i++)for(j=1;j<=b.length;j++){var c=a[i-1]===b[j-1]?0:1;d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+c);if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1);}
  return d[a.length][b.length];
 }
 // Estação num trecho de frase; aceita um ou dois erros de digitação e avisa o que entendeu.
 function lugar(txt){
  var t=norm(txt).replace(/\b(o|a|no|na|em|do|da|de|para|pro|pra|ate|estacao|terminal|brt|metro|trem|vlt|la|aqui|agora|favor|por|estou|to|indo)\b/g,' ').replace(/\s+/g,' ').trim();
  t=apelidar(t).replace(/\bcentral brasil\b/,'central do brasil');
  if(!t)return null;
  var curto1=Object.keys(CURTOS).find(function(c){return t!==c&&t.length>=5&&distancia(t,c)===1;});
  var a=acharEstacao(t);
  if(curto1&&!a){var alvoC=acharEstacao(CURTOS[curto1]);if(alvoC)return {e:alvoC.e,corrigido:true};}
  if(a&&a.trecho===t)return {e:a.e,corrigido:false};
  var ix=indiceEstacoes(),melhor=null,dist=9,empate=false;
  Object.keys(ix).forEach(function(k){
   var d=distancia(t,k),lim=t.length>=9?3:t.length>=5?1:0;
   if(d<=lim){if(d<dist){dist=d;melhor=ix[k];empate=false;}else if(d===dist)empate=true;}
  });
  if(melhor&&!empate)return {e:melhor,corrigido:true};
  return a&&t.indexOf(a.trecho)===0?{e:a.e,corrigido:false}:null;
 }
 var rotaPendente=null;
 function pedidoDeRota(n){
  var m;
  if((m=/\b(?:estou|to|saindo|partindo) (?:no|na|em|do|da|de) (.+?),? (?:e )?(?:quero|queria|preciso|vou|gostaria de) (?:ir|chegar) (?:(?:ate|para|pro|pra|no|na|em|ao) )+(.+)$/.exec(n)))return {de:m[1],para:m[2]};
  if((m=/\b(?:quero|queria|preciso|vou|gostaria de) (?:ir|chegar) (?:(?:ate|para|pro|pra|no|na|em|ao) )+(.+?),? (?:e )?(?:estou|to|saindo) (?:no|na|em|do|da|de) (.+)$/.exec(n)))return {de:m[2],para:m[1]};
  if((m=/\bcomo (?:eu )?(?:faco para |faco pra )?(?:vou|ir|chego|chegar|se vai) (?:(?:ate|para|pro|pra|no|na|em|ao) )+(.+?),? saindo (?:de|do|da) (.+)$/.exec(n)))return {de:m[2],para:m[1]};
  if((m=/\bcomo (?:eu )?(?:faco para |faco pra )?(?:vou|ir|chego|chegar|se vai) (?:de|do|da) (.+?) (?:(?:ate|para|pro|pra|ao) )+(.+)$/.exec(n))||(m=/^(?:(?:quero|queria|preciso|vou) )?(?:ir )?(?:de|do|da) (.+?) (?:ate|para|pro|pra) (.+)$/.exec(n)))return {de:m[1],para:m[2]};
  if((m=/\bcomo (?:eu )?(?:faco para |faco pra )?(?:vou|ir|chego|chegar|se vai) (?:(?:ate|para|pro|pra|no|na|em|ao) )+(.+)$/.exec(n)))return {para:m[1]};
  if((m=/\b(?:quero|queria|preciso|gostaria de) (?:ir|chegar) (?:(?:ate|para|pro|pra|no|na|em|ao) )+(.+)$/.exec(n)))return {para:m[1]};
  return null;
 }
 var redeCache=null;
 // Cada linha vira uma sequência de pontos; BRT fora do horário pode ficar de fora.
 // Trem, metrô e VLT só entram na rota dentro do horário cadastrado da linha.
 function trilhoAberto(l,t){
  if(!l.horario)return true;
  var dia=t.dia===0?/^(Dom|Todos)/:t.dia===6?/^(Sáb|Seg–sáb|Todos)/:/^(Seg|Todos)/;
  var doDia=l.horario.filter(function(h){return dia.test(h[0]);});
  return (doDia.length?doDia:l.horario).some(function(h){return !!abertaAgora([h[1]],t);});
 }
 function rede(somenteAbertas){
  var t=agoraRio(),linhas=[];
  ['trem','metro','vlt'].forEach(function(m){MODAIS[m].linhas.forEach(function(l){
   if(m==='metro'&&l.id==='4')return;
   if(ehBicolor(m,l.id))l=BICOLOR;
   if(somenteAbertas&&!trilhoAberto(l,t))return;linhas.push({modo:m,id:l.id,l:l,p:l.p});});});
  idsBrt().forEach(function(id){
   if(id==='28')return;
   var f=fichaDe(id);if(somenteAbertas&&!f.direcoes.some(function(d){return abertaAgora(d[1],t);}))return;
   var p=paradasDe(id);if(p.length>1)linhas.push({modo:'brt',id:id,p:p,semLista:!(paradas[id]&&paradas[id].p)});
  });
  return linhas;
 }
 function chaveNo(modo,nome){return modo==='brt'?'brt:'+brtKey(nome):modo+':'+nome;}
 // Pontos ligados por integração (mesma parada ou baldeação a pé).
 function vizinhosHub(modo,nome){
  var h=hubDe(modo,nome),out=[];if(!h)return out;
  ['trem','metro','vlt','brt'].forEach(function(m){(h[m]||[]).forEach(function(x){out.push(chaveNo(m,x));});});
  return out;
 }
 function caminho(de,para,linhas){
  var paradasNo={};
  linhas.forEach(function(L,i){L.p.forEach(function(nome,j){var k=chaveNo(L.modo,nome);(paradasNo[k]||(paradasNo[k]=[])).push({i:i,j:j,nome:nome});});});
  function nos(e){var ks=[];Object.keys(e.modos).forEach(function(m){e.modos[m].forEach(function(n){var k=chaveNo(m,n);ks.push(k);vizinhosHub(m,n).forEach(function(v){ks.push(v);});});});return ks;}
  var alvo={};nos(para).forEach(function(k){alvo[k]=true;});
  // Dijkstra sobre (linha, posição): primeiro o menor número de trocas; só depois, o de paradas.
  var TROCA=10000;
  var fila=[],melhor={};
  function por(c,i,j,ant){var k=i+':'+j;if(melhor[k]!=null&&melhor[k]<=c)return;melhor[k]=c;fila.push({c:c,i:i,j:j,ant:ant});}
  nos(de).forEach(function(k){(paradasNo[k]||[]).forEach(function(s){por(0,s.i,s.j,null);});});
  while(fila.length){
   var m=0;for(var q=1;q<fila.length;q++)if(fila[q].c<fila[m].c)m=q;
   var x=fila.splice(m,1)[0];if(melhor[x.i+':'+x.j]<x.c)continue;
   var L=linhas[x.i],nome=L.p[x.j],k=chaveNo(L.modo,nome);
   if(alvo[k]&&x.ant){var passos=[];for(var y=x;y;y=y.ant)passos.unshift(y);return passos;}
   var custo=L.semLista?6:L.modo==='brt'&&corredorDaLinha(L.id)==='conexao'?2:1;
   if(x.j+1<L.p.length)por(x.c+custo,x.i,x.j+1,x);
   if(x.j>0)por(x.c+custo,x.i,x.j-1,x);
   [k].concat(vizinhosHub(L.modo,nome)).forEach(function(v){(paradasNo[v]||[]).forEach(function(s){if(s.i!==x.i)por(x.c+TROCA,s.i,s.j,x);});});
  }
  return null;
 }
 function trechos(passos,linhas){
  var out=[],atual=null;
  passos.forEach(function(s){
   if(!atual||atual.i!==s.i){atual={i:s.i,js:[s.j]};out.push(atual);}else atual.js.push(s.j);
  });
  return out.filter(function(t){return t.js.length>1;}).map(function(t){
   var L=linhas[t.i],seg=t.js.map(function(j){return L.p[j];}),ini=chaveNo(L.modo,seg[0]),fim=chaveNo(L.modo,seg[seg.length-1]);
   var opcoes=[];
   linhas.forEach(function(o){
    if(o.modo!==L.modo)return;
    var ks=o.p.map(function(n){return chaveNo(o.modo,n);}),a=ks.indexOf(ini),b=ks.indexOf(fim);
    if(a>=0&&b>=0&&Math.abs(b-a)===seg.length-1)opcoes.push({id:o.id,l:o.l,sentido:o.p[b>a?o.p.length-1:0]});
   });
   return {modo:L.modo,linha:L,seg:seg,opcoes:opcoes};
  });
 }
 function corDaPerna(t){
  if(t.modo==='brt')return CORREDORES[corredorDaLinha(t.linha.id)].cor;
  if(ehBicolor(t.modo,t.linha.id)&&t.seg.every(function(s){return L4.p.indexOf(s)>=0;}))return L4.cor;
  return t.linha.l.cor;
 }
 // Trecho que passa da Linha 1 para a 4 sem trocar de trem: devolve as cores na ordem da viagem.
 function duasCores(t){
  if(!ehBicolor(t.modo,t.linha.id)||!ladosDe(t.seg).cruza)return null;
  return L1.p.indexOf(t.seg[0])>=0&&t.seg[0]!=='General Osório'?[L1.cor,L4.cor]:[L4.cor,L1.cor];
 }
 function nomeOpcoes(t){
  if(t.modo==='brt'){var ids=t.opcoes.map(function(o){return o.id;});return 'BRT '+(ids.length>1?ids.slice(0,-1).join(', ')+' ou '+ids[ids.length-1]:ids[0]);}
  if(t.modo==='trem')return 'Trem · '+listaE(t.opcoes.map(function(o){return o.l.nome;}));
  return MODAIS[t.modo].rotulo+' · '+listaE(t.opcoes.map(function(o){return o.l.nome;}));
 }
 // Trajeto contínuo: um trilho por trecho (do embarque à descida) e, entre eles, a troca.
 function cartaoRota(de,para,legs,avisos){
  var cor='#1F5438';
  var html=legs.map(function(t,i){
   var c=corDaPerna(t),sentidos=t.opcoes.map(function(o){return o.sentido.replace(/^Terminal /,'');}).filter(function(x,k,a){return a.indexOf(x)===k;});
   var sobe=t.seg[0],desce=t.seg[t.seg.length-1],n=t.seg.length-1,ids=t.opcoes.map(function(o){return o.id;});
   var numero=t.modo==='brt'?(ids[0]==='TIGxGIG'?'ESP':ids.join(' · ')):MODAIS[t.modo].rotulo;
   var ol=trajetoHtml(t.modo,t.linha.id,t.seg).ol,fim=ol.lastIndexOf('</li>');
   ol=ol.slice(0,fim)+'<em class="ft-marca">Desça aqui</em>'+ol.slice(fim);
   ol=ol.replace('</li>','<em class="ft-marca">Embarque</em></li>');
   var troca='';
   if(i){var antes=legs[i-1].seg[legs[i-1].seg.length-1];
    troca='<div class="ft-baldeacao"><p>'+(brtKey(antes)===brtKey(sobe)?'Troque de linha em <strong>'+esc(sobe)+'</strong>':'Vá a pé de <strong>'+esc(antes)+'</strong> até <strong>'+esc(sobe)+'</strong> (integração)')+'</p></div>';}
   return troca+'<section class="ft-grupo ft-perna" data-ft-cor="'+(duasCores(t)?'BICOLOR':c.slice(1))+'">'+
    '<div class="ft-perna-topo"><span class="ft-perna-num'+(numero.length>3?' is-longo':'')+'">'+esc(numero)+'</span>'+
    '<div><h3>'+esc('Pegue '+nomeOpcoes(t))+'</h3><p class="ft-perna-info">Sentido '+esc(sentidos.join(' / '))+' · '+n+(n===1?' parada':' paradas')+(t.linha.semLista?' · paradas intermediárias não cadastradas':'')+'</p></div></div>'+
    '<div class="ft-ficha-stops">'+ol+'</div></section>';
  }).join('');
  return '<article class="ft-ficha-card ft-quadro ft-estacao ft-rota" data-ft-cor="'+cor.slice(1)+'" style="--ficha-accent:'+cor+';--ficha-number-ink:#fff" aria-label="'+esc('Rota de '+de.nome+' até '+para.nome)+'">'+
   '<header class="ft-ficha-top"><div class="ft-ficha-heading"><span>SEU CAMINHO</span></div></header>'+
   '<div class="ft-ficha-corridor">'+esc(de.nome+' → '+para.nome)+'</div>'+
   '<div class="ft-via">'+html+'<p class="ft-chegada">Você chega em <strong>'+esc(para.nome)+'</strong></p></div>'+
   (avisos.length?'<p class="ft-rota-aviso">'+esc(avisos.join(' '))+'</p>':'')+'</article>';
 }
 // Entre 00h e 04h as estações de bolinha cheia estão fechadas.
 function fechadasAgora(nomes){
  if(agoraRio().min>=240)return [];
  return nomes.filter(function(n,i){return horarioBrt(n)==='04h–00h'&&nomes.indexOf(n)===i;});
 }
 // ---------- Horário das estações do BRT (mapa do sistema) ----------
 var MAPA_BRT={"transoeste":["Terminal Santa Cruz","General Olímpio","Gastão Rangel","Cajueiros","Terminal Curral Falso","Santa Veridiana","Vendas de Varanda","Terminal Pingo d'Água","Magarça","Terminal Mato Alto","Embrapa","CTEX","Ilha de Guaratiba","Pontal","Dom Bosco","Notre Dame","Recanto das Garças","Recreio Shopping","Guiomar Novaes","Gilka Machado","Nova Barra","Benvindo de Novaes","Gláucio Gil","Guignard","Gelson Fonseca","Salvador Allende","Terminal Recreio","Pontões / Barra Sul","Pedra de Itaúna","Interlagos","Golfe Olímpico","Riomar","Santa Mônica Jardins","Américas Park","Novo Leblon","Bosque da Barra","Terminal Alvorada","Barra Shopping","Parque das Rosas","Ricardo Marinho","Riviera","Afrânio Costa","Paulo Malta Rezende","Bosque Marapendi","Terminal Jardim Oceânico","Cesarão I","Cesarão II","Cesarão III","Vila Paciência","Três Pontes","Cesarinho","31 de Outubro","Santa Eugênia","Júlia Miguel","Parque São Paulo","Cosmos","Icurana","Vilar Carioca","Inhoaíba","Ana Gonzaga","São Jorge","Pina Rangel","Parque Esperança","Cândido Magalhães","Prefeito Alim Pedro","Terminal Campo Grande"],"transcarioca":["Galeão","Terminal Fundão","Maré","Santa Luzia","Cardoso de Moraes","Olaria","Ibiapina","Penha 1","Penha 2","Pastor José Santos","Guaporé","Praça do Carmo","Pedro Taques","Vila Kosmos","Vicente de Carvalho","Marambaia","Vaz Lobo","Vila Queiroz","Otaviano","Mercadão","Madureira (Manaceia)","Terminal Paulo da Portela","Campinho","Pinto Teles","Capitão Menezes","Praça Seca","Ipase","Tanque","Aracy Cabral","Taquara","André Rocha","Merck","Santa Efigênia","Divina Providência","Recanto das Palmeiras","Vila Sapê","Arroio Pavuna","Praça do Bandolim","Curicica","Pedro Correia","Rio 2","Rede Sarah","Centro Metropolitano","Via Parque","Aeroporto de Jacarepaguá","Lourenço Jorge","Terminal Alvorada"],"transolimpica":["Terminal Deodoro","Vila Militar","Magalhães Bastos","Padre João Cribbin","Terminal Sulacap","Marechal Fontenelle","Boiúna","Outeiro Santo","Colônia","Ventura","Leila Diniz","Asa Branca","Minha Praia","Morro do Outeiro","Terminal Centro Olímpico","Parque Olímpico","Riocentro","Olof Palme","Ilha Pura","Tapebuias","Catedral do Recreio","Terminal Recreio"],"transbrasil":["Terminal Gentileza","INTO","Caju","Vasco da Gama","Benfica","Fiocruz","Hospital de Bonsucesso","Baixa do Sapateiro","Rubens Vaz","Piscinão de Ramos","Marinha Mercante","Lobo Júnior","Mercado São Sebastião","Cidade Alta","Vigário Geral","Terminal Margaridas","Irajá","Fazenda Botafogo","Jardim Guadalupe","Guadalupe","Terminal Deodoro"]};
 function horaDaEstacao(n){var h=horarioBrt(n);return h===GALEAO?'I 04h–00h · II 24h':h;}
 function cartaoHorarios(chave){
  var chaves=chave?[chave]:['transoeste','transcarioca','transolimpica','transbrasil'];
  var corpo=chaves.map(function(k){
   var c=CORREDORES[k],nomes=MAPA_BRT[k],dentro;
   if(chave){
    dentro='<ol data-ft-linha="">'+nomes.map(function(n){var h=horaDaEstacao(n);
     return '<li'+(h==='04h–00h'?' class="is-noite"':'')+'><button type="button" data-ft-estacao="'+esc(n)+'" data-ft-modo="brt" aria-expanded="false" class="ft-parada">'+esc(n)+'</button><span class="ft-hora">'+esc(h)+'</span></li>';}).join('')+'</ol>';
   }else{
    dentro=[['24h','Abertas 24h'],['04h–00h','Das 04h à 00h']].map(function(g){
     var l=nomes.filter(function(n){return horarioBrt(n)===g[0];});
     return '<h4>'+g[1]+' ('+l.length+')</h4><p>'+esc(l.join(' · '))+'</p>';}).join('')+
     (nomes.some(function(n){return horarioBrt(n)===GALEAO;})?'<h4>Galeão</h4><p>Tom Jobim I: 04h–00h · Tom Jobim II: 24h</p>':'');
   }
   return '<section class="ft-grupo ft-horas" data-ft-cor="'+c.cor.slice(1)+'"><details class="ft-ficha-stops" open><summary><span>'+esc(c.nome)+'</span><b>'+nomes.length+'</b></summary>'+dentro+'</details></section>';
  }).join('');
  return '<article class="ft-ficha-card ft-quadro ft-estacao ft-horarios" data-ft-cor="1F5438" style="--ficha-accent:#1F5438;--ficha-number-ink:#fff" aria-label="Horário das estações do BRT">'+
   '<header class="ft-ficha-top"><div class="ft-ficha-heading"><span>ESTAÇÕES DO BRT</span></div></header>'+
   '<div class="ft-ficha-corridor">QUANDO ABREM</div>'+
   '<p class="ft-chave"><span class="ft-chave-24">24 horas</span><span class="ft-chave-dia">Das 04h à 00h</span></p>'+corpo+'</article>';
 }
 function responderHorarios(raw){
  var n=norm(raw);
  if(!/\b(estac\w*|terminais)\b/.test(n)||!/(\b24\s?(h|horas|hrs)\b|horari|funcion|abert|abre\w*|fech\w*|madrugada)/.test(n))return null;
  if(!/\b(estacoes|terminais|todas|cada)\b/.test(n)||/\b(trem|trens|metro|vlt|ramal)\b/.test(n))return null;
  var m=/\btrans ?(oeste|carioca|olimpic[ao]|brasil)\b/.exec(n);
  return {id:'topic',html:cartaoHorarios(m?'trans'+(m[1]==='olimpico'?'olimpica':m[1]):null),chips:m?[]:['TransOeste','Transcarioca','TransOlímpica','TransBrasil'].map(function(x){return {label:x,q:'Horário das estações da '+x};})};
 }
 function montarRota(de,para,entendi){
  if(de.k===para.k)return {id:'topic',html:p('Você já está em '+b(para.nome)+'.'),chips:[]};
  var linhas=rede(true),passos=caminho(de,para,linhas),avisos=[];
  if(!passos){linhas=rede(false);passos=caminho(de,para,linhas);if(passos)avisos.push('Agora não há caminho completo dentro do horário cadastrado: confira o funcionamento de cada linha antes de sair.');}
  if(!passos)return {id:'topic',html:p('Não encontrei um caminho de '+b(de.nome)+' até '+b(para.nome)+' com os trajetos que tenho cadastrados.'),chips:[]};
  var legs=trechos(passos,linhas);
  if(!legs.length)return {id:'topic',html:p(b(de.nome)+' e '+b(para.nome)+' são integradas: dá para trocar a pé.'),chips:[]};
  // Se uma linha fora do horário faria o caminho com menos trocas, avisa qual é.
  var todas=rede(false),ideal=caminho(de,para,todas),menos=ideal?trechos(ideal,todas):[];
  if(menos.length&&menos.length<legs.length)avisos.push('Há um caminho com menos trocas, mas fora do horário agora: '+menos.map(nomeOpcoes).join(', depois ')+'.');
  var fechadas=fechadasAgora(legs.reduce(function(a,l){return l.modo==='brt'?a.concat(l.seg[0],l.seg[l.seg.length-1]):a;},[]));
  if(fechadas.length)avisos.push('Fechadas agora (abrem às 04h): '+fechadas.join(', ')+'.');
  var t=agoraRio();avisos.push('Calculado às '+t.hora+' ('+t.nome+'), sem considerar feriados.');
  var html=cartaoRota(de,para,legs,avisos);
  if(html.length>23500)html=html.replace(/<span class="ft-int">.*?<\/span><\/li>/g,'</li>');
  return {id:'topic',html:(entendi?p('Entendi que você quer ir de '+b(de.nome)+' até '+b(para.nome)+'. Se não era isso, escreva a pergunta de outro jeito.'):'')+html,chips:[]};
 }
 function responderRota(raw){
  var n=norm(raw).replace(/[?!.]+/g,' ').replace(/\s+/g,' ').trim(),esperava=rotaPendente;
  rotaPendente=null;
  if(n.split(' ').length>24||isPassengerQuery(n))return null;
  var r=pedidoDeRota(n);
  if(r){
   var para=lugar(r.para),de=r.de?lugar(r.de):null;
   if(!para)return null;
   if(!de){
    rotaPendente={para:para,n:0};
    return {id:'topic',html:p((r.de?'Não reconheci “'+esc(r.de)+'” como estação ou terminal. ':'')+'Certo, destino: '+b(para.e.nome)+'. Em qual estação ou terminal você está?'),chips:[]};
   }
   return montarRota(de.e,para.e,para.corrigido||de.corrigido);
  }
  if(esperava){
   var origem=lugar(n.replace(/^(?:eu )?(?:estou|to|saindo|partindo)\b/,''));
   if(origem)return montarRota(origem.e,esperava.para.e,origem.corrigido||esperava.para.corrigido);
  }
  return null;
 }
 // ---------- "Que horas fecha / começa / para de passar?" em texto ----------
 var DIA_NOME=['domingo','segunda','terça','quarta','quinta','sexta','sábado'];
 var VERBOS='(?:passar|rodar|circular|funcionar|operar)';
 var PEDE_FIM=new RegExp('\\b(?:(?:para|param|parar|deixa|termina|acaba|encerra)\\w* (?:de )?'+VERBOS+'|sai\\w* da pista|ultim[oa])\\b');
 var PEDE_INICIO=new RegExp('\\b(?:(?:comeca|inicia)\\w* (?:a )?'+VERBOS+'|entra\\w* na pista|primeir[oa])\\b');
 var PEDE_AGORA=/\b(?:(?:esta|ta|estao|tao|estar|continua) (?:passando|rodando|circulando|funcionando|operando|na pista)|na pista)\b/;
 var RUIDO_HORA=/\b(que|qual|horas?|horarios?|de|da|do|das|dos|a|o|as|os|e|no|na|em|fica\w*|fech\w*|abre\w*|abert\w*|funciona\w*|funcionamento|ate|quando|estacao|terminal|brt|metro|metrorio|vlt|trem|hoje|amanha|sabado|domingo|agora|ta|esta|la|por|favor|me|diz\w*|sabe\w*|voce|vc)\b/g;
 function diaPedido(n){
  var t=agoraRio(),d=/\bdomingo\b/.test(n)?0:/\bsabado\b/.test(n)?6:/\bamanha\b/.test(n)?(t.dia+1)%7:t.dia;
  return {dia:d,rotulo:(d===t.dia?'hoje, ':d===(t.dia+1)%7&&/\bamanha\b/.test(n)?'amanhã, ':'')+DIA_NOME[d]};
 }
 function hm(min){var h=Math.floor(min/60)%24,m=min%60;return (h<10?'0':'')+h+'h'+(m?(m<10?'0':'')+m:'');}
 function janelasDe(texto){
  var re=/(\d{1,2})h(\d{2})?\s*[–-]\s*(\d{1,2})h(\d{2})?/g,m,out=[];
  while((m=re.exec(texto)))out.push([m[1]*60+Number(m[2]||0),m[3]*60+Number(m[4]||0)]);
  return out;
 }
 function fraseDeJanelas(js,pede){
  return js.map(function(j,i){
   var de=hm(j[0]),ate=j[1]%1440===0?'meia-noite':hm(j[1]),art=ate==='meia-noite'?'à ':'às ';
   if(pede==='fim')return (i?'e ':'')+'para '+art+ate+(js.length>1&&i<js.length-1?', volta às '+hm(js[i+1][0]):'');
   if(pede==='inicio')return (i?'e de novo às ':'começa às ')+de;
   return (i?'e ':'')+'das '+de+' '+art+ate;
  }).join(' ');
 }
 function fraseBrt(textos,dia,pede){
  var doDia=textos.filter(function(x){return valeNoDia(x,dia);});
  if(!doDia.length)return 'não roda nesse dia ('+esc(textos.map(curto).join(' · '))+')';
  if(/24 horas|24h/.test(doDia.join(' ')))return 'roda 24 horas';
  var js=janelasDe(doDia.join(' · '));
  return js.length?fraseDeJanelas(js,pede):esc(doDia.map(curto).join(' · '));
 }
 function botaoVivo(id){return '<button type="button" class="mv-abrir" data-aovivo data-aovivo-linha="'+esc(id)+'" data-aovivo-modo="'+(temLinha('brt',id)?'brt':'onibus')+'">Ver a linha '+esc(id)+' ao vivo</button>';}
 function textoLinhaBrt(id,n,pede){
  if(/^8?28$/.test(id))id='28';
  var f=fichaDe(id),d=diaPedido(n),nome=id==='TIGxGIG'?'TIG x GIG':id;
  var cab=p(b('Linha '+nome)+' (BRT, '+nomeTipo(id)+')');
  if(pede==='agora'){
   var t=agoraRio(),linhas=f.direcoes.map(function(x){var a=abertaAgora(x[1],t);return p(esc(x[0].replace(' x ',' → '))+': '+(a?'<b>na pista</b>'+(a.ate?' até '+a.ate:', 24 horas'):'<b>fora do horário</b>'));}).join('');
   return {id:'topic',html:cab+p('Agora ('+t.hora+', '+t.nome+'), pelo horário cadastrado:')+linhas+botaoVivo(id),chips:[chipFicha(id)]};
  }
  var corpo=f.direcoes.map(function(x){return p('Saindo de '+esc(x[0].split(' x ')[0])+': <b>'+fraseBrt(x[1],d.dia,pede)+'</b>.');}).join('');
  return {id:'topic',html:cab+p(d.rotulo.charAt(0).toUpperCase()+d.rotulo.slice(1)+':')+corpo+p('Sem considerar feriados.'),chips:[chipFicha(id)]};
 }
 function doDiaTrilho(pares,dia){
  var re=dia===0?/^(Dom|Todos|Diariamente)/:dia===6?/^(Sáb|Seg–sáb|Todos|Diariamente)/:/^(Seg|Todos|Diariamente)/;
  return pares.filter(function(h){return re.test(h[0]);});
 }
 function frasePares(pares,dia,pede){
  var doDia=doDiaTrilho(pares,dia),js=janelasDe(doDia.map(function(h){return h[1];}).join(' · '));
  return js.length?fraseDeJanelas(js,pede):esc(pares.map(function(h){return h[0]+': '+h[1];}).join(' · '));
 }
 function textoTrilho(modo,l,n,pede){
  var d=diaPedido(n),bi=ehBicolor(modo,l.id);if(bi)l=BICOLOR;
  var nome=modo==='trem'?l.nome:bi?'Linha 1/4 do metrô':l.nome+' do '+(modo==='metro'?'metrô':'VLT');
  var cab=p(b(nome)+' · '+d.rotulo);
  if(pede==='agora'){var t=agoraRio(),ab=trilhoAberto(l,t);return {id:'topic',html:cab+p('Agora ('+t.hora+'), pelo horário cadastrado: <b>'+(ab?'na pista':'fora do horário')+'</b>.'),chips:[]};}
  if(modo!=='trem')return {id:'topic',html:cab+p('<b>'+frasePares(l.horario,d.dia,pede)+'</b>.')+p('Sem considerar feriados.'),chips:[]};
  var i=d.dia===0?2:d.dia===6?1:0,html='';
  if(l===DEODORO)html=l.horario.map(function(h){return p(esc(h[0])+': <b>'+fraseDeJanelas(janelasDe(h[1]),pede)+'</b>.');}).join('');
  else{
   if(ULTIMO[l.id]&&pede!=='inicio')html+=p('Último trem saindo da Central: <b>'+ULTIMO[l.id][i]+'</b>.');
   if(l.horario)html+=p('Estação '+esc(l.terminalHorario)+': <b>'+frasePares(l.horario,d.dia)+'</b>.');
  }
  return {id:'topic',html:cab+(html||p('Não tenho o horário desse ramal cadastrado.'))+p('Sem considerar feriados.'),chips:[]};
 }
 function textoEstacao(e,n,dito){
  var d=diaPedido(n),nomes=nomesDaEstacao(e),ls=linhasDaEstacao(e),i=d.dia===0?2:d.dia===6?1:0,partes=[];
  if(nomes.trem.length&&(!dito||dito==='trem')){
   var h=nomes.trem.map(function(x){return EST_TREM[x];}).find(Boolean),j=h?janelasDe(h[i]):[];
   partes.push(p(b('Trem')+': '+(j.length?'abre às '+hm(j[0][0])+' e fecha às '+hm(j[0][1])+'.':h?esc(h[i])+'.':'horário não cadastrado.')));
  }
  if(nomes.brt.length&&(!dito||dito==='brt')){
   var hb=horarioBrt(nomes.brt[0]);
   partes.push(p(b('BRT')+': '+(hb==='24h'?'funciona 24 horas, não fecha.':hb==='04h–00h'?'abre às 04h e fecha à meia-noite.':hb===GALEAO?'Tom Jobim I abre às 04h e fecha à meia-noite; Tom Jobim II funciona 24 horas.':'horário não cadastrado.')));
  }
  ['metro','vlt'].forEach(function(m){
   if(dito&&dito!==m||!ls[m].length)return;
   var vistos=[];
   ls[m].forEach(function(l){
    var bi=ehBicolor(m,l.id),x=bi?BICOLOR:l,texto=frasePares(x.horario,d.dia),igual=vistos.find(function(v){return v.t===texto;}),rot=bi?'1/4':l.id;
    if(!igual)vistos.push({t:texto,r:[rot]});else if(igual.r.indexOf(rot)<0)igual.r.push(rot);
   });
   vistos.forEach(function(v){partes.push(p(b(MODAIS[m].rotulo+' '+(v.r.length>1?'(linhas ':'(linha ')+listaE(v.r)+')')+': '+v.t+'.'));});
  });
  if(!partes.length)return null;
  return {id:'topic',html:p(b(tituloEstacao(e))+' · '+d.rotulo)+partes.join('')+p('Sem considerar feriados.'),chips:[]};
 }
 var COMECA=/\b(?:comeca|inicia)\w*\b/,TERMINA=/\b(?:para|parar|param|termina|acaba|encerra|fecha)\b/;
 function responderHorarioTexto(raw){
  var n=apelidar(norm(raw).replace(/\bl ?([1-4])\b/g,'linha $1'));
  if(n.split(' ').length>20||isPassengerQuery(n)||/\b(estacoes|terminais|todas)\b/.test(n))return null;
  var antes={linha:ultimo('linha'),modo:ultimo('modo'),perg:ultimo('perg')};
  var hora=antes.perg&&antes.perg.tipo==='hora'?antes.perg:null;
  var pede=PEDE_FIM.test(n)?'fim':PEDE_INICIO.test(n)?'inicio':PEDE_AGORA.test(n)?'agora':
   /\b(que horas?|ate quando)\b/.test(n)&&/\b(passa\w*|roda\w*|circul\w*)\b/.test(n)?'janela':null;
  var pergHora=/\b(que horas?|ate que horas?|quando)\b/.test(n),daLinha=/\blinha \d|\b(ela|essa|esse)\b/.test(n)||hora&&hora.q!=='estacao'&&/^(e |mas |entao )?(que horas? )?(ela )?(comeca|termina|para|acaba)\b/.test(n);
  if(!pede&&daLinha&&(pergHora||hora))pede=COMECA.test(n)?'inicio':TERMINA.test(n)&&!/\bpara (o|a|onde)\b/.test(n)?'fim':null;
  var segue=hora&&/^(e|mas|agora|entao)\b/.test(n);
  var dito=/\bbrt\b/.test(n)?'brt':/\bmetro(rio)?\b/.test(n)?'metro':/\bvlt\b/.test(n)?'vlt':/\b(trem|trens|ramal|ramais|extensao)\b/.test(n)?'trem':null;
  var m=/\b(?:linha|brt|metro|vlt|onibus|a|o|da|do)\s*(?:numero\s*)?(esp0?1|\d{1,4})\b(?!\s*(?:h\b|horas?|hrs))/.exec(n)||/^(?:e )?(\d{1,4})\b(?!\s*(?:h\b|horas?|hrs))/.exec(n);
  var num=m?m[1].toUpperCase().replace(/^ESP0?1$/,'TIGxGIG'):null;
  if(!num&&/\btig ?x ?gig\b/.test(n))num='TIGxGIG';
  function lembrar(modo,linha,q){janela.push({modo:modo,linha:linha,perg:{tipo:'hora',q:q}});if(janela.length>5)janela.shift();pendente=null;}
  function linha(modo,id,q){
   lembrar(modo,id,q);
   if(modo==='brt')return textoLinhaBrt(id,n,q);
   return textoTrilho(modo,MODAIS[modo].linhas.find(function(l){return l.id===id;}),n,q);
  }
  // Ramal de trem pelo nome.
  if(!num&&(pede||segue)&&(dito==='trem'||segue&&antes.modo==='trem')){
   var pos=NOMES_TREM.map(function(x){var r=x[1].exec(n);return r?{id:x[0],i:r.index}:null;}).filter(Boolean).sort(function(a,c){return a.i-c.i;});
   if(pos.length){
    var id=pos[pos.length-1].id,q=pede||hora.q;lembrar('trem',null,q);
    return textoTrilho('trem',trens.find(function(l){return l.id===id;}),n,q);
   }
  }
  // "Ela começa que horas?" e "e a 80?" continuam a pergunta anterior.
  var alvo=num||(antes.linha&&(segue||pede&&(hora||/\b(ela|essa|esse|ele)\b/.test(n)))?antes.linha:null);
  if(alvo&&(pede||segue&&/^(?:e|mas|agora|entao) (?:(?:a|o|na|no|da|do) )*(?:linha )?\d{1,3}$|\b(domingo|sabado|amanha)\b/.test(n))){
   var q2=pede||hora.q,modos=['brt','metro','vlt'].filter(function(c){return temLinha(c,alvo)&&(!dito||dito===c);});
   if(modos.length>1&&antes.modo&&modos.indexOf(antes.modo)>=0&&!dito&&(segue||!m))modos=[antes.modo];
   if(modos.length===1)return linha(modos[0],alvo,q2);
   if(modos.length){
    var frase={fim:'para de passar',inicio:'começa a passar',agora:'está na pista',janela:'passa'}[q2];
    lembrar(null,alvo,q2);pendente=alvo;
    return {id:'topic',html:p(b('L'+alvo)+' de onde?'),chips:modos.map(function(c){return {label:ROTULO_MODO[c],q:'Que horas a linha '+alvo+' do '+ROTULO_MODO[c]+' '+frase+'?'};})};
   }
   // Ônibus comum: não há horário cadastrado, mas há posição ao vivo.
   if(num&&(/\b(linha|onibus)\b/.test(n)||num.length===3)){lembrar('onibus',null,q2);return {id:'topic',semLinha:num,html:p('Não tenho o horário da linha '+b(num)+'. Dá para ver se há veículos dela na rua agora.')+botaoVivo(num),chips:[]};}
   return null;
  }
  // Estação ou terminal.
  if(num)return null;
  var pergEst=/\b(que horas?|horario|ate quando)\b/.test(n)&&/\b(fech\w*|abre\w*|abert\w*|funciona\w*|estacao|terminal)\b/.test(n)||/\b(fecha|abre)\b.*\bque horas?\b|\b(ta|esta|fica) abert[ao]\b/.test(n);
  var seguindo=segue&&hora.q==='estacao';
  if(!pergEst&&!seguindo)return null;
  var a=acharEstacao(n);if(!a)return null;
  var resto=(' '+n.replace(/\bterminal\b/g,' ').replace(/\s+/g,' ')+' ').replace(' '+a.trecho+' ',' ').replace(RUIDO_HORA,' ').replace(/[^a-z0-9]/g,'');
  if(resto)return null;
  var r=textoEstacao(a.e,n,dito);
  if(r)lembrar(dito,null,'estacao');
  return r;
 }
 // "To em Lucas", sem destino: guarda a origem e pergunta para onde.
 var origemPendente=null;
 function responderOrigem(raw){
  var n=norm(raw).replace(/[?!.,]+/g,' ').replace(/\s+/g,' ').trim(),de=origemPendente;origemPendente=null;
  var m=/^(?:oi |ola )?(?:eu )?(?:estou|to) (?:no|na|em) (.+)$/.exec(n);
  if(m&&m[1].split(' ').length<=4){
   var l=lugar(m[1]);
   if(l&&!l.corrigido){origemPendente=l;return {id:'topic',html:p('Certo, você está em '+b(l.e.nome)+'. Para onde quer ir?'),chips:[]};}
  }
  if(de&&n.split(' ').length<=6){
   var para=lugar(n.replace(/^(?:(?:quero|vou) (?:ir )?)?(?:para|pro|pra|ate) /,''));
   if(para)return montarRota(de.e,para.e,para.corrigido);
  }
  return null;
 }
 function responderCedo(raw){
  var rt=rotaPendente?null:responderOrigem(raw);
  rt=rt||responderRota(raw)||responderHorarios(raw);if(rt){janela.push({rota:true});if(janela.length>5)janela.shift();return rt;}
  var h=responderHorarioTexto(raw);if(h)return h;
  var c=conversa(raw);if(c)return c;
  var r=responderCorredor(raw)||responder28(raw)||responderTrilho(raw);
  if(r&&janela.length){var t=norm(raw),atual=janela[janela.length-1];if(!atual.modo)atual.modo=/\bramal|\btrem|\bextensao/.test(t)?'trem':/\bmetro/.test(t)?'metro':/\bvlt/.test(t)?'vlt':'brt';}
  return r;
 }
 function limparContexto(){janela=[];pendente=null;rotaPendente=null;origemPendente=null;}
 // ---------- Balão da estação ----------
 function horarioTexto(h){return h.map(function(x){return '<span><b>'+esc(x[0])+':</b> '+esc(x[1])+(x[2]?' (sentido '+esc(x[2])+')':'')+'</span>';}).join('');}
 var RELOGIO='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 7v5.5l3.5 2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
 // Selo e frase do cartão: horário da própria estação; sem ele, o da linha que está sendo vista (e isso é dito).
 function cabecalho(modo,estacao,linhaId){
  var h,l,f;
  if(modo==='trem'){
   if(estacao==='Mangueira/Jamelão')return {v:'',r:'',frase:'Somente desembarque.'};
   h=EST_TREM[estacao];
   if(h)return {v:h[0],r:'seg–sex',frase:h[1]||h[2]?'Sáb e feriados: '+(h[1]||'não informado')+' · Domingo: '+(h[2]||'não informado'):'Fim de semana não informado.'};
  }
  if(modo==='brt'){
   h=horarioBrt(estacao);
   if(h===GALEAO)return {v:'04h–00h',r:'Galeão I',frase:'Tom Jobim I: 04h–00h · Tom Jobim II: 24h'};
   if(h)return {v:h,r:'estação',frase:'Funcionamento da estação'};
   f=linhaId&&fichaDe(linhaId);h=f&&curto(f.direcoes[0][1][0]||'');
   if(h&&/\dh/.test(h)){var i=h.indexOf(': ');return {v:i<0?h:h.slice(i+2),r:'linha '+linhaId,frase:'Estação sem horário cadastrado. O selo é o da linha.'};}
  }else{
   l=MODAIS[modo].linhas.find(function(x){return x.id===linhaId;});
   if(l)return {v:l.horario[0][1],r:l.horario[0][0].toLowerCase(),frase:'Estação sem horário cadastrado. O selo é o da linha.'};
  }
  return {v:'',r:'',frase:'Horário da estação não cadastrado.'};
 }
 function balaoHtml(modo,estacao,linhaId){
  var h=hubDe(modo,estacao),blocos=[],outros=[];
  ['trem','metro','vlt','brt'].forEach(function(m){
   var nomes=nomesEm(modo,estacao,m),itens='',total=0;
   nomes.forEach(function(x){if(x!==estacao&&outros.indexOf(x)<0)outros.push(x);});
   if(m==='brt'){
    var ids=linhasNaEstacao(modo,estacao);total=ids.length;
    itens=ids.map(function(id){
     var f=fichaDe(id),c=CORREDORES[chaveCorredor(f.corredor)],tig=id==='TIGxGIG',d=f.direcoes;
     var horas=d.map(function(x){return '<span><b>'+esc(x[0])+':</b> '+esc(x[1].map(curto).join(' · '))+'</span>';}).join('');
     return '<div class="ft-balao-linha"><button type="button" class="ft-balao-num" style="background:'+c.cor+';color:'+(c.cor==='#F7AB18'?'#202020':'#fff')+'" data-farma-ask="'+esc('Qual o horário da linha '+(tig?'TIG x GIG':id)+'?')+'" data-farma-label="'+esc('Linha '+(tig?'TIG x GIG':id))+'" aria-label="'+esc('Abrir a ficha da linha '+(tig?'TIG x GIG':id))+'">'+esc(tig?'TIG':id)+'</button><div><strong>'+esc(c.nome)+'</strong>'+horas+'</div></div>';
    }).join('');
    var soCorredor=((h&&h.corredor)||[]).filter(function(k){return !ids.some(function(id){return corredorDaLinha(id)===k;});});
    itens+=soCorredor.map(function(k){return '<div class="ft-balao-linha">'+icone({modo:'brt',corredor:k})+'<div><strong>Corredor '+esc(CORREDORES[k].nome)+'</strong><span>Integração indicada; as linhas deste ponto ainda não estão cadastradas.</span></div></div>';}).join('');
    if(!itens&&h&&h.tambem&&h.tambem.indexOf('brt')>=0)itens='<div class="ft-balao-linha"><div><strong>BRT</strong><span>Integração indicada; linhas e horários não cadastrados.</span></div></div>';
   }else{
    var ls=MODAIS[m].linhas.filter(function(l){return nomes.some(function(x){return l.p.indexOf(x)>=0;})||passamNo(h,m).indexOf(l)>=0;}),icones=null;
    if(m==='metro'){
     var bis=ls.filter(function(l){return ehBicolor(m,l.id);});
     if(bis.length){icones=icone({modo:m,linha:L1})+icone({modo:m,linha:L4});ls=[BICOLOR].concat(ls.filter(function(l){return !ehBicolor(m,l.id);}));}
    }
    total=ls.length;
    itens=ls.map(function(l){
     var u=m==='trem'&&ULTIMO[l.id];
     var rot=u?'<span class="ft-balao-ref">Último trem saindo da Central</span>':l.terminalHorario&&l!==DEODORO?'<span class="ft-balao-ref">Estação '+esc(l.terminalHorario)+'</span>':'';
     var horas=u?DIAS.map(function(d,i){return [d,u[i]];}):l.horario;
     return '<div class="ft-balao-linha">'+(l===BICOLOR?'<span class="ft-int">'+icones+'</span>':icone({modo:m,linha:l}))+'<div><strong>'+esc(l.nome)+'</strong>'+rot+horarioTexto(horas)+'</div></div>';
    }).join('');
    if(!itens&&h&&h.tambem&&h.tambem.indexOf(m)>=0)itens='<div class="ft-balao-linha"><div><strong>'+MODAIS[m].rotulo+'</strong><span>Integração indicada; linhas não cadastradas.</span></div></div>';
   }
   if(itens)blocos.push({m:m,total:total,itens:itens});
  });
  // Os botões funcionam como filtro: o cartão abre compacto e mostra o modal escolhido.
  blocos.sort(function(a,b){return (b.m===modo)-(a.m===modo);});
  var abas=blocos.map(function(b,i){return '<button type="button" data-ft-aba="'+b.m+'" aria-pressed="false">'+MODAIS[b.m].rotulo+(b.total?' <span>'+b.total+'</span>':'')+'</button>';}).join('');
  var secoes=blocos.map(function(b,i){return '<div class="ft-balao-modal" data-ft-secao="'+b.m+'"'+' hidden'+'><h5>'+MODAIS[b.m].operadora+'</h5>'+b.itens+'</div>';}).join('');
  var c=cabecalho(modo,estacao,linhaId);
  return '<div class="ft-balao" role="region" aria-label="'+esc('Estação '+estacao)+'">'+
   '<div class="ft-balao-topo"><div class="ft-balao-nome"><strong>'+esc(estacao)+'</strong></div>'+
   (c.v?'<div class="ft-balao-selo"><span>'+RELOGIO+esc(c.v)+'</span><small>'+esc(c.r)+'</small></div>':'')+
   '<button type="button" class="ft-balao-x" data-ft-fechar aria-label="Fechar">×</button></div>'+
   '<p class="ft-balao-frase">'+esc(c.frase)+'</p>'+
   '<div class="ft-balao-abas" role="group" aria-label="Mostrar linhas de">'+abas+'</div>'+secoes+'</div>';
 }
 function fecharBalao(li,focar){
  var b=li.querySelector('.ft-balao'),p=li.querySelector('.ft-parada');
  if(b)b.parentNode.removeChild(b);
  li.classList.remove('is-aberta');
  if(p){p.setAttribute('aria-expanded','false');if(focar)p.focus({preventScroll:true});}
 }
 function alternarBalao(botao){
  var li=botao.closest('li');if(!li)return;
  if(li.classList.contains('is-aberta')){fecharBalao(li);return;}
  Array.prototype.forEach.call(botao.closest('ol').querySelectorAll('li.is-aberta'),function(x){fecharBalao(x);});
  li.insertAdjacentHTML('beforeend',balaoHtml(botao.getAttribute('data-ft-modo'),botao.getAttribute('data-ft-estacao'),botao.closest('ol').getAttribute('data-ft-linha')));
  li.classList.add('is-aberta');botao.setAttribute('aria-expanded','true');
  var x=li.querySelector('[data-ft-fechar]');if(x&&x.focus)x.focus({preventScroll:true});
 }
 if(root.document&&root.document.addEventListener){
  root.document.addEventListener('click',function(e){
   var t=e.target;if(!t||!t.closest)return;
   var x=t.closest('[data-ft-fechar]');if(x){fecharBalao(x.closest('li'),true);return;}
   var aba=t.closest('[data-ft-aba]');
   if(aba){
    var balao=aba.closest('.ft-balao');
    var abrir=aba.getAttribute('aria-pressed')!=='true';
    Array.prototype.forEach.call(balao.querySelectorAll('[data-ft-aba]'),function(o){o.setAttribute('aria-pressed',String(abrir&&o===aba));});
    Array.prototype.forEach.call(balao.querySelectorAll('[data-ft-secao]'),function(o){o.hidden=!abrir||o.getAttribute('data-ft-secao')!==aba.getAttribute('data-ft-aba');});
    return;
   }
   var b=t.closest('button[data-ft-estacao]');if(b)alternarBalao(b);
  },true); // na captura: a tela da FarmacIA não deixa o clique chegar ao documento
  root.document.addEventListener('keydown',function(e){
   var li=e.key==='Escape'&&e.target&&e.target.closest&&e.target.closest('li.is-aberta');
   if(li){e.stopPropagation();e.preventDefault();fecharBalao(li,true);}
  },true);
  // Regras dos ícones prontas desde o início: fichas reabertas pelo histórico também as usam.
  ORDEM_CORREDORES.forEach(function(k){if(LOGOS[k])regra('ft-logo-'+k,LOGOS[k]);});
 }
 var ultimaLinhaOperacional=null,ultimaLinhaOperacionalTs=0,TTL_OPERACIONAL=15*60*1000;
 function responder(raw){
  var n=norm(raw);
  if(isPassengerQuery(n))return null;
  if(/^8?28$/.test(lineIdFrom(n)||''))return {id:'topic',html:aviso28(),chips:[]};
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
  if(/^(?:e\s+)?(?:(?:o|a)\s+)?(?:linha\s*)?8?28\s*[?!.]*$/.test(n)&&follow&&ultimaLinhaOperacional)return {id:'topic',html:aviso28(),chips:[]};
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
  var trilho=responderCorredor(raw)||responder28(raw)||responderTrilho(raw)||responderEstacao(raw);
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
 previous.responderCedo=responderCedo;
 previous.cartaoEstacao=function(nome){var a=acharEstacao(norm(nome));return a?cartaoEstacao(a.e):null;};
 previous.definirRelogio=function(f){relogio=f;};
 previous.nomesDeEstacoes=function(){var ix=indiceEstacoes();return Object.keys(ix).map(function(k){return ix[k].nome;});};
 var limparAntigo=previous.limparContexto;
 previous.limparContexto=function(){if(limparAntigo)limparAntigo();limparContexto();ultimaLinhaOperacional=null;};
 previous.balaoEstacao=balaoHtml;
 previous.corredoresBrt=CORREDORES;
 previous.trilhos=MODAIS;
 previous.integracoes=integracoes;
 previous.integracoesDe=integracoesDe;
 // Peças do cálculo de rota, usadas pelas Rotas com mapa (farmacia-movit.js).
 previous.motor={rede:rede,vizinhosHub:vizinhosHub,chaveNo:chaveNo,trechos:trechos,lugar:lugar,brtKey:brtKey,nomeOpcoes:nomeOpcoes,corDaPerna:corDaPerna,duasCores:duasCores,agoraRio:agoraRio,fechadasAgora:fechadasAgora,pedidoDeRota:pedidoDeRota};
 root.FarmaTransporteLinhas=previous;
 if(root.document&&root.document.head){
  trens.forEach(function(l){trajetoHtml('trem',l.id,l.p);});
  metros.forEach(function(l){trajetoHtml('metro',l.id,l.p);});
  vlts.forEach(function(l){trajetoHtml('vlt',l.id,l.p);});
  Object.keys(paradas).forEach(function(id){trajetoHtml('brt',id,paradas[id].p);});
 }
 if(typeof module!=='undefined'&&module.exports)module.exports=previous;
})(typeof window!=='undefined'?window:globalThis);
