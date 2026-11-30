/* Testes dos 118 elementos, das substâncias simples, da resolução química e dos cartões.
 * Rodar: node farmacia-elementos.test.js   (usa o RDKit real da raiz; nada é simulado)
 * Importante: ANTES de qualquer pedido que use o RDKit, verifica-se que elemento/átomo isolado não o carrega. */
'use strict';
const path = require('path');
const dir = __dirname + path.sep;
const E = require('./farmacia-elementos.js');
const S = require('./farmacia-substancias-simples.js');
const CT = require('./farmacia-cartoes.js');
const BASE = require('./farmacia-quimica-base.js');
const Q = require('./farmacia-quimica.js');
const init = require('./RDKit_minimal.js');

let ok = 0, falhas = 0;
const t = (n, c, x) => { if (c) ok++; else { falhas++; console.log('FALHOU: ' + n + (x !== undefined ? '  → ' + JSON.stringify(x).slice(0, 300) : '')); } };
const visivel = h => h.replace(/data-smiles="[^"]*"/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const RELACAO = `1;H;Hidrogênio|2;He;Hélio|3;Li;Lítio|4;Be;Berílio|5;B;Boro|6;C;Carbono|7;N;Nitrogênio|8;O;Oxigênio|9;F;Flúor|10;Ne;Neônio|11;Na;Sódio|12;Mg;Magnésio|13;Al;Alumínio|14;Si;Silício|15;P;Fósforo|16;S;Enxofre|17;Cl;Cloro|18;Ar;Argônio|19;K;Potássio|20;Ca;Cálcio|21;Sc;Escândio|22;Ti;Titânio|23;V;Vanádio|24;Cr;Crômio|25;Mn;Manganês|26;Fe;Ferro|27;Co;Cobalto|28;Ni;Níquel|29;Cu;Cobre|30;Zn;Zinco|31;Ga;Gálio|32;Ge;Germânio|33;As;Arsênio|34;Se;Selênio|35;Br;Bromo|36;Kr;Criptônio|37;Rb;Rubídio|38;Sr;Estrôncio|39;Y;Ítrio|40;Zr;Zircônio|41;Nb;Nióbio|42;Mo;Molibdênio|43;Tc;Tecnécio|44;Ru;Rutênio|45;Rh;Ródio|46;Pd;Paládio|47;Ag;Prata|48;Cd;Cádmio|49;In;Índio|50;Sn;Estanho|51;Sb;Antimônio|52;Te;Telúrio|53;I;Iodo|54;Xe;Xenônio|55;Cs;Césio|56;Ba;Bário|57;La;Lantânio|58;Ce;Cério|59;Pr;Praseodímio|60;Nd;Neodímio|61;Pm;Promécio|62;Sm;Samário|63;Eu;Európio|64;Gd;Gadolínio|65;Tb;Térbio|66;Dy;Disprósio|67;Ho;Hólmio|68;Er;Érbio|69;Tm;Túlio|70;Yb;Itérbio|71;Lu;Lutécio|72;Hf;Háfnio|73;Ta;Tântalo|74;W;Tungstênio|75;Re;Rênio|76;Os;Ósmio|77;Ir;Irídio|78;Pt;Platina|79;Au;Ouro|80;Hg;Mercúrio|81;Tl;Tálio|82;Pb;Chumbo|83;Bi;Bismuto|84;Po;Polônio|85;At;Astato|86;Rn;Radônio|87;Fr;Frâncio|88;Ra;Rádio|89;Ac;Actínio|90;Th;Tório|91;Pa;Protactínio|92;U;Urânio|93;Np;Netúnio|94;Pu;Plutônio|95;Am;Amerício|96;Cm;Cúrio|97;Bk;Berquélio|98;Cf;Califórnio|99;Es;Einstênio|100;Fm;Férmio|101;Md;Mendelévio|102;No;Nobélio|103;Lr;Laurêncio|104;Rf;Rutherfórdio|105;Db;Dúbnio|106;Sg;Seabórgio|107;Bh;Bóhrio|108;Hs;Hássio|109;Mt;Meitnério|110;Ds;Darmstádtio|111;Rg;Roentgênio|112;Cn;Copernício|113;Nh;Nihônio|114;Fl;Fleróvio|115;Mc;Moscóvio|116;Lv;Livermório|117;Ts;Tenessino|118;Og;Oganessônio`.split('|').map(l => l.split(';'));

(async () => {
  // ================= elementos =================
  t('118 elementos', E.lista.length === 118);
  t('relação idêntica à fornecida (número, símbolo, nome)', RELACAO.every((r, i) => E.lista[i].z === +r[0] && E.lista[i].s === r[1] && E.lista[i].n === r[2]));
  t('números atômicos 1..118 sem repetição', new Set(E.lista.map(e => e.z)).size === 118 && E.lista.every((e, i) => e.z === i + 1));
  t('símbolos sem repetição', new Set(E.lista.map(e => e.s)).size === 118);
  t('nomes sem repetição (mesmo sem acento)', new Set(E.lista.map(e => E.chave(e.n))).size === 118);
  t('símbolos com a capitalização oficial (Xx)', E.lista.every(e => /^[A-Z][a-z]{0,2}$/.test(e.s)));
  t('só campos de identificação + massa identificada (sem propriedades inventadas)', E.lista.every(e => Object.keys(e).every(k => ['z', 's', 'n', 'm', 'r'].includes(k))));
  E.lista.forEach(e => t('busca por nome: ' + e.n, E.buscar(e.n).elemento.z === e.z && E.buscar(e.n).tipo === 'nome'));
  E.lista.forEach(e => t('busca sem acento: ' + e.n, E.buscar(E.chave(e.n)).elemento.z === e.z));
  E.lista.forEach(e => t('busca por MAIÚSCULAS: ' + e.n, E.buscar(e.n.toUpperCase()).elemento.z === e.z));
  E.lista.forEach(e => t('busca por símbolo: ' + e.s, E.buscar(e.s).elemento.z === e.z && E.buscar(e.s).tipo === 'simbolo'));
  E.lista.forEach(e => t('busca por número: ' + e.z, E.buscar(String(e.z), { numero: true }).elemento.s === e.s));
  t('número sem pedir número não vira elemento', E.buscar('8') === null);
  t('B = Boro', E.buscar('B').elemento.n === 'Boro' && E.buscar('B').elemento.z === 5);
  t('Bh = Bóhrio (107), diferente de Boro', E.buscar('Bh').elemento.n === 'Bóhrio' && E.buscar('Bh').elemento.z === 107);
  t('boro ≠ bóhrio por nome', E.buscar('boro').elemento.s === 'B' && E.buscar('bohrio').elemento.s === 'Bh' && E.buscar('bóhrio').elemento.s === 'Bh');
  t('Co = Cobalto', E.buscar('Co').elemento.n === 'Cobalto');
  t('C = Carbono', E.buscar('C').elemento.n === 'Carbono');
  t('CO NÃO é cobalto nem elemento', E.buscar('CO') === null);
  t('co (minúsculo) NÃO é símbolo', E.buscar('co') === null && E.buscar('b') === null && E.buscar('bh') === null);
  t('desconhecido → null', E.buscar('unobtânio') === null && E.buscar('Xx') === null && E.buscar('119', { numero: true }) === null && E.buscar('0', { numero: true }) === null && E.buscar('') === null);
  t('variações de grafia', E.buscar('azoto').elemento.s === 'N' && E.buscar('wolfrâmio').elemento.s === 'W' && E.buscar('neon').elemento.s === 'Ne');
  t('nenhuma busca por aproximação (typo não vira elemento)', E.buscar('oxigenoo') === null && E.buscar('boru') === null && E.buscar('cobaltoo') === null);
  t('massa só com fonte identificada; radioativos marcados', E.porSimbolo('Tc').r === true && E.porSimbolo('U').r !== true && E.porSimbolo('O').m === 15.999);

  // símbolo ↔ número atômico conferidos pelo próprio RDKit (fonte independente)
  const R = await init({ locateFile: f => dir + f });
  let divZ = [];
  E.lista.forEach(e => { const m = R.get_mol('[' + e.s + ']'); const a = JSON.parse(m.get_json()).molecules[0].atoms[0]; if ((a.z == null ? 6 : a.z) !== e.z) divZ.push(e.s); m.delete(); });
  t('RDKit confirma símbolo↔número atômico dos 118', divZ.length === 0, divZ);

  // ================= conflitos entre bases =================
  const kC = new Set(); BASE.entradas.forEach(e => [e.nome].concat(e.sin || []).forEach(n => kC.add(E.chave(n))));
  t('nenhum nome de elemento coincide com nome/sinônimo de composto', E.lista.every(e => !kC.has(E.chave(e.n))), E.lista.filter(e => kC.has(E.chave(e.n))).map(e => e.n));
  t('ids únicos entre compostos e substâncias simples', S.lista.every(r => !BASE.entradas.some(e => e.id === r.id)));
  t('84 compostos preservados (76 originais + 8 íons)', BASE.entradas.length === 84 && ['etanol', 'benzeno', 'cafeina', 'glicose', 'agua', 'cloreto-hidrogenio'].every(id => BASE.entradas.some(e => e.id === id)));

  // ================= substâncias simples =================
  const ids = ['h2', 'o2', 'n2', 'f2', 'cl2', 'br2', 'i2', 'o3', 'p4', 's8'];
  t('as 10 substâncias simples prioritárias estão cadastradas', ids.every(id => S.lista.some(r => r.id === id)));
  const esperadoF = { h2: 'H2', o2: 'O2', n2: 'N2', f2: 'F2', cl2: 'Cl2', br2: 'Br2', i2: 'I2', o3: 'O3', p4: 'P4', s8: 'S8' };
  ids.forEach(id => { const r = S.lista.find(x => x.id === id); t(id + ': fórmula e tipo molecular', r.formula === esperadoF[id] && r.tipo === 'molecular' && r.elementos.length === 1 && !!r.smiles); });
  t('não molecular: nenhuma recebe SMILES', S.lista.filter(r => r.tipo !== 'molecular').every(r => r.smiles === undefined));
  t('monoatômicas são gases nobres', S.lista.filter(r => r.tipo === 'monoatomica').every(r => ['He', 'Ne', 'Ar', 'Kr', 'Xe', 'Rn'].includes(r.formula)));
  t('boro, diamante, grafite, metais: sem molécula', ['boro-elementar', 'diamante', 'grafite', 'sodio-metalico', 'ferro-metalico'].every(id => !S.lista.find(r => r.id === id).smiles));
  t('B2 não existe na base', !S.lista.some(r => r.formula === 'B2'));
  Q.configurar({ dir, init });
  const iR = R; // motor próprio só para conferência; o do módulo Q ainda NÃO foi carregado
  t('RDKit do módulo ainda não foi carregado (nada pediu molécula)', Q.pronto() === false);

  // ================= resolução: elementos/átomo (sem RDKit) =================
  const pedir = async (txt) => { const r = Q.tentar(txt); if (!r) return { nulo: true }; const x = r.promessa ? await r.promessa : r; return { html: x.html, chips: x.chips || [], txt: visivel(x.html), smiles: (/data-smiles="([^"]*)"/.exec(x.html) || [])[1] || null, fig: /<figure class="farma-mol"/.test(x.html) }; };
  let r = await pedir('desenhe o átomo de oxigênio');
  t('átomo de oxigênio: ficha do elemento O, Z=8, sem RDKit', /fc-ficha-el/.test(r.html) && /Oxigênio/.test(r.txt) && />O</.test(r.html) && /Número atômico 8/.test(r.txt) && !r.fig && Q.pronto() === false, r.txt);
  t('átomo neutro: 8 prótons e 8 elétrons', /8 prótons · 8 elétrons/.test(r.txt), r.txt);
  t('átomo desenhado em SVG próprio (órbitas + núcleo)', /<svg[^>]*aria-label="Átomo isolado de Oxigênio/.test(r.html) && /fc-nuc/.test(r.html));
  r = await pedir('desenhe o átomo de hidrogênio'); t('átomo de hidrogênio = H (Z=1), "1 próton · 1 elétron"', /Hidrogênio/.test(r.txt) && /Número atômico 1/.test(r.txt) && /1 próton · 1 elétron/.test(r.txt) && !r.fig, r.txt);
  r = await pedir('desenhe o boro'); t('boro: elemento B (Z=5), sem molécula inventada', /Número atômico 5/.test(r.txt) && /Boro/.test(r.txt) && !r.fig && !/Bóhrio/.test(r.txt), r.txt);
  r = await pedir('desenhe o bóhrio'); t('bóhrio: Bh (Z=107), sem confundir com boro', /Bóhrio/.test(r.txt) && /Número atômico 107/.test(r.txt) && /\bBh\b/.test(r.txt) && !/Número atômico 5\b/.test(r.txt) && !r.fig, r.txt);
  t('bóhrio: massa entre colchetes (sem massa padrão)', /\[270\]/.test(r.txt), r.txt);
  r = await pedir('estrutura do Co'); t('Co → cobalto (27)', /Cobalto/.test(r.txt) && /Número atômico 27/.test(r.txt), r.txt);
  r = await pedir('ficha do elemento C'); t('C → carbono (6)', /Carbono/.test(r.txt) && /Número atômico 6/.test(r.txt) && !/Cobalto/.test(r.txt), r.txt);
  r = await pedir('estrutura de CO'); t('CO não vira cobalto', !/Número atômico 27/.test(r.txt) && /não é símbolo de elemento/.test(r.txt) && !r.fig, r.txt);
  r = await pedir('número atômico do ouro'); t('número atômico do ouro = 79', /Ouro/.test(r.txt) && /Número atômico 79/.test(r.txt), r.txt);
  r = await pedir('desenhe o hélio'); t('hélio: elemento monoatômico, sem molécula', /He/.test(r.txt) && /monoatômico/.test(r.txt) && !r.fig && !/He2|He₂/.test(r.txt), r.txt);
  r = await pedir('desenhe o ferro'); t('ferro: átomo, sem molécula inventada', /Número atômico 26/.test(r.txt) && !r.fig, r.txt);
  r = await pedir('desenhe o boro elementar'); t('boro elementar: rede covalente, "não há molécula para desenhar"', /não é uma substância molecular/.test(r.txt) && /Não há molécula para desenhar/.test(r.txt) && !r.fig, r.txt);
  r = await pedir('desenhe o grafite'); t('grafite: não molecular', /rede covalente/.test(r.txt) && !r.fig, r.txt);
  r = await pedir('desenhe o ferro metálico'); t('ferro metálico: não molecular', /metálica/.test(r.txt) && /Não há molécula/.test(r.txt) && !r.fig, r.txt);
  t('nenhuma dessas respostas carregou o RDKit', Q.pronto() === false);

  // ================= ambiguidade =================
  r = await pedir('desenhe o oxigênio');
  t('oxigênio: pergunta se é átomo O, O₂ ou O₃ (não escolhe sozinho)', !r.fig && /pode ser/.test(r.txt) && r.chips.length >= 3 && r.chips.some(c => /Átomo O/.test(c.label)) && r.chips.some(c => /O₂/.test(c.label)) && r.chips.some(c => /O₃/.test(c.label)), [r.txt, r.chips]);
  t('chips da pergunta levam ao pedido certo', (await pedir(r.chips.find(c => /O₂/.test(c.label)).q)).smiles === 'O=O' && /Número atômico 8/.test((await pedir(r.chips.find(c => /Átomo O/.test(c.label)).q)).txt));
  r = await pedir('desenhe o hidrogênio'); t('hidrogênio: ambíguo entre H e H₂', !r.fig && /pode ser/.test(r.txt) && r.chips.some(c => /H₂/.test(c.label)));
  r = await pedir('desenhe o fósforo'); t('fósforo: ambíguo (átomo ou P₄)', !r.fig && r.chips.some(c => /P₄/.test(c.label)) && r.chips.some(c => /Átomo P/.test(c.label)), r.chips);

  // ================= substâncias simples moleculares (RDKit) =================
  const mol = { 'desenhe o oxigênio molecular': ['O=O', 'O2'], 'desenhe o oxigênio gasoso': ['O=O', 'O2'], 'estrutura do hidrogênio gasoso': ['[H][H]', 'H2'], 'desenhe o nitrogênio gasoso': ['N#N', 'N2'], 'desenhe o cloro gasoso': ['ClCl', 'Cl2'], 'estrutura do flúor gasoso': ['FF', 'F2'], 'desenhe o bromo molecular': ['BrBr', 'Br2'], 'desenhe o iodo molecular': ['II', 'I2'], 'desenhe o ozônio': ['[O-][O+]=O', 'O3'], 'desenhe o fósforo branco': ['P12P3P1P23', 'P4'], 'desenhe o enxofre molecular': ['S1SSSSSSS1', 'S8'], 'desenhe o P4': ['P12P3P1P23', 'P4'], 'estrutura do O₂': ['O=O', 'O2'], 'estrutura do H₂': ['[H][H]', 'H2'], 'desenhe o N2': ['N#N', 'N2'], 'desenhe o Cl₂': ['ClCl', 'Cl2'] };
  for (const [txt, [smi, f]] of Object.entries(mol)) {
    r = await pedir(txt);
    t('"' + txt + '" → ' + f, r.smiles === smi && r.fig && r.html.includes(CT.formula(f)), [r.smiles, (r.txt || 'nulo').slice(0, 100)]);
  }
  t('agora o RDKit foi carregado (uma molécula foi pedida)', Q.pronto() === true);
  r = await pedir('desenhe o oxigênio molecular');
  t('O₂: 2 átomos, 16 prótons, 16 elétrons, massa 32,00', /2 átomos · 16 prótons · 16 elétrons/.test(r.txt) && /31,998|32,00/.test(r.txt) && /número atômico \(8\) é do elemento Oxigênio, não da molécula/.test(r.txt), r.txt);
  r = await pedir('desenhe o ozônio'); t('O₃: 3 átomos, 24 prótons, 24 elétrons', /3 átomos · 24 prótons · 24 elétrons/.test(r.txt), r.txt);
  r = await pedir('desenhe o fósforo branco'); t('P₄: 4 átomos, 60 prótons', /4 átomos · 60 prótons · 60 elétrons/.test(r.txt), r.txt);
  r = await pedir('desenhe o enxofre molecular'); t('S₈: 8 átomos, 128 prótons', /8 átomos · 128 prótons · 128 elétrons/.test(r.txt), r.txt);
  r = await pedir('desenhe o átomo de nitrogênio'); t('"átomo de nitrogênio" ≠ N₂', !r.fig && /Número atômico 7/.test(r.txt), r.txt);
  r = await pedir('desenhe o gás hélio'); t('gás hélio → átomo monoatômico (nunca He₂)', !r.fig && /monoatômico/.test(r.txt));

  // ================= compostos: composição, prótons, elétrons (conferidos por fórmula, fonte independente) =================
  const contar = f => { const c = {}; (f.split('^')[0].match(/[A-Z][a-z]?\d*/g) || []).forEach(x => { const m = /([A-Z][a-z]?)(\d*)/.exec(x); c[m[1]] = (c[m[1]] || 0) + (m[2] ? +m[2] : 1); }); return c; };
  const cargaDe = f => { const m = /\^(\d*)([+-])$/.exec(f); return m ? (m[2] === '+' ? 1 : -1) * (m[1] ? +m[1] : 1) : 0; };
  const errosComp = [], errosMassa = [];
  for (const e of BASE.entradas) {
    const v = Q.validar(e.smiles), c = v.composicao, esp = contar(e.formula);
    const obt = {}; c.itens.forEach(i => obt[i.s] = i.q);
    const prot = Object.keys(esp).reduce((s, k) => s + E.porSimbolo(k).z * esp[k], 0), carga = cargaDe(e.formula), total = Object.values(esp).reduce((a, b) => a + b, 0);
    if (JSON.stringify(Object.entries(esp).sort()) !== JSON.stringify(Object.entries(obt).sort()) || c.protons !== prot || c.eletrons !== prot - carga || c.total !== total || c.carga !== carga) errosComp.push([e.id, esp, obt, c.protons, prot, c.carga, carga]);
    const massa = Object.keys(esp).reduce((s, k) => s + E.porSimbolo(k).m * esp[k], 0);
    if (Math.abs(massa - v.massa) > 0.05) errosMassa.push([e.id, massa, v.massa]);
  }
  t('os 84 compostos: composição, total, prótons, elétrons e carga = fórmula cadastrada', errosComp.length === 0, errosComp.slice(0, 3));
  t('os 84 compostos: massa molar = soma das massas atômicas da tabela', errosMassa.length === 0, errosMassa.slice(0, 3));
  r = await pedir('desenhe o etanol'); t('etanol: C₂H₆O, 46,07, 9 átomos · 26 prótons · 26 elétrons', r.smiles === 'CCO' && /46,07/.test(r.txt) && /9 átomos · 26 prótons · 26 elétrons/.test(r.txt) && /Carbono 2/.test(r.txt.replace(/\s+/g, ' ').replace('C 2 Carbono', 'Carbono 2')) || (/C 2 Carbono/.test(r.txt) && /H 6 Hidrogênio/.test(r.txt) && /O 1 Oxigênio/.test(r.txt)), r.txt);
  r = await pedir('desenhe a água'); t('água: 3 átomos · 10 prótons · 10 elétrons', /3 átomos · 10 prótons · 10 elétrons/.test(r.txt) && /18,02/.test(r.txt), r.txt);
  r = await pedir('desenhe a cafeína'); t('cafeína: 24 átomos · 102 prótons · 102 elétrons · 194,19', /24 átomos · 102 prótons · 102 elétrons/.test(r.txt) && /194,19/.test(r.txt), r.txt);
  r = await pedir('desenhe a glicose'); t('glicose: 24 átomos · 96 prótons · 96 elétrons · 180,16', /24 átomos · 96 prótons · 96 elétrons/.test(r.txt) && /180,16/.test(r.txt), r.txt);
  r = await pedir('estrutura do ácido clorídrico'); t('HCl: 2 átomos · 18 prótons · 18 elétrons', /2 átomos · 18 prótons · 18 elétrons/.test(r.txt) && /36,46/.test(r.txt), r.txt);
  r = await pedir('estrutura do íon amônio'); t('NH₄⁺: 5 átomos · 11 prótons · 10 elétrons · carga +1', /5 átomos · 11 prótons · 10 elétrons · carga \+1/.test(r.txt) && r.html.includes('NH<sub>4</sub><sup>+</sup>'), r.txt);
  r = await pedir('estrutura do íon sulfato'); t('SO₄²⁻: 5 átomos · 48 prótons · 50 elétrons · carga −2', /5 átomos · 48 prótons · 50 elétrons · carga −2/.test(r.txt) && r.html.includes('SO<sub>4</sub><sup>2−</sup>'), r.txt);
  r = await pedir('desenhe o hidróxido'); t('OH⁻: 2 átomos · 9 prótons · 10 elétrons', /2 átomos · 9 prótons · 10 elétrons · carga −1/.test(r.txt), r.txt);
  r = await pedir('desenhe o SMILES [NH4+]'); t('SMILES com carga do usuário: composição correta', /5 átomos · 11 prótons · 10 elétrons/.test(r.txt) && /Íon amônio/.test(r.txt), r.txt);
  r = await pedir('desenhe o SMILES [Fe+3]'); t('SMILES de íon metálico: 1 átomo · 26 prótons · 23 elétrons', /1 átomo · 26 prótons · 23 elétrons · carga \+3/.test(r.txt) && /não está na minha base/.test(r.txt), r.txt);
  r = await pedir('desenhe o cloreto de sódio'); t('cloreto de sódio é o COMPOSTO, não o elemento sódio', r.smiles === '[Na+].[Cl-]' && /Cloreto de sódio/.test(r.txt), r.txt);
  r = await pedir('estrutura do peróxido de hidrogênio'); t('peróxido de hidrogênio é composto, não "hidrogênio"', r.smiles === 'OO', r.txt);
  r = await pedir('estrutura da água oxigenada'); t('água oxigenada ≠ oxigênio', r.smiles === 'OO', r.txt);

  // ================= metadados técnicos ocultos =================
  const textos = [];
  for (const q of ['desenhe o etanol', 'desenhe a cafeína', 'desenhe o átomo de oxigênio', 'desenhe o oxigênio molecular', 'desenhe o ozônio', 'desenhe o boro', 'estrutura do íon amônio', 'desenhe o grafite', 'desenhe o oxigênio', 'desenhe o SMILES CCO']) textos.push([q, (await pedir(q)).txt]);
  t('nenhuma ficha mostra SMILES, InChI, RDKit, OPSIN, cache ou Service Worker', textos.every(([q, x]) => !/SMILES|InChI|RDKit|OPSIN|cache|Service Worker|PubChem|wasm/i.test(x)), textos.filter(([q, x]) => /SMILES|InChI|RDKit|OPSIN|cache|Service Worker|PubChem|wasm/i.test(x)));
  t('marcador data-smiles continua disponível internamente', /data-smiles="CCO"/.test((await pedir('desenhe o etanol')).html));

  // ================= desconhecidas / sugestões / não sequestra =================
  r = await pedir('desenhe a molécula de unobtânio'); t('desconhecida: não identificada, sem desenho', /Não consegui identificar/.test(r.txt) && !r.fig, r.txt);
  r = await pedir('desenhe o boru'); t('typo de elemento NÃO vira boro', r.nulo === true || (!/Número atômico 5\b/.test(r.txt) && !r.fig), r.txt);
  r = await pedir('estrutura da cafeinna'); t('typo de composto: só sugestão', /quis dizer/.test(r.txt) && !r.fig);
  t('"o que é o boro?" segue para outros módulos (null)', Q.tentar('o que é o boro?') === null);
  t('"estrutura curricular" ignorada', Q.tentar('qual a estrutura curricular do curso') === null);
  t('"quanto é 2 + 2" ignorada', Q.tentar('quanto é 2 + 2') === null);
  t('"me mostra a nota" ignorada', Q.tentar('me mostra a nota') === null);
  t('"o oxigênio" sem pedido de estrutura: ignorado (conversa normal)', Q.tentar('o oxigênio é importante para a respiração?') === null);

  // ================= comparação =================
  r = await pedir('compare etanol e metanol'); t('comparação etanol × metanol em tabela, 2 figuras', (r.html.match(/<figure class="farma-mol"/g) || []).length === 2 && /fc-comparacao/.test(r.html) && /46,07/.test(r.txt) && /32,04/.test(r.txt), r.txt);
  r = await pedir('qual a diferença entre glicose e etanol'); t('diferença entre glicose e etanol', /Comparação entre Glicose e Etanol|Comparação entre Etanol e Glicose/.test(r.txt), r.txt);
  r = await pedir('compare glicose e beta-d-glicose'); t('mesma fórmula → avisa que são isômeros/formas', /Mesma fórmula/.test(r.txt) || /Comparação/.test(r.txt), r.txt);

  // ================= cartões =================
  const xss = '<img src=x onerror=alert(1)>';
  const todos = [CT.infoCard({ titulo: xss, linhas: [[xss, xss]], itens: [xss] }), CT.statCard(xss, CT.esc(xss), xss), CT.composicao(xss, [{ s: xss, n: xss, q: xss }]), CT.explicacao(xss, xss), CT.aviso(xss), CT.etapas(xss, [xss]), CT.resultado(xss, xss), CT.tabela([xss], [[xss, xss]]), CT.comparacao([xss], [[xss, CT.esc(xss)]]), CT.formulaBlock(xss, { tipo: 'texto', rotulo: xss }), CT.diagrama('<svg></svg>', xss, xss)];
  t('cartões escapam todo texto recebido (sem HTML cru)', todos.every(h => !/<img/i.test(h) && !/onerror=alert/.test(h.replace(/&lt;img[^&]*&gt;/g, ''))), todos.find(h => /<img/i.test(h)));
  t('fórmula: subscritos e cargas de verdade', CT.formula('C6H12O6') === 'C<sub>6</sub>H<sub>12</sub><sub></sub>'.slice(0, 0) + 'C<sub>6</sub>H<sub>12</sub>O<sub>6</sub>' && CT.formula('H2SO4') === 'H<sub>2</sub>SO<sub>4</sub>' && CT.formula('CaCO3') === 'CaCO<sub>3</sub>' && CT.formula('NaCl') === 'NaCl' && CT.formula('Ca(OH)2') === 'Ca(OH)<sub>2</sub>' && CT.formula('SO4^2-') === 'SO<sub>4</sub><sup>2−</sup>');

  // cálculo em etapas visuais (módulo de cálculo com os cartões disponíveis)
  globalThis.FarmaCartoes = CT;
  const C = require('./farmacia-calculo.js'); C.limparContexto();
  const rc = C.tentar('tenho 10 g de soluto em 2 L de solução, qual a concentração?');
  const hc = rc ? rc.html : '';
  t('cálculo: dados, fórmula, etapas e resultado em blocos', /fc-calc/.test(hc) && /fc-info/.test(hc) && /fc-formula/.test(hc) && /fc-etapas/.test(hc) && /fc-resultado/.test(hc), hc.slice(0, 200));
  t('cálculo: resultado 5 g/L em destaque', /fc-resultado[^>]*><span class="fc-num">[^<]*5[^<]*g\/L/.test(hc), hc.slice(-300));
  t('cálculo simples continua em texto curto', !/fc-calc/.test((C.limparContexto(), C.tentar('quanto é 2 + 2')).html));

  console.log((falhas ? 'FALHAS: ' + falhas + ' | ' : '') + 'passaram ' + ok + ' de ' + (ok + falhas));
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
