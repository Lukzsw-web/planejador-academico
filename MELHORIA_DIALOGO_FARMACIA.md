# FarmácIA — camada de diálogo (intenção e memória de contexto)

## 1. Diagnóstico (reproduzido no chat real, antes de qualquer alteração)

| Mensagem | Resposta antiga | Causa |
|---|---|---|
| `desenha o átomo de ferro` → `agora o de ouro` | "Não consegui ligar … a um assunto que eu conheça" | Cada mensagem era lida sozinha. Não havia memória do **pedido** (só do assunto de conteúdo, em `M.contexto`). |
| História sobre estudar na biblioteca + "o que você acha?" | Resposta sobre o **SiBI** (bibliotecas da UFRJ) | O classificador por palavra-chave viu "biblioteca" e respondeu. Nada decidia antes *o que o aluno estava fazendo*. |
| "Prova na quinta e trabalho na sexta…" | Contato da **Secretaria de Graduação** | Mesma causa (palavras "prova"/"trabalho"). |
| "o que você acha disso tudo?" depois do relato | "Sobre qual assunto você quer saber?" | Sem memória do que foi contado. |
| `quanto é 20% de 500` → `e se for 30%?` | "Não consegui ligar" | Sem elipse numérica. |

O pior caso não era o "não entendi", e sim a resposta **confiante e errada**.

## 2. O que foi feito

**Novo: `farmacia-dialogo.js`** (≈20 KB, na raiz, carregado em `index.html` depois de `farmacia-interpretacao.js`; o Service Worker o guarda para uso offline sozinho, porque lê os `<script>` do `index.html`). 100% local, sem rede, sem custo.

1. **Memória curta de pedidos** (6 trocas / 30 min, só em memória; zera em "Nova conversa", como o resto do contexto).
2. **Elipse**: "agora o de ouro", "e a prata?", "faz o mesmo com o cobre", "mesma coisa pro sódio", "e se for 30%?". O pedido anterior é reescrito com o item trocado e entregue **aos mesmos motores de sempre** (química, conhecimento, cálculo). A resposta começa dizendo o que foi entendido ("Entendi como o pedido anterior, agora com Ouro.").
3. **Relato e pedido de opinião**: reconhece quando o aluno está contando algo (ou pedindo opinião) e **não** busca catálogo por palavra-chave. Responde com orientação de estudo curada (decorar × entender, acúmulo de provas, grupo × sozinho, virar a noite, procrastinação, estágio/IC/monitoria) ou, se não houver base, diz com honestidade o que falta. "o que você acha disso tudo?" retoma o último relato.
4. **IA online (opcional)**: no relato com opinião, a IA recebe um texto enxuto (≤ 480 caracteres, com a **pergunta final sempre inteira**) pelo **mesmo caminho de antes** (`orquestrador`): portões de risco, consentimento, cota e fallback local. Se a IA não puder responder, aparece a resposta local.
5. **Fallback melhor**: onde antes havia "não consegui ligar", agora, se há item reconhecido, aparece "Reconheci Ouro, mas não entendi o que você quer dele" com opções.

## 3. Salvaguardas (decisões deliberadas)

- **Nada é adivinhado**: só se troca um item por outro **reconhecido** nas bases locais (`FarmaElementos`, `FarmaQuimica.base`). Erro de digitação vira *sugestão* ("Você quis dizer Ouro?"), nunca aplicação. Número sem unidade com dois valores no pedido anterior (`e se for 600?`) **não** é aplicado.
- **Risco e saúde pessoal passam por fora**: mensagem com dose, "tomei", gravidez, sintomas etc. devolve `null` e segue o fluxo antigo, com os portões de segurança (comprovado no E2E).
- **Correção de segurança relacionada**: risco de vida (`PEDIDO_DE_VIDA`) agora recebe acolhimento/CVV 188 **mesmo quando a mensagem tem números** (antes a camada de gírias era ignorada nesses casos). Sofrimento "forte" só desvia quando a mensagem não tem números, para não engolir uma conta.
- Sem *lookbehind* em regex (quebraria Safari antigo); a base de itens é montada **na primeira necessidade**, não no carregamento da página.

## 4. Arquivos

| Arquivo | Mudança |
|---|---|
| `farmacia-dialogo.js` | novo |
| `farmacia-interpretacao.js` | chama a camada de diálogo; envoltório `preparar` guarda o pedido na memória; `esclarecer` aproveita o item reconhecido |
| `farmacia.js` | `ask()` aceita o relato com IA (reserva local), `finishNota` confirma o pedido, `reset`/`restaurar` zeram a memória |
| `index.html` | 1 linha `<script>` |
| `app.js` | `APP_VERSION` 0.5.5 → 0.5.6 (para os usuários receberem os arquivos) |
| `farmacia-dialogo.test.js`, `farmacia-dialogo.e2e.js` | testes |

Não alterados: `disciplinas.js`, `sw.js`, IDs, classes, `data-*`, chaves de armazenamento, regras acadêmicas.

## 5. Testes (rodados nesta sessão)

- Unitários: `farmacia-dialogo` **54/54**; os antigos seguem iguais: calculo 171, interpretacao 71, problemas 46, elementos 706, quimica 128 (0 falhas).
- E2E no chat real (Chrome): `farmacia-dialogo.e2e.js` **15/15**; `potencias-giria` 33/33; `quimica` 36/36; `elementos` 38/38; `katex` 36/36.
- As 26 frases de `farmacia-interpretacao.e2e.js` saem **idênticas** às gravadas antes da alteração.
- Comandos: `node farmacia-dialogo.test.js`; E2E com `python3 -m http.server 8765` + `node farmacia-dialogo.e2e.js`.

## 6. Limitações conhecidas (sem esconder)

- **A IA online não foi testada**: o ambiente desta sessão não alcança o Supabase. O caminho reaproveita o código existente (`forcarIA`), mas o comportamento com a IA ligada precisa ser conferido por você no aparelho.
- A Edge Function (`index.ts`) responde `FORA_DO_ESCOPO` para o que não for Farmácia/vida acadêmica. Uma história totalmente alheia (ex.: o cachorro) recebe a resposta local honesta, não uma conversa livre. Ampliar isso é decisão sua (custo, abuso, escopo) e exigiria mudar o `SISTEMA` da função e reimplantá-la.
- Sem IA, a "opinião" vem de **seis orientações de estudo escritas à mão**; fora delas o chat pede o ponto central da dúvida. Não é um modelo de linguagem.
- Elipse com **dois itens** ("agora o de ouro e o de prata") não é resolvida: segue o fluxo antigo.
- Não testado em Android real nem com o app offline.
- **Falha anterior, não tocada**: "Estou no 5º período … Quais disciplinas posso puxar?" responde só "Anotei: você está no 5º período" (o classificador antigo trata como `setperiod` e ignora a pergunta). Merece correção própria.
