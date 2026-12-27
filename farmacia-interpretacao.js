/* FarmacIA · camada central de interpretação (100% local, sem rede).
 *
 * Fica ENTRE o texto digitado e os motores já existentes (classificador do farmacia.js, orquestrador do
 * farmacia-ia.js e motor de cálculo). Não os substitui: prepara a frase e, quando ela é só conversa, gíria
 * ou pedido de ajuda sem dados, responde com uma pergunta de esclarecimento do contexto, em vez de
 * "não entendi".
 *
 *   FarmaInterp.normalizar(txt)   -> { original, normalizado, tokens }   (as duas versões são sempre preservadas)
 *   FarmaInterp.preparar(txt)     -> { original, normalizado, canonico, prefixo, intencao, resposta|null }
 *   FarmaInterp.esclarecer(txt)   -> { html, chips }  pergunta contextual usada no lugar do "não entendi" genérico
 *
 * "original" é o que o aluno digitou (mostrado no balão); "normalizado" é a versão sem acento/gíria/repetições;
 * "canonico" é a frase reescrita que os classificadores antigos entendem (só existe quando a reescrita foi
 * necessária; senão o texto original segue intacto para eles).
 */
(function (root) {
  'use strict';
  var M = root.FarmaMod = root.FarmaMod || {};

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function p(h) { return '<p>' + h + '</p>'; }
  function semAcento(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }

  /* ---------- 1. normalização central ---------- */
  var ABREV = { oq: 'o que', oque: 'o que', oq_: 'o que', 'o q': 'o que', pq: 'por que', vc: 'voce', vcs: 'voces', tb: 'tambem', tbm: 'tambem', td: 'tudo',
    n: 'nao', nn: 'nao', naum: 'nao', nd: 'nada', mt: 'muito', mto: 'muito', pra: 'para', qnt: 'quanto', qto: 'quanto', dps: 'depois', hj: 'hoje', blz: 'beleza',
    vlw: 'valeu', obg: 'obrigado', flw: 'falou', dnv: 'de novo', msm: 'mesmo', tmb: 'tambem', cmo: 'como', xplica: 'explica', explik: 'explica', q: 'que', hr: 'hora', hrs: 'horas', e: 'e', eh: 'e', ta: 'esta' };
  // Alongamento de letras ("oii", "ooi", "obrigadoo", "beem"): letras repetidas, caixa e erro de digitação não mudam o sentido.
  // Três ou mais repetições já são resumidas antes (FarmaGirias); aqui entram as repetições em dobro, que também aparecem em
  // palavras legítimas (carro, passo, massa). Por isso só se reduz quando a palavra NÃO existe como está e a versão reduzida é uma
  // palavra conhecida do léxico abaixo: "carro" e "massa" nunca são tocadas.
  var LEXICO = {};
  ('oi ola opa eae salve sim nao bom boa dia tarde noite ok tchau valeu obrigado obrigada beleza tudo bem muito mais menos quem voce como que por quando onde ' +
   'tipo ne hm ah uh eh ai nada top show legal certo entendi calma pronto fala flw vlw obg blz mesmo agora ainda depois antes hoje amanha ' +
   'por favor desculpa foi isso aqui ali la ele ela eu tu nos').split(' ').forEach(function (w) { LEXICO[w] = 1; });
  function alongamento(w) {
    if (!/([a-z])\1/.test(w) || LEXICO[w] === 1 || w.length > 14) return w;
    var r = w.replace(/([a-z])\1+/g, '$1');
    return r.length >= 2 && LEXICO[r] === 1 ? r : w;
  }
  function normalizar(original) {
    original = String(original == null ? '' : original);
    var t = semAcento(original).replace(/[^a-z0-9%\/.,+\-*^=()\s?]/g, ' ');
    var g = root.FarmaGirias;
    try { if (g && g.normalizar) t = semAcento(g.normalizar(original)); } catch (_) { /* usa a normalização simples */ }
    t = t.replace(/([a-z])\1{2,}/g, '$1$1').replace(/[a-z]+/g, alongamento).replace(/\s+/g, ' ').trim();   // "aaaah" -> "aah"; "oii" -> "oi"
    var toks = t.replace(/[?!.,;:]+/g, ' ').split(' ').filter(Boolean).map(function (x) { return ABREV[x] !== undefined ? ABREV[x] : x; });
    var n = toks.join(' ').replace(/\bo q\b/g, 'o que').replace(/\s+/g, ' ').trim();
    return { original: original, normalizado: n, tokens: n ? n.split(' ') : [] };
  }

  /* ---------- 2. contexto ---------- */
  function topicoAtual() {
    try { var t = M.contexto && M.contexto.topico && M.contexto.topico(); return t && t.rotulo ? String(t.rotulo) : ''; } catch (_) { return ''; }
  }

  /* ---------- 3. conversa e gírias que sozinhas não são pergunta ---------- */
  var CLASSES = [
    { id: 'comemora', re: /^(divou|divei|arrasou|arrasei|arrasa|mandou bem|show|show de bola|massa|top|tops|dahora|da hora|daora|toppp?|boa|boaa|lindo|perfeito|amei|adorei|gostei|maneiro|maneirissimo|irado|sinistro|brabo|monstro|insano|bacana|legal|fera|foi bem|mandou muito bem)( demais| muito| mesmo| hein)?$/,
      msg: 'Que bom!' },
    { id: 'surpresa', re: /^(oxe|oxi|ox|eita|vish|vixe|nossa|nss|uai|oi?e|ue|eitaa?|pqp|putz|puts|caraca|caramba|poxa|credo|uau|wow|aff+|meu deus|que isso|ai meu deus|sem palavras|pelo amor de deus|nossa senhora|ish|ihh?)( (gente|mano|nossa|que isso|senhor|do ceu))?$/, msg: 'Oxe, o que foi?' },
    { id: 'presenca', re: /^(awui|aqui|aki|aq|to aqui|presente|ola\?|alo|alou|e ai\??|eai|tem alguem( ai)?)$/, msg: 'Tô por aqui!' },
    { id: 'risada', re: /^(risada|k{2,}|ha(ha)+|rs(rs)+|kkk+|ks+|he(he)+)$/, msg: 'Hehe.' },
    { id: 'hesita', re: /^(hum+|hmm+|ah+|ahn|aff+|ixi|sei la|nao sei|sla|talvez|tipo|ne|ne\?)$/, msg: 'Tudo bem, sem pressa.' }
  ];

  /* ---------- 3b. gírias, vocativos e linguagem informal ---------- */
  // Tudo aqui trabalha sobre o texto já normalizado (sem acento, minúsculo). O balão do aluno continua com o texto original.
  var VOCATIVO = /\b(mano|mana|manos|parceiro|parceira|parca|brother|bro|irmao|irma|veio|vei|bicho|chefe|galera|truta|amigao|amigo|amiga|colega|campeao|mestre|doutor|doutora|slc|mlk|mlq|pae|man|meu chapa|cara|klo+)\b/g;
  var PALAVRAO = /\b(porra|caralho|caraio|merda|bosta|cacete|fodendo|foder|fodeu|foda se|fodase|vsf|fdp|puta que pariu|puta merda|desgraca|inferno|droga|pqp|fds)\b/g;
  var DIFICULDADE = /\b(osso|ossudo|ossuda|dificil|dificeis|complicad[oa]s?|pesad[oa]|puxad[oa]|punk|tenso|tensa|zoad[oa]|treta|sufoco|caos|bagulho doido|nao (to|estou|tou) (aguentando|conseguindo|dando conta|entendendo nada)|(to|tou|estou) (perdid[oa]|ferrad[oa]|lascad[oa]|travad[oa]|boiando|no desespero|desesperad[oa]|sem saber|sem entender|bugad[oa])|vou (bombar|reprovar|tomar bomba)|bombei|reprovei|tomei bomba|nao (entendo|entendi|sei) nada|cansad[oa] de estudar|desanimad[oa]|sem (animo|vontade)|preguica( de estudar)?)\b/;
  var FORTE = /\b(nao aguento mais|queria sumir|quero desistir|vou desistir|nao vale a pena|desesperad[oa]|no desespero)\b/;
  var PEDIDO_DE_VIDA = /\b(queria sumir|nao quero mais viver|quero morrer|nao vale a pena viver)\b/;
  var PALAVRAS_DE_LIGACAO = /\b(mds|deus|me|ajuda|ajude|ajudar|socorro|salva|salve|por favor|pf|ai|aqui|essa|esse|isso|esta|este|ta|to|tou|estou|esta|e|eh|muito|demais|mesmo|bem|bastante|super|que|de|do|da|dos|das|em|no|na|nos|nas|com|para|pra|por|eu|voce|a|o|as|os|um|uma|uns|umas|ne|so|tambem|mais|tao|ja|hoje|agora|meu|minha|nossa|nem|nao|sim|mas|porque|pois|entao|tipo|assim|sabe|ainda|sempre|toda|todo|vou|vai|fui|foi|ser|sou|estar|materia|prova|provas|aula|aulas|trabalho|trampo|conteudo|assunto|coisa|negocio|treta|bagulho|parada|troço|tudo|nada|nenhum|nenhuma|desse|dessa|disso|nisso|nessa|nesse|dificil|osso|puxado|pesado|complicado|tenso|dura|duro|ruim|chato|chata|chatice|difícil|perdido|perdida|travado|travada|boiando|ferrado|ferrada|lascado|lascada|desesperado|desesperada|preguica|estudar|estudo|estudando|ficar|fica|ficou|fiquei|meio|sendo|ta osso|nao entendo|nao entendi|sei|entendo|entendi|aguentando|conseguindo|dando|conta|cansado|cansada|desanimado|desanimada|animo|vontade|reprovar|bombar|bomba|tomar|tomei|bombei|reprovei|sem|saber|entender|bugado|bugada|punk|zoado|zoada|caos|sufoco|ossudo|ossuda|fo|dessa|pega|pegou|pegando)\b/g;
  var MARCAS = [
    [/\b(de boa|de bom|na boa|tranquilamente|sem estresse|sem enrolacao)\b/g, ' '],
    [/\b(cola|manda|solta|passa|joga|bota|desembucha|diz|fala|conta|me da|da)( ai| aqui| pra mim| pro meu lado)*\s+(?=(o que|oque|como|por que|porque|qual|quais|quando|onde|quem|quanto|quantos|a diferenca)\b)/g, ' '],
    [/\b(passa|manda|cola) (ai )?a letra (sobre|de|do|da)\b/g, ' me fala sobre '],
    [/\bmo (?=(dificil|facil|osso|complicad\w+|legal|bom|ruim|chato|longo|pesad\w+))/g, 'muito '],
    [/\bbora\b/g, 'vamos'],
    [/\b(ta|esta) ligado\b/g, ' '],
    [/\b(sacou|entendeu|ne|sabe|saca)\s*$/g, ' '],
    [/^\s*(po|poxa|puts|putz|vixe|vish|eita|oxe|uai|ixi|aff|caramba|caraca|meu deus|tipo|ai|entao)\b[ ,]*/g, ''],
    [/\b(ai|aee?)\b(?! (nao|sim))/g, ' ']
  ];
  function limparGiria(n) {
    var t = ' ' + n.replace(/\be ai\b/g, 'eai') + ' ';
    t = t.replace(new RegExp('\\b(?:essa|esse|esta|este|aquela|aquele|uma|um|a|o)?\\s*(?:' + PALAVRAO.source.slice(3, -3) + ')\\s+de\\b', 'g'), ' ').replace(PALAVRAO, ' ').replace(VOCATIVO, ' ');
    MARCAS.forEach(function (m) { t = t.replace(m[0], m[1]); });
    return t.replace(/\s+/g, ' ').trim();
  }
  var SAUDACAO = /^(e ai|eai|eae|iae|iai|fala|fala ai|fala tu|opa|coe|salve|alo|oie+|qual e|quale|bom dia|boa tarde|boa noite|bom diaa)( (tudo )?(bem|certo|joia|em cima|beleza|blz|tranquilo))?( e voce)?$/;
  var STATUS = /^(suave|sussa|tranquilo|tranquila|firmeza|firme|joia|tudo (certo|bem|tranquilo|joia|suave|em cima|beleza|ligado)|esta (tranquilo|suave|bom)|tudo ligado|(como )?(vai|esta)( tudo| voce)?|como (vai|esta) voce)$/;
  var AFIRMA = /^(fechou|fechado|demorou|pode crer|pdc|firmeza|joia|tranquilo|suave|sussa|de boa|belezinha|bele|combinado|certinho|dboa|ta bom|esta bom|show de bola|beleza entao|fechou entao)$/;
  var PEDIDO_AJUDA = /^(me )?(ajuda|ajude|ajudar|salva|socorre|socorro|help|da uma forca|da uma mao|quebra (essa|um galho)|da uma luz|da um help|da uma ajuda|preciso de (ajuda|uma ajuda|uma forca|um help|uma luz)|queria (ajuda|uma ajuda)|pode me ajudar|consegue me ajudar|manda a real|cola|bora estudar|vamos estudar|vamos|vamos la)$/;
  var QUAL_A_BOA = /^qual (e )?a (boa|braba|dica|vibe)( pra| para| de)?( hoje| estudar| agora)?$/;
  var RECOMENDA = { html: p('A <strong>boa</strong> é escolher um assunto só e ir direto nele. Me diz o que você quer ver agora:') , chips: null };
  function apoio(forte, vida) {
    var h = p(vida ? 'Sinto muito que esteja assim. Você não precisa passar por isso sozinho(a): fale agora com alguém de confiança. Se sentir que pode se machucar, ligue para o <strong>CVV, 188</strong> (24 horas, gratuito), ou procure o serviço de emergência.'
      : forte ? 'Parece que está pesado mesmo. Respira: dá para ir por partes. Se for mais do que a matéria, vale conversar com alguém de confiança ou com o apoio da sua unidade.'
      : 'Entendo, dá para ficar pesado mesmo. Vamos por partes: me diz qual <strong>assunto</strong> está mais travado que eu explico de forma simples, com exemplo.');
    return { html: h + (vida ? '' : p('Quer começar por um conceito, por uma conta ou pela grade?')), chips: chipsGerais() };
  }
  // devolve { resposta } | { canonico, prefixo } | null para frases informais; só age quando não há números (contas ficam com o motor)
  function giria(n, top) {
    if (/\d/.test(n)) return null;
    if (CLASSES[1].re.test(n) && !/\b(pqp|porra|caralho|merda)\b/.test(n)) return null;                 // "meu deus", "slk", "nossa": reação isolada, tratada como surpresa
    var g = limparGiria(n);
    if (PEDIDO_DE_VIDA.test(n)) return { resposta: apoio(true, true) };
    if (SAUDACAO.test(g) && g) return { canonico: 'oi', prefixo: '' };
    if (/^continuacao depois$/.test(g) && (!top || VOCATIVO.test(' ' + n + ' '))) { VOCATIVO.lastIndex = 0; return { canonico: 'oi', prefixo: '' }; }
    VOCATIVO.lastIndex = 0;
    if (STATUS.test(g) && /\?/.test(this_original())) return { canonico: 'tudo bem?', prefixo: '' };
    if (AFIRMA.test(g)) { var pr = perguntaDeRetorno(top); return { resposta: { html: p('Fechado!') + pr.html, chips: pr.chips } }; }
    if (QUAL_A_BOA.test(g)) return { resposta: { html: RECOMENDA.html, chips: chipsGerais() } };
    if (PEDIDO_AJUDA.test(g)) return { resposta: { html: p('Claro, pode falar! Sobre o que você precisa de ajuda: um <strong>conceito</strong> de Farmácia, uma <strong>conta</strong> ou a sua <strong>grade</strong>?'), chips: chipsGerais() } };
    var teveBaixaria = PALAVRAO.test(' ' + n + ' '); PALAVRAO.lastIndex = 0;
    var perguntaConteudo = /\b(qual|quais|quanto|quantos|quando|onde|quem|por que|o que|como)\b/.test(n);
    if (DIFICULDADE.test(n) && !perguntaConteudo || FORTE.test(n) && !perguntaConteudo) {
      var forte = FORTE.test(n);
      var resto = g.replace(DIFICULDADE, ' ').replace(FORTE, ' ').replace(PALAVRAS_DE_LIGACAO, ' ').replace(/\s+/g, ' ').trim();
      if (resto && resto.split(' ').length <= 5 && !ACADEMICO.test(resto)) return { canonico: 'o que e ' + resto, prefixo: 'Calma, vamos por partes.' };
      return { resposta: apoio(forte, false) };
    }
    if (teveBaixaria) {
      var rest2 = g.replace(PALAVRAS_DE_LIGACAO, ' ').replace(/\s+/g, ' ').trim();
      if (!rest2) return { resposta: { html: p('Tá puxado, né? Respira. Me diz o que está travando que eu ajudo.'), chips: chipsGerais() } };
      return { canonico: g, prefixo: '' };
    }
    if (!g && n) { var pr2 = perguntaDeRetorno(top); return { resposta: { html: p('Tô por aqui!') + pr2.html, chips: pr2.chips } }; }
    if (g !== n && g) return { canonico: g, prefixo: '' };
    return null;
  }
  var ORIGINAL_ATUAL = '';
  function this_original() { return ORIGINAL_ATUAL; }

  function chipsGerais() {
    return [{ label: 'Explicar um conceito', q: 'O que é farmacocinética?' }, { label: 'Fazer uma conta', q: 'Quanto é 20% de 500?' },
      { label: 'O que posso puxar?', q: 'O que posso puxar?' }, { label: 'O que você pode fazer?', q: 'O que você pode fazer?' }];
  }
  function perguntaDeRetorno(top) {
    if (top) return { html: p('Quer continuar falando de <strong>' + esc(top) + '</strong> ou prefere outro assunto?'),
      chips: [{ label: 'Mais sobre ' + top, q: 'Me explica mais sobre ' + top }, { label: 'Outro assunto', q: 'O que você pode fazer?' }] };
    return { html: p('Sobre o que você quer falar: um <strong>conceito</strong> de Farmácia, uma <strong>conta</strong> ou a sua <strong>grade</strong>?'), chips: chipsGerais() };
  }

  /* ---------- 4. pedido de ajuda com conta, sem dados ---------- */
  var AJUDA_CONTA = [
    /\b(me ajuda|ajuda|ajudar|ajude|pode me ajudar|consegue|consegue me ajudar|preciso de ajuda|queria ajuda|quero ajuda)\b.*\b(conta|contas|calculo|calculos|calcular|matematica|continha|problema de (quimica|fisica|matematica)|exercicio de (calculo|quimica|matematica))\b/,
    /\b(faz|faca|fazer|resolve|resolva|resolver|calcula|calcule|monta|monte)\b.*\b(esse|essa|este|esta|isso|um|uma|o|a)?\s*\b(calculo|conta|continha|problema)\b/,
    /\b(preciso|quero|queria|tenho que|vou) (calcular|fazer (uma )?(conta|calculo|continha))\b/,
    /\bcomo (eu )?(faco|fazer|faz|resolvo|resolver|calculo|calcular)\b.*\b(conta|calculo|continha)\b/,
    /^(calculo|conta|calculadora|matematica|calcular)$/,
    /\b(voce|vc) (sabe|consegue|pode) (fazer|resolver|calcular)\b.*\b(conta|contas|calculo|calculos|matematica)\b/
  ];
  // pedidos de conta com um tipo já dito, mas sem dados: pergunta exatamente o que falta
  var DADOS_DA_CONTA = [
    [/\bconcentrac\w*\b/, 'a <strong>massa</strong> (ou mols) do soluto e o <strong>volume</strong> da solução', [{ label: 'Exemplo', q: 'Tenho 500 mg em 100 mL, qual é a concentração?' }]],
    [/\bdiluic\w*|\bdilui\w*/, 'a <strong>concentração inicial</strong> (C₁), a <strong>final</strong> (C₂) e um dos volumes (V₁ ou V₂)', [{ label: 'Exemplo', q: 'Diluir 10 mL de solução a 20% para 5%: qual o volume final?' }]],
    [/\bporcentagem\b|\bpercentual\b/, 'o <strong>percentual</strong> e o <strong>valor total</strong>', [{ label: 'Exemplo', q: 'Quanto é 20% de 500?' }]],
    [/\bregra de (tres|3)\b/, 'os <strong>três valores conhecidos</strong> e dizer se a relação é direta ou inversa', [{ label: 'Exemplo', q: 'Regra de três: 3 comprimidos custam 12, quanto custam 5?' }]],
    [/\bconversao\b|\bconverter\b/, 'o <strong>valor</strong> com a unidade de origem e a unidade de destino', [{ label: 'Exemplo', q: 'Quantos mg existem em 2,5 g?' }]],
    [/\bmolaridade\b|\bmassa molar\b|\bmols?\b/, 'a <strong>substância</strong> (fórmula) e a massa ou o volume', [{ label: 'Exemplo', q: 'Qual a massa molar do NaCl?' }]]
  ];
  function dadosFaltando(n) {
    if (/\d/.test(n) || /\b(disciplina|periodo|grade|credito|creditos|coeficiente|trancar|matricula|ementa)\b/.test(n)) return null;
    if (!/\b(calcul\w*|conta|contas|continha|faz|faca|fazer|resolv\w*|preciso|quero|como)\b/.test(n)) return null;
    for (var i = 0; i < DADOS_DA_CONTA.length; i++) if (DADOS_DA_CONTA[i][0].test(n))
      return { html: p('Dá para fazer. Para essa conta preciso destes dados: ' + DADOS_DA_CONTA[i][1] + '. Me manda os valores (com as unidades) que eu resolvo passo a passo.'), chips: DADOS_DA_CONTA[i][2] };
    return null;
  }
  // situações em que um número isolado não permite concluir nada (segurança): pede o que falta em vez de arriscar
  function pedidoSeguranca(n) {
    if (/\b(explod\w*|estour\w*|rompe\w*|arrebent\w*|vazar|vaza)\b/.test(n) && /\b(pressao|recipiente|frasco|vidro|garrafa|tubo|ampola|reator|autoclave|tanque)\b/.test(n))
      return { html: p('Só com esse número eu <strong>não consigo dizer</strong> se o recipiente aguenta. Para avaliar preciso saber:') +
        '<ul><li>a <strong>unidade</strong> da pressão (atm, kPa, bar, mmHg…);</li><li>se é pressão <strong>absoluta</strong> ou <strong>manométrica</strong>;</li><li>o <strong>recipiente</strong> e a pressão máxima da especificação dele;</li><li>a <strong>temperatura</strong> e a condição de uso.</li></ul>' +
        p('Sem esses dados, não é seguro concluir. Em caso de dúvida, confira a especificação do fabricante ou o responsável do laboratório.'), chips: [] };
    return null;
  }
  function pedidoDeConta(n) {
    if (/\d/.test(n)) return false;                       // já tem números: quem resolve é o motor de cálculo
    if (/\b(diluic\w*|dilui\w*|concentrac\w*|porcentagem|percentual|conversao|converter|massa molar|molaridade|ph|dose|regra de tres|media|nota|probabilidade|fracao|equacao|mmc|mdc)\b/.test(n)) return false;   // já diz que tipo de conta: o motor pede os dados que faltam
    if (/\b(disciplina|periodo|grade|credito|creditos|coeficiente|prerequisito|materia|ementa|trancar|matricula)\b/.test(n)) return false;
    return AJUDA_CONTA.some(function (re) { return re.test(n); });
  }
  var RESP_CONTA = {
    html: p('Claro! Me manda a <strong>conta</strong> ou os <strong>valores</strong> que eu resolvo e mostro o passo a passo.') +
      p('Por exemplo: porcentagem, conversão de unidades (mg, g, mL), diluição, concentração, massa molar, pH, média e nota para passar.'),
    chips: [{ label: '20% de 500', q: 'Quanto é 20% de 500?' }, { label: 'Converter unidades', q: 'Quantos mg existem em 2,5 g?' },
      { label: 'Diluição', q: 'Quero fazer uma diluição' }, { label: 'Concentração', q: 'Tenho 500 mg em 100 mL, qual é a concentração?' }]
  };

  /* ---------- 5. frase com ruído -> frase canônica ---------- */
  var ABERTURA = /^(oxe|oxi|oi|ola|ei|opa|ue|uai|entao|tipo|ah+|hm+|mano|gente|eita|vish|nossa|bom|mas|e ai|e|ai|olha|ow|po|poxa|caramba)\b[ ,!.]*/;
  var REFORMULA = /^(nao entendi|nao compreendi|nao peguei|nao saquei|nao entendo|fiquei confus[oa]|nao fez sentido|nao ficou claro)( nada| direito| bem| essa parte| isso)?\b[ ,.;:-]*/;
  var JEITO = /\s+(de um jeito|de uma forma|de forma|de maneira|em linguagem|com palavras)( mais)? (facil|simples|simplificad[oa]|bem simples|resumid[oa]|leve)$|\s+(pra|para) (leigo|iniciante|crianca|dummies)$|\s+em poucas palavras$|\s+rapidinho$|\s+por favor$|\s+pfv$|\s+pf$/;
  var NAO_CONCEITO = /^(novo|nada|tudo|jeito|forma|maneira|de novo|melhor|isso|isso ai|aquilo|ele|ela|esse|essa|mais|outra vez|de outro jeito|de outra forma|de outra maneira|por que|porque|como|mais detalhes|detalhado|passo a passo|um exemplo|exemplo|exemplos|a conta|o calculo|a resposta|a pergunta|a questao)$/;
  var ACADEMICO = /\b(disciplina|materia|ementa|periodo|grade|prerequisito|corequisito|credito|creditos|trancar|matricula|horario|professor|coordenacao|ufrj|bolsa|estagio|tcc|[a-z]{3}\s?\d{3,4})\b/;
  function limpaFim(s) { return s.replace(/[?!.,;: ]+$/g, '').trim(); }

  function reescrever(n) {
    var r = { canonico: null, prefixo: '', reformular: false, resto: n };
    var t = n, mudou = false, k;
    for (k = 0; k < 3 && ABERTURA.test(t) && t.replace(ABERTURA, '').length > 0; k++) { t = t.replace(ABERTURA, ''); mudou = true; }
    var mR = REFORMULA.exec(t);
    if (mR) { r.reformular = true; t = t.slice(mR[0].length); mudou = true; }
    t = limpaFim(t);
    var jeito = JEITO.test(t); if (jeito) { t = limpaFim(t.replace(JEITO, '')); mudou = true; }
    r.resto = t;
    if (!t) return r;                                         // sobrou só "não entendi" (ou nada)
    var m;
    // "o que significa X", "o que quer dizer X", "o que é X", "o que seria X"
    if ((m = /^(?:tem como )?(?:me )?(?:explicar |explica |dizer )?o que (?:significa|quer dizer|seria|e|eh|sao|e que e)\s+(?:o |a |os |as |um |uma )?(.+)$/.exec(t)) && !ACADEMICO.test(t) && !NAO_CONCEITO.test(m[1])) {
      r.canonico = 'o que é ' + limpaFim(m[1]); }
    // "me explica X", "explica X", "fala sobre X", "quero entender X", "queria saber X"
    else if ((m = /^(?:tem como |pode |consegue |voce pode |por favor )*(?:me )?(?:explicar?|explique|fala|fale|falar|conta|contar|ensina|ensine|ensinar|quero entender|queria entender|quero saber|queria saber|preciso entender|me ajuda a entender|ajuda a entender)(?: sobre| de| do| da| dos| das| a| o| as| os)?(?: o que e| o que significa)?\s+(?:o |a |os |as |um |uma )?(.+)$/.exec(t)) && !ACADEMICO.test(t) && !NAO_CONCEITO.test(limpaFim(m[1])) && m[1].split(' ').length <= 6) {
      r.canonico = 'o que é ' + limpaFim(m[1]); }
    else if (mudou) { r.canonico = t; }
    if (r.canonico && !mudou && /^o que (e|eh) /.test(t)) r.canonico = null;   // já estava na forma que os classificadores entendem
    if (r.canonico && (r.reformular || jeito)) r.prefixo = r.reformular ? 'Sem problema, vou explicar de outro jeito.' : 'Vou direto ao ponto.';
    return r;
  }

  /* ---------- 6. API principal ---------- */
  function preparar1(txt) {
    var nz = normalizar(txt), n = nz.normalizado;
    var out = { original: nz.original, normalizado: n, canonico: null, prefixo: '', intencao: null, resposta: null, corpo: null };
    if (!n) return out;
    // "MDS quanto é 3 elevado a 3?", "quanto é 2^10? slk": a reação sai e o pedido (com números e símbolos intactos) segue para o motor
    try {
      var G = root.FarmaGirias, sp = G && G.separar ? G.separar(txt) : null;
      if (sp && sp.reacoes.length && sp.corpo && /\d/.test(sp.corpo)) {
        out.corpo = sp.corpo; nz = normalizar(sp.corpo); n = nz.normalizado; out.normalizado = n;
        if (sp.reacoes.some(function (r) { return r.pos === 'ini' && r.tipo === 'interjeicao' && !/^(mano|mn|cara|gente|vei|veio|parceiro|brother|bro|ai)\W*$/i.test(r.texto); })) out.prefixo = 'Calma, vamos por partes.';
        else if (sp.reacoes.some(function (r) { return r.pos === 'ini' && r.tipo === 'agradece' && /^(vlw|valeu|obg|obgd|obrigad[oa]|brigad[oa])/i.test(r.texto); })) out.prefixo = 'De nada!';
      }
    } catch (errS) { /* sem a separação de reações */ }
    var top = topicoAtual();
    ORIGINAL_ATUAL = nz.original;
    // "fds" é ambíguo (foda-se / fim de semana): com pista de calendário, é fim de semana e não palavrão
    if (/\bfds\b/.test(n) && (/\b(no|do|ao|esse|nesse|este|neste|pro|pra|o|um|todo|ate|passado)\s+fds\b|\bfds\s+(passado|que vem|inteiro|todo)\b/.test(n) || /\b(sabado|domingo|sexta|feriado|viajar|viagem)\b/.test(n))) { n = n.replace(/\bfds\b/g, 'fim de semana'); out.normalizado = n; }

    // conversa livre (farmacia-conversa.js), fase 'cedo': só age com papo em andamento (pergunta pendente/assunto ativo) ou comando de memória,
    // para que "sim"/"pois é" respondam à pergunta certa. Sinal de risco e mensagens de conteúdo devolvem null.
    try {
      var cv0 = root.FarmaConversa && root.FarmaConversa.responder(txt, 'cedo');
      if (cv0) { out.intencao = cv0.intencao; out.resposta = { html: cv0.html, chips: cv0.chips }; return out; }
    } catch (errCv0) { /* sem a conversa livre */ }
    // risada junto de outra frase ("mds kkkkk", "kkk como funciona X"): a risada é um sinal, não um obstáculo
    var riu = false, nr = n.replace(/^(?:risada )+|(?: risada)+$/g, '').trim();
    if (nr !== n && nr) { riu = true; n = nr; out.normalizado = n; }
    // gíria e linguagem informal (vocativos, "de boa", "tá osso", "me salva aí"...)
    try {
      var gr = giria(n, top);
      if (gr && gr.resposta) { out.intencao = 'giria'; out.resposta = gr.resposta; return out; }
      if (gr && gr.canonico && /^(oi|tudo bem\?)$/.test(gr.canonico)) { out.canonico = gr.canonico; out.prefixo = ''; out.intencao = 'giria:social'; return out; }
      if (gr && gr.canonico) { n = gr.canonico; out.normalizado = n; out.canonico = gr.canonico; out.prefixo = gr.prefixo || ''; out.intencao = 'giria:reescrita'; }
    } catch (errG) { /* segue sem a camada de gírias */ }

    // agradecimento + "entendi": reconhece o sentido da frase inteira
    if (/\b(valeu|obrigad[oa]|brigad[oa]|agradeco)\b/.test(n) && /\b(entendi|compreendi|peguei|saquei|fez sentido|ficou claro|clareou|consegui)\b/.test(n) && !/\bnao (entendi|compreendi|peguei|consegui)\b/.test(n)) {
      out.intencao = 'social:agradece-entendeu';
      out.resposta = { html: p('De nada! Que bom que ficou claro.') + p('Quer treinar com outra conta ou ver outro assunto?'), chips: chipsGerais() };
      return out;
    }
    // conversa/gíria isolada
    for (var i = 0; i < CLASSES.length; i++) {
      if (CLASSES[i].re.test(n)) {
        var pr = perguntaDeRetorno(top);
        out.intencao = 'social:' + CLASSES[i].id;
        out.resposta = { html: p(esc(riu && CLASSES[i].id === 'surpresa' ? 'Hehe, o que foi?' : CLASSES[i].msg)) + pr.html, chips: pr.chips };
        return out;
      }
    }
    // camada de diálogo (farmacia-dialogo.js): completa pedidos elípticos ("agora o de ouro") com a memória curta e reconhece relato/pedido
    // de opinião, que não podem ser tratados como busca por palavra-chave. Sinal de risco ou de sofrimento forte nunca passa por aqui.
    if (PEDIDO_DE_VIDA.test(n) || (FORTE.test(n) && !/\d/.test(n))) { out.intencao = 'giria'; out.resposta = apoio(true, PEDIDO_DE_VIDA.test(n)); return out; }
    if (root.FarmaDialogo) {
      var dg = null;
      try { dg = root.FarmaDialogo.analisar(nz.original, n); } catch (errD) { dg = null; }
      if (dg && dg.ato === 'elipse') { n = dg.reescrito; out.normalizado = n; out.canonico = n; out.corpo = n; out.prefixo = dg.prefixo || ''; out.intencao = 'dialogo:elipse'; }
      else if (dg && dg.resposta) { out.intencao = 'dialogo:' + dg.ato; out.resposta = dg.resposta; if (dg.ia) out.ia = dg.ia; return out; }
    }
    // pacote de conhecimento offline: elementos, fórmulas, grupos funcionais (farmacia-conhecimento.js)
    if (root.FarmaConhecimento) {
      var kr = root.FarmaConhecimento.responder(n);
      if (kr) { out.intencao = 'conhecimento:' + kr.id; out.resposta = { html: kr.html, chips: kr.chips || [] }; return out; }
    }
    // pedido de ajuda com conta, sem números
    var seg = pedidoSeguranca(n);
    if (seg) { out.intencao = 'seguranca:dados'; out.resposta = seg; return out; }
    var faltam = dadosFaltando(n);
    if (faltam) { out.intencao = 'calculo:dados'; out.resposta = faltam; return out; }
    // "tenho uma solução e preciso saber quanto usar": pergunta o contexto antes de qualquer número
    if (!/\d/.test(n) && /\b(solucao|medicamento|remedio|xarope|suspensao|diluicao|concentrado)\b/.test(n) && /\bquanto (usar|uso|preciso|pegar|colocar|devo usar|devo pegar|tenho que usar|se usa)\b/.test(n)) {
      out.intencao = 'calculo:dados';
      out.resposta = { html: p('Para dizer <strong>quanto usar</strong> eu preciso de mais informações:') + '<ul><li>a <strong>concentração</strong> da solução que você tem;</li><li>o <strong>volume ou a quantidade</strong> que você quer obter;</li><li>o <strong>contexto</strong> (preparo, diluição, exercício da disciplina).</li></ul>' + p('Não vou supor valores. Se for um caso de uso em pessoa, isso é com o farmacêutico ou o médico.'),
        chips: [{ label: 'Fazer uma diluição', q: 'Quero fazer uma diluição' }, { label: 'Exemplo de conta', q: 'Tenho 500 mg em 100 mL, qual é a concentração?' }] };
      return out;
    }
    if (pedidoDeConta(n)) { out.intencao = 'calculo:pedido'; out.resposta = RESP_CONTA; return out; }

    // consulta aos glossários (FarmaGirias + dicionário contextual): frase só de gíria conhecida ganha resposta com o sentido entendido,
    // em vez de seguir como busca por assunto. Só age em frase curta, sem número nem pergunta, e depois dos motores de conteúdo.
    try {
      var gl = root.FarmaGlossario && root.FarmaGlossario.conversar(txt);
      if (gl) { out.intencao = gl.intencao; out.resposta = { html: gl.html, chips: gl.chips }; return out; }
    } catch (errGl) { /* sem a consulta aos glossários */ }

    // conversa livre, fase 'tarde': estados de espírito, perguntas sobre a FarmacIA, piada/curiosidade, assuntos do dia a dia
    try {
      var cv1 = root.FarmaConversa && root.FarmaConversa.responder(txt, 'tarde');
      if (cv1) { out.intencao = cv1.intencao; out.resposta = { html: cv1.html, chips: cv1.chips }; return out; }
    } catch (errCv1) { /* sem a conversa livre */ }

    var rw = reescrever(n);
    // "n entendi essa conta": volta para o cálculo em vez de reexplicar um conceito
    if (rw.reformular && rw.resto && !/\d/.test(rw.resto) && /\b(conta|calculo|continha|exercicio|questao|resultado)\b/.test(rw.resto)) {
      out.intencao = 'calculo:reformular';
      out.resposta = { html: p('Sem problema! Me manda de novo a conta (ou o enunciado completo) e eu resolvo <strong>passo a passo</strong>, explicando cada etapa.'), chips: RESP_CONTA.chips };
      return out;
    }
    // "não entendi" sozinho: sem assunto anterior, pergunta o que não foi entendido
    if (rw.reformular && !rw.resto) {
      out.intencao = 'reformular';
      if (!top) {
        out.resposta = { html: p('Sem problema! O que você não entendeu? Me diz o <strong>termo</strong> ou cola a frase que eu explico de outro jeito.'),
          chips: [{ label: 'Explicar um conceito', q: 'O que é farmacocinética?' }, { label: 'Ver o que sei fazer', q: 'O que você pode fazer?' }] };
        return out;
      }
      out.resposta = { html: p('Sem problema! Qual parte de <strong>' + esc(top) + '</strong> ficou confusa? Posso explicar de outro jeito:'),
        chips: [{ label: 'Mais simples', q: 'Me explica ' + top + ' de forma mais simples' }, { label: 'Com um exemplo', q: 'Me dá um exemplo de ' + top },
          { label: 'Só o resumo', q: 'Resumo de ' + top }, { label: 'Outro assunto', q: 'O que você pode fazer?' }] };
      return out;
    }
    if (rw.canonico) { out.canonico = rw.canonico; out.prefixo = rw.prefixo || out.prefixo; out.intencao = rw.reformular ? 'reformular' : 'conteudo'; }
    return out;
  }

  // Envoltório: guarda na memória do diálogo o pedido que os motores vão receber e mantém o prefixo da elipse em respostas diretas.
  function preparar(txt) {
    var out = preparar1(txt), D = root.FarmaDialogo;
    // Classificação estatística auxiliar: nunca substitui a intenção/decisão dos motores existentes.
    try {
      if (root.FarmaIntencoes && root.FarmaIntencoes.detalhes) {
        out.classificacao = root.FarmaIntencoes.detalhes(out.corpo || out.canonico || out.normalizado || txt);
        out.intencaoSugerida = out.classificacao.intencao;
      }
    } catch (errClassificacao) { /* classificador opcional: mantém o fluxo original */ }
    try {
      if (D) {
        var social = /^(social|giria|dialogo:(relato|opiniao))/.test(out.intencao || '');
        if (!social) D.lembrar({ texto: out.corpo || out.canonico || out.normalizado });
        if (out.intencao === 'dialogo:elipse' && out.resposta && out.prefixo && out.resposta.html.indexOf(out.prefixo) < 0) out.resposta = { html: p(esc(out.prefixo)) + out.resposta.html, chips: out.resposta.chips };
      }
    } catch (errM) { /* sem memória de diálogo */ }
    return out;
  }

  /* ---------- 7. pergunta de esclarecimento (substitui o "não entendi" genérico) ---------- */
  function esclarecer(txt) {
    // o que os glossários reconheceram (saudação, gíria, vocativo) vale mais do que o "não consegui ligar" genérico
    try { var gf = root.FarmaGlossario && root.FarmaGlossario.fallback(txt); if (gf) return gf; } catch (errF) { /* segue abaixo */ }
    try { var cl = root.FarmaConversa && root.FarmaConversa.livre(txt); if (cl) return { html: cl.html, chips: cl.chips }; } catch (errL) { /* segue abaixo */ }
    try { var ed = root.FarmaDialogo && root.FarmaDialogo.esclarecimento(txt); if (ed) return ed; } catch (errE) { /* texto padrão abaixo */ }
    var nz = normalizar(txt), n = nz.normalizado, top = topicoAtual(), toks = nz.tokens;
    var citacao = nz.original.trim().length && nz.original.trim().length <= 40 ? '“' + esc(nz.original.trim()) + '”' : '';
    var abre = citacao ? 'Não consegui ligar ' + citacao + ' a um assunto que eu conheça.' : 'Não consegui ligar essa frase a um assunto que eu conheça.';
    var chips = chipsGerais(), corpo;
    if (/\?\s*$/.test(nz.original) || /^(o que|qual|quais|como|quando|onde|por que|quem|quanto|quantos|tem como|pode|posso)\b/.test(n)) {
      corpo = p(abre) + p('Parece uma pergunta. Sobre <strong>qual assunto</strong>: um conceito de Farmácia, uma conta ou a sua grade?');
    } else if (toks.length <= 2) {
      corpo = p(abre) + p('Pode escrever a frase completa? Se for um termo, me diga também <strong>o que você quer dele</strong> (explicação, comparação, exemplo).');
    } else {
      corpo = p(abre) + p('Qual destas se aproxima do que você quer?');
    }
    if (top) {
      corpo += p('Ou você quer continuar com <strong>' + esc(top) + '</strong>?');
      chips = [{ label: 'Mais sobre ' + top, q: 'Me explica mais sobre ' + top }].concat(chips.slice(0, 3));
    }
    return { html: corpo, chips: chips };
  }

  root.FarmaInterp = { versao: '1.0.0', alongamento: alongamento, normalizar: normalizar, preparar: preparar, esclarecer: esclarecer, _reescrever: reescrever };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.FarmaInterp;
})(typeof window !== 'undefined' ? window : globalThis);
