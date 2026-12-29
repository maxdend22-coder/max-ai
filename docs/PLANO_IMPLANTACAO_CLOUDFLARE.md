# Plano de implantação Cloudflare — MAX AI

Data: 2026-12-29
Repositório: maxdend22-coder/max-ai
Branch: cloudflare-deploy

## Decisão técnica baseada no código atual

O repositório é um monorepo npm com três workspaces. O diretório correto do projeto é a raiz do repositório (caminho vazio, não `max-ia-platform`). O nome `max-ia-platform` é apenas o campo `name` do package.json.

A implantação configurada atualmente no Worker não é válida para este repositório:
- Build command: `npm run build` compila cliente, painel e servidor Node.
- Deploy command: `npx wrangler deploy` não tem configuração Wrangler no repositório e não transforma o servidor Express em Worker.
- O servidor é Express 5 e usa APIs Node, filesystem local, FFmpeg e worker de longa duração.
- O frontend usa chamadas `/api` na mesma origem por padrão; publicar apenas os arquivos estáticos não fornece essas rotas.

## Arquitetura segura recomendada

1. Frontend cliente: Cloudflare Pages, diretório raiz vazio, comando de build `npm ci && npm run build --workspace @max-ia/client`, diretório de saída `apps/client/dist`.
2. Painel proprietário: segundo projeto Pages, mesma raiz, comando `npm ci && npm run build --workspace @max-ia/owner`, saída `apps/owner/dist`.
3. API: manter temporariamente em runtime Node compatível com Express até uma migração explícita e testada. Não apontar o comando `wrangler deploy` atual para o Express.
4. Vídeos: manter o worker FFmpeg em serviço Node separado com armazenamento persistente. Workers HTTP não substituem automaticamente esse processo.
5. Configuração: definir `VITE_API_BASE_URL` em cada projeto Pages para a URL HTTPS real da API. Configurar CORS da API para as origens Pages. Não usar valores fictícios.
6. Segredos: configurar credenciais Firebase/Gemini e demais chaves somente nos secrets do serviço correspondente; nunca no frontend ou no Git.

## Limitações e decisões pendentes

- Ainda não há URL pública da API nem credenciais reais confirmadas.
- O projeto usa Firebase Auth/Firestore; não há motivo para migrar o banco para D1 nesta etapa.
- O domínio workers.dev aparece desativado na conta, mas Pages pode publicar frontend em endereço pages.dev.
- O endereço do backend, as origens finais e o provedor real de vídeo precisam ser definidos antes de declarar a plataforma funcional.

## Ação imediata no painel Cloudflare

Não repetir Retry build no Worker `max-ai`. O erro de diretório raiz decorre do valor `max-ia-platform`, e mesmo corrigindo-o o deploy continuará inadequado por falta de configuração Wrangler e incompatibilidade do Express/FFmpeg com Workers.

Criar um projeto Pages separado conectado ao mesmo repositório e à branch `cloudflare-deploy`, usando as configurações de build do frontend cliente acima. Isso publica somente o frontend; não declarar API, painel proprietário, autenticação completa ou geração de vídeo como operacionais até validar os serviços correspondentes.
