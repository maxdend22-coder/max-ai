# Deploy da MAX AI no Replit (HTTPS + Porta Única)

O repositório já está preparado para rodar **API + Worker de Vídeo + App Cliente + Painel do Proprietário** em uma única porta HTTPS (`8080`) no Replit, usando `.replit` e `replit.nix` pré-configurados.

## Endereços após publicar no Replit
- **App do Cliente (PWA):** `https://SEU-APP.replit.app/`
- **Painel do Proprietário (PWA):** `https://SEU-APP.replit.app/owner/`
- **API:** `https://SEU-APP.replit.app/api/*`
- **Healthcheck:** `https://SEU-APP.replit.app/health`

## Passo a passo

1. **Importar do GitHub para o Replit**
   - No Replit, clique em **Create Repl** → **Import from GitHub**.
   - Selecione o repositório da MAX AI (branch `main`).
   - O Replit detectará automaticamente `.replit` e `replit.nix` (Node.js 22 + FFmpeg + fontes).

2. **Configurar os Secrets (aba *Tools > Secrets*)**
   Nunca coloque chaves no código ou no GitHub. Cadastre em *Secrets*:

   | Chave | Obrigatória para produção? | Descrição |
   |---|---|---|
   | `NODE_ENV` | Sim | `production` |
   | `DEV_AUTH_ENABLED` | Sim | `false` (o servidor bloqueia `true` em produção) |
   | `DEV_MOCK_AI` | Sim | `false` |
   | `SERVE_STATIC` | Sim | `true` (já definido no `.replit`) |
   | `EMBEDDED_WORKER` | Sim | `true` (já definido no `.replit`) |
   | `OWNER_EMAILS` | Sim | Seu e-mail de login do proprietário |
   | `FIREBASE_PROJECT_ID` | Sim | ID do projeto Firebase |
   | `FIREBASE_CLIENT_EMAIL` | Sim | E-mail da Service Account |
   | `FIREBASE_PRIVATE_KEY` | Sim | Chave privada da Service Account |
   | `VITE_FIREBASE_API_KEY` | Sim | API Key web do Firebase |
   | `VITE_FIREBASE_AUTH_DOMAIN` | Sim | `seu-projeto.firebaseapp.com` |
   | `VITE_FIREBASE_PROJECT_ID` | Sim | ID do projeto Firebase |
   | `VITE_FIREBASE_APP_ID` | Sim | App ID web do Firebase |
   | `GEMINI_API_KEY` | Sim | Chave da API Gemini (chat e fábrica de projetos) |
   | `GEMINI_MODEL` | Opcional | Padrão: `gemini-3.5-flash-lite` |
   | `GEMINI_SOFTWARE_MODEL` | Opcional | Padrão: `gemini-3.8-flash` |
   | `VIDEO_PROVIDER_MODE` | Opcional | `http` (real), `mock` (teste FFmpeg) ou `disabled` |
   | `VIDEO_PROVIDER_URL` | Se `http` | URL do gateway compatível (`docs/VIDEO_PROVIDER.md`) |
   | `VIDEO_PROVIDER_API_KEY` | Se `http` | Chave do gateway de vídeo |
   | `PIX_KEY` | Opcional | Chave Pix para cobrança manual |
   | `PIX_RECEIVER_NAME` | Opcional | Nome do recebedor Pix |
   | `PIX_BANK_NAME` | Opcional | Banco do recebedor Pix |

   > **Importante:** deixe `VITE_API_BASE_URL` **vazio** no Replit. Assim os apps compilados detectam automaticamente o endereço HTTPS atual (`window.location.origin`).

3. **Compilar e publicar (Deployments)**
   - O `.replit` já define:
     - `build`: `npm run build:replit`
     - `run`: `npm run start:replit`
     - `deploymentTarget`: `vm` (mantém servidor e worker ligados 24/7 com disco persistente).
   - Clique em **Deploy** → **Reserved VM** para obter HTTPS fixo e manter API + worker funcionando continuamente.

4. **Verificar após o deploy**
   - Acesse `/health` e confirme `{ "ok": true, "storage": "Cloud Firestore", ... }`.
   - Faça login em `/owner/` com o e-mail de `OWNER_EMAILS` e abra a aba **Integrações** para confirmar que todos os itens obrigatórios estão verdes.
