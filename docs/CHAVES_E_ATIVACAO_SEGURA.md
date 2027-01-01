# Segredos e ativação segura — MAX AI

## Motores de IA

A MAX AI não requer chave de API de IA:

- Chat e programação: Qwen executado via Ollama no MAX AI Local do próprio cliente.
- Geração de vídeo: Wan 2.1 T2V 1.3B executado no navegador com Diffusers.js/WebGPU.
- O vídeo não exige Gemini, API key, ComfyUI ou Ollama. O primeiro download do modelo é de aproximadamente 6,7 GB e exige consentimento, WebGPU, memória, armazenamento e codec MP4 compatível.
- O fallback IMA é externo e só pode ser aberto depois de ação explícita e aviso de privacidade.

## Backend e autenticação

Configurar no cofre do backend, nunca no bundle frontend:

- AUTH_PROVIDER=supabase
- SUPABASE_URL
- SUPABASE_PUBLISHABLE_KEY
- SUPABASE_SECRET_KEY
- OWNER_EMAILS — somente os endereços autorizados pelo proprietário
- CLIENT_ORIGIN e CORS_ORIGINS com os domínios Cliente válidos
- NODE_ENV=production e DEV_AUTH_ENABLED=false em Production

Se o ambiente legado usar Firebase, as credenciais FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL e FIREBASE_PRIVATE_KEY também ficam somente no backend.

O frontend recebe apenas variáveis publicáveis apropriadas ao navegador, como VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY. Nunca usar prefixo VITE_ em segredo, chave privada ou credencial bancária.

O Console do Proprietário é privado: não publicar bundle, PWA, domínio ou rota /owner publicamente. O papel owner é decidido somente no backend por OWNER_EMAILS; metadados e papel persistido não concedem privilégio.

## Conta Sicoob

Salvar agência, conta e chave Pix de recebimento não conecta uma API bancária. A integração Pix Automático ainda depende de habilitação da conta PJ, credenciais oficiais, certificado/mTLS, webhook e homologação.

Client Secret, certificado, chave privada e senha do certificado devem ficar somente em Secrets do backend depois de fornecidos oficialmente pelo Sicoob. Nunca enviar no chat, salvar no GitHub, colocar em VITE_ ou solicitar senha de Internet Banking.

## Pagamentos

O plano definido é MAX AI Completo por R$ 180/30 dias. A cobrança permanece bloqueada até a integração Sicoob ser implementada e homologada. A confirmação bancária precisa ser idempotente e comprovar liquidação antes de ativar o plano. Não usar captura de tela ou comprovante manual como substituto.

## Configuração local

MAX AI Local e Ollama usam pareamento temporário com o computador do cliente. O token local não é uma chave de provedor cloud; não o compartilhe com terceiros.
