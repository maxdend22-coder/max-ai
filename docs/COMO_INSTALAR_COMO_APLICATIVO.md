# Como instalar a MAX AI como aplicativo

A versão destinada ao público é somente o **Aplicativo Cliente**. Ele pode ser instalado como PWA a partir de um endereço HTTPS. O Console do Proprietário é privado e não tem URL pública nem pacote de instalação para clientes.

## Antes de instalar

- O Cliente precisa estar publicado em HTTPS.
- O backend e Supabase Auth precisam estar configurados no mesmo ambiente.
- O ZIP de distribuição contém o build web do Cliente; não é APK nem instalador .exe.
- O workflow de distribuição pública gera somente o pacote do Cliente.

## Google Chrome no Windows

1. Abra o endereço HTTPS do Aplicativo Cliente no Chrome.
2. Clique em Instalar aplicativo, se o botão estiver disponível, ou abra o menu do Chrome e escolha Instalar MAX AI.
3. Confirme a instalação. O Cliente passa a abrir em janela própria.

## Chrome no Android

1. Abra o endereço HTTPS do Cliente no Chrome.
2. Toque em Instalar aplicativo ou use Menu → Adicionar à tela inicial.
3. Abra o ícone MAX AI na tela inicial.

## Geração de vídeo e IA local

- O Estúdio de Vídeos utiliza Wan 2.1/WebGPU no navegador. O modelo pode exigir cerca de 6,7 GB de download, consentimento, GPU/WebGPU, memória e codec MP4 compatíveis.
- Chat e programação local podem usar Qwen/Ollama via MAX AI Local, um companheiro separado que o cliente instala no computador.
- O suporte depende do aparelho, navegador, driver e espaço disponível; não há garantia universal.
- O fallback IMA é externo e requer ação explícita e aviso de privacidade.

## O que não faz parte da distribuição pública

- O Console do Proprietário não é instalado nem distribuído a clientes.
- Não existe uma página pública /owner.
- O projeto Owner não gera ZIP/Release público.
- Não é um APK Android assinado nem publicação na Google Play.
- Não é um instalador nativo .exe para o Cliente.

Um instalador nativo exigiria empacotamento, assinatura e testes específicos para o sistema de destino. O formato atualmente preparado para o público é o PWA Cliente pelo navegador.
