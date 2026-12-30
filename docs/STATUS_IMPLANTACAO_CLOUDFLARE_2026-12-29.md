# Status da implantação e homologação — MAX AI

Atualizado em: 2026-12-30
Repositório: https://github.com/maxdend22-coder/max-ai
Branch de trabalho: `feature/local-ai-engines`
HEAD validado: `d03dd6f0e01547edc2f91b7541a6b59cf50fff98`
PR: https://github.com/maxdend22-coder/max-ai/pull/1 (Draft)

## Pré-visualizações publicadas

| Componente | Preview |
|---|---|
| Aplicativo Cliente | https://feature-local-ai-engines.max-ai-cliente.pages.dev |
| Painel do Proprietário | https://feature-local-ai-engines.max-ai-owner.pages.dev |
| API | https://max-ai-api-git-feature-local-ai-engines-jarvis-a327.vercel.app |

Os três endereços apontam para a branch de Preview. Cliente e Proprietário são projetos Cloudflare Pages separados; a API Express permanece no Vercel. O projeto Pages do Proprietário tem `production_deployments_enabled=false`.

## Funcionalidades incluídas

- Agente MAX AI Local em `apps/local-agent`, limitado a `127.0.0.1`, com validação de Host/origem, código temporário de pareamento e token.
- Companion Electron para Windows x64, com diagnóstico e seleção da pasta ComfyUI.
- PWA “IA deste computador” para pareamento, diagnóstico, Qwen local e geração local com Wan.
- Qwen 2.5 Coder 7B via Ollama para chat e programação no computador do cliente.
- Fábrica de Projetos usando Qwen local para gerar sites, SaaS e PWAs; arquivos são validados pelo backend e salvos na conta para edição, prévia e exportação ZIP.
- Chat principal com seletor explícito “Qwen local”. Quando ativo, usa o agente local sem fallback silencioso para IA cloud; as memórias só entram no contexto quando selecionadas. Respostas ficam salvas na sessão autenticada.
- Rota autenticada `POST /api/chat/sessions/local-message`, com limite de requisições e controle de propriedade das conversas.
- Wan 2.2 TI2V-5B via ComfyUI para geração local texto-para-vídeo. O download exige consentimento, seleção da pasta ComfyUI e espaço livre suficiente.
- Supabase Auth em Preview para Cliente e Proprietário; Firebase fica como fallback legado no Production.
- Primeiro acesso do Proprietário pelo painel, com confirmação de e-mail. O papel `owner` só é concedido ao e-mail autorizado em `OWNER_EMAILS`.
- Plano único MAX AI Completo: R$ 180 por 30 dias; teste grátis de 5 horas; programação e vídeo incluídos.

## Validação automatizada — HEAD `d03dd6f`

- GitHub Actions principal: sucesso. **37 testes passaram, zero falharam**; build Cliente/Proprietário e empacotamento PWA concluídos.
- Auditoria de dependências: `npm audit` encontrou **0 vulnerabilidades**; relatório JSON sem findings.
- GitHub Actions IA local: sucesso. Verificação de sintaxe e testes do agente aprovados; instalador Windows NSIS x64 compilado e enviado como artefato.
- Testes adicionais Mercado Pago: Preview usa sandbox por padrão; Produção recusa sandbox; URL OAuth inclui `offline_access` e PKCE S256.
- Smoke de Preview: sucesso. Validou API, Auth Supabase, leitura real no PostgreSQL, CORS dos dois PWAs, configuração de preço/limites, rota autenticada de histórico, callback OAuth do Proprietário e rejeição de webhook Mercado Pago sem assinatura.
- Health da API confirmou `authProvider=supabase`, `authConfigured=true`, `persistentStorageConfigured=true`, `persistentStorageReachable=true` e `Supabase PostgreSQL (Brasil)`.
- Configuração pública validada: R$ 180, 720 horas por ciclo e 5 horas de teste.
- Cloudflare Pages Cliente e Proprietário publicaram o código da branch de Preview.
- Vercel API Preview foi recompilada no commit `d03dd6f` e está Ready. O alias da branch aponta para essa implantação; os logs recentes consultados não mostram eventos `error/fatal`.

### Artefatos mais recentes

- [PWA Cliente/Proprietário — max-ia-pwa-apps](https://api.github.com/repos/maxdend22-coder/max-ai/actions/artifacts/18246867865/zip), 4,47 MB; expira em 2027-03-30.
- [Instalador Windows x64 — max-ai-local-windows-installer](https://api.github.com/repos/maxdend22-coder/max-ai/actions/artifacts/18247279027/zip), 121,6 MB; expira em 2027-01-13.

A compilação do instalador foi aprovada; ainda falta instalá-lo e executá-lo num Windows físico limpo.

## Correções importantes desta rodada

- Corrigido o provisionamento de teste grátis para perfis Supabase criados antes da inicialização da assinatura; o teste cobre a concessão e preserva dados de perfil existentes. Uma concessão anterior não volta a ser reaberta como novo teste.
- Corrigido o crash do Preview Vercel: o Firebase Admin era carregado estaticamente mesmo quando Supabase Auth era selecionado. A importação agora é dinâmica e ocorre só quando Firebase é o provedor escolhido, evitando o conflito `ERR_REQUIRE_ESM` entre `jwks-rsa` e `jose`.
- Corrigidas referências de perfil possivelmente nulo na inicialização e expiração do teste, eliminando os erros TypeScript encontrados no build Vercel.
- Melhorado o fluxo de pagamentos: consulta de status com rate limit, Pix manual só é exibido quando essa modalidade está ativa, e a aprovação manual ativa o plano por operação idempotente antes de marcar a cobrança aprovada.
- Corrigida a reconexão Mercado Pago: uma autorização nova agora atualiza a conexão anterior, permitindo trocar a conta recebedora sem falhar por tentativa de inserção duplicada.
- OAuth agora solicita `offline_access`, necessário para manter a renovação automática do token. O Preview envia `test_token=true`; em Produção o padrão é live e `MERCADOPAGO_TEST_MODE=true` é bloqueado.
- O código de conexão continua usando OAuth com PKCE e tokens criptografados em AES-256-GCM; não há credenciais do provedor no frontend.

## Recebimentos e Mercado Pago

A interface de Integrações no Painel do Proprietário já tem a área **Recebimentos da sua agência**, com conexão/troca da conta Mercado Pago. O backend contém:

- OAuth Authorization Code com PKCE para o proprietário autorizar a conta que recebe os valores.
- Tokens de acesso/renovação criptografados em repouso; chave AES-256 própria do Preview no cofre Vercel.
- Pix dinâmico, QR Code, Pix Copia e Cola, validade e chave de idempotência.
- Webhook HMAC; a API consulta a transação ao provedor e confere referência, conta recebedora, valor, moeda BRL e meio Pix antes de ativar o plano.
- Proteção contra webhook repetido/atrasado para evitar ciclos duplicados.
- O status de pagamento é consultável pelo cliente; o navegador não concede assinatura por conta própria.

As URLs de callback e webhook, a origem do Owner e `MERCADOPAGO_TEST_MODE=true` estão configuradas apenas no Preview. O código pede `offline_access` para renovar os tokens e seleciona tokens sandbox no Preview; `NODE_ENV=production` não aceita modo de teste. **Ainda faltam as três credenciais criadas pelo proprietário no Mercado Pago Developers:** `MERCADOPAGO_CLIENT_ID`, `MERCADOPAGO_CLIENT_SECRET` e `MERCADOPAGO_WEBHOOK_SECRET`. Elas não são inventadas nem armazenadas no repositório; devem ser coladas diretamente como Secrets no ambiente Preview do backend Vercel. O guia com as URLs exatas e a sequência de conexão está em `docs/PAGAMENTOS_MERCADO_PAGO.md`.

Após inserir essas três credenciais, o proprietário autoriza a própria conta pelo Owner Preview. Só então o status pode ficar “Pronto para receber”. O teste E2E de Pix ainda precisa ser executado no sandbox do Mercado Pago com uma conta autorizada; o smoke atual valida segurança do callback/webhook inválido, não uma transação real.

## Pendências antes da liberação comercial

1. No Supabase Auth, confirmar a allowlist de redirect URLs:
   - `https://feature-local-ai-engines.max-ai-cliente.pages.dev`
   - `https://feature-local-ai-engines.max-ai-owner.pages.dev`
2. Teste manual no navegador: cadastro, confirmação de e-mail, login Cliente e primeiro acesso do Proprietário.
3. Instalar e executar o instalador Windows num computador limpo; testar inicialização, pareamento, encerramento e remoção.
4. Executar inferência Qwen real e gerar um site pela Fábrica/Chat num computador com Ollama e modelo instalado.
5. Testar geração Wan 2.2 em GPU compatível, incluindo VRAM, duração, cancelamento e recuperação de falhas.
6. Testar Private Network Access/CORS em navegadores reais com o agente local.
7. Criar o app Mercado Pago, cadastrar OAuth/PKCE e webhook, conectar a conta recebedora pelo Owner Preview e executar Pix completo em ambiente de testes.
8. Antes de live: cadastrar URLs de produção, credenciais live, efetuar teste real controlado e revisar obrigações comerciais/legais.

## Segurança e Produção

- Production/branch `cloudflare-deploy` não foi alterada.
- As variáveis Production do Vercel/Cloudflare não receberam as variáveis Supabase de Preview.
- O Pages do Proprietário permanece com publicação de Produção desativada.
- Nenhuma chave secreta vai ao bundle frontend ou ao GitHub.
- O agente local não escuta externamente e não executa shell arbitrário.
- PR continua Draft e não deve ser mesclado antes das verificações manuais, de hardware e do pagamento sandbox.
