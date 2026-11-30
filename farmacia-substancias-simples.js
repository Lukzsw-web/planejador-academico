/*
 * FarmácIA — Base de substâncias simples (offline)
 * FarmaSubstanciasSimples v1.0.0   (independente do RDKit e dos demais módulos)
 *
 * Substância simples = formada por átomos de UM só elemento. Nem toda substância simples é molecular:
 *   tipo 'molecular'     → molécula discreta; tem SMILES (validado pelo RDKit antes de ser desenhado);
 *   tipo 'monoatomica'   → o próprio átomo isolado (gases nobres); sem SMILES, a ficha usa o átomo;
 *   tipo 'rede-covalente'/'metalica' → estrutura extensa; NÃO há molécula para desenhar e NÃO há SMILES.
 *
 * Campos: id, nome, sin (sinônimos), formula, elementos (símbolos), tipo, smiles (só se molecular), fonte, obs.
 * fonte:
 *   'opsin+rdkit'  → o nome sistemático foi convertido pelo OPSIN 2.10.0 no mesmo SMILES (mesmo InChIKey no RDKit);
 *   'rdkit'        → válido no RDKit e com InChI coerente com a fórmula (P4: 4 átomos, 6 ligações; S8: anel de 8);
 *   'conceito'     → classificação de ensino (sem estrutura desenhável); não vem de ferramenta computacional.
 * Não cadastrar aqui estrutura molecular para sólidos metálicos ou redes covalentes.
 */
(function (root) {
  'use strict';
  var L = [
    { id: 'h2', nome: 'Hidrogênio gasoso', sin: ['dihidrogênio', 'hidrogênio molecular', 'gás hidrogênio', 'H2', 'H₂'], formula: 'H2', elementos: ['H'], tipo: 'molecular', smiles: '[H][H]', fonte: 'opsin+rdkit', obs: 'Molécula diatômica; é o gás mais leve.' },
    { id: 'o2', nome: 'Oxigênio gasoso', sin: ['dioxigênio', 'oxigênio molecular', 'gás oxigênio', 'O2', 'O₂'], formula: 'O2', elementos: ['O'], tipo: 'molecular', smiles: 'O=O', fonte: 'opsin+rdkit', obs: 'Molécula diatômica com ligação dupla; é o gás que respiramos (cerca de 21% do ar).' },
    { id: 'n2', nome: 'Nitrogênio gasoso', sin: ['dinitrogênio', 'nitrogênio molecular', 'gás nitrogênio', 'N2', 'N₂'], formula: 'N2', elementos: ['N'], tipo: 'molecular', smiles: 'N#N', fonte: 'opsin+rdkit', obs: 'Molécula diatômica com ligação tripla, muito estável; é o principal componente do ar.' },
    { id: 'f2', nome: 'Flúor gasoso', sin: ['diflúor', 'flúor molecular', 'gás flúor', 'F2', 'F₂'], formula: 'F2', elementos: ['F'], tipo: 'molecular', smiles: 'FF', fonte: 'opsin+rdkit', obs: 'Molécula diatômica; gás extremamente reativo.' },
    { id: 'cl2', nome: 'Cloro gasoso', sin: ['dicloro', 'cloro molecular', 'gás cloro', 'Cl2', 'Cl₂'], formula: 'Cl2', elementos: ['Cl'], tipo: 'molecular', smiles: 'ClCl', fonte: 'opsin+rdkit', obs: 'Molécula diatômica; gás tóxico e oxidante.' },
    { id: 'br2', nome: 'Bromo molecular', sin: ['dibromo', 'bromo líquido', 'Br2', 'Br₂'], formula: 'Br2', elementos: ['Br'], tipo: 'molecular', smiles: 'BrBr', fonte: 'opsin+rdkit', obs: 'Molécula diatômica; líquido avermelhado em condições ambientes.' },
    { id: 'i2', nome: 'Iodo molecular', sin: ['diiodo', 'iodo sólido', 'I2', 'I₂'], formula: 'I2', elementos: ['I'], tipo: 'molecular', smiles: 'II', fonte: 'opsin+rdkit', obs: 'Molécula diatômica; sólido escuro formado por moléculas I₂.' },
    { id: 'o3', nome: 'Ozônio', sin: ['ozonio', 'trioxigênio', 'gás ozônio', 'O3', 'O₃'], formula: 'O3', elementos: ['O'], tipo: 'molecular', smiles: '[O-][O+]=O', fonte: 'opsin+rdkit', obs: 'Molécula angular de três átomos de oxigênio; é uma forma alotrópica do oxigênio. A estrutura é representada com cargas formais (ressonância).' },
    { id: 'p4', nome: 'Fósforo branco', sin: ['tetrafósforo', 'fósforo molecular', 'P4', 'P₄'], formula: 'P4', elementos: ['P'], tipo: 'molecular', smiles: 'P12P3P1P23', fonte: 'rdkit', obs: 'Molécula P₄ com os quatro átomos nos vértices de um tetraedro; no desenho plano, cada átomo se liga aos outros três. É uma forma alotrópica do fósforo.' },
    { id: 's8', nome: 'Enxofre molecular', sin: ['octaenxofre', 'enxofre rômbico', 'ciclo-octaenxofre', 'S8', 'S₈'], formula: 'S8', elementos: ['S'], tipo: 'molecular', smiles: 'S1SSSSSSS1', fonte: 'rdkit', obs: 'Anel de oito átomos de enxofre (forma de "coroa" no espaço; aqui, desenho plano).' },
    // monoatômicas: a substância simples é o próprio átomo
    { id: 'he', nome: 'Hélio', sin: ['gás hélio'], formula: 'He', elementos: ['He'], tipo: 'monoatomica', fonte: 'conceito', obs: 'Gás nobre monoatômico: a substância simples é formada por átomos He isolados.' },
    { id: 'ne', nome: 'Neônio', sin: ['neon', 'gás neônio'], formula: 'Ne', elementos: ['Ne'], tipo: 'monoatomica', fonte: 'conceito', obs: 'Gás nobre monoatômico.' },
    { id: 'ar', nome: 'Argônio', sin: ['argon', 'gás argônio'], formula: 'Ar', elementos: ['Ar'], tipo: 'monoatomica', fonte: 'conceito', obs: 'Gás nobre monoatômico.' },
    { id: 'kr', nome: 'Criptônio', sin: ['cripton', 'gás criptônio'], formula: 'Kr', elementos: ['Kr'], tipo: 'monoatomica', fonte: 'conceito', obs: 'Gás nobre monoatômico.' },
    { id: 'xe', nome: 'Xenônio', sin: ['xenon', 'gás xenônio'], formula: 'Xe', elementos: ['Xe'], tipo: 'monoatomica', fonte: 'conceito', obs: 'Gás nobre monoatômico.' },
    { id: 'rn', nome: 'Radônio', sin: ['radon', 'gás radônio'], formula: 'Rn', elementos: ['Rn'], tipo: 'monoatomica', fonte: 'conceito', obs: 'Gás nobre monoatômico e radioativo.' },
    // não moleculares: sem SMILES, sem desenho molecular
    { id: 'boro-elementar', nome: 'Boro elementar', sin: ['boro sólido'], formula: 'B', elementos: ['B'], tipo: 'rede-covalente', fonte: 'conceito', obs: 'Sólido covalente de estrutura extensa (rede de átomos). Não existe molécula B₂ que represente o boro elementar.' },
    { id: 'diamante', nome: 'Carbono (diamante)', sin: ['diamante'], formula: 'C', elementos: ['C'], tipo: 'rede-covalente', fonte: 'conceito', obs: 'Rede covalente tridimensional de carbonos; não há molécula discreta.' },
    { id: 'grafite', nome: 'Carbono (grafite)', sin: ['grafite', 'grafita'], formula: 'C', elementos: ['C'], tipo: 'rede-covalente', fonte: 'conceito', obs: 'Camadas extensas de carbonos; não há molécula discreta.' },
    { id: 'silicio-elementar', nome: 'Silício elementar', sin: ['silício sólido'], formula: 'Si', elementos: ['Si'], tipo: 'rede-covalente', fonte: 'conceito', obs: 'Rede covalente extensa; não há molécula discreta.' },
    { id: 'sodio-metalico', nome: 'Sódio metálico', sin: ['sódio sólido'], formula: 'Na', elementos: ['Na'], tipo: 'metalica', fonte: 'conceito', obs: 'Metal: átomos unidos por ligação metálica em estrutura extensa.' },
    { id: 'ferro-metalico', nome: 'Ferro metálico', sin: ['ferro sólido'], formula: 'Fe', elementos: ['Fe'], tipo: 'metalica', fonte: 'conceito', obs: 'Metal: ligação metálica em estrutura extensa.' },
    { id: 'cobre-metalico', nome: 'Cobre metálico', sin: ['cobre sólido'], formula: 'Cu', elementos: ['Cu'], tipo: 'metalica', fonte: 'conceito', obs: 'Metal: ligação metálica em estrutura extensa.' },
    { id: 'ouro-metalico', nome: 'Ouro metálico', sin: ['ouro sólido'], formula: 'Au', elementos: ['Au'], tipo: 'metalica', fonte: 'conceito', obs: 'Metal: ligação metálica em estrutura extensa.' }
  ];
  root.FarmaSubstanciasSimples = { versao: '1.0.0', lista: L };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.FarmaSubstanciasSimples;
})(typeof window !== 'undefined' ? window : globalThis);
