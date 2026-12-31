# Tavunor AI — plataforma de inteligência artificial

A Tavunor AI possui duas áreas com níveis de acesso separados:

- **Aplicativo Cliente (`apps/client`):** produto público, distribuído como PWA instalável por HTTPS.
- **Console do Proprietário (`apps/owner`):** painel administrativo privado, protegido pelo Cloudflare Access e pela autenticação/autorização do backend. Não é distribuído a clientes e não entra em Releases públicos.

O repositório contém também a API e a documentação. Ele deve permanecer **privado**. Os clientes acessam o aplicativo pelo endereço HTTPS da Tavunor AI, sem precisar entrar no GitHub ou baixar o código-fonte.

## Recursos e estado atual

- Chat e programação são processados na nuvem da Tavunor AI. O cliente não precisa instalar modelos, Ollama, ComfyUI ou fornecer chaves de API.
- A Fábrica de Projetos permite criar e exportar projetos de software.
- O Estúdio de Vídeos prepara e copia prompts e abre o gerador gratuito externo do Ima Studio. A geração acontece no site de terceiros; o Cliente só deve prosseguir quando a interface externa confirmar custo zero. A Tavunor não usa API de vídeo paga, não envia arquivos automaticamente e não armazena o resultado externo.
- O sistema de atualização dos PWAs avisa quando uma nova versão está disponível e permite aplicar a atualização pelo próprio aplicativo.
- A autenticação usa Supabase; a permissão do Console do Proprietário é validada pelo backend por meio da allowlist privada `OWNER_EMAILS`.

## Desenvolvimento

Requisitos: Node.js 24 e npm.

```bash
npm install
cp .env.example .env
npm run dev
```

Endereços locais:
- Cliente: http://localhost:5173
- Console do Proprietário: http://localhost:5174 (somente desenvolvimento)
- API: http://localhost:8080/health

Testes e build:

```bash
npm test
npm run build
```

## Publicação

- Publique somente `apps/client/dist` para distribuição pública.
- O Console do Proprietário pode ser publicado apenas no projeto privado próprio, atrás do Cloudflare Access.
- Nunca inclua `apps/owner/dist`, seu bundle ou seu ZIP em Releases/artefatos de distribuição do Cliente.
- Mantenha o repositório GitHub privado. O acesso dos clientes é pelo endereço HTTPS do Aplicativo Cliente.
- Configure API, banco e segredos exclusivamente nos ambientes de backend; nunca inclua segredos no frontend.

Consulte `docs/DEPLOY.md` e `docs/PENDENCIAS_ANTES_LANCAMENTO.md`.
