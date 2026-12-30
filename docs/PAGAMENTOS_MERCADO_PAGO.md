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
- `MERCADOPAGO_TEST_MODE=true` no Preview (já configurado). O modo de teste é o padrão fora de Produção; `NODE_ENV=production` bloqueia `true`. Em Produção, mantenha ausente ou `false` e use credenciais live.

Variáveis que o proprietário deve obter no Mercado Pago Developers e cadastrar no cofre do backend:

- `MERCADOPAGO_CLIENT_ID` (Client ID).
- `MERCADOPAGO_CLIENT_SECRET` (Client Secret).
- `MERCADOPAGO_WEBHOOK_SECRET` (segredo da assinatura de notificações).

A MAX AI usa também `MERCADOPAGO_TOKEN_ENCRYPTION_KEY`, uma chave própria hexadecimal com 64 caracteres, para criptografar tokens OAuth no banco. Não é uma senha do Mercado Pago, nem deve ser reutilizada em outros sistemas.

A autorização solicita `scope=offline_access`, necessário para que o Mercado Pago permita renovar o `access_token` com o `refresh_token`. A aplicação guarda cada novo refresh token após a renovação. Veja a [documentação oficial de criação OAuth](https://www.mercadopago.com.br/developers/pt/docs/security/oauth/creation) e a [documentação de renovação](https://www.mercadopago.com.br/developers/pt/docs/security/oauth/renewal).

## Passos do proprietário

1. Criar o aplicativo no Mercado Pago Developers, habilitar autorização OAuth com PKCE e permitir o escopo `offline_access` para renovar tokens sem pedir autorização de novo.
2. Cadastrar a URL de retorno acima e o webhook acima, habilitando notificações de pagamentos.
3. Copiar Client ID, Client Secret e Webhook Secret para variáveis Preview do backend, nunca para GitHub ou navegador.
4. Acessar o Owner Preview → **Integrações** → **Conectar minha conta Mercado Pago** (ou **Trocar ou reconectar conta** se já houver uma conta vinculada).
5. Entrar no Mercado Pago, escolher a conta de recebimento e autorizar a integração.
6. Voltar ao painel. O status precisa indicar conta conectada, credenciais configuradas e webhook pronto.

O Preview troca o código de autorização por token usando `test_token=true`; no futuro, a implantação Production usará `false`/live. Não altere a variável de Produção durante a homologação.

Não envie Client Secret, tokens ou Webhook Secret pelo ChatGPT. Insira-os diretamente no painel de variáveis secretas da Vercel.

## Como uma cobrança é confirmada

- O cliente solicita o plano MAX AI Completo (R$ 180).
- Quando o Mercado Pago está pronto, o backend cria Pix, QR e Pix Copia e Cola com chave de idempotência.
- O Mercado Pago envia uma notificação; a API valida a assinatura HMAC e consulta a transação diretamente pelo token autorizado.
- A API compara conta recebedora, referência, valor, moeda BRL e método Pix. Só status confirmado como aprovado ativa o plano.
- A ativação é serializada numa transação PostgreSQL e guarda um marcador único por pagamento; webhooks simultâneos ou repetidos não estendem o ciclo mais de uma vez.
- Cada compra distinta estende o vencimento atual; uma notificação atrasada de um pagamento anterior não duplica a renovação.
- Se o último pagamento ativo for reembolsado/contestado, o acesso pago é bloqueado e a assinatura vai para revisão. O reembolso de uma cobrança antiga não cancela uma renovação posterior.
- O frontend pode consultar o status; não concede acesso apenas por mostrar uma imagem de QR ou por receber um callback no navegador.

Se a conta não estiver conectada, a alternativa Pix manual só pode ser usada quando o proprietário tiver cadastrado a chave manual. Ela exige conferência do crédito no banco e aprovação pelo painel; não é automática.

## Testes antes de Produção

1. App/conta em ambiente de teste.
2. Pix pendente e aprovado.
3. Webhook válido, inválido, repetido e atrasado.
4. Valor ou conta recebedora divergente.
5. Pagamento recusado, expirado e reembolsado/contestado.
6. Duas compras distintas, notificações simultâneas/repetidas e evento atrasado.
7. Ativação por 720 horas, renovação, expiração, reembolso e chargeback.

No sandbox, valide o fluxo com uma conta de teste e credenciais de teste do aplicativo. A documentação de OAuth informa que `test_token=true` gera tokens de teste e `false` tokens live; o backend aplica automaticamente essa escolha pelo ambiente.

A função transacional foi aplicada ao PostgreSQL de Preview e validada com duas chamadas simultâneas para o mesmo pagamento: exatamente uma ativou a assinatura. Ainda falta o teste de ponta a ponta no sandbox Mercado Pago com uma conta autorizada.

Só depois desses testes e da revisão comercial/legal deve-se criar a integração live e conectar a conta de produção.
