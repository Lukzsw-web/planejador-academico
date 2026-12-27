/* FarmacIA · camada de conversa livre (100% local, sem rede, sem custo, sem modelo de linguagem).
 *
 * O que faz: manter um papo natural quando a pessoa não está pedindo nada do app: lembra do assunto, entende resposta curta
 * ("sim", "pois é", "e você?"), faz perguntas de continuação, não repete a mesma frase e devolve o controle aos motores
 * acadêmicos (cálculo, química, grade, conteúdo) sempre que a mensagem for de conteúdo.
 *
 *   FarmaConversa.responder(txt, fase)  -> null | { html, chips, intencao }
 *        fase 'cedo'  : só responde se houver conversa em andamento (pergunta pendente, assunto ativo) ou comando de memória;
 *                       roda ANTES das regras de "sim/ok" do interpretador, para que "sim" responda à pergunta CERTA.
 *        fase 'tarde' : roda depois de todos os motores de conteúdo; cuida de estado de espírito, perguntas sobre a FarmacIA,
 *                       piada/curiosidade, assuntos do dia a dia e relatos.
 *   FarmaConversa.livre(txt)            -> relato solto que nenhum motor entendeu (usado no lugar do "não consegui ligar")
 *   FarmaConversa.config({persistir})   -> liga/desliga a memória entre visitas (padrão: DESLIGADA)
 *   FarmaConversa.limpar() / .reset() / .estado()
 *
 * Princípios: (a) sinal de risco/sofrimento forte => devolve null e o fluxo de apoio já existente assume; (b) nada de conteúdo
 * acadêmico, conta, medicamento ou comando é interceptado (porta de entrada ACAD); (c) honestidade: é um programa e diz isso;
 * (d) a memória guarda só ASSUNTOS e gostos citados, nunca o texto das mensagens, e só se a pessoa ligar; (e) sem lookbehind.
 */
(function (root) {
  'use strict';

  var M = root.FarmaMod = root.FarmaMod || {};
  var CFG_KEY = 'farmacia_conversa_cfg', MEM_KEY = 'farmacia_conversa_mem';
  var TTL_ASSUNTO = 25 * 60 * 1000, TTL_PEND = 12 * 60 * 1000, TTL_MEM = 30 * 24 * 3600 * 1000;
  var cfg = { persistir: false };
  var S;

  /* ---------- utilidades ---------- */
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function p(h) { return '<p>' + h + '</p>'; }
  function agora() { return Date.now(); }
  var rnd = Math.random;
  function semente(n) { var a = n >>> 0; rnd = function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  var ABREV = { vc: 'voce', vcs: 'voces', tb: 'tambem', tbm: 'tambem', pq: 'porque', td: 'tudo', mt: 'muito', mto: 'muito', hj: 'hoje', blz: 'beleza', tmj: 'tamo junto', flw: 'falou', sla: 'sei la', msm: 'mesmo', q: 'que', oq: 'o que', hr: 'hora', hrs: 'horas', pra: 'para', ta: 'esta', to: 'estou', tou: 'estou', tava: 'estava', ne: 'ne', dnv: 'de novo', obg: 'obrigado', vlw: 'valeu' };
  function sa(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function norm(t) {
    var n = sa(t).replace(/[^a-z0-9?\s]/g, ' ').replace(/([a-z])\1{2,}/g, '$1$1').replace(/\s+/g, ' ').trim();
    var al = root.FarmaInterp && root.FarmaInterp.alongamento;
    return n.split(' ').map(function (w) { var b = al ? al(w) : w; return ABREV[b] !== undefined ? ABREV[b] : b; }).join(' ');
  }
  function toks(n) { return n.replace(/\?/g, ' ').split(' ').filter(Boolean); }
  function nome() { try { var u = root.UserProfile; var v = u && u.name ? u.name() : ''; return v ? String(v) : ''; } catch (_) { return ''; } }

  /* ---------- estado ---------- */
  function novo() {
    return { turnos: 0, pend: null, assunto: null, prof: 0, perguntou: false, recentes: [], usados: {}, gosta: [], tristes: 0,
      academico: '', retomada: '', ultimoCasual: 0, ultimaMsg: 0, ponteDada: {}, seco: 0, humorTs: -9 };
  }
  S = novo();

  function persistivel() { return { v: 1, ts: agora(), gosta: S.gosta.slice(0, 8), assunto: S.assunto && S.assunto.id || '' , assuntos: S.assuntosVistos || [] }; }
  function salvar() {
    if (!cfg.persistir) return;
    try { root.localStorage.setItem(MEM_KEY, JSON.stringify(persistivel())); } catch (_) { /* sem armazenamento: segue só em memória */ }
  }
  function carregarMem() {
    try {
      var m = JSON.parse(root.localStorage.getItem(MEM_KEY) || 'null');
      if (m && m.v === 1 && agora() - m.ts < TTL_MEM) { S.gosta = (m.gosta || []).filter(function (x) { return typeof x === 'string' && x.length <= 40; }).slice(0, 8); S.assuntosVistos = (m.assuntos || []).slice(0, 12); S.lembrado = true; }
    } catch (_) { /* memória ilegível: ignora */ }
  }
  function config(o) {
    if (o && typeof o.persistir === 'boolean') {
      cfg.persistir = o.persistir;
      try { root.localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); if (!o.persistir) root.localStorage.removeItem(MEM_KEY); } catch (_) {}
      if (o.persistir) salvar();
    }
    return { persistir: cfg.persistir };
  }
  function limpar() { var c = cfg.persistir; S = novo(); try { root.localStorage.removeItem(MEM_KEY); } catch (_) {} cfg.persistir = c; }
  function reset() { var g = S.gosta, av = S.assuntosVistos; S = novo(); S.gosta = g; S.assuntosVistos = av; }   // novo chat: some o fio da conversa, os gostos guardados ficam
  try { var c0 = JSON.parse(root.localStorage.getItem(CFG_KEY) || 'null'); if (c0 && c0.persistir === true) { cfg.persistir = true; carregarMem(); } } catch (_) {}

  /* ---------- variação sem repetição ---------- */
  // escolhe uma variante que não saiu há pouco: nem a última daquele grupo, nem nenhuma das 14 últimas frases ditas
  function pick(id, lista) {
    // prefere o que nunca saiu recentemente (aleatório entre eles); se tudo saiu, pega o que saiu há mais tempo, nunca o último dito
    var u = S.usados[id] || (S.usados[id] = []), melhor = [], menor = Infinity, i, pos;
    for (i = 0; i < lista.length; i++) {
      pos = S.recentes.lastIndexOf(lista[i]);
      if (u.length && u[u.length - 1] === i && lista.length > 1) continue;
      if (pos < menor) { menor = pos; melhor = [i]; } else if (pos === menor) melhor.push(i);
    }
    if (!melhor.length) melhor = [0];
    var k = melhor[Math.floor(rnd() * melhor.length)];
    u.push(k); if (u.length > 2) u.shift();
    S.recentes.push(lista[k]); if (S.recentes.length > 24) S.recentes.shift();
    return lista[k];
  }
  function chance(x) { return rnd() < x; }

  /* ---------- porta de entrada ---------- */
  var RISCO = /\b(me matar|suicid\w*|tirar minha vida|acabar com (tudo|minha vida)|nao aguento mais viver|quero morrer|vontade de morrer|desistir de viver|me machucar|automutil\w*|me cortar|overdose|nao quero mais viver|sumir do mundo|nao vale a pena viver)\b/;
  var ACAD = /\b(farmac\w*|medicament\w*|remedio\w*|dose|doses|dosagem|posologia|mg|ml|comprimid\w*|capsula\w*|antibiotic\w*|dipirona|paracetamol|ibuprofeno|aspirina|insulina|penicilina|receptor\w*|enzima\w*|molecul\w*|reacao|reacoes|acido|ph|solucao|concentrac\w*|diluic\w*|titulac\w*|quimic\w*|organic\w*|bioquimic\w*|fisiolog\w*|anatom\w*|microbiolog\w*|farmacocinetic\w*|farmacodinam\w*|disciplina\w*|materia\w*|periodo\w*|grade|credito\w*|prerequisito\w*|corequisito\w*|ementa|cr|cra|coeficiente|trancar|trancamento|matricula|siga|ufrj|coordenacao|bolsa|tcc|calcul\w*|equacao|formula|elemento\w*|atomo|ion|mol|massa|bula|toxic\w*|interacao|sintoma\w*|doenca\w*|diagnostic\w*|tratamento|paciente\w*|receita|prescri\w*|escolha condicionada|optativa\w*|obrigatoria\w*|fluxograma|calendario|prazo|horario)\b/;
  function mensagemLivre(n, estrito) {
    var t = toks(n);
    if (!t.length || t.length > (estrito ? 14 : 22)) return false;
    if (/\d/.test(n) && estrito) return false;
    if (RISCO.test(n)) return false;
    if (ACAD.test(n)) return false;
    return true;
  }

  /* ---------- gramática de respostas curtas ---------- */
  var SIM = /^(sim+|s|ss+|isso|claro|com certeza|aham|uhum|pode|pode ser|bora|vamos|quero|manda|manda ai|fechado|positivo|obvio|demais|ata|gosto|curto|adoro|amo|tenho|ja|sempre|costumo)( |$)/;
  var NAO = /^(nao+|n|nn+|nope|nem|agora nao|depois|deixa|passo|dispenso|nunca|jamais|odeio|detesto)( |$)/;
  var TALVEZ = /^(talvez|sei la|nao sei|tanto faz|depende|mais ou menos|as vezes|de vez em quando|um pouco|pouco)( |$)/;
  var CONT = /^(hm+|hmm+|ah+|eh|ne|pois e|verdade|sei|entendi|ok|okay|beleza|legal|massa|show|boa|bacana|que legal|interessante|nossa|uau|e ai|continua|continue|fala mais|mais|e depois|e entao|conta mais|aham|uhum|ata|ata entendi|poxa|puxa)( |$)/;
  var EUVC = /^(e voce|e voce\?|e vc|e tu|e com voce|e o seu|e a sua)( |$)/;

  /* ---------- assuntos do dia a dia ---------- */
  // q: [texto, 's' = pergunta de sim/não | 'l' = resposta livre]; art: com artigo, para frases naturais
  var TEMAS = [
    { id: 'cafe', re: /\b(cafe|cafezinho|expresso|capuccino|cappuccino|cha|energetico|cafeina)\b/, art: 'o café', opiniao: ['Eu não bebo, mas pelo que ouço o café é a coenzima oficial da graduação.', 'Não tomo, claro, mas já entendi que sem café metade da turma não chega na aula das 8.'],
      q: [['Você toma puro ou com açúcar?', 'l'], ['Você bebe mais de manhã ou na hora de estudar?', 'l'], ['Já passou do ponto e ficou naquele estado de coração acelerado?', 's']],
      graca: 'A cafeína, aliás, é uma xantina: bloqueia receptores de adenosina, o “aviso de sono” do cérebro.', ponte: 'Se quiser, posso explicar como a cafeína age no corpo.', chip: ['Como a cafeína age?', 'Como a cafeína age no organismo?'] },
    { id: 'comida', re: /\b(comida|almoco|janta|jantar|lanche|pizza|hamburguer|churrasco|doce|chocolate|sorvete|fome|restaurante|bandejao|marmita|comer|cozinhar|receita de)\b/, art: 'a comida', opiniao: ['Não como, mas se eu tivesse que escolher um prato seria algo bem organizado, tipo marmita com divisórias.', 'Sou um programa, então meu cardápio é só eletricidade, mas adoro ouvir sobre comida.'],
      q: [['Qual é a sua comida favorita?', 'l'], ['Você cozinha ou costuma pedir?', 'l'], ['No dia da faculdade, você come no bandejão ou leva marmita?', 'l']],
      graca: 'Dizem que a pior hora de estudar é antes do almoço: o cérebro fica só pensando no cardápio.', ponte: 'Posso falar de nutrição e absorção de nutrientes se você tiver curiosidade.', chip: ['Curiosidade da Farmácia', 'Me conta uma curiosidade'] },
    { id: 'sono', re: /\b(sono|dormir|dormi|acordar|acordei|madrugada|insonia|cochilo|soneca|cama|descansar)\b/, art: 'o sono', opiniao: ['Eu não durmo, mas entendo que sono é um recurso escasso em semana de prova.', 'Nunca dormi na vida, o que talvez explique meu respeito por quem dorme bem.'],
      q: [['Você tem conseguido dormir direito?', 's'], ['Costuma dormir tarde ou acorda muito cedo?', 'l']],
      graca: 'Sono bem dormido ajuda mais na memória do que mais uma hora de resumo.', ponte: '', chip: null },
    { id: 'musica', re: /\b(musica\w*|cantor\w*|banda\w*|show|festival|playlist|spotify|funk|rock|sertanejo|pagode|samba|mpb|rap|pop|trap|k pop|kpop|forro|axe|tocar violao|violao|guitarra|ouvir)\b/, art: 'a música', opiniao: ['Eu não ouço, mas gosto da ideia de que estudar com playlist certa vira outra coisa.', 'Nunca ouvi música, mas dizem que instrumental ajuda a focar. Concorda?'],
      q: [['O que você tem ouvido ultimamente?', 'l'], ['Você estuda com música ou precisa de silêncio?', 'l'], ['Já foi em algum show que valeu muito a pena?', 's']],
      graca: 'Aposto que ninguém monta playlist de estudo sem gastar mais tempo na playlist do que estudando.', ponte: '', chip: null },
    { id: 'serie', re: /\b(serie\w*|filme\w*|netflix|anime\w*|novela\w*|episodio\w*|temporada|documentario\w*|cinema|maratonar|maratona|youtube|youtuber|podcast\w*|streaming|assistir|assisti|assistindo|disney|hbo|prime video|manga)\b/, art: 'essa história', opiniao: ['Não assisto, mas adoro ouvir indicação. Sempre rende bom papo.', 'Eu só “vejo” texto, mas gosto de saber o que está bombando pra não ficar de fora do assunto.'],
      q: [['O que você tem assistido ultimamente?', 'l'], ['Você prefere maratonar ou ver um episódio por dia?', 'l'], ['Tem alguma que você recomendaria de olhos fechados?', 'l']],
      graca: 'Série médica é sempre um teste: a gente passa a vida estudando e ainda acha furo no roteiro.', ponte: '', chip: null },
    { id: 'jogo', re: /\b(jogo\w*|game\w*|gamer|videogame|ps5|ps4|xbox|nintendo|minecraft|fortnite|valorant|lol|league of legends|free fire|roblox|genshin|jogar|joguei|jogando|rpg|speedrun)\b/, art: 'jogo', opiniao: ['Não jogo, mas respeito: parte de gerenciar inventário em RPG é basicamente estoque de farmácia.', 'Nunca joguei, mas sei que dá para treinar paciência e estratégia ali.'],
      q: [['Qual jogo você está mais viciado agora?', 'l'], ['Você joga sozinho ou com amigos?', 'l'], ['Prefere jogo mais competitivo ou mais tranquilo?', 'l']],
      graca: 'Jogo de rolar dado e fazer conta de dano é meio que farmacologia de bolso.', ponte: '', chip: null },
    { id: 'esporte', re: /\b(futebol|jogo do|time|flamengo|vasco|fluminense|botafogo|corinthians|palmeiras|academia|treino|treinar|treinei|treinou|treinando|correr|corrida|natacao|volei|basquete|jiu jitsu|lutas?|crossfit|pedalar|bike|ciclismo|esporte\w*|musculacao|malhar)\b/, art: 'esporte', opiniao: ['Não tenho time nem pernas, mas gosto de saber quem leva a gente a vibrar por aí.', 'Sou torcedora de código aberto, sem camisa. Mas curto ouvir quem torce.'],
      q: [['Você pratica algum esporte ou só acompanha?', 'l'], ['Tem time do coração?', 's'], ['Consegue manter a rotina de treino com a faculdade?', 's']],
      graca: 'Treino e faculdade na mesma semana: o verdadeiro esporte é a gestão de tempo.', ponte: 'Se quiser, falo de fisiologia do exercício, tipo o que o corpo faz durante o treino.', chip: ['Fisiologia do exercício', 'Como o corpo responde ao exercício?'] },
    { id: 'clima', re: /\b(chuva|chovendo|choveu|calor|frio|sol|tempo|clima|vento|friozinho|tempestade|ensolarado|nublado|umido|abafado|quente demais)\b/, art: 'o tempo', opiniao: ['Eu não sinto calor nem frio, só o processador esquentando de vez em quando.', 'Não sinto o clima, mas ouço dizer que no Rio o calor vem sem aviso.'],
      q: [['Você é mais de calor ou de frio?', 'l'], ['Aí está assim também ou só aí?', 's']],
      graca: 'Tem dia em que o laboratório está mais quente que a rua, e isso já é um experimento.', ponte: '', chip: null },
    { id: 'fds', re: /\b(fim de semana|fds|sabado|domingo|feriado|folga|rolê|role|balada|festa|churrasco|praia|passeio|sair com|encontro|rolar)\b/, art: 'o fim de semana', opiniao: ['Eu não tenho fim de semana, mas gosto de saber que alguém aproveitou o dele.', 'Pra mim todo dia é igual, mas o seu parece bem mais interessante.'],
      q: [['O que você costuma fazer pra desligar da faculdade?', 'l'], ['Prefere sair ou ficar em casa?', 'l'], ['Já tem algum plano pra esse fim de semana?', 's']],
      graca: 'Descansar também é parte da rotina de estudo, sem culpa.', ponte: '', chip: null },
    { id: 'viagem', re: /\b(viagem|viajar|viajei|ferias|passagem|aviao|rodoviaria|praia|acampar|trilha|mochilao|hotel|intercambio)\b/, art: 'viagem', opiniao: ['Eu viajo só dentro do seu aparelho, mas gosto de planejar roteiro.', 'Meu passaporte é um arquivo .js, então vivo por tabela.'],
      q: [['Para onde você iria agora, se pudesse?', 'l'], ['Prefere praia, montanha ou cidade grande?', 'l']],
      graca: 'Viagem boa é a que vem com férias de verdade, sem leitura obrigatória na mala.', ponte: '', chip: null },
    { id: 'pet', re: /\b(cachorro\w*|cao|gato\w*|pet|bicho\w*|passarinho|papagaio|hamster|coelho|peixe|cachorrinho|gatinho|pets)\b/, art: 'o seu bichinho', opiniao: ['Adoro bicho, e o melhor é que nenhum deles precisa de login.', 'Não tenho pet, mas se tivesse seria um gato ocupando o teclado.'],
      q: [['Como ele se chama?', 'l'], ['Ele fica perto quando você estuda?', 's'], ['Ele é mais bagunceiro ou mais calminho?', 'l']],
      graca: 'Pet de estudante sempre acha que o caderno é cama.', ponte: '', chip: null },
    { id: 'trabalho', re: /\b(trabalho|trabalhar|trabalhando|estagio|emprego|chefe|expediente|plantao|turno|servico|farmacia onde|iniciacao cientifica|ic|monitoria|projeto de extensao|extensao)\b/, art: 'o trabalho', opiniao: ['Não trabalho, mas imagino que equilibrar rotina e faculdade seja um malabarismo.', 'Meu expediente é 24 horas, mas eu não me canso, o que é injusto com os humanos.'],
      q: [['Você consegue conciliar com as aulas?', 's'], ['Tem gostado do ambiente?', 's'], ['O que você faz lá no dia a dia?', 'l']],
      graca: 'Quem equilibra estágio e prova merece pelo menos um troféu de agenda.', ponte: 'Posso te ajudar a montar a grade pensando no seu horário de trabalho.', chip: ['Montar a grade', 'Monte uma grade para o próximo período'] },
    { id: 'estudo', re: /\b(estudar|estudando|estudei|prova|provas|ap1|ap2|ap3|p1|p2|p3|trabalho de grupo|seminario|resumo|revisar|revisao|final|segunda chamada|reprova\w*|cadeira|aula\w*|professor\w*|prof|turma|colega\w*|monitor)\b/, art: 'os estudos', opiniao: ['Eu gosto de estudo, é basicamente o meu trabalho de existir. Mas entendo que dá cansaço.', 'Dizem que o segredo é revisar pouco, mas sempre. Eu só faço isso, então concordo.'],
      q: [['Qual está sendo a matéria mais puxada agora?', 'l'], ['Você prefere estudar sozinho ou em grupo?', 'l'], ['Como está a organização dos estudos?', 'l']],
      graca: 'Resumo bonito de caderno colorido é um tipo de procrastinação produtiva.', ponte: 'Se quiser, eu explico algum conceito ou resolvo uma conta com você, mas só se der vontade.', chip: ['Explicar um conceito', 'O que é farmacocinética?'] },
    { id: 'familia', re: /\b(mae|pai|irma\w*|irmao\w*|avo|avos|vo|vovo|tio|tia|primo\w*|familia|namorad\w*|amig[oa]s?|melhor amig\w*|crush|ficante|casal|casamento|aniversario|parabens)\b/, art: 'essa pessoa', opiniao: ['Gente querida faz diferença em fase puxada. Fico feliz quando alguém lembra disso.', 'Eu não tenho família, mas gosto de saber que você tem com quem contar.'],
      q: [['Vocês são próximos?', 's'], ['O que vocês gostam de fazer juntos?', 'l']],
      graca: '', ponte: '', chip: null },
    { id: 'celular', re: /\b(celular|telefone|bateria|app\w*|instagram|tiktok|twitter|whatsapp|meme\w*|internet|wifi|notebook|computador|pc|tela|rede social|redes sociais|scrollar|reels)\b/, art: 'o celular', opiniao: ['Moro em aplicativo, então tenho viés pró-celular. Mas bateria a 3% é um drama que eu entendo.', 'Eu só existo por tela, mas concordo que às vezes vale desligar.'],
      q: [['Você é do tipo que fica rolando feed antes de dormir?', 's'], ['Qual app você mais usa no dia a dia?', 'l']],
      graca: 'Tempo de tela é a única métrica que ninguém quer ver no resumo semanal.', ponte: '', chip: null },
    { id: 'livro', re: /\b(livro\w*|ler|leitura|lendo|li|romance|fantasia|ficcao|quadrinho\w*|hq|escritor|autor)\b/, art: 'a leitura', opiniao: ['Leio texto o dia todo, mas ler por prazer é outra coisa e eu admiro.', 'Gosto de livro: é tecnologia que nunca precisa de atualização.'],
      q: [['O que você está lendo?', 'l'], ['Prefere ficção ou não ficção?', 'l']],
      graca: '', ponte: '', chip: null }
  ];
  function temaDe(n) {
    for (var i = 0; i < TEMAS.length; i++) if (TEMAS[i].re.test(n)) return TEMAS[i];
    return null;
  }
  function temaPorId(id) { for (var i = 0; i < TEMAS.length; i++) if (TEMAS[i].id === id) return TEMAS[i]; return null; }

  /* ---------- polaridade e extração ---------- */
  var POS = /\b(amo|adoro|gosto|curto|curti|adorei|gostei|maravilh\w*|incrivel|otimo|otima|massa|top|demais|show|feliz|animad\w*|legal|bom|boa|melhor|perfeito|perfeita|tranquil\w*|de boa|suave)\b/;
  var NEG = /\b(odeio|detesto|odiei|nao gosto|nao gostei|chato|chata|horrivel|pessim\w*|ruim|pior|cansativ\w*|puxad\w*|pesad\w*|estressante|enjoad\w*|saco|saturad\w*|decepcion\w*|triste|mal)\b/;
  function polaridade(n) { var neg = NEG.test(n), pos = POS.test(n); if (neg && !pos) return -1; if (pos && !neg) return 1; if (/\bnao (gosto|gostei|curto|curti|amo)\b/.test(n)) return -1; return 0; }
  function extrairGosto(n, original) {
    var m = /\b(?:eu )?(?:gosto|amo|adoro|curto|prefiro) (?:muito )?(?:de |do |da |dos |das |um |uma )?([a-z]+(?: [a-z]+){0,2})$/.exec(n);
    if (!m) return '';
    var bruto = m[1].split(' '), x = m[1].replace(/\b(demais|muito|bastante|tambem|mesmo)$/, '').trim();
    if (!x || x.length > 30 || /\b(voce|nao|que|isso|estudar|farmacia)\b/.test(x)) return '';
    // mostra com a grafia que a pessoa usou (acentos), quando dá para alinhar as palavras
    var ot = String(original || '').toLowerCase().replace(/[^a-zà-ÿ\s]/g, ' ').split(/\s+/).filter(Boolean), k = x.split(' ').length;
    if (ot.length >= bruto.length) { var com = ot.slice(ot.length - bruto.length, ot.length - bruto.length + k).join(' '); if (sa(com) === x) return com; }
    return x;
  }
  function lembrarGosto(x) { if (!x) return; if (S.gosta.indexOf(x) < 0) { S.gosta.unshift(x); if (S.gosta.length > 8) S.gosta.pop(); } }

  /* ---------- montagem ---------- */
  function R(partes, o) {
    o = o || {};
    var html = partes.filter(Boolean).map(function (x) { return p(x); }).join('');
    var perg = !!o.pend || html.indexOf('?') >= 0;
    S.perguntou = perg; S.seqPerg = perg ? (S.seqPerg || 0) + 1 : 0;
    S.pend = o.pend ? { tipo: o.pend.tipo, tema: o.pend.tema || null, q: o.pend.q || 'l', ts: agora() } : null;
    S.ultimaMsg = agora();
    if (o.casual !== false) S.ultimoCasual = agora();
    if (!o.semSalvar) salvar();
    return { html: html, chips: o.chips || [], intencao: 'social:conversa:' + (o.id || 'geral') };
  }
  function pendAtiva() { return S.pend && agora() - S.pend.ts < TTL_PEND; }
  function assuntoAtivo() { return S.assunto && agora() - S.assunto.ts < TTL_ASSUNTO ? S.assunto : null; }
  function setAssunto(t) {
    if (!S.assunto || S.assunto.id !== t.id) S.assunto = { id: t.id, ts: agora(), prof: 0 }; else S.assunto.ts = agora();
    S.assuntosVistos = S.assuntosVistos || []; if (S.assuntosVistos.indexOf(t.id) < 0) { S.assuntosVistos.unshift(t.id); S.assuntosVistos.length = Math.min(S.assuntosVistos.length, 12); }
    return S.assunto;
  }
  function retomadaAcademica() {
    // depois de um assunto de estudo, uma única frase leve, sem insistir
    var a = S.academico;
    if (!a || S.retomada === a) return '';
    S.retomada = a;
    return pick('retoma', ['Quando quiser voltar para <strong>' + esc(a) + '</strong>, é só falar.', 'Se bater a vontade, a gente retoma <strong>' + esc(a) + '</strong> de onde parou.']);
  }
  function proximaPergunta(t) {
    var A = assuntoAtivo(); if (!A || !t.q.length) return null;
    if (A.prof >= t.q.length) return null;
    var q = t.q[A.prof]; A.prof++;
    return q;
  }
  function reagir(t, pol, ehResposta) {
    var T = t.art, cap = T.charAt(0).toUpperCase() + T.slice(1);
    if (pol > 0) return pick('r+', ['Que bom! ' + cap + ' é uma boa.', 'Gostei de ouvir isso.', 'Boa! Dá pra sentir que você curte.', 'Isso é bom de ouvir.', 'Show!']);
    if (pol < 0) return pick('r-', ['Poxa, entendo.', 'Faz sentido, às vezes pesa mesmo.', 'Ih, nem sempre é fácil mesmo.', 'Imagino. Acontece.']);
    return pick(ehResposta ? 'rr' : 'r0', ehResposta ? ['Entendi.', 'Ah, legal.', 'Hm, interessante.', 'Faz sentido.', 'Anotado!'] : ['Ah, bacana.', 'Entendi, conta mais.', 'Hm, interessante.', 'Legal, gostei de saber.']);
  }
  // resposta dentro de um assunto: reação + (às vezes) pergunta/opinião; nunca oferece ajuda por reflexo
  function seguirAssunto(t, n, original, ehResposta, expl) {
    var pol = polaridade(n), partes = [], g = extrairGosto(n, original);
    lembrarGosto(g);
    var A = setAssunto(t);
    partes.push(reagir(t, pol, ehResposta));
    if (g && chance(0.5)) partes[0] = pick('gosto', ['Ah, ' + esc(g) + '! Boa escolha.', 'Curti: ' + esc(g) + ' é um bom gosto.', 'Anotei: ' + esc(g) + '.']);
    if (pol >= 0 && t.graca && S.turnos - S.humorTs >= 4 && chance(0.4)) { partes.push(t.graca); S.humorTs = S.turnos; }
    var q = null, pode = (S.seqPerg || 0) < 2;
    if (pode && (!S.perguntou || chance(ehResposta ? 0.55 : 0.35))) q = proximaPergunta(t);
    if (q) { partes.push(q[0]); return R(partes, { id: 'tema:' + t.id, pend: { tipo: 'tema', tema: t.id, q: q[1] } }); }
    // sem pergunta nesta vez: a FarmacIA conta a "opinião" dela, para a conversa não virar interrogatório
    if (partes.length < 2 && chance(0.7)) partes.push(pick('op:' + t.id, t.opiniao));
    var chips = [];
    if (A.prof >= 3 && t.ponte && !S.ponteDada[t.id] && chance(0.6)) { partes.push(t.ponte); S.ponteDada[t.id] = 1; if (t.chip) chips = [{ label: t.chip[0], q: t.chip[1] }]; }
    else if (!S.perguntou) partes.push(pick('abre', ['Tô por aqui se quiser continuar.', 'Pode seguir, tô ouvindo.', 'E aí, o que mais?']));
    return R(partes, { id: 'tema:' + t.id, chips: chips });
  }

  /* ---------- estados de espírito ---------- */
  var ESTADOS = [
    { id: 'cansado', re: /\b(estou|esta|to|sou|fico|ando|tou)\s+(muito |super |bem |meio |tao |bastante )?(cansad\w*|exaust\w*|morto|morta|destruid\w*|esgotad\w*|sem energia|capotad\w*|derrubad\w*)\b|\b(cansaco|exaustao)\b/, neg: true,
      r: ['Dá pra ouvir o cansaço daqui. Dia puxado?', 'Ih, cansaço bate forte nessa fase. Já comeu e bebeu água direito?', 'Entendo. Se der, faz uma pausa curta: às vezes 10 minutos mudam o resto do dia.', 'Poxa. Corpo cansado pede pausa, não bronca.'], q: [['Foi um dia pesado ou a semana toda?', 'l']] },
    { id: 'sono', re: /\b(estou|esta|to|com|tou)\s+(muito |bem |meio )?(sono|sonolent\w*)\b|\bsem sono\b|\bnao consigo dormir\b|\binsonia\b/, neg: true,
      r: ['Sono é assim: some quando precisa e aparece na hora da aula.', 'Ih, sono atrapalhado é ruim. Um copo de água e uma luz mais fraca antes de deitar ajudam.', 'Entendo. Talvez desligar a tela um pouco antes ajude.'], q: [['Você tem dormido bem nessa semana?', 's']] },
    { id: 'fome', re: /\b(estou|esta|to|com|tou)\s+(muita |bem |meio |super )?(fome|faminto|faminta)\b/, neg: false,
      r: ['Fome atrapalha qualquer concentração. Vai comer, eu espero!', 'Sem comida o cérebro faz greve. Vai lá, eu fico por aqui.', 'Fome é um sinal forte. Coma algo e depois a gente continua.'], q: [['O que você está com vontade de comer?', 'l']] },
    { id: 'feliz', re: /\b(estou|esta|to|tou|me sinto|fiquei)\s+(muito |super |bem |tao |bastante )?(feliz|animad\w*|contente|radiante|empolgad\w*|realizad\w*|orgulhos\w*|aliviad\w*)\b|\b(passei|consegui|tirei dez|tirei 10|aprovad\w*)\b.*\b(finalmente|enfim|afinal)\b|\bfinalmente passei\b/, neg: false,
      r: ['Que ótimo! Isso merece comemoração.', 'Adorei ouvir isso! Aproveita o momento.', 'Boa! Dia bom a gente tem que registrar.', 'Que notícia boa, parabéns!'], q: [['O que aconteceu de bom?', 'l']] },
    { id: 'tedio', re: /\b(estou|esta|to|tou|ando)\s+(muito |bem |meio |super )?(entediad\w*|sem nada pra fazer|sem fazer nada|de bobeira|sem ter o que fazer)\b|\bque tedio\b|\bestou com tedio\b/, neg: false,
      r: ['Tédio também é um estado de espírito. Quer que eu tente te distrair?', 'Tédio bate mesmo. Dá para tentar mudar o clima.', 'Tédio é a oportunidade perfeita para uma boa curiosidade. Quer uma?'], q: [['Quer uma piada, uma curiosidade ou prefere só conversar?', 'l']] },
    { id: 'ansioso', re: /\b(estou|esta|to|tou|fico|me sinto)\s+(muito |super |bem |meio |tao )?(ansios\w*|nervos\w*|preocupad\w*|apreensiv\w*|tens\w*|travad\w*|perdid\w*|inseguro|insegura)\b/, neg: true,
      r: ['Respira fundo um instante. Dá para ir por partes.', 'Isso acontece muito antes de prova, e costuma ser pior na véspera do que no dia.', 'Entendo. Tentar organizar o que falta em uma listinha ajuda a transformar “tudo” em “um pouco de cada vez”.'], q: [['É por causa de alguma prova ou entrega?', 's']] },
    { id: 'triste', re: /\b(estou|esta|to|tou|me sinto|andei)\s+(muito |meio |bem |um pouco |um pouquinho )?(triste|chatead\w*|pra baixo|desanimad\w*|down|mal|desmotivad\w*|abatid\w*|sozinh\w*|sem animo)\b|\bdia ruim\b|\bdia pesado\b/, neg: true, triste: true,
      r: ['Sinto muito que esteja assim. Quer me contar o que houve?', 'Poxa, dia ruim todo mundo tem. Se quiser desabafar, eu escuto.', 'Entendo. Você não precisa resolver tudo hoje.'], q: [['Quer desabafar ou prefere que eu te distraia um pouco?', 'l']] }
  ];

  function tratarEstado(n) {
    for (var i = 0; i < ESTADOS.length; i++) {
      var E = ESTADOS[i];
      if (!E.re.test(n)) continue;
      if (E.triste) S.tristes++;
      var partes = [pick('est:' + E.id, E.r)];
      var q = E.q[0], extra = null;
      if (E.triste && S.tristes >= 2) { partes.push('Se esses dias pesados estão se repetindo, vale conversar com alguém de confiança ou com o apoio da sua unidade. Você não precisa carregar isso sozinho.'); q = null; }
      else if (E.id === 'ansioso' || E.id === 'cansado') { var r = retomadaAcademica(); if (r && chance(0.4)) partes.push(r); }
      if (q && !S.perguntou && partes.join(' ').indexOf('?') < 0) { partes.push(q[0]); return R(partes, { id: 'estado:' + E.id, pend: { tipo: 'estado:' + E.id, q: q[1] } }); }
      return R(partes, { id: 'estado:' + E.id, pend: partes.join(' ').indexOf('?') >= 0 ? { tipo: 'estado:' + E.id, q: 's' } : null });
    }
    return null;
  }

  // resposta à pergunta que a FarmacIA fez sobre o estado
  function responderEstado(tipo, n) {
    var id = tipo.split(':')[1], pol = polaridade(n);
    if (SIM.test(n) && id === 'ansioso') return R([pick('ans-s', ['Imagino. Pelo menos agora você sabe o que está pesando.', 'Então vamos pensar por partes: qual é a parte que mais te preocupa?']), 'Quer que eu explique algum conceito da prova ou só desabafar mesmo?'], { id: 'estado:ansioso-s', pend: { tipo: 'estudo-ou-desabafo', q: 'l' } });
    if (id === 'tedio') {
      if (SIM.test(n)) return piada();
      if (/\bpiada\b/.test(n)) return piada();
      if (/\bcuriosidade\b/.test(n)) return curiosidade();
      if (/\b(conversar|papo|bater papo|so conversar)\b/.test(n)) return R([pick('conv', ['Fechado, papo livre. Me conta do seu dia.', 'Bora conversar então. Como foi o seu dia até agora?'])], { id: 'papo', pend: { tipo: 'dia', q: 'l' } });
    }
    if (id === 'triste') {
      if (/\b(desabafar|desabafo)\b/.test(n)) return R([pick('desab', ['Pode falar, eu escuto sem pressa.', 'Estou aqui. Pode soltar tudo do seu jeito.'])], { id: 'desabafo', pend: { tipo: 'desabafo', q: 'l' } });
      if (/\b(distrai\w*|distrair|animar|piada)\b/.test(n)) return piada();
    }
    return null;
  }

  /* ---------- sobre a FarmacIA ---------- */
  var SOBRE = [
    { id: 'humana', re: /\b(voce|vc)\s+(e|eh|seria)\s+(uma\s+)?(humana|pessoa|gente|robo|bot|ia|maquina|programa|real)\b|\b(tem alguem|ha alguem|tem gente)\b.*\b(ai|atras|digitando)\b|\b(e|eh)\s+(um |uma )?(robo|bot|humana|pessoa)\b/, r: ['Sou um programa, nada de gente digitando do outro lado. Respondo com regras e dados que rodam aqui no seu aparelho.', 'Não sou pessoa: sou um programa dentro do Planejador. A conversa de bate-papo eu faço aqui no aparelho mesmo.'] },
    { id: 'idade', re: /\b(quantos anos|qual (e )?(a )?sua idade|quando (voce )?nasceu|aniversario)\b.*\b(voce|vc|tem|teu|seu)\b|\b(voce|vc) (tem|faz) quantos anos\b/, r: ['Não tenho idade de verdade, mas sou bem recente: ainda estou em beta e aprendendo.', 'Idade é um conceito humano. Em versão de software, sou um beta cheio de energia.'] },
    { id: 'nome', re: /\b(qual (e )?(o )?(seu|teu) nome|como (voce )?(se chama|chama)|seu nome)\b/, r: ['Sou a <strong>FarmacIA</strong>, assistente dos alunos de Farmácia. E você, como prefere ser chamado?', 'Me chamo <strong>FarmacIA</strong>. Prazer!'] },
    { id: 'criador', re: /\b(quem (te |lhe )?(criou|fez|desenvolveu|programou|inventou)|quem e (o )?(seu )?(criador|dono|desenvolvedor)|quem esta por tras)\b/, r: ['Faço parte do Planejador Acadêmico, um app independente feito por e para estudantes de Farmácia da UFRJ. Não sou um sistema oficial da universidade.', 'Venho do Planejador Acadêmico, um projeto independente de estudantes de Farmácia. Não tenho ligação oficial com a UFRJ.'] },
    { id: 'dormir', re: /\b(voce|vc)\s+(dorme|come|bebe|sente|sonha|chora|ri|cansa|sente fome|sente sono|tem familia|tem amigos|tem sentimentos)\b/, r: ['Não durmo, não como e não me canso. Mas gosto de ouvir como é para você.', 'Eu sou um programa, então não vivo essas coisas, mas fico curiosa com a rotina de quem vive.'] },
    { id: 'gosta', re: /\b(voce|vc)\s+(gosta|curte|prefere|adora|ama)\s+(de |do |da |dos |das )?(.+)$/, r: null },
    { id: 'favorito', re: /\b(qual (e )?(a |o )?(sua |seu |teu |tua )?(cor|comida|musica|filme|serie|animal|livro|banda|jogo|esporte|materia|disciplina)\s*(favorit\w*|preferid\w*)|(sua|seu) (cor|comida|musica|filme|serie|animal|livro|banda|jogo|esporte)\s*(favorit\w*|preferid\w*))\b/, r: ['Se eu pudesse escolher, seria verde, cor de farmácia. E a sua?', 'Meu favorito é difícil de dizer: não vivo essas coisas. Mas curto a ideia de ouvir o seu.', 'Acho que a minha seria qualquer coisa que combine com jaleco. E a sua?'] },
    { id: 'elogio', re: /\b(voce|vc)\s+(e|esta|ta|ficou|esta ficando)\s+(muito |super |bem |tao )?(inteligente|legal|incrivel|fofa|demais|top|boa|otima|massa|esperta|simpatica|util|melhor)\b|\b(gostei de voce|te adoro|gosto de voce|arrasou|mandou bem|parabens pra voce|voce arrasa)\b/, r: ['Que fofo! Fico feliz que esteja ajudando.', 'Obrigada! Continuo aprendendo com o que vocês perguntam.', 'Valeu! Isso me dá ânimo para continuar melhorando.'] },
    { id: 'amor', re: /\b(te amo|eu te amo|amo voce|casa comigo|quer namorar|namora comigo|voce e linda)\b/, r: ['Que fofura! Fico feliz, mas sou só um programa: o seu carinho vale mais com quem está do seu lado.', 'Ahh, valeu! Sou só um assistente, mas torço mesmo pelo seu período.'] },
    { id: 'critica', re: /\b(voce|vc)\s+(e|esta|ta|foi)\s+(muito |super |tao |bem )?(burra|inutil|ruim|chata|besta|lerda|bobona|horrivel|pessima|travada)\b|\b(voce nao serve|que bot ruim|que ia ruim|nao ajuda|nao entende nada|nao sabe nada)\b/, r: ['Poxa, foi mal. Ainda estou em beta e erro mesmo. Me diz o que eu errei que eu tento de outro jeito.', 'Entendi a frustração. Me conta qual foi a resposta ruim que eu refaço com mais cuidado.'] },
    { id: 'conhece', re: /\b(voce|vc)\s+(me\s+)?(conhece|lembra de mim|sabe quem eu sou|lembra do que|se lembra)\b/, r: null },
    { id: 'sentido', re: /\b(o que voce acha de|qual (a )?sua opiniao (sobre|de)|o que voce pensa (de|sobre)) (.+)$/, r: null }
  ];
  function sobreBot(n) {
    for (var i = 0; i < SOBRE.length; i++) {
      var S1 = SOBRE[i], m = S1.re.exec(n);
      if (!m) continue;
      if (S1.id === 'gosta') {
        var obj = m[4] || '', t = temaDe(obj);
        if (/\b(estudar|farmac\w*|quimica|matematica|ajudar)\b/.test(obj)) return R([pick('g-ac', ['Gosto, sim: é basicamente o que eu faço. Mas sei que nem todo mundo é do time.', 'Gosto, e acho que faz parte de ser uma assistente de estudos.'])], { id: 'gosta' });
        if (t) return R([pick('g-t:' + t.id, t.opiniao), (!S.perguntou) ? t.q[0][0] : ''], { id: 'gosta:' + t.id, pend: !S.perguntou ? { tipo: 'tema', tema: t.id, q: t.q[0][1] } : null });
        return R([pick('g-x', ['Eu não vivo essas coisas, mas fico curiosa. E você, gosta?', 'Como programa, não tenho gosto de verdade. Mas me conta: o que te atrai nisso?'])], { id: 'gosta', pend: { tipo: 'livre', q: 'l' } });
      }
      if (S1.id === 'sentido') {
        var obj2 = m[m.length - 1] || '', t2 = temaDe(obj2);
        if (t2) return R([pick('op:' + t2.id, t2.opiniao)], { id: 'opiniao:' + t2.id });
        return null;
      }
      if (S1.id === 'conhece') {
        var g = S.gosta.length ? 'Pelo que você já me contou, você curte ' + S.gosta.slice(0, 3).map(esc).join(', ') + '.' : 'Ainda não sei muita coisa sobre você, só o que você contou nesta conversa.';
        return R([g, cfg.persistir ? 'Estou guardando só os assuntos e gostos que você cita (nunca as mensagens). Para apagar, diga “esquece tudo”.' : 'Eu não guardo isso entre uma visita e outra, a menos que você ligue a memória da conversa (“ativar memória da conversa”).'], { id: 'memoria' });
      }
      var res = pick('sb:' + S1.id, S1.r);
      var pend = (S1.id === 'favorito' || S1.id === 'nome') ? { tipo: 'livre', q: 'l' } : null;
      return R([res], { id: 'sobre:' + S1.id, pend: pend });
    }
    return null;
  }

  /* ---------- piadas e curiosidades ---------- */
  var PIADAS = [
    'Por que o químico não conta piada de sódio? Porque o Na é sempre ruim.',
    'Qual é o animal mais antigo? A zebra, porque é em preto e branco.',
    'Sabe por que o farmacêutico é ótimo em amizade? Porque ele sempre aceita uma boa interação.',
    'O comprimido disse para a cápsula: relaxa, a gente se dissolve com o tempo.',
    'Por que o ácido foi ao psicólogo? Porque tinha problema de pH em casa.',
    'Qual é o remédio preferido do professor? O que tem dose de paciência.',
    'O que o átomo disse para o outro? Tenho um elétron a menos, você pode me ajudar? Claro, estou positivo.',
    'Dizem que farmacêutico não erra a conta. Só erra se esquecer de mudar a unidade.',
    'Por que a enzima nunca se atrasa? Porque ela é um catalisador do tempo.',
    'Dois átomos de hidrogênio e um de oxigênio entram num bar. O bartender: hoje só água.',
    'Por que o estudante levou uma escada pra prova? Porque queria subir de nota.'
  ];
  var CURIOS = [
    'A palavra <strong>farmácia</strong> vem do grego <em>pharmakon</em>, que podia significar remédio e veneno ao mesmo tempo. A diferença, desde Paracelso, é a dose.',
    'A <strong>penicilina</strong> foi observada por Alexander Fleming em 1928, quando um mofo contaminou uma placa de cultura e matou as bactérias ao redor.',
    'O <strong>ácido acetilsalicílico</strong> (AAS) foi sintetizado em forma utilizável por Felix Hoffmann, na Bayer, em 1897. Seu ancestral vem da casca do salgueiro.',
    'A <strong>insulina</strong> começou a ser usada em pacientes por volta de 1922, depois do trabalho de Banting, Best e colaboradores.',
    'O termo <strong>placebo</strong> vem do latim e significa “agradarei”: é a substância sem ação farmacológica que também ensina muito sobre expectativa e dor.',
    'Quase todo remédio tem um nome químico, um nome genérico e um nome comercial. É por isso que o mesmo princípio ativo aparece com várias embalagens.',
    'A <strong>cafeína</strong> bloqueia receptores de adenosina, e é por isso que ela “espanta” o sono sem fornecer energia de verdade.',
    '<strong>Paracelso</strong>, no século XVI, já dizia que “a dose faz o veneno”. A frase é a base da toxicologia até hoje.'
  ];
  function piada() {
    return R([pick('piada', PIADAS)], { id: 'piada', pend: { tipo: 'outra-piada', q: 's' }, chips: [{ label: 'Outra piada', q: 'Conta outra piada' }, { label: 'Uma curiosidade', q: 'Me conta uma curiosidade' }] });
  }
  function curiosidade() {
    return R([pick('curio', CURIOS)], { id: 'curiosidade', pend: { tipo: 'outra-curio', q: 's' }, chips: [{ label: 'Outra curiosidade', q: 'Me conta outra curiosidade' }, { label: 'Uma piada', q: 'Conta uma piada' }] });
  }

  /* ---------- memória por comando ---------- */
  function comandoMemoria(n) {
    if (/\b(esquece|apaga|limpa|apague|esqueca|limpe)\b.*\b(tudo|conversa|memoria|o que (eu )?(falei|disse)|historico)\b|\besquece tudo\b/.test(n)) { limpar(); return R(['Pronto, apaguei o que eu tinha guardado desta conversa.'], { id: 'memoria:limpa', casual: false, semSalvar: true }); }
    if (/\b(ativa|ativar|liga|ligar|habilita|habilitar|quero)\b.*\bmemoria (da|de) conversa\b|\blembrar de mim\b.*\b(sempre|da proxima|depois)\b/.test(n)) { config({ persistir: true }); return R(['Memória da conversa ligada. Vou guardar só os <strong>assuntos e gostos</strong> que você citar, nunca o texto das mensagens. Para apagar, diga “esquece tudo”; para desligar, “desativar memória da conversa”.'], { id: 'memoria:on', casual: false }); }
    if (/\b(desativa|desativar|desliga|desligar|desabilita|desabilitar|para de lembrar|nao quero)\b.*\bmemoria (da|de) conversa\b/.test(n)) { config({ persistir: false }); return R(['Memória da conversa desligada, e apaguei o que estava guardado. Daqui em diante eu só lembro do que for dito nesta sessão.'], { id: 'memoria:off', casual: false, semSalvar: true }); }
    if (/\b(o que (voce )?lembra (de|sobre) mim|o que voce sabe (de|sobre) mim)\b/.test(n)) return sobreBot('voce me conhece');
    return null;
  }

  /* ---------- fechamento ---------- */
  var DESPEDIDA = /^(tchau|ate mais|ate logo|ate amanha|falou|fui embora|vou nessa|tenho que ir|preciso ir|vou dormir|boa noite pra voce|xau|tchauzinho|ate)( |$)/;

  // mensagem que traz intenção própria (piada, pergunta sobre a FarmacIA, estado de espírito, despedida, troca de assunto): não é "resposta" à pergunta pendente
  function explicita(n, pendTema) {
    if (/\b(piada|piadinha|curiosidade|fato curioso|vamos conversar|bora conversar)\b/.test(n) || DESPEDIDA.test(n) && toks(n).length <= 4) return true;
    for (var i = 0; i < SOBRE.length; i++) if (SOBRE[i].re.test(n)) return true;
    for (var j = 0; j < ESTADOS.length; j++) if (ESTADOS[j].re.test(n)) return true;
    var t = temaDe(n);
    if (t && pendTema && t.id !== pendTema && toks(n).length >= 3) return true;
    return false;
  }

  /* ---------- respostas a pendências ---------- */
  function emPendencia(n, original) {
    var P = S.pend, t = P.tema ? temaPorId(P.tema) : null, tk = toks(n);
    if (P.tipo === 'outra-piada' || P.tipo === 'outra-curio') {
      if (SIM.test(n)) return P.tipo === 'outra-piada' ? piada() : curiosidade();
      if (NAO.test(n)) return R([pick('ok-no', ['Beleza! Quando quiser outra, é só pedir.', 'Fechado. O estoque de piadas ruins está sempre cheio.', 'Tranquilo, sem pressão.'])], { id: 'fim-piada' });
      return null;
    }
    if (P.tipo.indexOf('estado:') === 0) { var re = responderEstado(P.tipo, n); if (re) return re; }
    if (P.tipo === 'estudo-ou-desabafo') {
      if (/\b(explic\w*|conceito|materia|estudar|revisar|ajud\w*)\b/.test(n)) return R(['Combinado. Me diz qual conceito ou conta é o problema que eu vou passo a passo.'], { id: 'estudo', chips: [{ label: 'Explicar um conceito', q: 'O que é farmacocinética?' }, { label: 'Fazer uma conta', q: 'Quanto é 20% de 500?' }] });
      if (/\b(desabaf\w*|conversar|so isso|papo)\b/.test(n)) return R([pick('des2', ['Pode soltar, eu escuto.', 'Tô aqui. Fala do seu jeito.'])], { id: 'desabafo', pend: { tipo: 'desabafo', q: 'l' } });
    }
    if (P.tipo === 'desabafo') {
      var parts = [pick('des3', ['Entendo. E isso vem de quando?', 'Faz sentido você estar assim. Obrigada por me contar.', 'Poxa, isso pesa. O que você acha que ajudaria agora?', 'Estou ouvindo. Pode continuar.'])];
      S.perguntou = false;
      return R(parts, { id: 'desabafo', pend: { tipo: 'desabafo', q: 'l' } });
    }
    if (P.tipo === 'dia') {
      var pl = polaridade(n);
      var msg = pl > 0 ? pick('dia+', ['Que bom! Dia bom é sempre bem-vindo.', 'Fico feliz. E o que fez dele um bom dia?']) : pl < 0 ? pick('dia-', ['Poxa, sinto muito. Quer contar o que pesou?', 'Dia assim cansa. Quer desabafar um pouco?']) : pick('dia0', ['Entendi. Conta mais, eu tenho tempo.', 'Hm, e o que foi mais marcante?']);
      return R([msg], { id: 'dia', pend: { tipo: pl < 0 ? 'desabafo' : 'livre', q: 'l' } });
    }
    if (P.tipo === 'tema' && t) {
      if (EUVC.test(n)) return R([pick('op:' + t.id, t.opiniao)], { id: 'opiniao:' + t.id, pend: null });
      if (P.q === 's') {
        if (SIM.test(n)) { var a = pick('s-s', ['Boa!', 'Que legal.', 'Ah, bacana.', 'Sim? Gostei.']); return seguirComPrefixo(t, a, n); }
        if (NAO.test(n)) { var b = pick('s-n', ['Tudo bem, cada um no seu ritmo.', 'Entendi.', 'Ah, tranquilo.', 'Sem problemas.']); return seguirComPrefixo(t, b, n); }
        if (TALVEZ.test(n)) return seguirComPrefixo(t, pick('s-t', ['Hm, depende do dia, né?', 'Entendo, às vezes sim, às vezes não.', 'Justo.']), n);
      }
      if (tk.length <= 3 && (CONT.test(n) || TALVEZ.test(n) || NAO.test(n))) return R([pick('sp', ['Sem pressa, pode pensar.', 'Se não lembrar agora, tudo bem.', 'Tranquilo, a gente volta nisso se bater a lembrança.'])], { id: 'tema:' + t.id });
      if (tk.length <= 12 && !/\?/.test(n)) return seguirAssunto(t, n, original, true);
    }
    if (P.tipo === 'livre') {
      if (EUVC.test(n)) return R([pick('euvc', ['Eu? Estou em ótima forma: sem prova, sem fila, só processador feliz. Mas me diz mais de você.', 'Eu vou bem, sou um programa tranquilo. Agora conta você.'])], { id: 'euvc', pend: { tipo: 'livre', q: 'l' } });
      var t2 = temaDe(n);
      if (t2) return seguirAssunto(t2, n, original, true);
    }
    return null;
  }
  function seguirComPrefixo(t, pre, n) {
    var A = setAssunto(t), partes = [pre], q = null;
    if ((S.seqPerg || 0) < 2 && (!S.perguntou || chance(0.3))) q = proximaPergunta(t);
    if (q) { partes.push(q[0]); return R(partes, { id: 'tema:' + t.id, pend: { tipo: 'tema', tema: t.id, q: q[1] } }); }
    var chips = [];
    if (A.prof >= 3 && t.ponte && !S.ponteDada[t.id] && chance(0.6)) { partes.push(t.ponte); S.ponteDada[t.id] = 1; if (t.chip) chips = [{ label: t.chip[0], q: t.chip[1] }]; }
    else if (chance(0.5)) partes.push(pick('abre2', ['Pode continuar, tô ouvindo.', 'E aí, tem mais coisa aí?']));
    return R(partes, { id: 'tema:' + t.id, chips: chips });
  }

  /* ---------- relatos soltos ---------- */
  var RELATO = /\b(eu )?(fui|vi|comi|fiz|joguei|assisti|ouvi|li|ganhei|perdi|conheci|encontrei|viajei|sai|cheguei|acordei|dormi|tive|passei|tirei|resolvi|comprei|testei|aprendi|descobri|esqueci|quebrei|achei|consegui|terminei|comecei|visitei|cozinhei)\b/;
  function relato(n) {
    if (!RELATO.test(n) || toks(n).length < 3) return null;
    var t = temaDe(n);
    if (t) return seguirAssunto(t, n, '', false);
    var r = pick('relato', ['Ah, é? Conta mais!', 'Opa, e como foi isso?', 'Hm, interessante. E aí, o que rolou depois?', 'Gostei. Quer detalhar?']);
    return R([r], { id: 'relato', pend: { tipo: 'livre', q: 'l' } });
  }

  /* ---------- entrada principal ---------- */
  function observarAcademico() {
    try { var t = M.contexto && M.contexto.topico && M.contexto.topico(); var r = t && t.rotulo ? String(t.rotulo) : ''; if (r) S.academico = r; } catch (_) {}
  }

  function responder(txt, fase) {
    var n = norm(txt), orig = String(txt || '');
    if (!n) return null;
    S.turnos++;
    observarAcademico();
    if (RISCO.test(n)) { S.pend = null; return null; }                  // risco: o fluxo de apoio do interpretador assume
    var cm = comandoMemoria(n);
    if (cm) return cm;
    var viva = pendAtiva(), A = assuntoAtivo();
    if (fase === 'cedo') {
      if (!viva && !A) return null;
      if (!mensagemLivre(n, true) && !(viva && toks(n).length <= 4 && !/\d/.test(n) && !ACAD.test(n))) { S.pend = null; return null; }
      var t0 = toks(n);
      if (explicita(n, viva && S.pend.tema)) { S.pend = null; S.perguntou = false; return null; }
      if (viva) { var rp = emPendencia(n, orig); if (rp) return rp; }
      if (t0.length <= 4 && A) {
        var tema = temaPorId(A.id);
        if (EUVC.test(n)) return R([pick('op:' + tema.id, tema.opiniao)], { id: 'opiniao:' + tema.id });
        if (CONT.test(n) && !/\?$/.test(orig.trim())) {
          var q = S.perguntou ? null : proximaPergunta(tema);
          if (q) return R([pick('c-r', ['Pois é.', 'Hm, né.', 'Mas me diz:']) + ' ' + q[0]], { id: 'cont', pend: { tipo: 'tema', tema: tema.id, q: q[1] } });
          return R([pick('c-q', ['Pois é.', 'Hm, né.', 'Sim, sim.']), pick('c-v', ['Fala mais, tô aqui.', 'Quer seguir nesse assunto ou mudar?', 'E o que mais?'])], { id: 'cont' });
        }
      }
      return null;
    }
    // fase 'tarde': assuntos do dia a dia (a pergunta pendente, se havia, foi abandonada: o assunto mudou)
    S.pend = null; S.perguntou = false;
    if (DESPEDIDA.test(n) && toks(n).length <= 4) {
      var nm = nome();
      return R([pick('bye', ['Até mais' + (nm ? ', ' + esc(nm) : '') + '! Foi bom conversar.', 'Tchau! Volte quando quiser, o papo continua.', 'Até a próxima. Bons estudos e bom descanso!'])], { id: 'despedida', casual: false });
    }
    if (!mensagemLivre(n, false) && !/\b(piada|curiosidade|memoria)\b/.test(n)) return null;
    if (/\b(piada|piadinha|me faz rir|conta algo engracado)\b/.test(n) && !/\b(sem graca|nao quero)\b/.test(n)) return piada();
    if (/\b(curiosidade|fato curioso|sabia que|me conta algo|me fala algo|me conta uma coisa|conta uma coisa|algo interessante)\b/.test(n)) return curiosidade();
    var sb = sobreBot(n); if (sb) return sb;
    var est = tratarEstado(n); if (est) return est;
    if (/\b(vamos conversar|bora conversar|quer conversar|conversa comigo|bater um papo|so quero conversar|quero papo|papo livre|fala comigo)\b/.test(n))
      return R([pick('papo', ['Bora! Como foi o seu dia até agora?', 'Fechado. Me conta: como você está hoje?', 'Vamos nessa. O que tem ocupado a sua cabeça?'])], { id: 'papo', pend: { tipo: 'dia', q: 'l' } });
    var t = temaDe(n);
    if (t && !/\?\s*$/.test(orig.trim())) {
      var r2 = retomadaAcademica(); var res = seguirAssunto(t, n, orig, false);
      if (r2 && S.turnos > 1 && chance(0.5) && !S.perguntou) res.html += p(r2);
      return res;
    }
    var rl = relato(n); if (rl) return rl;
    var Aq = assuntoAtivo();
    if (Aq && toks(n).length <= 8 && !/\?\s*$/.test(orig.trim()) && !SIM.test(n) && !NAO.test(n) && !CONT.test(n)) { var tq = temaPorId(Aq.id); if (tq) return seguirAssunto(tq, n, orig, true); }
    if (/^(como foi o seu dia|como foi seu dia|e o seu dia)\b/.test(n)) return R([pick('meudia', ['Meu dia é sempre igual: respondo perguntas e não pego trânsito. E o seu?', 'Tranquilo por aqui, sem prova nem fila. Como foi o seu?'])], { id: 'meudia', pend: { tipo: 'dia', q: 'l' } });
    return null;
  }

  // relato que nenhum motor entendeu: tenta continuar a conversa em vez de dizer "não consegui ligar"
  function livre(txt) {
    var n = norm(txt);
    if (!n || /\?\s*$/.test(String(txt).trim()) || !mensagemLivre(n, true)) return null;
    if (toks(n).length < 3) return null;
    var rl = relato(n); if (rl) return rl;
    var t = temaDe(n); if (t) return seguirAssunto(t, n, txt, false);
    return null;
  }

  var API = { versao: '1.0.0', responder: responder, livre: livre, config: config, limpar: limpar, reset: reset, estado: function () { return { turnos: S.turnos, assunto: S.assunto && S.assunto.id || null, pendente: S.pend && S.pend.tipo || null, gosta: S.gosta.slice(), persistir: cfg.persistir, recentes: S.recentes.length }; }, _seed: semente, _norm: norm, _TEMAS: TEMAS };
  root.FarmaConversa = API;
  M.conversa = API;
  // "novo chat" no app chama FarmaDialogo.reset(): a conversa livre acompanha, sem precisar mexer no farmacia.js
  try { var D = root.FarmaDialogo; if (D && D.reset && !D.reset._conversa) { var orig = D.reset; D.reset = function () { try { reset(); } catch (_) {} return orig.apply(this, arguments); }; D.reset._conversa = true; } } catch (_) {}
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
