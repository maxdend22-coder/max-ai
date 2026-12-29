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
