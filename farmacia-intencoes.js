/* FarmaIntencoes — classificador local leve (TF-IDF de palavras + n-gramas de caracteres).
 * Sem rede, embeddings, LLM, GPU ou dependências. Não substitui os roteadores/motores existentes:
 * apenas classifica e anexa metadados à interpretação. */
(function (root) {
  'use strict';
  var EXEMPLOS = {
    saudacao: ["oi","ola tudo bem","e ai mano","bom dia","boa tarde","boa noite","fala parceiro","opa tudo certo","salve","iae blz"],
    ajuda: ["me ajuda por favor","preciso de ajuda","nao entendi nada","pode me explicar","to perdido nessa materia","me salva nessa","como voce pode me ajudar","me da uma forca","nao saquei","me explica de outro jeito"],
    calculo_farmaceutico: ["calcula a concentracao dessa solucao","quanto e 20% de 500","como calcular molaridade","resolve essa diluicao","calcule a massa molar","regra de tres para dose","calculo de meia vida","quanto de soluto preciso","faz essa conta pra mim","calcular ph da solucao"],
    conversao_unidades: ["converte 2 gramas em miligramas","quantos mg tem em 2,5 g","passar ml para litros","converter microgramas em mg","transforma litros em ml","quanto e 500 mcg em mg","conversao de unidades","converter kg em gramas","passa cm para mm","quanto equivale 1 litro em ml"],
    quimica: ["o que e ligacao ionica","explica tabela periodica","estrutura de lewis","qual o numero atomico do ferro","o que e um alcano","reacao de oxidacao","geometria molecular","formula quimica da agua","fala sobre acidos e bases","como funciona equilibrio quimico"],
    farmacologia: ["o que e farmacocinetica","explique farmacodinamica","qual a meia vida de um farmaco","efeitos adversos desse medicamento","interacao medicamentosa","o que sao agonistas","mecanismo de acao dos antibioticos","absorção e distribuicao de farmacos","metabolismo hepatico","o que e biodisponibilidade"],
    explicacao: ["me explica esse conceito","o que significa homeostase","explique de forma simples","qual a diferenca entre cr e cra","como funciona esse processo","me da um exemplo","explica passo a passo","define esse termo","quero entender esse assunto","pode detalhar melhor"],
    resumo: ["faz um resumo desse texto","resume farmacologia","resuma esse conteudo","sintetiza os pontos principais","quero um resumo curto","resume pra estudar","principais pontos desse assunto","faz uma revisao resumida","resumo para prova","me passa uma sintese"],
    questoes: ["crie questoes sobre farmacologia","faz perguntas para eu treinar","monte um simulado","questoes de multipla escolha","me testa nesse assunto","elabore exercicios","gera perguntas com gabarito","quero praticar para a prova","faz um quiz","questoes estilo prova"],
    flashcards: ["crie flashcards de quimica","cartoes de memoria sobre farmacologia","faz perguntas e respostas para revisar","monte cards de estudo","flashcards sobre celulas","quero estudar com cards","cartoes para memorizar","gera flash cards","cria fichas de revisao","pergunta na frente resposta atras"],
    grade_academica: ["minha grade curricular","quais disciplinas posso puxar","quantos creditos tenho","calcular meu cra","como esta meu historico","quais materias sao pre requisito","ver minha grade atual","quantas horas faltam para formar","periodo da faculdade","trancar uma disciplina"],
    comunicados: ["tem algum comunicado novo","mostra os avisos","ultimos comunicados da faculdade","ver comunicados","tem aviso sobre bandejao","quais sao as novidades do site","mostrar anuncios","comunicados recentes","tem algum aviso importante","ver os recados"]
  };
  var LIMIAR = 0.22, MARGEM = 0.025, modelo = null;
  function normalizar(s) {
    return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
      .replace(/([a-z])\1{2,}/g,'$1$1').replace(/[^a-z0-9%]+/g,' ').replace(/\s+/g,' ').trim();
  }
  function termos(s) {
    var n=normalizar(s), out=[];
    if (!n) return out;
    n.split(' ').forEach(function(w){ if(w.length>1) out.push('w:'+w); });
    for(var i=0;i<n.length-2;i++) { var tri=n.slice(i,i+3); if(!/\s{2}/.test(tri)) out.push('c:'+tri); }
    return out;
  }
  function treinar() {
    var docs=[], vocab={}, df={};
    Object.keys(EXEMPLOS).forEach(function(id){
      EXEMPLOS[id].forEach(function(frase){
        var ts=termos(frase), seen={}; ts.forEach(function(t){vocab[t]=1;if(!seen[t]){df[t]=(df[t]||0)+1;seen[t]=1;}});
        docs.push({id:id,terms:ts});
      });
    });
    var N=docs.length, idf={}; Object.keys(df).forEach(function(t){idf[t]=Math.log(1+(N/(1+df[t])));});
    function vetor(ts){
      var c={}, norm=0; ts.forEach(function(t){if(idf[t]) c[t]=(c[t]||0)+1;});
      Object.keys(c).forEach(function(t){c[t]=(1+Math.log(c[t]))*idf[t];norm+=c[t]*c[t];});
      norm=Math.sqrt(norm)||1; Object.keys(c).forEach(function(t){c[t]/=norm;}); return c;
    }
    var docsV=docs.map(function(d){return {id:d.id,v:vetor(d.terms)};});
    modelo={idf:idf,docs:docsV};
  }
  function classificar(texto) {
    if(!modelo) treinar();
    var ts=termos(texto), q={}, norm=0;
    ts.forEach(function(t){if(modelo.idf[t])q[t]=(q[t]||0)+1;});
    Object.keys(q).forEach(function(t){q[t]=(1+Math.log(q[t]))*modelo.idf[t];norm+=q[t]*q[t];});
    norm=Math.sqrt(norm)||1;Object.keys(q).forEach(function(t){q[t]/=norm;});
    var scores={}; modelo.docs.forEach(function(d){
      var dot=0;Object.keys(q).forEach(function(t){if(d.v[t])dot+=q[t]*d.v[t];});
      scores[d.id]=(scores[d.id]||0)+dot;
    });
    var ranked=Object.keys(scores).map(function(id){return {id:id,score:scores[id]};})
      .sort(function(a,b){return b.score-a.score;});
    var first=ranked[0]||{id:'desconhecida',score:0}, second=ranked[1]||{score:0};
    if(first.score<LIMIAR || first.score-second.score<MARGEM) return 'desconhecida';
    return first.id;
  }
  function detalhes(texto) {
    if(!modelo) treinar();
    var id=classificar(texto);
    return {intencao:id,confianca:id==='desconhecida'?0:1,limiar:LIMIAR};
  }
  root.FarmaIntencoes={versao:'1.0.0',classificar_intencao:classificar,classificar:classificar,detalhes:detalhes,
    configurar:function(op){if(op&&typeof op.limiar==='number'&&op.limiar>=0&&op.limiar<=1)LIMIAR=op.limiar;return LIMIAR;},
    exemplos:function(){return Object.keys(EXEMPLOS).reduce(function(a,k){a[k]=EXEMPLOS[k].slice();return a;},{});},
    _normalizar:normalizar,_treinar:treinar};
  if(typeof module!=='undefined'&&module.exports)module.exports=root.FarmaIntencoes;
})(typeof window!=='undefined'?window:globalThis);
