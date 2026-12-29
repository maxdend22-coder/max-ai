# MAX AI Local — agente complementar (prévia técnica)

Este pacote é o agente complementar que permitirá à interface MAX AI conversar com motores instalados no computador do cliente. Ele não substitui a PWA nem a API existente.

## Estado atual

- Diagnóstico de hardware (CPU, RAM e GPU NVIDIA via `nvidia-smi`).
- Verifica se Ollama e ComfyUI estão acessíveis.
- Confere se os três arquivos do Wan 2.2 estão visíveis no ComfyUI.
- Escuta somente em `127.0.0.1`, com código de pareamento temporário e token aleatório.
- Endpoint de chat local encaminhando mensagens ao Ollama.
- Endpoint de geração texto-para-vídeo que envia um workflow Wan 2.2 TI2V-5B ao ComfyUI.
- Instalação consentida dos três arquivos do Wan 2.2, depois que o cliente seleciona a pasta do ComfyUI e o agente confirma pelo menos 20 GiB livres.
- Download do Qwen 7B sob ação explícita do cliente.
- Consulta de estado e download do vídeo gerado através do agente local.
- Inclui um painel desktop inicial em Electron para Windows, com código de pareamento e diagnóstico; o instalador NSIS será produzido pelo pipeline de CI.
- Ainda não instala automaticamente os runtimes/modelos, não está integrado à PWA e não foi validado com geração real em GPUs de clientes.

## Motores locais

### Chat e programação
Instale Ollama pelo instalador oficial: https://ollama.com/download/windows

Depois, em PowerShell:

```powershell
ollama pull qwen2.5-coder:7b
```

O agente usa esse modelo por padrão. Máquinas mais fortes poderão receber um perfil maior após diagnóstico e teste de memória. A API local do Ollama é `http://127.0.0.1:11434`.

### Vídeo Wan 2.2 TI2V-5B
Instale ComfyUI seguindo o guia oficial: https://docs.comfy.org/installation

Atualize o ComfyUI para uma versão que inclua os nós nativos Wan 2.2 e coloque os três arquivos nos diretórios:

| Arquivo | Diretório do ComfyUI |
|---|---|
| `wan2.2_ti2v_5B_fp16.safetensors` | `models/diffusion_models/` |
| `umt5_xxl_fp8_e4m3fn_scaled.safetensors` | `models/text_encoders/` |
| `wan2.2_vae.safetensors` | `models/vae/` |

Os arquivos somam aproximadamente 17 GB. Baixe somente depois de conferir espaço em disco e confirmar que deseja prosseguir. As URLs de origem estão no workflow `workflows/wan22-ti2v-5b.api.json` e no template oficial: https://github.com/Comfy-Org/workflow_templates/blob/main/templates/video_wan2_2_5B_ti2v.json

O perfil inicial de geração é 832×480, 49 frames, 24 fps. É um perfil de teste mais leve do que o template original 1280×704/121 frames. A documentação ComfyUI informa que o modelo 5B pode caber em 8 GB de VRAM com offloading nativo; isso não garante velocidade ou compatibilidade em todas as GPUs.

## Aplicativo desktop Windows

O painel desktop usa Electron 45 e pode ser executado em desenvolvimento com Node.js 22 ou superior:

```powershell
npm install
npm run desktop:dev --workspace @max-ia/local-agent
```

Para gerar o instalador Windows NSIS x64:

```powershell
npm run desktop:build:win --workspace @max-ia/local-agent
```

O instalador é gerado em `apps/local-agent/release/`. A compilação é automatizada no GitHub Actions. O painel mostra o código de pareamento, estado dos motores e hardware detectado.

## Executar o agente sem painel

Requer Node.js 20 ou superior. Com Ollama e/ou ComfyUI já iniciados:

```powershell
npm run start:local-agent
```

Abra `http://127.0.0.1:4317/health` para diagnóstico. O código de pareamento aparece no terminal. A PWA inclui a área “IA deste computador” para solicitar esse código, testar o Qwen e iniciar o download consentido dos modelos.

## API local

- `GET /health`: diagnóstico local.
- `POST /v1/pair`: recebe `{ "code": "..." }` e devolve token temporário.
- `GET /v1/status`: diagnóstico autenticado.
- `POST /v1/chat`: encaminha mensagens ao modelo Ollama.
- `POST /v1/video/models/install`: baixa os três arquivos Wan 2.2 após seleção do diretório e confirmação na interface.
- `GET /v1/video/models/install/{jobId}`: acompanha o progresso do download.
- `POST /v1/video`: envia um prompt para o workflow Wan 2.2 local.
- `GET /v1/video/{promptId}`: consulta o estado da geração.
- `GET /v1/video/{promptId}/file`: transfere o vídeo final.

O token é perdido ao reiniciar o agente. Não exponha a porta na rede local ou na internet. A lista de origens permitidas deve ser revisada antes do lançamento. O agente não executa shell arbitrário nem aceita workflows ComfyUI fornecidos pelo modelo.

## Testes

```powershell
npm run check:local-agent
npm run test:local-agent
```

Os testes automatizados validam inicialização, endpoint de saúde, autenticação por pareamento e rejeição de mensagens inválidas. Eles não substituem teste de inferência com GPU.

## Próximas etapas

1. Instalador Windows assinado, diagnóstico detalhado e consentimento explícito para downloads.
2. Gerenciador de Ollama e seleção de modelo por hardware.
3. Gerenciador ComfyUI e instalação assistida do workflow/modelos Wan 2.2.
4. Pareamento e integração da interface MAX AI com o agente.
5. Testes reais em máquinas com diferentes GPUs, incluindo geração texto-para-vídeo e imagem-para-vídeo.
6. Publicação somente depois de revisão de segurança e testes Preview.
