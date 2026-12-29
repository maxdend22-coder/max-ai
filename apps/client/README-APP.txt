max IA — aplicativo do Cliente

A logo oficial max IA está aplicada à tela de acesso, ao ícone e ao manifesto de instalação.

Este aplicativo oferece chat, criação audiovisual (dependente de fornecedor configurado), memória controlada pelo usuário, plano/assinatura e o Construtor de Software.

No Construtor de Software o cliente pode iniciar um site, SaaS ou aplicativo web/PWA, descrever objetivo/público/funcionalidades, escolher stack, receber arquivos iniciais e roteiro de execução/publicação e exportar o projeto em ZIP. O módulo não cria modelos de IA. Sem GEMINI_API_KEY, apenas no modo local de demonstração, ele entrega um starter estático identificado como DEMO.

Para usar como aplicativo instalável (PWA, após publicação HTTPS):
1. Gere o build de produção e publique apps/client/dist em HTTPS.
2. Configure VITE_API_BASE_URL e as variáveis VITE_FIREBASE_* antes do build.
3. Publique o backend e configure autenticação, Gemini e armazenamento.
4. Abra a URL HTTPS no Chrome e escolha “Instalar aplicativo” (ou Menu > “Instalar max IA”).

O pacote de código-fonte não é um APK nem um instalador .exe. O backend principal é necessário para login, persistência, cobrança, geração assistida e exportação ZIP.
