# Melhoria da lógica da FarmácIA — potências, passos e GIRO

## 1. Diagnóstico (causas reais, reproduzidas no chat real)

**Potências.** `3^3`, `3 elevado a 3`, `2 elevado a 10` e `5 ao quadrado` já calculavam, mas:
- `3³`, `5²`, `4³` falhavam: o tokenizador não conhecia sobrescritos; a frase caía no classificador de conteúdo e a resposta era "não consegui ligar…".
- `3 elevado ao cubo` e `três na terceira potência` falhavam: a cadeia de regras trocava "ao cubo" antes de "elevado a" (sobrava `^ ^`), e "terceira potência" não existia.
- O avaliador devolvia só um número. Não havia árvore, então a "explicação" era o texto da conta reescrito (`root(2, 9) = 3`, `3 ^ 3 = 27`) e **nenhum passo era mostrado**: a explicação não podia, por construção, refletir o cálculo.

**GIRO.** O cadastro (`ABREV`, com `mds`, `vlw`, `blz`…) só era aplicado dentro de `FarmaMod.norma.analisar` (farmacia-ia.js). `FarmaGirias.normalizar` — a função pública que a camada de interpretação consulta — **não aplicava o cadastro** (só letras repetidas e algumas frases). Resultado: `FarmaInterp.preparar("mds")` via "mds"; o chat decidia pela camada que não via o cadastro e respondia "não consegui ligar". Além disso:
- mensagens com números ("MDS quanto é 3 elevado a 3?") nunca passavam pela camada de gírias, e o motor de cálculo recebia "mds quanto é…" (resíduo de letras ⇒ "não é conta");
- a camada de gíria estava anterior ao cálculo, mas o cálculo recebia o texto bruto (`q`), não o texto limpo.

## 2. O que mudou

| Arquivo | Mudança |
|---|---|
| `farmacia-calculo.js` | Parser reescrito para produzir **AST**; um único executor (`calcular`) e um redutor passo a passo (`explicarAst`) que usa os mesmos nós. Potências: sobrescritos, "elevado a/ao quadrado/ao cubo", ordinais ("terceira potência"), `elevado a 1/2`. Passos com motivo da ordem. 0⁰ indeterminado. Verbos ("soma 5 com 10", "subtrai 3 de 10"). Número misto. Regra de três com unidades e inversa com agentes; percentuais sucessivos; decimal→fração exata; "por que multiplicou primeiro?" a partir da conta anterior. |
| `farmacia-girias.js` | `normalizar` agora consulta o **cadastro** (exato, letras repetidas, letras trocadas — só para chaves com 3+ letras). Novos: `ABREV` exposto, `registrar`, `separar` (reação + pedido, sobre o texto original), `slk`, `kd`. `module.exports` para testes. |
| `farmacia-interpretacao.js` | Usa `separar` quando há números: devolve `corpo`. Risada como sinal (`mds kkkk` = surpresa + risada). Agradece + entendeu. Surpresa reconhece "sem palavras". |
| `farmacia.js` | `ask()` passa `corpo` (texto sem a reação) ao motor de cálculo e ao classificador. |

Nada em `disciplinas.js`, IDs, classes, `data-*` ou chaves de armazenamento foi alterado.

## 3. Como os módulos se falam agora
`ask()` → `FarmaInterp.preparar` (normaliza via **FarmaGirias/cadastro**; separa reação+pedido; resposta social ou `corpo`) → `FarmaProblemas`/`FarmaCalculo.tentar(corpo)` (AST → valor → passos da mesma AST) → classificador antigo → orquestrador. Uma reação (mds, slk, kkkk) nunca impede o cálculo.

## 4. Testes
Ver `TESTES` abaixo; comandos: `node farmacia-calculo.test.js`, `node farmacia-interpretacao.test.js`, `node farmacia-problemas.test.js`, `node farmacia-potencias.test.js`, `node farmacia-giria.test.js`; E2E: servidor `python3 -m http.server 8765` + `node farmacia-potencias-giria.e2e.js`.

## 5. Limitações conhecidas
- Aritmética de expressões é em ponto flutuante (exibida com ≤12 dígitos); frações exatas só nos casos tratados por `solFracoes` (`a/b op c/d`) e decimal→fração. `(1/2)^2` sai como 0,25, não 1/4.
- Regra de três composta continua pedindo os dados organizados (não resolve sozinha).
- `slk` foi registrado como "sem palavras" (sentido depende do contexto; não há como saber o sentido real do usuário).
- O sentido de gírias fora do cadastro não é adivinhado: a FarmácIA pede esclarecimento.
- "o que é ph" ainda cai em "Absorção de fármacos" (base local não tem pH); problema anterior, não tocado.
- Não testado: aparelho Android real; modo offline simulado; Edge Function do Supabase não está no repositório.
- Para os usuários receberem os arquivos novos, a versão em `app.js` (APP_VERSION) precisa ser incrementada ao publicar.
