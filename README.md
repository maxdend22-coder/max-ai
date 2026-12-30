# max IA — plataforma completa (v1.1.0)

![Logo oficial max IA](branding/logo-max-ia-original.webp)

A logo oficial enviada pelo proprietário está integrada ao ícone instalável, favicon, tela de login e identidade visual dos PWAs Cliente e Proprietário.

Projeto preservado e evoluído a partir do material original em `docs/original/`. A arquitetura separa:

- `apps/client`: aplicativo/PWA dos clientes (Chat IA + Voz, Histórico persistente, Estúdio de Vídeos, Fábrica de Projetos com editor/prévia/ZIP, Memória autorizada e Planos);
- `apps/owner`: painel administrativo/PWA exclusivo do proprietário (Visão geral, Usuários/Permissões/Planos, Pagamentos Pix, Projetos com exportação ZIP/MP4, Status de Integrações e Identidade da Marca);
- `server`: API Express 5, autenticação Firebase Admin, regras de plano, rate limiting, worker de vídeo, construtor de software e modo opcional de porta única (`SERVE_STATIC=true`, `EMBEDDED_WORKER=true`) para Replit;
- `docs`: arquitetura, deploy, fluxo web de vídeo, privacidade e pendências pré-lançamento.

## Novidades da versão 1.1.0

- **Comandos por voz reais** via Web Speech API (`pt-BR`) e leitura de respostas em voz alta (`SpeechSynthesis`).
- **Histórico persistente de conversas** salvo no backend (`/api/chat/sessions`).
- **Fábrica de Projetos aprimorada**: filtro de projetos, editor de arquivos com salvamento no backend, prévia ao vivo em `iframe` isolado, cópia rápida de código, exclusão de projetos e exportação completa em ZIP.
- **Estúdio de Vídeos**: acesso web assistido ao IMA Video, sem exigir ComfyUI, modelos locais ou chave de API da MAX AI. O prompt é copiado manualmente; a geração e o download ocorrem no site externo.
- **Painel do Proprietário completo**: gestão de usuários/papéis (`client`/`owner`), suspensão/reativação de contas, ativação manual do plano único (`VIDEO_PRO` como identificador interno), teste grátis e expiração (`TRIAL`, `FREE_EXPIRED`), download direto de ZIP/MP4 e painel de **Integrações** (diagnóstico sem expor segredos).
- **Segurança reforçada**: rate limiting nas rotas de IA/fábrica/vídeo/cobrança, trava de escrita concorrente no armazenamento local JSON e regras/índices do Firestore atualizados (`appConfig`, `softwareProjects`, `chatSessions`).
- **Pronto para Replit**: arquivos `.replit`, `replit.nix` e scripts `npm run build:replit` / `npm run start:replit`.
- **Correções de compilação TypeScript**: adição de `vite-env.d.ts` nos dois frontends e correção de tipagem do Firebase Auth.

## Regras comerciais configuradas

| Regra | Padrão |
|---|---:|
| Teste grátis inicial | 5 horas a partir do primeiro login |
| Vídeo no teste grátis | Atalho para gerador externo IMA Video; regras próprias do fornecedor |
| Plano único MAX AI Completo (programação + acesso ao gerador externo de vídeo) | R$ 180 / 30 dias |
| Duração da assinatura paga | 720 horas (30 dias exatos) |
| Limites de vídeo | Definidos pela IMA; a MAX AI não consegue aplicar ou garantir cotas do serviço externo |
| Tokens | Sem contador artificial próprio; sujeito às cotas e limites do provedor |
| Após expirar plano pago | Volta a um novo período de teste de 5 horas |

## Comandos principais

```bash
npm install
cp .env.example .env
npm run dev
```

Endereços locais (modo desenvolvimento):
- Cliente: `http://localhost:5173`
- Proprietário: `http://localhost:5174`
- API / Saúde: `http://localhost:8080/health`

Testes e build:
```bash
npm test
npm run build
```

Modo porta única (Replit / HTTPS único):
```bash
npm run build:replit
npm run start:replit
```
- Cliente: `/`
- Proprietário: `/owner/`
- API: `/api/*`
- Healthcheck: `/health`

## Publicação e pendências externas

- **Vídeo web:** o Estúdio abre o IMA Video em uma nova aba. O acesso gratuito é uma declaração do terceiro, sem API documentada para integração automática; leia `docs/LOCAL_AI_ENGINES.md`.

- **Deploy no Replit:** siga [`docs/REPLIT_DEPLOY.md`](docs/REPLIT_DEPLOY.md).
- **Deploy em VPS/Docker ou Firebase Hosting:** siga [`docs/DEPLOY.md`](docs/DEPLOY.md).
- **Vídeo web:** o Estúdio abre o IMA Video em uma nova aba. A geração é externa e manual; consulte [`docs/LOCAL_AI_ENGINES.md`](docs/LOCAL_AI_ENGINES.md) para limites e privacidade.
- **Checklist antes de vender:** consulte [`docs/PENDENCIAS_ANTES_LANCAMENTO.md`](docs/PENDENCIAS_ANTES_LANCAMENTO.md).

## Segurança

- Chaves secretas ficam exclusivamente no backend / Replit Secrets.
- Nunca faça commit de `.env` ou credenciais privadas.
- `DEV_AUTH_ENABLED=true` é bloqueado automaticamente quando `NODE_ENV=production`.
