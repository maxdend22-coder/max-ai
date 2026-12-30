# Plano de implantação Cloudflare — MAX AI

Atualizado em: 30/12/2026

## Regra inegociável

- O único site público é o Aplicativo Cliente.
- O Console do Proprietário é privado e de uso exclusivo do dono.
- Não publicar apps/owner, apps/owner/dist, ZIP, Release, artefato ou rota pública /owner.
- O repositório GitHub deve ser Private. A alteração de visibilidade precisa ser feita pelo proprietário nas configurações do GitHub.
- O antigo projeto Pages max-ai-owner foi desconectado do repositório e teve suas implantações Preview concluídas removidas.

## Projeto Cloudflare Pages Cliente

Projeto: max-ai-cliente.

- Root directory: /
- Build command: npm ci && npm run build --workspace @max-ia/client
- Output directory: apps/client/dist
- Node: 24
- Production branch: cloudflare-deploy
- Preview branch de trabalho: feature/local-ai-engines

Variáveis exigidas no build de cada ambiente:
- VITE_API_BASE_URL (API do mesmo ambiente)
- VITE_SUPABASE_URL
- VITE_SUPABASE_PUBLISHABLE_KEY

Production ainda precisa dessas variáveis e de um novo build. O site de produção atual é antigo e não deve receber cadastros públicos.

## API

A API Express deve permanecer em runtime Node compatível, com Supabase Auth, PostgreSQL persistente e segredos no cofre do backend. Cloudflare Pages publica só o frontend estático; não fornece automaticamente as rotas da API.

## Console Owner

O projeto Pages max-ai-owner deve permanecer sem integração Git e sem deploys. O servidor Express também foi alterado para não servir apps/owner/dist em Production, mesmo quando SERVE_STATIC=true. A rota /owner não deve estar disponível publicamente.

Antes de reabrir acesso ao Owner, criar um endereço privado protegido por Cloudflare Access/VPN ou solução equivalente, com política de identidade restrita ao proprietário. Nunca reutilizar o hostname pages.dev público antigo.

## IA e vídeo

- Qwen/Ollama para chat/programação via MAX AI Local no dispositivo do cliente.
- Wan 2.1 T2V via Diffusers.js/WebGPU no navegador do cliente.
- Não usar Gemini, chaves de API de IA, ComfyUI ou serviço de vídeo em nuvem.
- A geração de vídeo exige WebGPU, memória, armazenamento, e codec MP4 compatível; testes físicos de aparelhos ainda são obrigatórios.

## Cobrança

A integração Sicoob Pix Automático ainda não foi implementada/homologada. Enquanto faltar credencial oficial, certificado/mTLS, webhook e conciliação, as cobranças permanecem bloqueadas.

## Critérios de publicação

1. Tornar o repositório privado.
2. Confirmar que Cloudflare Pages Cliente consegue continuar lendo o repo privado.
3. Configurar variáveis Production de API e Cliente.
4. Obter deploy Production READY da API e validar Auth/PostgreSQL.
5. Executar testes manuais de cadastro, login, planos e isolamento de clientes.
6. Testar Qwen e geração real Wan 2.1 em equipamentos físicos.
7. Homologar Sicoob ou manter vendas desativadas.
8. Verificar que nenhum deploy, artifact, Release ou domínio público expõe o Console Owner.
