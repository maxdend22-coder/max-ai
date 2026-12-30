max IA — aplicativo do Cliente

A logo oficial max IA está aplicada à tela de acesso, ao ícone e ao manifesto de instalação.

Este aplicativo oferece chat, voz, memória controlada pelo usuário, plano/assinatura, Construtor de Software com motor local e Estúdio de Vídeos com Wan 2.1/WebGPU no navegador.

O chat e a programação usam Qwen via MAX AI Local/Ollama no computador do cliente, sem chave de API de IA em nuvem. A geração de vídeo usa Wan 2.1 via Diffusers.js/WebGPU no navegador, após consentimento para baixar o modelo (aprox. 6,7 GB). É necessário dispositivo compatível; a checagem inicial não garante suporte universal.

Para usar como aplicativo instalável (PWA, após publicação HTTPS):
1. Gere o build de produção e publique somente apps/client/dist em HTTPS.
2. Configure VITE_API_BASE_URL, VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY antes do build.
3. Publique a API e configure autenticação Supabase, PostgreSQL persistente e regras comerciais no backend.
4. Abra a URL HTTPS no Chrome e escolha “Instalar aplicativo” (ou Menu > “Instalar MAX AI”).

O pacote de código-fonte não é um APK nem um instalador .exe. O backend principal é necessário para login, persistência, cobrança, geração assistida e exportação ZIP.
