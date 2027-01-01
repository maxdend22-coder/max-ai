# Alternativa de hospedagem: Netlify Server

Estado: preparação isolada; ainda não publicado e não substitui a produção atual.

## Por que esta alternativa

- O projeto já usa Express e Node.js 24.
- O Netlify Server executa aplicações Express existentes sem o adaptador serverless-http.
- O servidor lida com requisições longas, múltiplos pedidos e escala a zero quando ocioso.
- O plano Free permite uso comercial, com 300 créditos mensais e teto rígido. Quando os créditos acabam, os projetos da equipe pausam até o próximo ciclo. Não há cobrança automática nesse plano.

## Arquitetura preparada

- Frontend público: `apps/client/dist`.
- API: `netlify/server/index.mjs`, que exporta o Express já usado pela API.
- Painel do Proprietário: permanece fora deste deploy público e continua separado atrás do Cloudflare Access.
- Banco: continua no Supabase Production; não criar outro banco nem copiar dados.
- Modelos de IA e IMA: continuam sendo chamados pelo backend com as credenciais privadas do projeto.

## Build

O `netlify.toml` define Node.js 24, publica somente o Cliente e chama `npm run build:netlify`. Esse script compila Cliente e API, sem construir nem publicar o bundle Owner.

Netlify Server procura a entrada em `netlify/server/index.mjs`. O entrypoint importa `server/dist/app.js`, produzido pelo build.

## Configuração privada necessária no Netlify

Cadastrar no painel do Netlify, apenas nos escopos de runtime/build apropriados. Nunca commitar os valores:

- `NODE_ENV=production`
- `AUTH_PROVIDER=supabase`
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_STORE_BRIDGE_URL`
- `SUPABASE_STORE_BRIDGE_TOKEN`
- `OWNER_EMAILS`
- `SICOOB_CONFIG_ENCRYPTION_KEY`
- `USER_INTEGRATIONS_ENCRYPTION_KEY`
- `MAX_AI_INFERENCE_URL`
- `MAX_AI_INFERENCE_TOKEN`
- `MAX_AI_VIDEO_ENABLED=false`
- `PUBLIC_API_URL` com o endereço definitivo do novo site Netlify
- `CLIENT_ORIGIN` com a origem HTTPS do Cliente no Netlify
- `OWNER_ORIGIN=https://max-ai-owner-panel.pages.dev`
- `CORS_ORIGINS` com as origens autorizadas do Cliente e do Console Owner
- `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` para o build do Cliente

O Cliente usa a própria origem quando `VITE_API_BASE_URL` não é definido, portanto a API e o PWA podem compartilhar o mesmo domínio Netlify.

O entrypoint usa `/tmp/tavunor-videos` para arquivos temporários. Esse diretório não é persistente; dados permanentes continuam no Supabase/armazenamento externo.

## OAuth, Auth e testes antes da troca

1. Configurar o novo `PUBLIC_API_URL` antes de testar o OAuth IMA, porque o callback do IMA usa essa origem.
2. Incluir a nova origem HTTPS do Cliente no Site URL e Redirect URLs do Supabase Auth.
3. Manter confirmação de e-mail ativada.
4. Testar /health, /api/public-config, login, recuperação de senha, chat, programação, exportação ZIP, Owner em seu domínio separado e IMA com modelo explicitamente gratuito.
5. Confirmar isolamento entre duas contas, limites do plano, CORS e callback OAuth.
6. Só depois apontar o Cliente público para a implantação Netlify.

## Limites de custo e disponibilidade

O plano Free tem 300 créditos por mês. Netlify Server consome 3 créditos por GB-hora de memória reservada (instância small = 1 GB, portanto 3 créditos por hora de execução); um deploy de produção consome 15 créditos e o tráfego web consome créditos adicionais. No Free, ao esgotar o limite, os projetos da equipe pausam até o próximo ciclo. Isso evita cobrança automática, mas não garante operação contínua ou capacidade ilimitada.

Netlify Server está em Early Access nesta preparação; a documentação anuncia General Availability em 7 de janeiro de 2027. A liberação comercial deve aguardar validação após GA ou teste autorizado em Early Access.

## Bloqueios que ainda impedem o deploy

- Não há conector Netlify disponível nesta sessão; a pesquisa de conectores não encontrou um app Netlify instalado/disponível.
- Ainda não existe endereço Netlify para preencher `PUBLIC_API_URL` e `CLIENT_ORIGIN`.
- Os valores privados atuais do Vercel não foram transferidos; não solicitar nem publicar credenciais no chat.
- SMTP e Redirect URLs do Supabase continuam pendentes de configuração Auth.
- A produção Vercel/Cloudflare existente permanece intacta até homologação.
