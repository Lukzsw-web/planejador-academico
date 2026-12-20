# FarmácIA: avaliação de LLM local (WebLLM, Transformers.js, ONNX Runtime Web, WebGPU, WASM)

Estado: **análise técnica, não benchmark.** Nenhum modelo foi baixado nem executado. O ambiente de desenvolvimento não tem rede para registries/CDNs, nem GPU, nem celular. Números de tamanho e velocidade abaixo são **ordens de grandeza de conhecimento geral, não medidas deste projeto**, e devem ser tratados como hipóteses a confirmar em aparelho real.

## O que foi realmente medido (Chrome 158 headless, Linux, 2 threads, 8 GB)

| Item | Resultado |
|---|---|
| WebAssembly / WASM SIMD / Web Workers / IndexedDB | disponíveis |
| WebGPU (`navigator.gpu`) | **ausente** (mesmo com `--enable-unsafe-webgpu`) |
| `SharedArrayBuffer` / `crossOriginIsolated` | **falso**. O GitHub Pages não envia COOP/COEP, então WASM multithread não é possível em produção |
| Cache API | funciona em origem segura (localhost/https) com o service worker do app |

Consequência direta: em produção (GitHub Pages) um LLM no navegador só tem duas rotas, **WebGPU** (se o aparelho/navegador tiver) ou **WASM de 1 thread** (lento).

## Opções (análise)

| Opção | Caminho | Pontos fortes | Limites para este projeto |
|---|---|---|---|
| WebLLM (MLC) | WebGPU | Melhor velocidade quando há GPU; cache dos pesos em Cache API/IndexedDB | Exige WebGPU (Chrome Android recente com GPU compatível; muitos aparelhos de entrada não têm). Modelos pequenos q4 têm centenas de MB a ~1 GB; carga inicial pesada em RAM |
| Transformers.js + ONNX Runtime Web | WebGPU ou WASM | Roda sem WebGPU; modelos pequenos (centenas de milhões de parâmetros) | Em WASM de 1 thread a geração tende a poucos tokens/s em celular de entrada; biblioteca + modelo = dezenas a centenas de MB |
| wllama / llama.cpp WASM | WASM | Sem WebGPU | Mesma limitação de 1 thread sem isolamento cross-origin |
| Servidor próprio de inferência | rede | Fora do escopo: viola "100% local, sem serviços externos, sem custo" |

## Qualidade: o risco real

- Modelos que cabem em celular (≲1–2 B parâmetros, quantizados) têm português fraco e **alucinam com confiança**. Num app de Farmácia isso significa possíveis erros de dose, interação ou pré-requisito. Isso colide com o princípio do projeto ("não inventar", integridade acadêmica, dados oficiais como fonte da verdade).
- Portanto, mesmo que viável, um LLM local só poderia ser usado para **conversa de bate-papo** e jamais para conteúdo acadêmico, cálculo, grade ou medicamento, que continuam nos motores determinísticos.

## Decisão

1. **Motor padrão (entregue): conversa por regras e memória, 100% local, ~52 KB de JS (sem minificar), sem download, funciona offline e em celular de entrada** (`farmacia-conversa.js`). Resolve o critério pedido (lembrar assunto, resposta curta, continuidade, sem repetir) sem custo de RAM/bateria.
2. **LLM local: não incluído nesta entrega.** Motivos: (a) não pode ser testado aqui, e o projeto proíbe declarar como funcionando o que não foi validado; (b) sem WebGPU na maioria dos aparelhos-alvo, a experiência seria lenta; (c) risco de alucinação em domínio de saúde; (d) exigiria carregar bibliotecas/modelos de CDN, fora da política de offline-first sem decisão sua.
3. **Se quiser avançar, o desenho seguro é:** opt-in explícito (nunca automático); detecção de `navigator.gpu`, `navigator.deviceMemory` e `navigator.storage.estimate()` antes de oferecer; download com barra de progresso e cancelamento, guardado em Cache API; execução em Web Worker; modelo só para bate-papo, atrás do mesmo portão `mensagemLivre()` que já impede interceptar conteúdo, e sempre com o motor atual como reserva. O ponto de encaixe natural é depois de `FarmaConversa.responder(..., 'tarde')` devolver `null` para um relato livre. Antes de qualquer decisão, medir em 2–3 aparelhos Android reais (tempo de carga, tokens/s, RAM, temperatura/bateria).

## Armazenamento escolhido para a memória

`localStorage`, não IndexedDB: o que se guarda (assuntos e gostos citados, menos de 1 KB) é pequeno e síncrono; IndexedDB só acrescentaria assincronia e complexidade. Desligada por padrão; liga/desliga por comando no chat ("ativar memória da conversa" / "desativar memória da conversa" / "esquece tudo") ou por `FarmaConversa.config({persistir:true})`. Nunca grava o texto das mensagens.
