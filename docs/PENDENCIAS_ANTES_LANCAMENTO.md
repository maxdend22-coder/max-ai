# Pendências antes do lançamento público

Este documento registra o que ainda precisa ser comprovado antes de receber clientes pagantes. A branch de trabalho permanece em Preview; não publicar em Produção sem revisão e autorização.

## Inteligência artificial local

- O chat e a fábrica de software devem usar Qwen via Ollama no MAX AI Local. Nenhum provedor de IA em nuvem ou chave de API deve ser habilitado.
- Testar pareamento, instalação do Qwen, conversa, criação de software, persistência por usuário, desconexão e tratamento de computador offline.
- Confirmar que o chat não faz fallback silencioso para serviços externos.

## Geração de vídeo local (WebGPU)

- O Estúdio usa Diffusers.js no navegador e o Wan 2.1 T2V 1.3B (Apache 2.0), com inferência local por WebGPU; não exige ComfyUI, Ollama, agente desktop ou chave de API de IA.
- O primeiro download do modelo é de aproximadamente 6,7 GB; validar consentimento, espaço do navegador, cancelamento, retomada/cache e re-download após limpeza do cache.
- Não usar o CausVid LoRA do exemplo de quatro passos: a licença é não comercial e a MAX AI tem plano pago. O pipeline comercial usa o modelo-base, sem esse adaptador, e por isso pode demorar mais.
- Testar `WanPipeline.checkAvailability`, WebGPU, WebCodecs/H.264, `device_map: "cpu"`, CPU offload e exportação MP4 em navegadores e aparelhos representativos.
- Medir tempo, memória, erros de GPU, estabilidade, bateria/aquecimento, cancelamento e recuperação em Android compatível, Safari/iOS compatível, notebooks e desktops. O teste de WebGPU não garante que o aparelho consiga carregar o modelo completo.
- Validar os três perfis de saída (aprox. 2, 3 e 5 segundos a 16 fps) com o modelo-base em 30 passos; ajustar o perfil automático somente com medições reais de dispositivos.
- Verificar que prompts, frames e MP4 não são enviados à API MAX AI: o backend recebe somente autorização/identificador da tentativa e confirmação de conclusão. A confirmação online é necessária para aplicar as regras de plano e iniciar o período de teste após tarefa bem-sucedida.
- Em aparelhos incompatíveis, a interface deve explicar a limitação e oferecer o IMA Video apenas como fallback externo, mediante ação explícita e aviso de privacidade. Não chamar esse fallback de processamento local.
- Validar o MP4 final em Chrome/Edge e Safari compatíveis; o encoder H.264/WebCodecs é uma dependência separada da inferência WebGPU.

## Sicoob e mensalidades

- A área administrativa permite registrar os dados da conta recebedora. Salvar agência, conta e chave Pix não é uma conexão bancária.
- Confirmar que a conta do proprietário tem CNPJ ativo, é conta corrente PJ elegível e concluir a adesão do Pix Automático no Sicoob.
- Definir com o Sicoob qual canal a cooperativa habilitará (API própria/Portal Developers ou arquivos CNAB 750) e implementar o fluxo autorizado correspondente.
- Obter credenciais e certificado oficiais, configurar Secrets apenas no backend, implementar API/webhook conforme o contrato do banco e homologar o ciclo de autorização, cobrança e liquidação.
- Testar recorrência autorizada, cancelamento, cobrança vencida, evento repetido, valor divergente e conciliação idempotente.
- Até a homologação, novas cobranças permanecem bloqueadas e nenhum cliente deve ser anunciado como assinante pago.

## Produção e segurança

- Revisar autenticação Supabase/Firebase no ambiente de Produção, allowlist do proprietário, origem do painel Owner e URLs de redirecionamento.
- Confirmar banco persistente e políticas de acesso; manter as operações administrativas apenas no backend.
- Validar cadastro, login, recuperação de conta, expiração do teste gratuito, plano de R$ 180/30 dias, acesso após liquidação e cancelamento.
- Executar a suíte completa, smoke tests, auditoria de dependências e teste ponta a ponta em Preview.
- Validar termos, privacidade, suporte, política de cobrança e domínio público antes de abrir o cadastro ao público.
