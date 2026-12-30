# Publicação em nuvem e instalação como aplicativo

## 1. O GitHub não é o servidor 24/7

O GitHub guarda o código, executa testes e gera os pacotes PWA no workflow. Ele não mantém este backend e o worker de vídeo processando tarefas continuamente. Para funcionar mesmo com o computador desligado, publique:

- `apps/client/dist` como site HTTPS do Cliente;
- `apps/owner/dist` como site HTTPS do Proprietário;
- `server` como serviço API;
- `server/src/worker.ts` como processo worker contínuo;
- armazenamento persistente compartilhado entre API e worker para os MP4s, e Firestore para contas, cobranças e fila. O download é feito pela API autenticada; o diretório local de vídeos não fica público.

Para a versão atual, o caminho mais simples é uma VM/VPS com Docker Compose e disco persistente: `compose.yaml` monta o mesmo volume nos containers API e worker. Não use disco efêmero. Cloud Run com múltiplas instâncias exige adaptar o armazenamento para Google Cloud Storage/S3; esse adaptador ainda não está incluído nesta entrega.

## 2. Firebase

1. Crie um projeto Firebase.
2. Ative Authentication > Email/Password e Google.
3. Crie o banco Cloud Firestore.
4. Publique `firebase/firestore.rules`.
5. Cadastre as credenciais do app web em `VITE_FIREBASE_*`.
6. Crie uma conta proprietária no Authentication e adicione o e-mail exato a `OWNER_EMAILS` no backend.
7. Configure service account no segredo `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL` e `FIREBASE_PRIVATE_KEY`.

## 3. Variáveis do servidor

Copie `.env.example` para `.env` apenas em desenvolvimento. Em produção cadastre cada variável no cofre do serviço de nuvem. Nunca faça commit do `.env`.

Variáveis importantes: `NODE_ENV=production`, `DEV_AUTH_ENABLED=false`, `OWNER_EMAILS`, credenciais Firebase, `GEMINI_API_KEY`, `PIX_KEY`, `VIDEO_PROVIDER_MODE=http`, `VIDEO_PROVIDER_URL`, `VIDEO_PROVIDER_API_KEY`, `VIDEO_STORAGE_DIR`.

A configuração HTTP de vídeo usa um contrato genérico descrito em `VIDEO_PROVIDER.md`. O gateway precisa ser implementado/adaptado ao fornecedor escolhido; não basta colar qualquer chave de vídeo. O modo mock é apenas demonstração com FFmpeg.

## 4. Subir para GitHub

1. Crie um repositório privado ou público no GitHub.
2. Envie o conteúdo deste projeto para a branch `main`.
3. O workflow `Validar e montar max IA` executará testes/build e anexará dois ZIPs PWA como artefatos da execução. Quando houver uma tag `v*` (por exemplo `v1.0.0`), o workflow também criará uma Release e anexará os dois ZIPs de arquivos web PWA. Esses ZIPs são arquivos do site compilado, não APKs nem instaladores nativos.
4. Cadastre secrets/variables de deploy quando escolher o provedor de hospedagem. O arquivo `PUBLICAR_NO_GITHUB.bat` pode enviar o código ao repositório depois que você criar um repositório vazio e autenticar o GitHub. Para criar o primeiro pacote para download na aba Releases, crie uma release/tag `v1.0.0` pela interface do GitHub depois que a validação da branch principal passar. Nenhuma publicação em conta real foi feita por esta entrega.

## 5. Instalar no Android/Chrome

Os aplicativos Cliente e Proprietário são PWAs independentes. Depois de hospedados em HTTPS, os pacotes PWA são instalados pelo navegador (não são APKs).

1. Abra a URL HTTPS do Cliente no Chrome (Windows ou Android).
2. Use o botão `Instalar aplicativo` quando aparecer ou o menu do Chrome > `Instalar max IA` / `Adicionar à tela inicial`.
3. Repita no endereço separado do Proprietário; os dois aplicativos usam a logo oficial enviada pelo proprietário.
4. No Windows, o Chrome cria um aplicativo independente no menu Iniciar; no Android, cria o ícone na tela inicial.

O GitHub não transforma um ZIP em aplicativo automaticamente, e o arquivo de fonte não deve ser distribuído como se fosse um APK. A instalação PWA usa o recurso de instalação do Chrome. Para publicação na Google Play ou geração de APK assinado, ainda será necessário empacotar com Android/Capacitor, configurar o identificador do app, revisar a política de privacidade e assinar a versão. A logo e os ícones base já estão incluídos.

## 6. Construtor de sites, SaaS e aplicativos

O cliente encontra a área **Criar sites e apps**. O fluxo permite selecionar site, SaaS ou aplicativo web/PWA, informar nome, objetivo, público, funcionalidades e stack. O backend solicita ao provedor Gemini 3.8 Flash (configurável em `GEMINI_SOFTWARE_MODEL`) uma estrutura JSON com resumo, arquitetura, arquivos-fonte, roteiro de execução e implantação. O projeto fica associado ao usuário e pode ser exportado em ZIP.

Sem `GEMINI_API_KEY`, somente no modo local de desenvolvimento com `DEV_MOCK_AI=true`, o fluxo entrega um starter demonstrativo simples e o marca como `demo-template`; não deve ser apresentado como geração completa de software por IA. O módulo não cria uma IA/modelo de IA. Para SaaS, valide separadamente todos os serviços de backend, segurança, banco, autenticação e cobrança. O tipo aplicativo gera PWA web, não APK.

## 7. 24 horas por vídeo: realidade operacional

O sistema aceita um alvo máximo de 86.400 segundos no plano pago e divide o trabalho em segmentos. A geração real depende do limite de duração de cada chamada no provedor escolhido. Um vídeo final de 24 horas pode exigir centenas ou milhares de chamadas, renderização prolongada e grande armazenamento. O provedor pode cobrar por segundo/minuto, limitar concorrência ou rejeitar conteúdo. Portanto, o app não consegue prometer vídeo de 24 horas a custo zero ou tempo ilimitado.

O plano único MAX AI Completo custa R$ 180 por 30 dias e pode não cobrir todos os custos de geração. Antes de vender, defina uma política de uso justo, calcule custo por minuto, taxa de falhas, armazenamento e margem. Nenhum limite de tokens é imposto pelo aplicativo, mas o modelo Gemini e os demais provedores têm cotas, limites de contexto e faturamento próprios.

## 8. Local versus nuvem

`INICIAR_TESTE.bat` é apenas para teste no Windows. Não precisa ficar com uma janela PowerShell aberta para produção: após publicar API e worker em serviços gerenciados, eles ficam ativos independentemente do seu computador. Para o teste local, as janelas de terminal abertas pelo `.bat` precisam permanecer abertas até você fechar o teste.
