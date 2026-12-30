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
