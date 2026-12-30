# Recebimentos e pagamentos — MAX AI

## Caminho escolhido

A MAX AI usa o Mercado Pago para oferecer Pix dinâmico e creditar os pagamentos diretamente na conta recebedora autorizada pelo proprietário. O processo é composto pelo aplicativo de integração (Client ID/Client Secret) e pela autorização OAuth da conta que recebe os valores. O proprietário controla a conta conectada.

## URLs de Preview

**OAuth redirect URI**
`https://max-ai-api-git-feature-local-ai-engines-jarvis-a327.vercel.app/api/owner/payments/mercadopago/callback`

**Webhook**
`https://max-ai-api-git-feature-local-ai-engines-jarvis-a327.vercel.app/api/billing/mercadopago/webhook`

**Owner Preview**
`https://feature-local-ai-engines.max-ai-owner.pages.dev`

Cadastre exatamente as duas URLs de API no aplicativo de Preview no Mercado Pago Developers. A URL de produção será cadastrada separadamente na etapa de lançamento.

## Variáveis Vercel Preview

As seguintes variáveis não secretas podem ser definidas no Preview:

- `OWNER_ORIGIN=https://feature-local-ai-engines.max-ai-owner.pages.dev`
- `MERCADOPAGO_REDIRECT_URI` conforme acima.
- `MERCADOPAGO_WEBHOOK_URL` conforme acima.

Variáveis que o proprietário deve obter no Mercado Pago Developers e cadastrar no cofre do backend:

- `MERCADOPAGO_CLIENT_ID` (Client ID).
- `MERCADOPAGO_CLIENT_SECRET` (Client Secret).
- `MERCADOPAGO_WEBHOOK_SECRET` (segredo da assinatura de notificações).

A MAX AI usa também `MERCADOPAGO_TOKEN_ENCRYPTION_KEY`, uma chave própria hexadecimal com 64 caracteres, para criptografar tokens OAuth no banco. Não é uma senha do Mercado Pago, nem deve ser reutilizada em outros sistemas.

## Passos do proprietário

1. Criar o aplicativo no Mercado Pago Developers e habilitar autorização OAuth com PKCE.
2. Cadastrar a URL de retorno acima e o webhook acima, habilitando notificações de pagamentos.
3. Copiar Client ID, Client Secret e Webhook Secret para variáveis Preview do backend, nunca para GitHub ou navegador.
4. Acessar o Owner Preview → **Integrações** → **Conectar minha conta Mercado Pago**.
5. Entrar no Mercado Pago, escolher a conta de recebimento e autorizar a integração.
6. Voltar ao painel. O status precisa indicar conta conectada, credenciais configuradas e webhook pronto.

Não envie Client Secret, tokens ou Webhook Secret pelo ChatGPT. Insira-os diretamente no painel de variáveis secretas da Vercel.

## Como uma cobrança é confirmada

- O cliente solicita o plano MAX AI Completo (R$ 180).
- Quando o Mercado Pago está pronto, o backend cria Pix, QR e Pix Copia e Cola com chave de idempotência.
- O Mercado Pago envia uma notificação; a API valida a assinatura HMAC e consulta a transação diretamente pelo token autorizado.
- A API compara conta recebedora, referência, valor e moeda BRL. Só status confirmado como aprovado ativa o plano.
- O frontend pode consultar o status; não concede acesso apenas por mostrar uma imagem de QR ou por receber um callback no navegador.

Se a conta não estiver conectada, a alternativa Pix manual só pode ser usada quando o proprietário tiver cadastrado a chave manual. Ela exige conferência do crédito no banco e aprovação pelo painel; não é automática.

## Testes antes de Produção

1. App/conta em ambiente de teste.
2. Pix pendente e aprovado.
3. Webhook válido, inválido, repetido e atrasado.
4. Valor ou conta recebedora divergente.
5. Pagamento recusado, expirado e reembolsado/contestado.
6. Duas compras distintas e repetição da mesma notificação.
7. Ativação por 720 horas, renovação e expiração.

Só depois desses testes e da revisão comercial/legal deve-se criar a integração live e conectar a conta de produção.
