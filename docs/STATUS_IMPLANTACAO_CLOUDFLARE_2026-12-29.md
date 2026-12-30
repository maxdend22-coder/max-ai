# Status da implantação e homologação — MAX AI

Atualizado em: 2026-12-30  
Repositório: https://github.com/maxdend22-coder/max-ai  
Branch de trabalho: `feature/local-ai-engines`  
PR: https://github.com/maxdend22-coder/max-ai/pull/1 (Draft)

## Pré-visualizações publicadas

| Componente | Preview |
|---|---|
| Aplicativo Cliente | https://feature-local-ai-engines.max-ai-cliente.pages.dev |
| Painel do Proprietário | https://feature-local-ai-engines.max-ai-owner.pages.dev |
| API | https://max-ai-api-git-feature-local-ai-engines-jarvis-a327.vercel.app |

O Cliente e o Proprietário são projetos Cloudflare Pages separados e usam o backend Preview no Vercel. O projeto Pages do Proprietário foi criado com `production_deployments_enabled=false`. Os aliases acima apontam para o commit validado `7b288d058d723de5a4d2a854c0044b6cc5593f1b`.

## Funcionalidades incluídas na branch

- Agente MAX AI Local em `apps/local-agent`, limitado a `127.0.0.1`, com validação de Host/origem, código temporário de pareamento e token.
- App desktop Electron para Windows x64, com diagnóstico e seleção da pasta ComfyUI.
- Tela “IA deste computador” na PWA para parear, testar Qwen, instalar modelos após consentimento e iniciar vídeos locais.
- Qwen 2.5 Coder 7B via Ollama para chat/programação no computador do cliente.
- Fábrica de Projetos com opção Qwen local para gerar sites, SaaS e PWAs; o backend valida os arquivos e salva o projeto na conta para edição, prévia e exportação ZIP.
- Conversa principal com seletor explícito “Qwen local”. Quando ativo, a mensagem vai ao agente local, não ao Gemini/cloud. Memórias só entram no prompt quando “Usar memória” está marcado. A resposta é salva na sessão autenticada e identificada como gerada localmente.
- Rota `POST /api/chat/sessions/local-message` protegida por autenticação e limite de requisições. O registro é associado ao UID da sessão autenticada; outra conta não pode ler a conversa.
- Wan 2.2 TI2V-5B via ComfyUI para geração local texto-para-vídeo. Downloads de modelos exigem consentimento, seleção da pasta ComfyUI e verificação de espaço livre.
- Supabase Auth no Preview para Cliente e Proprietário. Firebase permanece como fallback legado no Production.
- Primeiro acesso do Proprietário pelo próprio painel, com confirmação de e-mail. O backend só concede papel `owner` ao e-mail autorizado em `OWNER_EMAILS`; dados de `user_metadata` não podem promover administrador.
- Plano único MAX AI Completo: R$ 180 por 30 dias, com programação e vídeo; teste grátis de 5 horas.

## Verificações automatizadas aprovadas — commit `7b288d0`

- GitHub Actions principal: sucesso — instalação de dependências, sincronização do lockfile, 22 testes, compilação Cliente/Proprietário e empacotamento dos PWAs.
- GitHub Actions IA local: sucesso — verificação de sintaxe, smoke tests do agente e compilação/upload do instalador NSIS x64.
- Smoke do Preview: sucesso — API HTTP acessível, Supabase Auth configurado, CORS validado para Cliente e Proprietário, leitura real no PostgreSQL, plano público validado e rota de histórico local recusando chamada anônima com HTTP 401.
- Cloudflare Pages Cliente Preview: deploy concluído para o commit `7b288d0`.
- Cloudflare Pages Proprietário Preview: deploy concluído para o commit `7b288d0`.
- Vercel API Preview: deployment Ready. O backend contém a rota autenticada de persistência das conversas Qwen.
- Bundles divididos: o SDK Supabase está em `supabase-auth`; o chunk principal ficou abaixo de 500 kB nos dois PWAs.

### Artefatos de CI

- PWA Cliente/Proprietário: [artefato max-ia-pwa-apps](https://api.github.com/repos/maxdend22-coder/max-ai/actions/artifacts/18239897030/zip), expira em 2027-03-30.
- Instalador Windows: [artefato max-ai-local-windows-installer](https://api.github.com/repos/maxdend22-coder/max-ai/actions/artifacts/18238559668/zip), expira em 2027-01-13.

A compilação do instalador foi aprovada; isso não substitui sua instalação e execução numa máquina Windows real.

## Autenticação, banco e segurança

- Preview usa `AUTH_PROVIDER=supabase`, URL e chave publicável Supabase. A chave publicável é usada no frontend; a chave secreta de servidor nunca é enviada ao navegador.
- O backend verifica access tokens Supabase no endpoint Auth e cria perfil inicial depois de validar a identidade.
- A allowlist `OWNER_EMAILS` é a fonte de autorização do Proprietário; somente `maxdend22@gmail.com` está configurado como proprietário.
- O smoke confirmou `persistentStorageConfigured=true`, `persistentStorageReachable=true` e armazenamento `Supabase PostgreSQL (Brasil)`.
- A checagem de saúde executa leitura real em `max_ai_records`; não confunde variável configurada com banco alcançável.
- A chave de servidor é mascarada pela integração Vercel. Sua disponibilidade foi confirmada operacionalmente pela leitura real no PostgreSQL; o valor não foi exibido nem copiado para o repositório.
- RLS e funções privilegiadas permanecem protegidas. Não usar a chave publicável como substituta da chave secreta.
- Não habilitar autenticação de demonstração em produção.

## Preço e integrações de IA na nuvem

- `PAID_PLAN_PRICE_BRL=180` está aplicado somente ao Vercel Preview.
- O endpoint público confirma R$ 180, 720 horas (30 dias) e 5 horas de teste gratuito; os modos de programação e vídeo estão incluídos no plano.
- `GEMINI_API_KEY` não está configurada no backend Preview; a IA de nuvem permanece indisponível até o proprietário configurar sua chave no backend.
- `VIDEO_PROVIDER_MODE=disabled`; geração cloud de vídeo continua desativada. O caminho Wan/ComfyUI local não exige uma chave cloud, mas depende do computador e hardware do cliente.

## Recebimentos e Mercado Pago

A branch inclui uma integração Mercado Pago no backend e no Painel do Proprietário:

- OAuth Authorization Code com PKCE para o próprio proprietário autorizar a conta recebedora.
- Tokens de acesso/renovação criptografados em repouso com AES-256-GCM; segredos não são enviados ao frontend.
- Pix dinâmico com chave de idempotência, QR Code, Pix Copia e Cola e validade.
- Webhook HMAC; a API consulta a transação ao Mercado Pago e confere referência, conta recebedora, valor, moeda e meio Pix antes de ativar o plano.
- Proteção contra webhook repetido/atrasado para não conceder ciclos de assinatura duplicados.
- A interface do Cliente mostra QR/Copia e Cola e permite consultar o estado. O painel do Proprietário mostra o estado de conexão e o botão de autorizar a conta.

As variáveis públicas de callback, webhook e origem do proprietário foram configuradas apenas para Preview; uma chave AES-256 de Preview foi criada no cofre da Vercel. **Client ID, Client Secret e Webhook Secret ainda não foram fornecidos/configurados**, portanto o botão de conexão não estará liberado e nenhuma cobrança automática real é possível. O proprietário deverá criar o aplicativo Mercado Pago e inserir essas três credenciais diretamente nos Secrets da Vercel Preview, nunca no chat/GitHub. O passo a passo está em `docs/PAGAMENTOS_MERCADO_PAGO.md`.

A alternativa Pix manual continua condicionada à configuração de chave manual e exige conferência bancária/aprovação do proprietário. Reembolso/contestação entra em revisão; não deve ser tratado como pagamento novo aprovado.

## Pendências para liberação comercial

1. Completar teste manual no navegador: cadastro/confirmar e-mail, login Cliente, primeiro cadastro do Proprietário, autorização correta por e-mail, sessão, criação e recuperação de projetos/conversas.
2. Confirmar no Supabase Auth a lista de URLs de redirecionamento para os aliases de Preview:
   - `https://feature-local-ai-engines.max-ai-cliente.pages.dev`
   - `https://feature-local-ai-engines.max-ai-owner.pages.dev`
3. Instalar o artefato NSIS num Windows limpo e testar inicialização, pareamento, encerramento e remoção.
4. Executar inferência real do Qwen 2.5 Coder 7B e gerar um site pelo chat/Fábrica de Projetos num computador de teste.
5. Testar geração Wan 2.2 em GPU compatível, incluindo VRAM, tempo, cancelamento, saída e recuperação de falhas.
6. Testar Private Network Access/CORS do navegador com o agente local em navegadores suportados.
7. Criar o aplicativo Mercado Pago, configurar OAuth/PKCE e webhook, conectar a conta recebedora pelo Owner Preview e executar teste Pix completo em ambiente de testes. O CI não realizou uma transação real.

## Produção

- Production/branch `cloudflare-deploy` não foi alterada.
- Variáveis Production do Vercel e dos Pages não receberam a configuração Supabase do Preview.
- O projeto Pages do Proprietário não publica Production.
- O PR permanece Draft e não deve ser mesclado até as pendências manuais e de hardware serem concluídas.

## Registro histórico

A auditoria inicial de 2026-12-29 identificava que os frontends ainda não tinham deployments e que o backend Express/worker de vídeo não poderia ser movido diretamente para Cloudflare Workers. Esse registro foi substituído pela arquitetura Preview descrita acima: Pages hospeda os PWAs, enquanto o backend Node Express permanece no Vercel.
