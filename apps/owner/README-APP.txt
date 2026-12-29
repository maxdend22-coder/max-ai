max IA — painel do Proprietário

A logo oficial max IA está aplicada à tela de acesso, à navegação e ao ícone de instalação.

Painel separado para consultar contas, analisar pagamentos, ver projetos de vídeo e acompanhar sites, SaaS e aplicativos criados pelos clientes.

Para instalar como PWA:
1. Gere o build de produção e publique apps/owner/dist em HTTPS, em endereço separado do cliente.
2. Configure VITE_API_BASE_URL e VITE_FIREBASE_* antes do build.
3. Cadastre o e-mail de proprietário em OWNER_EMAILS no backend.
4. Abra a URL HTTPS no Chrome e escolha “Instalar aplicativo”.

O pacote de código-fonte não é um APK nem um instalador .exe. Depende da API e das credenciais Firebase em produção.
