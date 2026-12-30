# Status da implantação Cloudflare — MAX AI

Data: 2026-12-29
Repositório: maxdend22-coder/max-ai
Branch de implantação: cloudflare-deploy

## Projeto Pages confirmado

- Nome: max-ai-cliente
- Endereço Pages reservado: https://max-ai-cliente.pages.dev
- Origem Git: maxdend22-coder/max-ai
- Branch de produção: cloudflare-deploy
- Diretório raiz: /
- Comando: npm ci && npm run build --workspace @max-ia/client
- Diretório de saída: apps/client/dist
- Node: 22

## Estado observado pela API Cloudflare

- Projeto Pages existe e está conectado ao GitHub.
- Configuração de build corresponde à estrutura real do monorepo.
- Ainda não há deployments registrados para o projeto.
- O hostname pages.dev está cadastrado, mas isso não comprova que a aplicação esteja publicada ou funcional.

## Escopo desta implantação

Esta etapa publica somente o frontend cliente. A API Express, o painel do proprietário e o worker de vídeo não são considerados publicados por este projeto Pages. A API atual usa runtime Node e processamento FFmpeg; precisa de hospedagem/runtime compatível e configuração de URL/CORS antes de integrar o frontend.

## Segurança

Não colocar chaves Firebase, Gemini, tokens ou outras credenciais no repositório nem no bundle do frontend. Segredos devem ser configurados no serviço de backend apropriado.

## Próxima validação

O próximo commit nesta branch deve iniciar a compilação automática do Pages. Depois, verificar o resultado do build e abrir a URL publicada antes de declarar o frontend operacional.

## Atualização de Preview — 2026-12-30

- A branch `feature/local-ai-engines` compilou e publicou o PWA de cliente no Cloudflare Pages.
- Alias de Preview da branch: `https://feature-local-ai-engines.max-ai-cliente.pages.dev`.
- Backend da mesma branch implantado no Vercel como Preview: `https://max-ai-api-git-feature-local-ai-engines-jarvis-a327.vercel.app`.
- O `VITE_API_BASE_URL` do Pages está configurado para esse backend somente na configuração de Preview.
- O Vercel Preview recebe `PAID_PLAN_PRICE_BRL=180` e `CORS_ORIGINS` com origens exatas de Preview; as variáveis Production não foram modificadas.
- O frontend Preview ainda precisa de teste real no navegador com login e criação de projeto. O backend ainda precisa de `FIREBASE_PROJECT_ID` para autenticação real e a chave Gemini/provedor cloud de vídeo continuam ausentes/desativados.
- O Preview não é uma liberação comercial. A branch continua Draft e a produção continua na branch `cloudflare-deploy`.

## Painel do proprietário — Preview isolado

- Projeto Pages: `max-ai-owner`.
- Build command: `npm ci && npm run build --workspace @max-ia/owner`.
- Saída: `apps/owner/dist`.
- API do Preview: Vercel `feature/local-ai-engines`.
- A criação do projeto confirmou `production_deployments_enabled=false`; esta integração não publica o painel na branch de produção.
- O primeiro deployment de Preview será acionado por commit na branch `feature/local-ai-engines`.
- A autenticação administrativa real ainda requer preencher `FIREBASE_PROJECT_ID` e as variáveis/credenciais Firebase no backend Preview e as variáveis públicas Firebase no build do painel. Demo login não deve ser habilitado em produção.

## Autenticação Supabase no Preview — 2026-12-30

- Os PWAs Cliente e Proprietário agora suportam Supabase Auth com `@supabase/supabase-js`; Firebase permanece como fallback no ambiente legado.
- O backend verifica access tokens Supabase via `/auth/v1/user` usando apenas a chave publicável. Nenhuma chave secreta é enviada ao navegador.
- Apenas o e-mail listado em `OWNER_EMAILS` recebe o papel inicial de proprietário. `user_metadata` enviado pelo cliente não promove administrador.
- Contas novas recebem um perfil inicial no armazenamento depois da validação do provedor.
- Se o backend hospedado estiver usando apenas arquivo local temporário, a API recusa a autenticação com erro explícito em vez de aceitar operações cujos dados desapareceriam depois.
- Vercel Preview: `AUTH_PROVIDER=supabase` e `SUPABASE_PUBLISHABLE_KEY` configurados. Production não foi alterado.
- Cloudflare Pages Preview Cliente e Proprietário: `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` configurados. Os valores Production continuam sem essas variáveis, preservando o fallback legado.
- **Bloqueio persistente ainda aberto:** o valor da variável Vercel `SUPABASE_SECRET_KEY` está vazio. Sem uma chave de backend válida, `store.ts` não consegue usar `public.max_ai_records`; o Preview reporta armazenamento não persistente e a API bloqueia operações autenticadas. Não usar a chave publicável como substituta.
- Confirmar no Supabase Auth a lista de URLs de redirecionamento: `https://feature-local-ai-engines.max-ai-cliente.pages.dev` e `https://feature-local-ai-engines.max-ai-owner.pages.dev`, além dos endereços locais de desenvolvimento, se forem usados.
- A validação com usuário real, persistência no Postgres e sessão de proprietário depende da configuração correta do segredo de servidor e da confirmação de e-mail.
