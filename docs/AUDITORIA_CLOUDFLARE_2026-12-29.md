# Auditoria inicial de publicação — MAX AI

Data: 2026-12-29
Repositório: https://github.com/maxdend22-coder/max-ai
Branch de trabalho: cloudflare-deploy
Commit-base preservado: eb3a435a25505fefd2aaadb9e4fb96eaf63ab002

## Estado confirmado no GitHub

- Repositório acessível: `maxdend22-coder/max-ai`.
- Branch padrão: `main`.
- Commit principal examinado: `eb3a435`.
- Workflow `Validar e montar max IA`: conclusão `success`.
- Etapas do workflow concluídas: checkout, setup Node 22, `npm install`, `npm test`, `npm run build`, empacotamento dos dois PWAs e upload de artefato.
- Artefato `max-ia-pwa-apps` disponível; isso contém os PWAs compilados, não é uma publicação de produção.
- O workflow atual não contém etapa de deploy.
- A branch `cloudflare-deploy` foi criada a partir de `main`; a branch principal não foi alterada.

## Arquitetura atual observada

- Monorepo npm com workspaces `apps/client`, `apps/owner` e `server`.
- Frontends React/Vite separados para cliente e proprietário.
- Backend em Express 5, executado em Node.js 22.
- Backend utiliza `firebase-admin`, sistema de arquivos Node (`node:fs`, `node:path`), diretório local para vídeos e FFmpeg.
- O projeto documenta um worker Node separado para processar vídeos.
- O Firebase Hosting/Firestore possui configuração no repositório.
- O armazenamento de vídeos é configurado como diretório local; `compose.yaml` compartilha volume Docker entre API e worker.

## Bloqueios para uma publicação direta na Cloudflare

1. Não há `wrangler.toml`, `wrangler.jsonc` nem adaptador Cloudflare existente na raiz.
2. Cloudflare Pages pode hospedar os arquivos estáticos, mas isso, isoladamente, não hospeda o backend Express nem o worker de vídeo.
3. O backend atual depende de APIs de Node e de filesystem, incompatíveis com uma migração direta e sem alterações para Workers.
4. O processamento FFmpeg/worker contínuo não pode ser simplesmente transferido para um Worker HTTP.
5. O projeto usa Firebase Admin/Firestore; D1 ainda não está configurado e uma migração de banco exigiria projeto próprio, schema, migrações e adaptação de acesso.
6. Não foi encontrada configuração de R2 ou adaptador de armazenamento de objetos para vídeos.
7. Não há workflow de deploy Cloudflare no CI atual.

## Integrações externas ainda necessárias

- Firebase: projeto e credenciais reais para autenticação/Firestore, caso essa arquitetura seja mantida.
- Gemini: chave real no backend para chamadas de IA.
- Vídeo: fornecedor/gateway compatível e armazenamento persistente. O modo `mock` não é geração por IA.
- Pix: fluxo documentado é manual; automação exige PSP e webhook.
- Conta de hospedagem: autorização do proprietário e configuração dos recursos/secrets. Nenhuma conta externa foi conectada por esta auditoria.

## Próximas etapas seguras

1. Escolher explicitamente se a hospedagem Cloudflare será apenas frontend ou se haverá migração do backend.
2. Manter `main` intacta e implementar alterações somente nesta branch.
3. Para migração integral: desenhar e testar a API compatível com Workers, definir persistência (Firestore existente ou D1), mover arquivos para R2/serviço compatível e substituir o processamento FFmpeg contínuo por serviço de processamento apropriado.
4. Adicionar testes de integração e workflow de deploy apenas depois de validar a arquitetura.
5. Publicar somente após o proprietário conectar a conta e autorizar os recursos necessários.
6. Verificar URL pública, saúde, autenticação, chat, persistência, painel e limites reais após deploy.

## Limites desta auditoria

Esta auditoria leu arquivos e metadados do GitHub. Não executou npm, testes, build local, chamadas a Firebase/Gemini, FFmpeg nem deploy. A aprovação do GitHub Actions é evidência das etapas listadas no workflow, não prova de funcionamento em produção.
