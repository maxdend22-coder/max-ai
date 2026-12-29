# MAX AI Local — agente complementar (prévia técnica)

Este pacote é a primeira base do agente que permitirá à interface MAX AI conversar com motores instalados no computador do cliente. Ele não substitui a PWA nem a API existente.

## Estado atual

- Diagnóstico de hardware (CPU, RAM e NVIDIA via `nvidia-smi`).
- Verifica se Ollama e ComfyUI estão acessíveis.
- Escuta somente em `127.0.0.1`.
- Pareamento com código temporário exibido no terminal.
- Endpoint de chat local que encaminha mensagens para Ollama.
- Ainda não instala os runtimes/modelos, não inclui instalador Windows e não gera vídeo. Wan 2.2/ComfyUI será conectado numa fase seguinte após validação do workflow e dos requisitos do computador.

## Executar para desenvolvimento

Requer Node.js 20 ou superior. Em outro terminal, inicie Ollama e baixe um modelo compatível:

```powershell
ollama pull qwen2.5-coder:7b
```

Inicie o agente:

```powershell
npm start --workspace @max-ia/local-agent
```

Abra `http://127.0.0.1:4317/health` para ver o diagnóstico. O código de pareamento aparece no terminal. A interface web ainda precisa da etapa de integração para solicitar esse código e chamar `/v1/chat`.

## Endpoints

- `GET /health`: diagnóstico sem dados privados.
- `POST /v1/pair`: recebe `{ "code": "..." }` e devolve token temporário.
- `GET /v1/status`: diagnóstico autenticado.
- `POST /v1/chat`: recebe `{ "messages": [{ "role": "user", "content": "..." }] }`.

O token é perdido ao reiniciar o agente. Não exponha a porta na rede local ou na internet. A lista de origens permitidas deve ser revisada antes do lançamento.

## Próximas etapas

1. Instalador Windows assinado, diagnóstico e consentimento para downloads.
2. Gerenciador de Ollama e seleção automática de modelo por hardware.
3. Gerenciador ComfyUI e workflow Wan 2.2 TI2V-5B.
4. Pareamento e integração da interface MAX AI com o agente local.
5. Testes reais em máquinas com diferentes GPUs; somente depois disponibilizar aos clientes.
