# Publicação segura da MAX AI

## Regra de distribuição

Apenas o **Aplicativo Cliente** é público. O Console do Proprietário é um sistema administrativo interno e privado.

- Não conecte apps/owner a uma hospedagem pública.
- Não crie URLs Pages públicas, artefatos ZIP, Releases ou instaladores do Owner.
- A pipeline pode compilar Owner para validar o TypeScript, mas não pode empacotar nem publicar seu dist.
- Mantenha o repositório GitHub max-ai como **Private**. A visibilidade precisa ser alterada nas configurações do GitHub pelo proprietário.
- O hostname do Console Owner pode existir somente atrás de Cloudflare Access, com identidade Cloudflare e policy Allow restrita ao proprietário para max-ai-owner.pages.dev e *.max-ai-owner.pages.dev.
- Não liberar as URLs de Preview do Owner sem Access; a política deve cobrir o hostname principal e subdomínios.
- O usuário público só deve encontrar o aplicativo Cliente sem autenticação administrativa.

A separação da interface não substitui a segurança do backend: toda rota administrativa precisa de autenticação e requireOwner; o papel owner só pode vir da allowlist de e-mails no backend (OWNER_EMAILS). Cadastro público e campos de perfil não podem conceder acesso administrativo.

## Arquitetura publicada

| Componente | Destino |
|---|---|
| Aplicativo Cliente | Cloudflare Pages ou hospedagem estática HTTPS |
| API Express | Vercel / serviço Node com persistência |
| Console do Proprietário | Ambiente privado, sem publicação pública |
| MAX AI Local | Companheiro opcional instalado pelo próprio cliente para Qwen/Ollama |

A API e o Cliente devem usar o mesmo ambiente (Preview ou Production). Não apontar o site público para API de Preview numa versão comercial.

## Cliente em Cloudflare Pages

Projeto: max-ai-cliente.

- Root: /
- Build: npm ci && npm run build --workspace @max-ia/client
- Output: apps/client/dist
- Node: 24

Variáveis de build necessárias em cada ambiente:
- VITE_API_BASE_URL: URL da API no mesmo ambiente.
- VITE_SUPABASE_URL: URL do projeto Supabase.
- VITE_SUPABASE_PUBLISHABLE_KEY: chave publicável Supabase.

Não incluir apps/owner/dist no output ou no artefato do Cliente. Depois de tornar o repositório privado, confirmar que a integração GitHub Cloudflare ainda tem permissão de leitura/deploy para o projeto Cliente.

## API em Vercel

Projeto: max-ai-api.

- Framework: Express.
- Root directory conforme configuração atual do projeto/monorepo.
- Runtime Node 22/24 conforme build validado.
- Banco persistente Supabase PostgreSQL.
- Healthcheck: /health.

Variáveis de ambiente do backend (configurar pelo cofre do Vercel, nunca no frontend):
- NODE_ENV=production
- AUTH_PROVIDER=supabase
- SUPABASE_URL
- SUPABASE_PUBLISHABLE_KEY
- SUPABASE_SECRET_KEY
- OWNER_EMAILS — somente o(s) endereço(s) pessoal(is) do proprietário.
- CLIENT_ORIGIN e CORS_ORIGINS com o domínio Cliente e, separadamente, a origem Owner protegida por Cloudflare Access.
- DEV_AUTH_ENABLED=false
- DEV_MOCK_AI=false
- PAID_PLAN_PRICE_BRL=180
- PAID_PLAN_DURATION_HOURS=720
- FREE_TRIAL_HOURS=5

Configure redirect URLs do Supabase Auth para o domínio Cliente de Production e o Preview de teste. Não é necessário permitir que o domínio público do Cliente acesse páginas administrativas. O Origin Owner é aceito pela API apenas como origem confiável; Cloudflare Access restringe o site e o backend continua exigindo requireOwner em todas as rotas administrativas.

## IA e geração de vídeo

- Conversa e programação: Qwen via Ollama no MAX AI Local, executado no computador do cliente. Não habilitar Gemini nem outro provedor de IA em nuvem.
- Vídeo: Wan 2.1 T2V 1.3B via Diffusers.js/WebGPU no navegador do cliente. Sem chave de API, ComfyUI, Ollama ou agente desktop para vídeo.
- O modelo pode exigir aproximadamente 6,7 GB de download, GPU/WebGPU, codificação MP4 compatível e espaço/memória suficientes. Não prometer suporte universal.
- O fallback IMA é um serviço externo; só oferecer após ação explícita e aviso de privacidade.
- A API recebe autorização e confirmação de tarefa; o prompt, frames e MP4 do motor local não são enviados à MAX AI.

## Cobranças Sicoob

A integração Pix Automático direta do Sicoob ainda depende de contratação/habilitação da conta PJ, credenciais oficiais, certificado/mTLS, contrato de API, webhook e homologação. A API atual bloqueia novas cobranças com SICOOB_PIX_NOT_READY; não liberar pagamentos até concluir o ciclo real de homologação e conciliação. Nunca contornar essa proteção aceitando comprovantes sem validação bancária.

Client ID, Client Secret, certificados, chave privada e senha do certificado devem entrar somente no cofre do backend depois de fornecidos oficialmente pelo Sicoob. Nunca pedir ou armazenar essas credenciais no chat, no frontend ou no Git.

## Pipeline e artefatos

O workflow principal compila e testa o workspace, mas o único artefato de distribuição pública é:

- max-ia-cliente-pwa-web.zip — conteúdo compilado do Cliente, não APK.

O console Owner não deve aparecer nos artifacts nem em GitHub Releases. O aplicativo Cliente pode ser instalado como PWA a partir de HTTPS; ZIP não é APK.

## Checklist antes de produção

1. Tornar o repositório GitHub privado e confirmar o acesso de deploy do projeto Cliente.
2. Validar a API Production até obter deployment READY e confirmar Supabase/Auth/PostgreSQL no /health.
3. Configurar as três variáveis de build do Cliente em Production (VITE_API_BASE_URL, VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY) e fazer um novo build.
4. Validar cadastro, e-mail de confirmação, login, recuperação de conta, autorização por plano e isolamento de dados entre clientes.
5. Testar Qwen/Fábrica num computador limpo com MAX AI Local e Ollama.
6. Testar geração Wan 2.1 real em dispositivos físicos compatíveis, MP4, memória, aquecimento e cancelamento.
7. Concluir homologação Sicoob ou manter pagamentos bloqueados.
8. Publicar termos, política de privacidade, suporte e política de uso justo.
9. Verificar que nenhum artefato, domínio ou deploy público contém o Console do Proprietário.

Não considerar Preview, CI verde ou um endpoint de health isolado como prova suficiente de prontidão comercial.
