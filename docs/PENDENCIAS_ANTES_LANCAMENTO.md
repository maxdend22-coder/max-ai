# Pendências antes do lançamento público

Este documento registra o que ainda precisa ser comprovado antes de receber clientes pagantes. A branch de trabalho permanece em Preview; não publicar em Produção sem revisão e autorização.

## Inteligência artificial local

- O chat e a fábrica de software devem usar Qwen via Ollama no MAX AI Local. Nenhum provedor de IA em nuvem ou chave de API deve ser habilitado.
- Testar pareamento, instalação do Qwen, conversa, criação de software, persistência por usuário, desconexão e tratamento de computador offline.
- Confirmar que o chat não faz fallback silencioso para serviços externos.

## Geração de vídeo local

- Wan 2.2 TI2V-5B e ComfyUI estão integrados ao agente local.
- O perfil implementado é 832×480, 49 quadros a 24 fps (aproximadamente 2 segundos por clipe). Montagem automática de vídeos longos a partir de várias cenas ainda não está implementada.
- Testar em uma máquina Windows real com GPU compatível, espaço livre, driver e ComfyUI instalados. A compilação do instalador não substitui teste físico de instalação e geração.
- Medir tempo, VRAM, estabilidade, falhas e consumo no computador de teste. Não prometer geração em computadores incompatíveis.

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
