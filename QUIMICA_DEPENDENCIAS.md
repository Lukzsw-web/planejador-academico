# Camada química da FarmácIA — dependências, licenças e limites

## O que foi adicionado (tudo na raiz)

| Arquivo | Função |
|---|---|
| `RDKit_minimal.js` / `RDKit_minimal.wasm` | Motor RDKit.js 2026.09.2 (102 KB + 7,4 MB; ~27 KB + ~2,4 MB comprimidos pelo GitHub Pages). Carregado **sob demanda**. |
| `farmacia-quimica.js` | Carregador (uma única vez), validação de SMILES, desenho SVG, busca na base, pedidos do chat, hidratação das figuras. |
| `farmacia-quimica-base.js` | Base local: 84 entradas (76 compostos + 8 íons/sais), com classe e resumo didático. |
| `farmacia-elementos.js` | Os 118 elementos (número atômico, símbolo, nome em PT), busca por nome/símbolo/número/sem acento; respeita maiúsculas (Co ≠ CO, B ≠ Bh). Massas atômicas vêm da tabela do RDKit (não são IUPAC abreviadas); sinalizador de elemento radioativo. |
| `farmacia-substancias-simples.js` | Substâncias simples (H₂, O₂, N₂, F₂, Cl₂, Br₂, I₂, O₃, P₄, S₈; He etc. monoatômicos; rede covalente e metálicas sem molécula inventada). |
| `farmacia-cartoes.js` | Componentes visuais reutilizáveis (cartões, fórmulas com sub/sobrescrito, tabelas, passos, avisos). Todo texto é escapado. |
| `farmacia-quimica.test.js`, `farmacia-quimica.e2e.js` | Testes (Node e navegador real). |
| `farmacia-quimica.opsin.js`, `farmacia-quimica.iupac.js` | Conferência da base com o OPSIN (só desenvolvimento; não são carregados pelo app). |

Alterações pontuais em arquivos existentes: `farmacia.js` (3 ganchos), `index.html` (5 `<script>`), `sw.js` (cache do motor), `farmacia.css` (blocos `.farma-mol` e `.fc-*`), `farmacia-ia.js` (sub/sup permitidos na restauração do histórico), `farmacia-calculo.js` (resultado em cartões quando disponíveis).

## Resolução de pedidos (v1.1)

elemento → átomo/substância simples → composto/íon (base) → RDKit → senão, explica o limite. Não há aproximação que troque um elemento por outro. Átomos isolados são desenhados por SVG próprio, **sem carregar o RDKit**. Pedidos ambíguos ("desenhe o oxigênio") geram pergunta; "oxigênio molecular" → O₂; "boro" → elemento B; "bóhrio" → Bh (107). SMILES, InChI, ids e detalhes técnicos **não aparecem** ao usuário.

## Como funciona

1. O texto do usuário passa por `FarmaQuimica.tentar()`, depois do motor de cálculo e antes do fluxo normal. Só assume a conversa quando é pedido de estrutura/SMILES (ex.: "estrutura da cafeína", "desenhe o SMILES c1ccccc1").
2. Nome → base local → SMILES. **O RDKit não conhece nomes**; sem entrada na base, a resposta é "não consegui identificar", nunca uma estrutura inventada. Erro de digitação gera só uma pergunta "você quis dizer…?".
3. O SMILES é validado pelo RDKit (`get_mol` + `is_valid`, limite de 300 caracteres e 120 átomos pesados). Inválido → explicação, **sem desenho**.
4. O SVG é gerado no aparelho. A mensagem guarda só `<figure class="farma-mol" data-smiles>`; o desenho é refeito ao exibir/restaurar (o histórico não guarda SVG).
5. Offline: o Service Worker guarda `RDKit_minimal.js/.wasm` na primeira vez que são usados (cache primeiro). Os módulos `farmacia-quimica*.js` entram no pré-cache da instalação (vêm do `index.html`).

## Desempenho

- Nada é baixado até o primeiro pedido químico. O `.wasm` **não** entra na instalação do Service Worker (para não pesar 7,4 MB no primeiro acesso).
- Motor inicializado uma vez por sessão (Promise reaproveitada); objetos do RDKit sempre liberados com `delete()`; cache de 24 SVGs.
- Medição em Node (máquina de desenvolvimento, **não** é Android): inicialização ≈ 83 ms; 76 desenhos ≈ 530 ms. Em celulares modestos a compilação do WebAssembly e o download inicial são o gargalo; **não medi em aparelho Android real**.

## Licenças (confira antes de redistribuir)

- **RDKit** — BSD 3-Clause (conhecimento geral; o arquivo recebido não traz o texto da licença). O `.wasm` embute bibliotecas de terceiros (ex.: Boost, InChI) — não verifiquei a lista completa.
- **OPSIN 2.10.0** — *não é distribuído com o app* (só uso em desenvolvimento). Os JARs recebidos trazem `META-INF/LICENSE.txt` Apache-2.0 das dependências empacotadas; a licença do próprio OPSIN não aparece neles. Pelo que sei é MIT, mas **não confirmei aqui**: verifique no repositório do OPSIN antes de incluir qualquer JAR no projeto.
- **KaTeX** — recebido, **não integrado** (fora do escopo desta etapa; MIT, conhecimento geral).
- **PubChem** — nenhum dado foi importado.

## OPSIN: avaliação

Não roda no navegador (Java), então **não pode** gerar nomes IUPAC → estrutura dentro do app de JavaScript puro. Uso adotado: conferência de build. `node farmacia-quimica.opsin.js <opsin-cli.jar>` converte os 68 nomes sistemáticos da base e compara o InChIKey (calculado no RDKit) com o SMILES gravado. Resultado desta entrega: **76 de 76 idênticos** (68 compostos + 8 íons com nome IUPAC; P₄ e S₈ conferidos por conectividade InChI no RDKit). Se um dia houver necessidade de nomes sistemáticos no navegador, o caminho seria pré-processar offline uma tabela nome→SMILES com o OPSIN e publicá-la como dado estático.

## PubChem: avaliação

Sem acesso de rede neste ambiente, **nenhum CID foi gravado** (seria inventar). Caminho recomendado, a fazer em máquina com internet: para cada `inchikey` da base, consultar `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/inchikey/<KEY>/cids/JSON`, gravar o CID só quando a consulta retornar, e conferir o SMILES devolvido. Importar o PubChem inteiro é inviável offline/no celular; subconjuntos curados (como esta base) são o formato adequado. Respeitar os termos de uso e as taxas de requisição do serviço.

## Limites conhecidos

- Sem visão de tabela periódica, sem gráficos de titulação/solubilidade ou diagramas de reação; respostas conceituais/FarmaProblemas seguem em texto.
- Massas atômicas: tabela do RDKit (valores convencionais), não a IUPAC com intervalos.
- Não medido em Android real.
- A base tem 84 entradas; fora dela, "não identificado". Crescer a base = acrescentar entradas em `farmacia-quimica-base.js` e conferir com os dois scripts/testes.
- Estereoquímica: onde a entrada não especifica (ex.: ibuprofeno, atenolol), a estrutura é plana e há nota no cartão.
- Sais/íons são desenhados como íons separados; HCl mostra a molécula (o ácido clorídrico é a solução aquosa).
- Primeiro uso exige internet (≈ 7 MB) para o motor entrar no cache; depois, offline. Sem isso a FarmácIA mostra nome/fórmula/SMILES e avisa que o desenho não está disponível.
- Se `RDKit_minimal.*` for atualizado, é preciso trocar `CACHE_NAME` em `sw.js` (arquivos do motor são cache primeiro).
- O desenho usa uma lâmina clara fixa (as cores de elemento do RDKit exigem fundo claro), inclusive no tema escuro.
