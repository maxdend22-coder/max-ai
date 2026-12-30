# Ativação segura das integrações — MAX AI

## Arquitetura atual

- `apps/client`: PWA Cliente publicado no Cloudflare Pages.
- `apps/owner`: PWA Proprietário publicado no Cloudflare Pages.
- `server`: API Express/Node e worker publicados separadamente; o backend usa Node 22.
- Preview usa Supabase Auth e PostgreSQL no Brasil. Firebase continua como caminho legado de Production até uma migração de produção ser validada.

As chaves privadas pertencem ao backend. Nunca as coloque no chat, em campos do frontend, em commits, issues, capturas de tela, variáveis `VITE_*` ou arquivos versionados.

## Variáveis secretas do backend

| Variável | Finalidade | Tipo |
|---|---|---|
| `SUPABASE_SECRET_KEY` | Persistência segura no PostgreSQL | Secret |
| `GEMINI_API_KEY` | IA cloud de texto e Fábrica | Secret |
| `FIREBASE_PRIVATE_KEY` | Compatibilidade Firebase legado | Secret |
| `VIDEO_PROVIDER_API_KEY` | Gateway cloud de vídeo | Secret |
| `MERCADOPAGO_CLIENT_SECRET` | Aplicativo OAuth Mercado Pago | Secret |
| `MERCADOPAGO_WEBHOOK_SECRET` | Assinatura dos webhooks Mercado Pago | Secret |
| `MERCADOPAGO_TOKEN_ENCRYPTION_KEY` | Chave hexadecimal de 32 bytes para criptografar tokens OAuth guardados no PostgreSQL | Secret |

Outras variáveis não secretas relevantes:

- `AUTH_PROVIDER=supabase`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`.
- `OWNER_EMAILS`: allowlist de e-mails autorizados a administrar.
- `OWNER_ORIGIN`, `CLIENT_ORIGIN`, `CORS_ORIGINS`.
- `MERCADOPAGO_CLIENT_ID`: Client ID do aplicativo Mercado Pago.
- `MERCADOPAGO_REDIRECT_URI`: URL de retorno OAuth exata.
- `MERCADOPAGO_WEBHOOK_URL`: endpoint HTTPS que recebe notificações.
- `PAID_PLAN_PRICE_BRL=180`, `PAID_PLAN_DURATION_HOURS=720`, `FREE_TRIAL_HOURS=5`.

## Conectar a conta que recebe os pagamentos

A integração Mercado Pago foi preparada no backend e no painel do Proprietário:

1. Criar um aplicativo em Mercado Pago Developers para Checkout/API de pagamentos.
2. Habilitar Authorization Code com PKCE e cadastrar a URL de retorno exata.
3. Configurar notificações de pagamentos para o endpoint HTTPS e copiar o segredo de assinatura do webhook.
4. Cadastrar Client ID, Client Secret e Webhook Secret como variáveis secretas do backend Preview. Não cadastrar no Cloudflare Pages nem no frontend.
5. Abrir o Painel do Proprietário, acessar **Integrações** e pressionar **Conectar minha conta Mercado Pago**. A autorização e a seleção da conta recebedora acontecem no próprio Mercado Pago.
6. Voltar ao painel e confirmar que a conta está conectada e o webhook configurado.

O backend armazena access/refresh tokens criptografados com AES-256-GCM. A conexão não expõe tokens à interface. Cobranças Mercado Pago ficam bloqueadas enquanto as credenciais, a autorização OAuth e o webhook seguro não estiverem todos prontos.

### URLs do Preview

- OAuth callback: `https://max-ai-api-git-feature-local-ai-engines-jarvis-a327.vercel.app/api/owner/payments/mercadopago/callback`
- Webhook: `https://max-ai-api-git-feature-local-ai-engines-jarvis-a327.vercel.app/api/billing/mercadopago/webhook`
- Painel Proprietário: `https://feature-local-ai-engines.max-ai-owner.pages.dev`

Essas URLs são exclusivas do Preview. A produção terá endpoints e credenciais de produção próprios, configurados somente após homologação e autorização de liberação.

### Segurança de cobrança

- O backend cria o Pix usando uma chave de idempotência por cobrança.
- O CPF do pagador é enviado ao Mercado Pago para identificação do pagador; não é persistido no registro da MAX AI.
- O webhook só é aceito com assinatura HMAC válida e confirmação server-side do pagamento.
- Antes de ativar o plano, o backend confere ID da cobrança, referência externa, conta recebedora, valor e moeda BRL.
- Webhooks repetidos não devem renovar o mesmo pagamento duas vezes. Compras distintas estendem a validade a partir do vencimento já existente.
- Pagamentos reembolsados/contestados ficam para análise; o sistema não deve fingir que continuam aprovados.
- A alternativa Pix manual só fica disponível quando a conta Mercado Pago não está vinculada e o proprietário cadastrou uma chave manual; ela exige conferência no banco e aprovação pelo proprietário.

## Auth e Supabase

No Supabase Auth, adicionar os aliases do Preview em Authentication → URL Configuration:

- `https://feature-local-ai-engines.max-ai-cliente.pages.dev`
- `https://feature-local-ai-engines.max-ai-owner.pages.dev`

O backend atribui a função `owner` exclusivamente com base na allowlist `OWNER_EMAILS`; nunca confie em `user_metadata` para decidir permissões.

## Regras de segurança

- Nunca enviar credenciais pelo ChatGPT, GitHub ou formulário de usuário.
- Não criar campos de chave privada no frontend.
- Produção e Preview usam variáveis separadas.
- `DEV_AUTH_ENABLED` e `DEV_MOCK_AI` devem permanecer desligados em produção.
- Não ativar pagamentos reais até concluir os testes de assinatura, QR Pix, webhook, conciliação, expiração e reembolso.
