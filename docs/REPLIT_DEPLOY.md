# Publicar o aplicativo Cliente da MAX AI

**Este guia é exclusivamente para publicar o aplicativo Cliente. O Console do Proprietário nunca deve ser publicado no Replit nem servido em /owner.**

## Arquitetura

- PWA Cliente: página pública em HTTPS.
- API Express: serviço Node com Supabase Auth e PostgreSQL persistente.
- Console Owner: interno, privado, sem rota pública. O servidor não serve o bundle Owner em Production, mesmo com SERVE_STATIC=true.
- Vídeo: Wan 2.1/WebGPU no navegador do cliente. Não há worker de vídeo cloud ou FFmpeg para esse fluxo.
- Chat/programação local: Qwen/Ollama no MAX AI Local opcional.

O Replit pode ser usado como hospedagem Node, mas não configure uma URL pública /owner nem monte apps/owner/dist na porta pública.

## Variáveis no cofre do serviço

Configure no backend, não no Git:
- NODE_ENV=production
- DEV_AUTH_ENABLED=false
- DEV_MOCK_AI=false
- AUTH_PROVIDER=supabase
- SUPABASE_URL
- SUPABASE_PUBLISHABLE_KEY
- SUPABASE_SECRET_KEY
- OWNER_EMAILS (somente e-mails pessoais autorizados do proprietário)
- CLIENT_ORIGIN e CORS_ORIGINS com o domínio HTTPS do Cliente
- PAID_PLAN_PRICE_BRL=180
- PAID_PLAN_DURATION_HOURS=720
- FREE_TRIAL_HOURS=5

Configure no build do Cliente:
- VITE_API_BASE_URL
- VITE_SUPABASE_URL
- VITE_SUPABASE_PUBLISHABLE_KEY

Nunca adicione Client Secret, certificado mTLS, chave privada, credencial bancária ou segredo Supabase a variáveis VITE_.

## Build e publicação

Para hospedagem do PWA Cliente, compile somente apps/client e publique apps/client/dist. Configure API e Supabase antes do build.

O servidor Express pode ser executado separadamente; se usar SERVE_STATIC=true em Production, ele servirá somente o bundle Cliente. A rota /owner não é servida em Production.

Não criar um único Repl público com apps/client e apps/owner montados juntos. Não criar um artefato público com o Console Owner.

## Pagamentos

A API Sicoob Pix Automático ainda não está integrada nem homologada. A emissão de cobranças permanece bloqueada. Não declare o plano pronto para venda até receber credenciais oficiais, habilitar a conta PJ, implementar mTLS/webhook e concluir a homologação e conciliação.

## Validação

- Confirmar /health com Supabase Auth e PostgreSQL alcançáveis.
- Validar registro/login e isolamento dos dados dos clientes.
- Validar que endpoints /api/owner/* exigem sessão autorizada e negam clientes.
- Confirmar que /owner não publica arquivos do Console em Production.
- Testar Qwen em computador físico e Wan 2.1/WebGPU em aparelhos compatíveis.
- Confirmar que somente o PWA Cliente é publicado.
