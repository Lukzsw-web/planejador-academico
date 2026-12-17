# FarmácIA: leitura de imagens e letras alongadas (v0.5.7)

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
