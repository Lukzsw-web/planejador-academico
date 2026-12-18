# FarmácIA: leitura de imagens e letras alongadas (v0.5.7 → v0.5.8)

## 1. Leitura de imagens (OCR no próprio aparelho)
**É possível, com limites.** A FarmácIA agora lê o **texto** de fotos e prints (enunciados, slides, anotações impressas) e responde como se o aluno tivesse digitado. A foto nunca sai do aparelho.

- Motor: Tesseract.js 5.1.1 (Apache 2.0), compilado a partir do código oficial; modelo de português `por.traineddata` (tessdata_fast). Licenças em `LICENSE-TESSERACT.txt`.
- Carga sob demanda (mesmo padrão do RDKit): ~6 MB baixados só na primeira imagem; depois ficam no cache do Service Worker e funcionam **offline**. Não pesam no primeiro acesso.
- Fluxo (`farmacia-ocr.js`, integrado em `ask()` de `farmacia.js`): imagem → ajuste (escala, orientação EXIF) → leitura direta → se a confiança for baixa **ou a iluminação for muito desigual (sombra)**, segunda leitura com correção de sombra/fundo escuro → fica a melhor.
- Qualidade: confiança ≥ 70 → usa; abaixo → mostra o texto lido e pede confirmação ("Usar este texto"); só ruído / sem texto / rede / formato / tempo → mensagem honesta. Até 3 imagens por envio.
- O texto lido aparece num bloco "Li na imagem" com aviso para conferir números e símbolos.

### Limitações (sem esconder)
- Lê só texto impresso. **Não entende desenhos, diagramas, estruturas de moléculas ou fotos.** Letra manuscrita é ruim.
- Confusões típicas de OCR: `C6H12O6` pode sair `C6H1206`; `NaCl` como `Nacl`. Por isso o aviso de conferência.
- Texto girado de lado não é endireitado automaticamente. HEIC não é suportado pelo navegador em geral.
- Em celular modesto a leitura leva alguns segundos (no desktop, 0,3–3 s; densos até ~7 s); se a primeira passada demorar >20 s, a segunda é pulada.
- Texto lido pode ser enviado à IA online **somente** pelo fluxo de consentimento que já existia.
- Substituir qualquer arquivo `tesseract-*`/`por.traineddata` exige trocar o nome ou o `CACHE_NAME` (são cache-primeiro).
- Só foram testadas imagens sintéticas (enunciado, foto com sombra e rotação, slide escuro, vazio, borrada) e duas imagens do repositório, em Chrome desktop. **Não foi testado em Android real.**

## 2. Letras alongadas, caixa e erro de digitação
`ooooooooooi`, `oiiiiiiii`, `OIII`, `oii`, `ooi` → todos lidos como `oi`; idem `obrigadoo`, `bommm diiia`, `tudo beeem`, `o que éééé ATPPP`.
- 3+ repetições já eram resumidas pela camada de gírias; faltavam as repetições **em dobro** (`oii`, `ooi`, `obrigadoo`) e três pontos onde a mensagem não passava pela normalização (classificador de `farmacia.js`, orquestrador `farmacia-ia.js`, busca de material).
- `alongamento()` (em `farmacia-interpretacao.js`) só reduz se a palavra **não existe como está** e a versão reduzida está num léxico curto de palavras conhecidas. `carro`, `massa`, `passo`, `arroz`, `mm` etc. nunca são alteradas.
- Aplicada em: `farmacia-interpretacao.js`, `farmacia-dialogo.js`, `farmacia.js` (classificador), `farmacia-ia.js` (análise e consulta).
- Mudança de teste: `OIIII` normalizava para `oii`; agora para `oi` (`farmacia-interpretacao.test.js`).

## 3. Correções no caminho
- Sombra forte: a leitura direta chegava a 93% de confiança lendo só a metade clara; agora a desigualdade de iluminação (razão p95/p5 do fundo, ≥ 1,5; imagens de teste: 1,0–1,29 normais, 2,68–2,76 com sombra) dispara a segunda passada.

## 4. Testes executados (todos nesta sessão)
Unitários: cálculo 171, interpretação 94, problemas 46, elementos 706, química 128, diálogo 54, OCR 25: 0 falhas.
E2E no navegador (Chrome): diálogo 15, potências/gíria 33, química 36, elementos 38, KaTeX 36, **alongamento 17**, **OCR 27** (inclui falha de rede e offline real com Service Worker): 0 falhas. As 26 frases de `farmacia-interpretacao.e2e.js` saem idênticas à linha de base. `disciplinas.js` intacto.

## 5. Arquivos
Novos: `farmacia-ocr.js`, `farmacia-ocr.test.js`, `farmacia-ocr.e2e.js`, `farmacia-alongamento.e2e.js`, `tesseract-ocr.min.js`, `tesseract-ocr-worker.min.js`, `tesseract-core-lstm.wasm.js`, `tesseract-core-simd-lstm.wasm.js`, `por.traineddata`, `LICENSE-TESSERACT.txt`, este documento.
Alterados: `farmacia.js`, `farmacia.css`, `farmacia-interpretacao.js`, `farmacia-interpretacao.test.js`, `farmacia-dialogo.js`, `farmacia-ia.js`, `index.html`, `sw.js`, `app.js` (0.5.7).

---

# v0.5.8: OCR adaptativo, validação e revisão técnica da v0.5.7

## 4. Revisão técnica da v0.5.7 (Service Worker, testes, CI)
**Erro meu, registrado:** o zip anterior foi montado sobre um clone desatualizado e sobrescreveu o `sw.js` mais novo (com fila de instalação, timeout e tentativas). Esta entrega parte do repositório no commit 3a62a7c.
- `sw.js`: `FIXED_SHELL` sem `icon-maskable-512.png` (não existe) e **sem** RDKit, KaTeX, mhchem, pdf-lib, JSZip. Esses arquivos e o Tesseract são guardados no 1º uso (cache-primeiro, só resposta HTTP 200, nunca 206). Os 20 fontes KaTeX + `katex.min.js/css` + mhchem são completados em segundo plano quando qualquer arquivo KaTeX é pedido pela 1ª vez.
- Instalação robusta: tempo-limite por arquivo (12 s; 25 s para pdf/webp/wasm), 2 tentativas, concorrência 4, rodada final de recuperação sequencial (40 s). Falha em `index.html`, manifest ou scripts do index aborta; fontes, imagens e PDF opcionais só registram log.
- `offline-shell.test.js` reescrito: valida a estratégia sob demanda e executa o `sw.js` real em `vm` com cache/fetch simulados (instalação sem libs pesadas, arquivo opcional que nunca responde, retry, recuperação, crítico que trava, 1º uso e depois offline, 206 não guardado, KaTeX completo). Testado por mutação: ícone inexistente, RDKit no shell, sem timeout e sem retry são todos detectados.
- `offline-shell.e2e.js` (novo): Chrome + Service Worker reais; cache inicial sem libs pesadas; 1º uso de KaTeX, pdf-lib, JSZip, RDKit; novo carregamento offline. Falha contra o `sw.js` antigo e passa com o novo.
- CI (`testes-farmacia.yml`): sintaxe de todos os `*.js`; unitários incluem `farmacia-ocr`, `-analise`, `-validar`, `offline-shell`; e2e no navegador incluem `offline-shell`, `farmacia-ocr`, alongamento, diálogo. `farmacia-ocr.bench.js` é manual, fora do CI.

## 5. OCR adaptativo (módulos carregados sob demanda)
- `farmacia-ocr-analise.js` (função pura): detecta inclinação (−25…25°, perfil de projeção), texto deitado (90°), ruído (mediana da diferença entre vizinhos, medida em recorte de resolução cheia), pouca luz/contraste, resolução baixa e **grade de tabela**. Só corrige o que detectou; imagem limpa segue o caminho antigo (1 passada).
- Correções aplicadas: endireitar, girar 90°, apagar linhas de grade, suavizar ruído alto. Colunas de tabela saem como `Fármaco | Dose | Intervalo`, uma linha por linha.
- `farmacia-ocr-validar.js` (função pura): **nunca corrige o texto**; só sinaliza (alta/média), com hipótese opcional. Regras: vírgula dentro de fórmula (`C,H,,06`), zero no lugar de O (`Ca(0H)`), índice absurdo, caixa de fórmula (`Nacl`), unidade em caixa errada (`15 Mg/kg`: mg vs Mg), letra no lugar de dígito (`1O0`), pontuação dupla, parênteses, alternativas faltando, palavra incerta do motor.
- No chat: alerta alta → a FarmácIA **não responde ainda**: mostra o trecho destacado (`.farma-duvida`), "(talvez seja X)", e oferece "Usar este texto" ou "Usar com as correções sugeridas". Alerta média → avisa junto com a resposta.
- Confiança < 25 → "ilegível": mostra o que está errado e pede nova foto, em vez de apresentar lixo como resultado.
- Desempenho: Worker reutilizado, encerrado após 90 s ocioso, fila de 1 leitura por vez, máximo 3 imagens, limite de tempo total (100 s) com descarte do Worker e recuperação. Módulos novos: 8,3 KB + 13 KB, só baixados na 1ª imagem.
- Aviso de processamento online: se a IA online está ligada, o chat informa que o **texto lido** (nunca a foto) pode ser enviado a ela; o texto do consentimento também foi ajustado.

## 6. Resultados medidos (benchmark `farmacia-ocr.bench.js`, 9 imagens sintéticas geradas em canvas, Chrome headless desktop)
| Caso | Antes (sim./críticos/status) | Depois |
|---|---|---|
| cálculo, diluição, alternativas, baixa resolução | 1 / todos / ok | igual |
| tabela com grade | 0 / 0 de 6 / sem texto | 0,815 / 4 de 6 / ok (linhas e colunas) |
| foto inclinada 8° | 1 / 3 de 3 / 783 ms | 1 / 3 de 3 / 1127 ms |
| inclinada 15° com sombra | 0,913 / 0 de 3 / ok | 1 / 3 de 3 / 1771 ms |
| fórmulas com subscritos | 0,744 / 1 de 4 | igual na leitura; **o validador sinaliza** (`C,H,,06`, `Ca(0H),`, `2H,+0,` → alta) |
| pouca luz + ruído | 0 / baixa, conf. 13, texto lixo, 37,9 s | 0 / **ilegível**, conf. 13, 25,2 s, sem texto exibido |
- Média: similaridade 0,738 → 0,838; trechos críticos 22/36 (0,611) → 30/36 (0,833); tempo médio 4639 → 3331 ms (a melhora de tempo vem quase toda do caso de pouca luz; nas fotos inclinadas o tempo **subiu**, é o custo da correção).
- Memória (RSS de todo o Chrome, MB, inclui ruído): 922 → motor carregado 993 → após leituras 1115 → após encerrar o Worker 1025 (antes); versão nova 924 → 1001 → 1152 → 1032. Ou seja, +~30 MB nas leituras com correção e voltando a ~1030 ao encerrar.
- Tamanhos: `tesseract-core*.wasm.js` 2 × 3,9 MB (só 1 baixado conforme o aparelho), `por.traineddata` 2,0 MB, libs 31 KB, módulos novos 21 KB. Nada disso entra no carregamento inicial.
- Testes: unitários calculo 171, interpretação 94, problemas 46, elementos 706, química 128, diálogo 54, ocr 25, análise 26, validar 46, offline-shell (todos passam); e2e offline-shell 22, ocr 55, alongamento 17, diálogo 15, química 36, katex 36, elementos 38, potências/gírias 33 (todos passam). Todos os `*.js` passam em `node --check`. `disciplinas.js` idêntico ao do repositório.

## 7. Avaliação das ferramentas pedidas (a partir do meu conhecimento; **não consegui baixar modelos nem medir** neste ambiente, e não verifiquei licenças/tamanhos na web)
| Ferramenta | Licença (conforme conheço) | Rodar no navegador | Decisão |
|---|---|---|---|
| pix2tex (imagem → LaTeX) | MIT | PyTorch; exigiria conversão para ONNX e centenas de MB | não adotada |
| PaddleOCR | Apache-2.0 | possível via onnxruntime-web, runtime + modelos na casa das dezenas de MB | não adotada; ganho incerto contra o custo para celular modesto |
| MolScribe (imagem → molécula) | MIT | modelo grande em PyTorch, inviável no navegador | não adotada |
| RDKit.js | BSD-3 | já está no app (~7,4 MB, sob demanda) | continua só para **desenhar** moléculas; não reconhece imagens |
Conforme a regra "não substituir sem provar superioridade", nenhuma foi integrada: não pude medir nada disso aqui.

## 8. Limitações (sem esconder)
- Só imagens **sintéticas** e desktop; **nenhum teste em Android real**. Tempos em celular modesto serão maiores.
- Foto escura e ruidosa continua ilegível (agora declarado como tal, mas ainda leva ~25 s).
- Texto de cabeça para baixo (180°) não é tratado.
- Equações, frações e potências **não têm reconhecimento especializado**; subscritos químicos são lidos como vírgulas/zeros e apenas **sinalizados**, não reconstruídos.
- Segunda leitura é da imagem inteira. **Não** foi implementada leitura só das regiões de baixa confiança nem processamento por blocos.
- Tabela: `6 h` vs `6h` conta como diferença no benchmark (4/6 exatos).
- O validador usa heurísticas: pode haver falso alerta (ex.: palavra incerta do motor, como `NaCl`) e casos sem alerta que estejam errados. Alerta médio nunca bloqueia.
- O resultado do GitHub Actions **não pôde ser verificado**: não faço commit/push (sua instrução) e o ambiente não consegue ler as execuções. Os mesmos comandos do workflow foram rodados localmente. `conversor-pdf.e2e.js` não foi rodado (precisa de arquivos de teste em `/tmp/conversor-fx/` que não existem aqui; falha igual com o `sw.js` antigo).
- Primeiro uso do OCR baixa ~6 MB. Trocar arquivos `tesseract-*`/`por.traineddata` exige renomear ou subir o `CACHE_NAME`.
