# Pendências antes do lançamento público

Este documento registra o que ainda precisa ser comprovado antes de receber clientes pagantes. A branch de trabalho permanece em Preview; não publicar em Produção sem revisão e autorização.

## Inteligência artificial local

- O chat e a fábrica de software devem usar Qwen via Ollama no MAX AI Local. Nenhum provedor de IA em nuvem ou chave de API deve ser habilitado.
- Testar pareamento, instalação do Qwen, conversa, criação de software, persistência por usuário, desconexão e tratamento de computador offline.
- Confirmar que o chat não faz fallback silencioso para serviços externos.

## Geração de vídeo

- O Estúdio de Vídeos abre o IMA Video em uma nova aba; não exige ComfyUI, modelos locais, GPU dedicada ou chave de API da MAX AI para esse caminho web.
- A página da IMA declara uso gratuito sem cota diária e sem conta, mas avisa sobre filas em horários de pico. Validar disponibilidade, idioma, país e funcionamento em navegadores reais antes do lançamento; não transformar declaração comercial em garantia contratual.
- A integração atual é um redirecionamento assistido com cópia manual do prompt. Não existe importação automática do MP4 nem API pública gratuita documentada para essa modalidade.
- Exibir o aviso de privacidade antes de redirecionar: prompts, imagens e vídeos enviados ao terceiro são tratados pela IMA e por fornecedores descritos na política deles. Não prometer “100% de segurança”; não recomendar o envio de dados pessoais/confidenciais sem autorização.
- Testar o fluxo em desktop e celular, incluindo fila, erro, retorno à MAX AI, cópia de prompt e download direto no site externo. Não afirmar que um vídeo foi gerado dentro da MAX AI.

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
