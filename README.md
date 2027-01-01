# Tavunor AI — plataforma de inteligência artificial

A Tavunor AI possui duas áreas com níveis de acesso separados:

- **Aplicativo Cliente (`apps/client`):** produto público, distribuído como PWA instalável por HTTPS.
- **Console do Proprietário (`apps/owner`):** painel administrativo privado, protegido pelo Cloudflare Access e pela autenticação/autorização do backend. Não é distribuído a clientes e não entra em Releases públicos.

O repositório contém também a API e a documentação. Ele deve permanecer **privado**. Os clientes acessam o aplicativo pelo endereço HTTPS da Tavunor AI, sem precisar entrar no GitHub ou baixar o código-fonte.

## Recursos e estado atual

- Chat e programação usam a API de nuvem da Tavunor AI. O backend encaminha as solicitações ao Worker de inferência privado; o Cliente não recebe tokens de acesso ao provedor.
- A Fábrica de Projetos permite criar, persistir, pré-visualizar e exportar projetos de software. A exportação ZIP e os fluxos de execução ainda precisam de homologação em dispositivos reais.
- O Estúdio de Vídeo é integrado ao IMA Studio por MCP e OAuth individual. Cada cliente conecta a própria conta IMA; credenciais e tokens ficam criptografados no backend e vinculados ao UID do cliente. A Tavunor só permite selecionar modelos que a API IMA informe explicitamente como custo zero e bloqueia a geração quando não consegue confirmar esse custo. O andamento e a mídia final são recuperados da tarefa/Canvas da própria conta do cliente quando o IMA disponibiliza esses dados.
- A integração IMA depende de autorização e elegibilidade da conta do cliente. A Tavunor não garante modelos gratuitos, créditos, fila, velocidade, disponibilidade nem direitos comerciais que o fornecedor não confirme. Uma conta IMA real ainda precisa ser usada para homologar o fluxo completo.
- O sistema de atualização dos PWAs avisa quando uma nova versão está disponível e permite aplicar a atualização pelo próprio aplicativo.
- A autenticação usa Supabase Auth; a permissão do Console do Proprietário é validada no backend por meio da allowlist privada `OWNER_EMAILS`.
- A API e o banco são separados dos frontends. Segredos ficam somente no ambiente de backend; nunca inclua segredos em `VITE_*`, no Cliente ou no repositório.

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

Consulte `docs/DEPLOY.md` e `docs/PENDENCIAS_ANTES_LANCAMENTO.md` para os detalhes e critérios de liberação. Build publicado ou workflow verde não substituem homologação real de e-mail, autenticação, pagamentos, vídeo, segurança e dispositivos.
