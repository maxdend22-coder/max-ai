# Cloudflare Pages — publicação do cliente

Este arquivo documenta a configuração de implantação do aplicativo cliente MAX AI.

- Repositório: maxdend22-coder/max-ai
- Branch de implantação: cloudflare-deploy
- Build na raiz: npm ci && npm run build --workspace @max-ia/client
- Saída: apps/client/dist

A publicação do Pages contém apenas os arquivos estáticos do cliente. A API, painel proprietário e processamento de vídeo são serviços separados e não devem ser considerados implantados por este projeto.
