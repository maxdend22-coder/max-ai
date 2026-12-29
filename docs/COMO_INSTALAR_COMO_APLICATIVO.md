# Como instalar a max IA como aplicativo

A max IA tem dois aplicativos web progressivos (PWA): o espaço do Cliente e o Painel do Proprietário. A logo oficial já foi incluída nos dois.

## Antes de instalar

Os aplicativos precisam estar publicados em HTTPS. O ZIP do repositório contém o código-fonte e os recursos de instalação; um ZIP não instala um programa sozinho. O workflow do GitHub compila os PWAs e publica os ZIPs de distribuição como artefatos quando os testes e o build passam.

Também é necessário publicar e configurar a API e o worker na nuvem, Firebase, Gemini e o provedor de vídeo. Sem essas integrações, a instalação visual do PWA não ativa os serviços de backend.

## Google Chrome no Windows

1. Publique `apps/client/dist` em HTTPS e abra o endereço do Cliente no Chrome.
2. Clique no botão **Instalar app** dentro da max IA ou use o menu do Chrome e escolha **Instalar max IA** (o texto pode variar por versão).
3. Para o proprietário, abra o endereço HTTPS separado do painel e repita a instalação.
4. Os atalhos aparecem no menu Iniciar e abrem em janela própria.

## Chrome no Android

1. Abra o endereço HTTPS do Cliente no Chrome.
2. Toque em **Instalar aplicativo** ou use Menu > **Instalar app** / **Adicionar à tela inicial**.
3. Repita no endereço do Proprietário para instalar o painel administrativo.

## O que esta entrega não é

- Não é um instalador `.exe` do Windows.
- Não é um APK Android assinado nem uma publicação na Google Play.
- Não é um servidor 24 horas. O backend e o worker precisam estar publicados em um serviço de nuvem.

Um `.exe` ou APK nativo exigiria uma etapa de empacotamento, compilação para o sistema de destino, assinatura e testes específicos. A instalação PWA pelo Chrome é o formato já preparado neste repositório.
