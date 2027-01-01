# MAX AI Local — agente opcional para Qwen

O MAX AI Local é um aplicativo complementar para executar o modelo Qwen no computador do cliente, principalmente para conversa e programação. **Ele não é necessário para abrir o Estúdio de Vídeos da MAX AI.** A geração principal de vídeos ocorre no navegador com Diffusers.js + Wan 2.1 via WebGPU; não exige instalar este agente, Ollama ou ComfyUI. O IMA Video é apenas uma alternativa externa quando o navegador/aparelho não for compatível.

## Uso atual

- Agente local com API restrita a `127.0.0.1`.
- Pareamento explícito por código temporário e token local.
- Diagnóstico básico do computador e verificação do Ollama.
- Chat local com Qwen pelo Ollama.
- Download do modelo Qwen somente após ação explícita do usuário.
- Na Fábrica de Projetos, o Qwen local pode ajudar a gerar sites, SaaS e PWAs; a resposta é validada e importada para a conta MAX AI.
- Aplicativo desktop Electron para Windows. O pipeline GitHub Actions já compilou o instalador NSIS x64, mas isso não substitui instalação e validação manual em um Windows limpo.

## Instalar o Qwen local (opcional)

Instale o Ollama pelo site oficial: https://ollama.com/download/windows

Depois, em PowerShell:

```powershell
ollama pull qwen2.5-coder:7b
```

O modelo ocupa vários GB e usa memória/CPU/GPU do próprio computador. O desempenho varia conforme o equipamento. O cliente pode ignorar essa instalação e continuar usando a geração web de vídeo no Estúdio de Vídeos.

## Aplicativo desktop Windows

Requer Node.js 22 ou superior para desenvolvimento:

```powershell
npm install
npm run desktop:dev --workspace @max-ia/local-agent
```

Para gerar o instalador:

```powershell
npm run desktop:build:win --workspace @max-ia/local-agent
```

O artefato NSIS x64 fica na execução do GitHub Actions; a compilação não prova compatibilidade em todos os PCs.

## Executar o agente sem painel

Requer Node.js 20 ou superior e Ollama iniciado:

```powershell
npm run start:local-agent
```

Abra `http://127.0.0.1:4317/health` para diagnóstico. O código temporário de pareamento aparece no terminal.

## Segurança

- Não exponha a porta do agente na rede local ou na internet.
- O agente deve permanecer em loopback (`127.0.0.1`) e exigir pareamento.
- Não coloque chaves privadas ou senhas no prompt.
- Modelos são baixados de seus fornecedores; confira origem, licença e tamanho antes de aceitar.
- O agente é opcional; não permita que sua ausência bloqueie chat externo ou geração de vídeo web.

## Código legado Wan 2.2 / ComfyUI

A implementação experimental anterior de Wan 2.2 + ComfyUI continua no código para referência técnica, mas não faz parte do caminho principal e não é mostrada como requisito na interface atual. Ela exige instalação de ComfyUI, arquivos de modelo grandes e hardware compatível. Não anunciar como universal, não exigir aos clientes e não usar como condição para acessar o Estúdio de Vídeos.

## Testes e pendências

```powershell
npm run check:local-agent
npm run test:local-agent
```

Os testes automatizados cobrem inicialização do agente, saúde, pareamento, validação de mensagens e operações locais. Ainda é necessário instalar e testar o instalador numa máquina Windows limpa e executar inferência real do Qwen em hardware representativo antes de divulgar esse recurso opcional.
