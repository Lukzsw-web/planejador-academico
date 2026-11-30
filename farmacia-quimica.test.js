/* Testes da camada química da FarmácIA (RDKit.js + base local).  Rodar: node farmacia-quimica.test.js
 * Usa o RDKit_minimal.js/.wasm reais da raiz do projeto; nada é simulado. */
'use strict';
const path = require('path');
const dir = __dirname + path.sep;
const init = require('./RDKit_minimal.js');
const Q = require('./farmacia-quimica.js');
const BASE = require('./farmacia-quimica-base.js');

let ok = 0, falhas = 0;
function t(nome, cond, extra) {
  if (cond) ok++; else { falhas++; console.log('FALHOU: ' + nome + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}
// compara fórmulas pela contagem de cada elemento (a base usa a escrita convencional: NH3, HCl; o InChI usa a ordem de Hill)
function contar(f) { const c = {}; (f.match(/([A-Z][a-z]?)(\d*)/g) || []).forEach(x => { const m = /([A-Z][a-z]?)(\d*)/.exec(x); c[m[1]] = (c[m[1]] || 0) + (m[2] ? +m[2] : 1); }); return c; }
function mesmaFormula(a, b) { return JSON.stringify(Object.entries(contar(a)).sort()) === JSON.stringify(Object.entries(contar(b)).sort()); }
const perto = (a, b, tol) => Math.abs(a - b) <= tol;

(async () => {
  // singleton: o motor é inicializado uma única vez, mesmo com várias chamadas
  let inits = 0;
  Q.configurar({ dir, init: (o) => { inits++; return init(o); } });
  t('motor ainda não carregado antes do primeiro uso', Q.pronto() === false);
  const [m1, m2, m3] = await Promise.all([Q.carregar(), Q.carregar(), Q.carregar()]);
  t('motor carregado uma única vez', inits === 1 && m1 === m2 && m2 === m3, inits);
  await Q.carregar();
  t('chamada posterior reaproveita o motor', inits === 1 && Q.pronto());
  const R = m1;

  // ---- base: integridade ----
  const ids = new Set();
  let dup = 0, invalidos = [], keyErr = [], formErr = [];
  for (const e of BASE.entradas) {
    if (ids.has(e.id)) dup++; ids.add(e.id);
    const m = R.get_mol(e.smiles);
    if (!m || !m.is_valid()) { invalidos.push(e.id); if (m) m.delete(); continue; }
    const inchi = m.get_inchi(), key = R.get_inchikey_for_inchi(inchi);
    if (key !== e.inchikey) keyErr.push(e.id);
    const carga = JSON.parse(m.get_json()).molecules[0].atoms.reduce((t, x) => t + (x.chg || 0), 0);
    if (!e.smiles.includes('.') && carga === 0 && !mesmaFormula(inchi.split('/')[1], e.formula)) formErr.push([e.id, inchi.split('/')[1], e.formula]);
    m.delete();
  }
  t('base: ids únicos', dup === 0);
  t('base: todos os SMILES válidos no RDKit', invalidos.length === 0, invalidos);
  t('base: InChIKey gravado = recalculado pelo RDKit', keyErr.length === 0, keyErr);
  t('base: fórmula = fórmula do InChI (compostos não iônicos)', formErr.length === 0, formErr);
  t('base: ≥ 70 compostos', BASE.entradas.length >= 84, BASE.entradas.length);
  ['organica', 'inorganica', 'bioquimica', 'farmacia'].forEach(c =>
    t('base: categoria ' + c + ' presente', BASE.entradas.filter(e => e.cat.includes(c)).length >= 8));
  t('base: nenhum CID do PubChem inventado', BASE.entradas.every(e => !('cid' in e) && !('pubchem' in e)));

  // ---- os quatro obrigatórios: estrutura válida + desenho corresponde ----
  // contagens independentes (esperadas pela estrutura conhecida): [átomos pesados, ligações, fórmula, massa]
  const esperado = {
    etanol: [3, 2, 'C2H6O', 46.07],
    benzeno: [6, 6, 'C6H6', 78.11],
    cafeina: [14, 15, 'C8H10N4O2', 194.19],
    glicose: [12, 12, 'C6H12O6', 180.16]
  };
  for (const id of Object.keys(esperado)) {
    const e = BASE.entradas.find(x => x.id === id), [na, nb, f, mm] = esperado[id];
    const v = Q.validar(e.smiles);
    t(id + ': SMILES válido', v.valido === true, v);
    t(id + ': fórmula ' + f, v.formula === f, v.formula);
    t(id + ': massa ≈ ' + mm, perto(v.massa, mm, 0.02), v.massa);
    t(id + ': átomos pesados = ' + na, v.atomos === na, v.atomos);
    const svg = Q.desenhar(e.smiles);
    t(id + ': SVG gerado', typeof svg === 'string' && svg.indexOf('<svg') === 0 && svg.indexOf('<path') > 0);
    const atomos = new Set((svg.match(/atom-\d+/g) || [])).size, lig = new Set((svg.match(/bond-\d+/g) || [])).size;
    t(id + ': desenho tem ' + na + ' átomos', atomos === na, atomos);
    t(id + ': desenho tem ' + nb + ' ligações', lig === nb, lig);
    t(id + ': SVG sem script/evento', !/<script|onload|onclick|javascript:/i.test(svg));
  }
  // benzeno: 3 ligações duplas aromáticas desenhadas (6 ligações, 3 com traço duplo)
  const svgB = Q.desenhar('c1ccccc1');
  t('benzeno: anel de 6 ligações no desenho', new Set(svgB.match(/bond-\d+/g)).size === 6);
  // cafeína: heteroátomos N (4) e O (2) aparecem como rótulos coloridos (paleta N azul / O vermelho)
  const svgC = Q.desenhar('Cn1cnc2c1c(=O)n(C)c(=O)n2C');
  t('cafeína: traços azuis (N) e vermelhos (O) presentes', /stroke:#194CCC/i.test(svgC) && /stroke:#CC1919/i.test(svgC));

  // ---- estruturas inválidas: não desenha ----
  ['C(C', 'c1ccccc', 'Xx', 'CC(C)(C)(C)(C)C', 'C1CC', 'abc def', '', '[Na+', 'c1cccc1', 'N(=O)(=O)(=O)C']
    .forEach(s => {
      const v = Q.validar(s);
      t('inválido não é aceito: ' + JSON.stringify(s), v.valido === false, v);
      t('inválido não gera SVG: ' + JSON.stringify(s), Q.desenhar(s) === null);
    });
  t('SMILES longo demais é recusado', Q.validar('C'.repeat(Q.limites.smiles + 1)).valido === false);
  t('estrutura gigante é recusada', Q.validar('C'.repeat(Q.limites.atomos + 20)).valido === false);
  t('caracteres estranhos recusados', Q.validar('CC<script>').valido === false);

  // ---- cache de SVG ----
  t('desenho repetido vem do cache (mesma string)', Q.desenhar('CCO') === Q.desenhar('CCO'));

  // ---- identificação por InChIKey ----
  const idEt = Q.identificar(Q.validar('OCC'));
  t('SMILES "OCC" é reconhecido como etanol', idEt && idEt.tipo === 'igual' && idEt.entrada.id === 'etanol');
  const idAla = Q.identificar(Q.validar('CC(N)C(=O)O'));
  t('alanina sem estereoquímica: mesma constituição, não "igual"', idAla && idAla.tipo === 'constituicao' && idAla.entrada.id === 'alanina', idAla && idAla.tipo);
  t('estrutura fora da base não ganha nome', Q.identificar(Q.validar('CCCCCCCCCCCCCCCCCCCCCCCC')) === null);

  // ---- busca na base ----
  const b = (s) => Q.buscar(s);
  t('buscar: nome', b('Cafeína').itens[0].id === 'cafeina' && b('cafeina').tipo === 'exato');
  t('buscar: sinônimo inglês', b('glucose').itens[0].id === 'glicose');
  t('buscar: sinônimo popular', b('água oxigenada').itens[0].id === 'peroxido-hidrogenio');
  t('buscar: nome sistemático', b('propan-2-ol').itens[0].id === 'isopropanol');
  t('buscar: InChIKey', b('LFQSCWFLJHTTHZ-UHFFFAOYSA-N').itens[0].id === 'etanol');
  t('buscar: fórmula única', b('C2H6O').tipo === 'formula' && b('C2H6O').itens.length === 1);
  t('buscar: fórmula com isômeros da base devolve vários', b('C6H12O6').itens.length >= 2);
  t('buscar: erro de digitação vira SUGESTÃO, não resposta', b('cafeinna').tipo === 'sugestao' && b('cafeinna').itens[0].id === 'cafeina');
  t('buscar: inexistente → nenhum', b('xyzzonina').tipo === 'nenhum' && b('xyzzonina').itens.length === 0);
  t('buscar: vazio → nenhum', b('').tipo === 'nenhum');

  // ---- pedidos do chat ----
  const smilesDe = async (txt) => {
    const r = Q.tentar(txt);
    if (!r) return { nulo: true };
    const res = r.promessa ? await r.promessa : r;
    const m = /data-smiles="([^"]*)"/.exec(res.html);
    return { html: res.html, chips: res.chips, smiles: m ? m[1].replace(/&amp;/g, '&') : null };
  };
  const E = id => BASE.entradas.find(x => x.id === id).smiles;
  const casos = [
    ['estrutura do etanol', 'etanol'], ['desenhe a molécula de benzeno', 'benzeno'], ['estrutura da cafeína', 'cafeina'],
    ['me mostra a estrutura da glicose', 'glicose'], ['fórmula estrutural do ácido acetilsalicílico', 'aas'],
    ['desenha a estrutura química da aspirina por favor', 'aas'], ['molécula de água', 'agua'],
    ['estrutura da glicose de cadeia aberta', 'd-glicose-aberta'], ['como é a molécula do paracetamol?', 'paracetamol'],
    ['desenhe a molecula de CAFEINA', 'cafeina'], ['estrutura do acetato de etila', 'acetato-etila'], ['estrutura de C2H6O', 'etanol']
  ];
  for (const [txt, id] of casos) {
    const r = await smilesDe(txt);
    t('chat: "' + txt + '" → ' + id, r.smiles === E(id), r.smiles || r.nulo);
    if (r.html) t('chat: ficha visual sem metadados técnicos em "' + txt + '"', /fc-ficha/.test(r.html) && /fc-stats/.test(r.html) && !/RDKit|OPSIN|InChI|SMILES|cache|Service Worker|PubChem/i.test(r.html.replace(/data-smiles="[^"]*"/g, '')), r.html.slice(0, 200));
  }
  // não sequestra conversas que não são pedido químico
  ['qual a estrutura curricular do curso', 'estrutura de dados', 'o que é etanol', 'quanto é 2 + 2', 'desenhe um gato', 'oi tudo bem', 'qual a estrutura da grade', 'me mostra a nota']
    .forEach(txt => t('chat: ignora "' + txt + '"', Q.tentar(txt) === null || Q.tentar(txt).promessa === undefined && !/farma-mol/.test(Q.tentar(txt).html)));
  t('chat: "estrutura de dados" realmente ignorada', Q.tentar('estrutura de dados') === null);
  t('chat: "estrutura curricular" realmente ignorada', Q.tentar('qual a estrutura curricular do curso') === null);
  t('chat: "desenhe um gato" realmente ignorada', Q.tentar('desenhe um gato') === null);

  // substância desconhecida: diz que não identificou e NÃO desenha
  const nao = await smilesDe('desenhe a molécula de xyzzonina');
  t('desconhecida: sem figura', nao.smiles === null && /N[ãa]o consegui identificar/.test(nao.html) && !/<figure/.test(nao.html), nao.html);
  // erro de digitação: pergunta "quis dizer?", sem desenhar
  const sug = await smilesDe('estrutura da cafeinna');
  t('typo: sugere e NÃO desenha', sug.smiles === null && /quis dizer/.test(sug.html) && sug.chips.length >= 1 && /cafe/i.test(sug.chips[0].label), sug.html);
  // fórmula ambígua: lista, não escolhe sozinho
  const amb = await smilesDe('estrutura de C6H12O6');
  t('fórmula ambígua: lista opções sem desenhar', amb.smiles === null && amb.chips.length >= 2, amb.html);
  // SMILES do usuário
  const sOk = await smilesDe('desenhe o SMILES c1ccccc1');
  t('SMILES válido do usuário é desenhado', sOk.smiles === 'c1ccccc1' && /<h4 class="fc-nome">Benzeno/.test(sOk.html), sOk.html);
  const sBad = await smilesDe('desenhe o SMILES C(C');
  t('SMILES inválido: sem figura e com explicação', sBad.smiles === null && /não é uma estrutura química válida/.test(sBad.html) && !/<figure/.test(sBad.html), sBad.html);
  const sBad2 = await smilesDe('desenhe o smiles CC(C)(C)(C)(C)C');
  t('valência impossível: sem figura', sBad2.smiles === null && !/<figure/.test(sBad2.html));
  const sNovo = await smilesDe('estrutura do SMILES CCCCCCCCCCCCCCCCCCCCCCCC');
  t('SMILES válido fora da base: desenha mas não inventa nome', sNovo.smiles !== null && /não está na minha base/.test(sNovo.html), sNovo.html);
  const sCr = await smilesDe('smiles `OCC`');
  t('SMILES entre crases', sCr.smiles === 'OCC');
  // injeção: nada de HTML cru vindo do texto do usuário
  const inj = await smilesDe('desenhe a molécula de <img src=x onerror=alert(1)>');
  t('HTML do usuário é escapado', !inj.html || !/<img/i.test(inj.html), inj.html);

  console.log((falhas ? 'FALHAS: ' + falhas + ' | ' : '') + 'passaram ' + ok + ' de ' + (ok + falhas));
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
