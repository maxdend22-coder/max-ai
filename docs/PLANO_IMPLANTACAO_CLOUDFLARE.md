# Plano de implantação e estado Cloudflare — Tavunor AI

Atualizado em: 1º de janeiro de 2027.

## Regra de distribuição

- O único produto público é o Aplicativo Cliente.
- O Console do Proprietário é privado e exclusivo do dono.
- Não publicar bundle do Owner em ZIP, Release, instalador ou artefato entregue a clientes.
- O repositório GitHub contém código do Cliente, Owner e API e deve ser Private. Na última auditoria estava público; a alteração de visibilidade depende do proprietário nas configurações do GitHub.
- O Owner de produção está em max-ai-owner-panel.pages.dev e protegido pelo Cloudflare Access, com allowlist do e-mail principal do dono e sessão de quatro horas.
- Existe um app Access legado para max-ai-owner.pages.dev; não removê-lo até confirmar que não há dependência.

## Cloudflare Pages — Cliente

Projeto: max-ai-cliente.

- Root directory: /
- Build: npm ci && npm run build --workspace @max-ia/client
- Output: apps/client/dist
- Node: 24
- Branch de produção atualmente configurada: feature/local-ai-engines
- URL: https://max-ai-cliente.pages.dev
- As variáveis de build VITE_API_BASE_URL, VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY foram encontradas na configuração de produção.
- O último deploy verificado concluiu build e deploy com sucesso no commit 363d382d66f61eaeb6bafcb13fb6d3f0936639b6.

## Cloudflare Pages — Console do Proprietário

Projeto: max-ai-owner-panel.

- Build: npm ci && npm run build --workspace @max-ia/owner
- Output: apps/owner/dist
- Branch de produção atualmente configurada: feature/local-ai-engines
- URL de produção: https://max-ai-owner-panel.pages.dev
- As variáveis Vite apontam para a API e o Supabase Production.
- Acesso é restrito pelo Cloudflare Access e, adicionalmente, pelas verificações requireAuth e requireOwner na API.
- O último deploy verificado concluiu build e deploy com sucesso no commit 363d382d66f61eaeb6bafcb13fb6d3f0936639b6.

## API e banco

A API Express continua rodando na Vercel (max-ai-api, Node 24, plano Hobby). O deployment de produção verificado está READY em https://max-ai-api-jarvis-a327.vercel.app. O healthcheck real respondeu HTTP 200 e confirmou Auth Supabase e PostgreSQL persistente acessível.

O armazenamento usa Supabase Production (xjgsziffsjqmpyeedkax, sa-east-1) pela Edge Function max-ai-store-bridge, protegida por Bearer token. Segredos de Sicoob, inferência e OAuth são mantidos no backend.

**Não migrar a API de produção diretamente para Cloudflare Pages:** Pages hospeda os frontends estáticos, não converte automaticamente a API Express em endpoints de Worker.

### Possível migração para Cloudflare Workers Free

A documentação Cloudflare tem suporte oficial para adaptar Express via cloudflare:node e httpServerHandler, com nodejs_compat. O plano Free possui quotas (incluindo limite diário de requisições e CPU por chamada). A migração exigiria:
1. criar entrada de Worker separada, sem alterar a API ativa;
2. remover/condicionar inicializações de filesystem que não existem no runtime Workers;
3. validar compatibilidade de dependências MCP, crypto, streams, Node APIs, chamadas Supabase e timeouts;
4. transferir segredos por canal seguro, sem gravá-los no código;
5. executar build, testes de integração, CORS, Auth, armazenamento, OAuth IMA e smoke test;
6. só depois avaliar migração do hostname do Cliente e desativação do serviço antigo.

Essa migração ainda **não está implementada nem homologada**. Não há autorização para habilitar cobrança na Cloudflare. Não definir como produção até passar em todos os testes.

## E-mail e Auth

Supabase Auth usa confirmação de e-mail, login e recuperação. O SMTP padrão ainda impõe o limite global de dois e-mails por hora. Não há SMTP personalizado configurado.

A alternativa gratuita em avaliação é Gmail pessoal SMTP, sujeito à quota própria de 500 mensagens/dia, senha de aplicativo e verificação em duas etapas. A conexão Supabase desta sessão não recebeu auth_config_write; portanto, a alteração de SMTP/Auth ainda depende de permissão específica ou do Dashboard. Manter confirmação de e-mail ativa.

## IA e vídeo

- Chat e programação: Cloudflare Workers AI por meio de max-ai-inference; quota gratuita diária finita, sem fallback pago.
- Vídeo: IMA Studio via MCP/OAuth individual de cada cliente; só são permitidos modelos que a API indique explicitamente com custo zero.
- Geração nativa paga na Cloudflare permanece desativada.
- A integração IMA ainda precisa de autorização e teste real de cliente.

## Cobrança e documentos

O cadastro de recebimento Sicoob do proprietário está salvo e criptografado; confirmação de pagamento continua manual. Checkout automático não está homologado. Termos, privacidade/LGPD, suporte, cancelamento/reembolso e uso justo ainda não estão publicados.

## Critérios de liberação

1. Privatizar GitHub e confirmar deploys do Pages a partir do repo privado.
2. Resolver hospedagem da API sem assumir cobrança nem quebrar Supabase/Auth.
3. Configurar SMTP e homologar cadastro, confirmação, reenvio e recuperação.
4. Testar login real do Owner e isolamento de clientes.
5. Autorizar IMA e testar geração/download com modelo de preço zero.
6. Testar chat/programação e persistência com duas contas reais.
7. Homologar o fluxo bancário manual ou integrar um PSP oficial antes de checkout.
8. Publicar documentos legais e de suporte.
9. Verificar instalador Windows/PWA em dispositivos reais.

CI verde, API READY e Pages publicados não são aprovação comercial. O estado de lançamento precisa ser baseado em evidência de ponta a ponta.
