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
- **Estúdio de Vídeos**: geração local no navegador com Diffusers.js + Wan 2.1 via WebGPU. Usa a GPU do próprio celular, notebook ou computador compatível; não exige ComfyUI, Ollama, agente desktop ou chave de API. O modelo é baixado após autorização (aprox. 6,7 GB). IMA Video fica apenas como alternativa externa para aparelhos incompatíveis.
- **Painel do Proprietário completo**: gestão de usuários/papéis (`client`/`owner`), suspensão/reativação de contas, ativação manual do plano único (`VIDEO_PRO` como identificador interno), teste grátis e expiração (`TRIAL`, `FREE_EXPIRED`), download direto de ZIP/MP4 e painel de **Integrações** (diagnóstico sem expor segredos).
- **Segurança reforçada**: rate limiting nas rotas de IA/fábrica/vídeo/cobrança, trava de escrita concorrente no armazenamento local JSON e regras/índices do Firestore atualizados (`appConfig`, `softwareProjects`, `chatSessions`).
- **Pronto para Replit**: arquivos `.replit`, `replit.nix` e scripts `npm run build:replit` / `npm run start:replit`.
- **Correções de compilação TypeScript**: adição de `vite-env.d.ts` nos dois frontends e correção de tipagem do Firebase Auth.

## Regras comerciais configuradas

| Regra | Padrão |
|---|---:|
| Teste grátis inicial | 5 horas a partir da primeira tarefa concluída com sucesso |
| Geração de vídeo | Local no navegador; sujeita à compatibilidade WebGPU, espaço/memória do aparelho e perfis curtos de 2–5 segundos |
| Plano único MAX AI Completo (programação + geração local de vídeo) | R$ 180 / 30 dias |
| Duração da assinatura paga | 720 horas (30 dias exatos) |
| Limites de vídeo | Dependem do hardware/navegador; processamento executado no aparelho do cliente |
| IA de vídeo | Sem cobrança por chamada de API; download inicial do modelo Wan 2.1 (~6,7 GB) |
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

- **Geração local de vídeo:** o Estúdio executa Wan 2.1 pelo Diffusers.js/WebGPU no navegador. A compatibilidade é verificada antes do download; a checagem inicial não garante memória suficiente em todos os aparelhos. Leia [`docs/LOCAL_AI_ENGINES.md`](docs/LOCAL_AI_ENGINES.md).

- **Deploy no Replit:** siga [`docs/REPLIT_DEPLOY.md`](docs/REPLIT_DEPLOY.md).
- **Deploy em VPS/Docker ou Firebase Hosting:** siga [`docs/DEPLOY.md`](docs/DEPLOY.md).

- **Checklist antes de vender:** consulte [`docs/PENDENCIAS_ANTES_LANCAMENTO.md`](docs/PENDENCIAS_ANTES_LANCAMENTO.md).

## Segurança

- Chaves secretas ficam exclusivamente no backend / Replit Secrets.
- Nunca faça commit de `.env` ou credenciais privadas.
- `DEV_AUTH_ENABLED=true` é bloqueado automaticamente quando `NODE_ENV=production`.
