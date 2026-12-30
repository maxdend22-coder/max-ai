# Motores locais de IA — MAX AI

## Objetivo

Adicionar, sem remover ou substituir os fluxos atuais, um modo de IA executado no computador do cliente. O aplicativo web/PWA continua sendo a interface; um aplicativo complementar local ("MAX AI Local") administra os motores e expõe uma ponte autenticada apenas em loopback.

Nenhuma chave de API é necessária para os modelos locais. O cliente fornece o hardware e o espaço em disco. Não prometer uso ilimitado em qualquer computador: desempenho, tamanho dos modelos, memória e tempo de geração dependem do equipamento.

## Motores selecionados para o primeiro ciclo

### 1. Inteligência geral e programação: Ollama + Qwen

- Runtime: Ollama, API local em `127.0.0.1:11434`.
- Modelo preferencial para programação: `qwen3-coder:30b`, somente em máquinas que passem na verificação de RAM/VRAM.
- Perfil de compatibilidade: oferecer um modelo menor da família Qwen Coder (por exemplo, `qwen2.5-coder:7b`) em máquinas modestas; não tentar baixar o modelo grande automaticamente.
- Responsabilidades: chat, planejamento, código, revisão e geração local de projetos de sites, SaaS e PWAs. Quando o cliente pareia o computador e instala o Qwen, a Fábrica de Projetos pode pedir o JSON estruturado ao modelo local, validar os arquivos no backend e salvá-los na conta para edição, prévia e exportação ZIP.
- Referência: https://ollama.com/library/qwen3-coder

### 2. Geração de vídeo: ComfyUI + Wan 2.2 TI2V-5B

- Runtime/workflow: ComfyUI, com workflow oficial Wan 2.2 TI2V-5B.
- Modelo: `Wan2.2-TI2V-5B`, híbrido texto-para-vídeo e imagem-para-vídeo, com suporte documentado a 720p/24fps.
- O workflow ComfyUI usa offloading nativo e a documentação informa que a versão 5B pode caber em GPU de 8 GB de VRAM; isso não garante velocidade nem sucesso em todas as placas. O repositório de inferência upstream recomenda pelo menos 24 GB de VRAM para seu comando single-GPU de referência. Validar o workflow e o hardware real antes de anunciar compatibilidade.
- A licença indicada pela documentação oficial do ComfyUI para a série Wan 2.2 é Apache 2.0, inclusive uso comercial, preservando avisos e texto da licença. Auditar separadamente cada checkpoint, VAE, encoder, LoRA e dependência redistribuída.
- Referências:
  - https://docs.comfy.org/tutorials/video/wan/wan2_2
  - https://github.com/Wan-Video/Wan2.2
  - https://huggingface.co/Comfy-Org/Wan_2.2

## Arquitetura aditiva

1. Criar `apps/local-agent` como aplicativo complementar para Windows primeiro (depois macOS/Linux).
2. O agente local detecta CPU, RAM, GPU, VRAM, espaço livre e versões instaladas; apresenta um relatório de compatibilidade antes de baixar modelos.
3. Instalar/gerenciar Ollama e ComfyUI de forma isolada, com versões fixadas, logs, atualização e botão de remoção.
4. Downloads de modelos são explícitos, mostram tamanho, origem, licença e espaço necessário; não baixar vários GB sem consentimento do cliente.
5. O agente local oferece uma API HTTP somente em `127.0.0.1`, nunca em `0.0.0.0`. Exigir pareamento explícito com a origem oficial da MAX AI, token aleatório local, validação de Origin/Host, proteção contra CSRF/DNS rebinding e limite de tamanho/tempo das requisições.
6. A PWA detecta o agente local e oferece "Usar IA deste computador". Se não estiver instalado ou não for compatível, mantém os caminhos atuais da nuvem sem falhar.
7. O roteador encaminha chat/código para Ollama e geração de vídeo para ComfyUI. A IA principal pode preparar prompts/roteiros e enviar tarefas para a fábrica de vídeo; não expor shell ou execução arbitrária de comandos ao modelo.
8. Vídeos e artefatos locais permanecem no computador do cliente por padrão. Upload para a nuvem somente após ação explícita do cliente.
9. Manter os endpoints e provedores atuais como fallback opcional. Os modelos locais não criam cobrança por chamada; o acesso comercial às ferramentas da MAX AI continua sujeito ao plano único Completo de R$ 180 por 30 dias. Não ativar provedores pagos adicionais sem aprovação do proprietário.

## Regras de compatibilidade e segurança

- Windows x64 é o primeiro alvo; não fingir que o PWA sozinho consegue instalar drivers, serviços ou modelos.
- Não exigir GPU para chat: oferecer modelo pequeno/CPU quando razoável, com aviso de desempenho.
- Vídeo local só aparece como disponível quando GPU, VRAM, RAM e disco passarem no teste do perfil Wan selecionado.
- Não executar atualizações de drivers nem alterar configurações do sistema automaticamente.
- O serviço local deve ter botão de parar, desinstalar e limpar modelos; preservar projetos do cliente, salvo confirmação específica para apagar.
- Não expor endpoints do Ollama/ComfyUI diretamente à internet.
- Não incluir pesos de modelos no repositório nem no instalador; baixar de fontes oficiais durante a configuração.
- Exibir atribuições/licenças e manter manifestos com versões, hashes e origens dos componentes.

## Estado de implementação e validação

- [x] Agente local Windows x64, endpoint em loopback, pareamento por código temporário e token aleatório.
- [x] Tela PWA para detectar o agente, parear o computador, testar Qwen e iniciar downloads explicitamente.
- [x] Workflow texto-para-vídeo Wan 2.2 TI2V-5B e instalação dos modelos com confirmação e verificação de espaço.
- [x] Fábrica de Projetos: opção para gerar site, SaaS ou PWA diretamente com Qwen local; importação autenticada, validação de arquivos, persistência na conta, editor, prévia e exportação ZIP.
- [x] CI de sintaxe/testes do agente local, testes do backend e build dos PWAs aprovados no commit validado.
- [x] Instalador Windows NSIS x64 compilado pelo GitHub Actions e guardado como artefato de CI.
- [ ] Instalar e executar o instalador em uma máquina Windows limpa.
- [ ] Testar download e inferência real do Qwen em máquina do cliente.
- [ ] Testar geração real de vídeo Wan em GPU compatível, incluindo VRAM, tempo, cancelamento e recuperação.
- [ ] Testar permissão de rede local (Private Network Access/CORS) em navegadores reais.
- [ ] Executar fluxo ponta a ponta no Preview e revisão final de segurança antes de qualquer lançamento.

## Plano de validação restante

- [ ] Fase 1: agente local Windows, diagnóstico de hardware, pareamento seguro e tela de status.
- [ ] Fase 2: instalar/gerenciar Ollama e validar chat local com modelo Qwen pequeno.
- [ ] Fase 3: instalar/gerenciar ComfyUI e validar Wan 2.2 TI2V-5B com texto e imagem.
- [ ] Fase 4: conectar o cliente MAX AI ao agente local sem alterar/remover os fluxos existentes.
- [ ] Fase 5: testes em máquinas de baixa, média e alta capacidade; medir tempo, VRAM, RAM, falhas, cancelamento e recuperação.
- [ ] Fase 6: empacotar instalador assinado e publicar somente depois de revisão de segurança e testes Preview.

## Critério de conclusão

Só considerar a integração pronta quando o instalador funcionar numa máquina limpa, detectar hardware corretamente, instalar os runtimes/modelos mediante consentimento, gerar uma resposta Qwen e um vídeo Wan real, retornar os resultados à interface MAX AI, sobreviver a reinício/cancelamento e não quebrar os caminhos existentes. Até lá, o recurso deve aparecer como experimental/não disponível, nunca simular uma geração concluída.
