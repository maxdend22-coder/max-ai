# Tavunor AI — Aplicativo Windows

Este é o aplicativo de desktop da Tavunor AI. Ele instala uma janela própria no Windows, cria atalhos do Menu Iniciar e abre a versão web da Tavunor AI dentro do WebView2 do Windows. Não é um atalho que abre uma aba do Chrome.

## Arquitetura

- Interface e atualizações de conteúdo são carregadas de `https://max-ai-cliente.pages.dev`.
- Chat e programação continuam nos serviços de IA em nuvem.
- O aplicativo não contém o painel do Proprietário, modelos locais, Ollama, ComfyUI ou segredos.
- A notificação de atualização de conteúdo continua sendo entregue pelo próprio aplicativo Cliente.
- O instalador usa NSIS por usuário e o bootstrapper do WebView2, se o runtime não existir.

## Gerar o instalador em Windows

Requer Node.js 20+, Rust stable e os pré-requisitos Tauri para Windows (Microsoft C++ Build Tools e WebView2).

```powershell
npm install
npx tauri icon ../client/public/icon.svg
npm run tauri -- build --bundles nsis
```

O instalador NSIS é gerado em `src-tauri/target/release/bundle/nsis`.

## Publicação

O workflow `.github/workflows/windows-desktop.yml` cria o instalador em um runner Windows. Ele só copia o arquivo para `apps/client/public/downloads/TavunorAI-Windows-Setup.exe` quando o tamanho final é inferior ao limite de 25 MiB do Cloudflare Pages. Se superar o limite, o workflow falha de propósito; nesse caso será necessário ativar o R2 e hospedar o arquivo fora do Pages.

## Assinatura

Este build não possui certificado de assinatura de código. O Windows pode mostrar um aviso do SmartScreen até que o aplicativo tenha reputação ou receba um certificado de assinatura. Não desative o antivírus nem a proteção do Windows para instalar.
