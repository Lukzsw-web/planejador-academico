# Biblioteca da FarmácIA — integração Google

## Objetivo
Manter a biblioteca atual e separar o conteúdo em duas áreas independentes:

- **Comunitária:** Drive central da conta do Planejador Acadêmico. Os estudantes poderão contribuir; todos verão apenas arquivos publicados. A administração poderá moderar e excluir qualquer item.
- **Privada:** Drive individual de cada estudante, opcional, acessado por OAuth 2.0. O Planejador não coleta senhas nem tem acesso administrativo aos arquivos pessoais.

## Estado desta etapa
- A interface existente ganhou as abas Comunitária e Privada.
- As imagens antigas do IndexedDB continuam preservadas e aparecem na área privada como arquivos locais deste dispositivo.
- A conexão comunitária ainda não foi iniciada.
- O botão de conexão Google permanece desativado até que o OAuth e o backend estejam configurados. Não é apresentado como se já funcionasse.

## Fluxo de autenticação privada
Usar OAuth 2.0 Authorization Code (com PKCE/state e callback HTTPS). O usuário escolhe a conta e autoriza o escopo mínimo necessário, preferencialmente `drive.file`. A senha é tratada exclusivamente pelo Google.

Não implementar formulário próprio de senha ou código de e-mail. Um código de e-mail isolado não concede autorização para acessar a API do Google Drive.

## Dependências para ativar
1. Criar/configurar um OAuth Client do tipo Web no Google Cloud.
2. Ativar Google Drive API e configurar a tela de consentimento.
3. Configurar Client ID, Client Secret e redirect URIs nos secrets/serviços do backend, nunca no JavaScript público.
4. Definir uma identidade persistente e verificável por usuário; o identificador local anônimo atual não é suficiente para proteger arquivos privados entre dispositivos.
5. Implementar callback/Edge Function, armazenamento criptografado dos refresh tokens, revogação e políticas de propriedade.
6. Criar catálogo de metadados e operações de upload/listagem/download/exclusão com autorização no servidor.
7. Implementar Drive comunitário com fila de moderação, limites de tamanho/tipo, validação de conteúdo e auditoria de exclusões.
8. Testar isolamento entre usuários, expiração/revogação de tokens, uploads e downloads, moderação e recuperação após reinstalação/troca de dispositivo.

## Restrições de arquitetura
- Não substituir a Edge Function existente `farmacia-ia` nem o arquivo raiz `index.ts`.
- Criar funções independentes para a biblioteca.
- Não expor service-role, client secret, refresh tokens ou credenciais administrativas.
- Não modificar disciplinas, estrutura acadêmica, nem os scripts de cálculo.
- IndexedDB/Cache API são cache local, não fonte definitiva de armazenamento.
- A conexão do Drive comunitário pode ser feita depois, sem exigir conexão Google de quem usa o restante da FarmácIA.

## Limitação de conclusão
A interface está preparada, mas o armazenamento em nuvem e o OAuth ainda não estão ativos. Para ativá-los são necessárias as credenciais do OAuth e a implementação/teste do backend e das políticas de acesso.
