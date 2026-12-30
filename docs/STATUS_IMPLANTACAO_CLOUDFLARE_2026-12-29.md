# Status atual da MAX AI — 30/12/2026

## Regra de produto e privacidade

- **Público:** somente o aplicativo Cliente.
- **Privado:** Console do Proprietário, de uso exclusivo do dono da MAX AI.
- O Console Owner não pode ser publicado em URL pública, incluído em ZIP/Release ou entregue a clientes.
- O repositório GitHub ainda precisa ser tornado **Private** pelo proprietário nas configurações do GitHub. A conexão disponível nesta sessão não possui operação administrativa para alterar a visibilidade.

## Segurança do Console Owner

- Projeto Cloudflare Pages max-ai-owner foi desconectado do Git.
- Foram removidas 143 implantações Preview concluídas anteriormente.
- A consulta posterior mostrou zero implantações Preview concluídas e nenhum alias ativo para o último registro.
- Publicação Production já estava desativada e continua desativada.
- O workflow do GitHub foi alterado para empacotar e publicar somente o PWA Cliente.
- A autorização administrativa agora depende da allowlist OWNER_EMAILS no backend, tanto em Supabase quanto em Firebase. O papel Owner antigo no banco não concede acesso.
- Foi adicionado teste para impedir que um perfil antigo Owner ignore a allowlist ou uma suspensão.
- Ainda é necessário tornar o repositório privado e validar que os artifacts históricos do GitHub deixaram de ser públicos.

## Aplicativo Cliente e Preview

- Projeto Cloudflare Pages: max-ai-cliente.
- Preview anteriormente publicado: https://feature-local-ai-engines.max-ai-cliente.pages.dev
- O projeto Cliente está conectado à branch feature/local-ai-engines; a produção continua na branch cloudflare-deploy.
- A Production atual do Cliente é antiga e o build não tem VITE_API_BASE_URL, VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY configuradas. Portanto, ela ainda não está pronta para abrir cadastro público.
- Após tornar o repositório privado, confirmar que a integração Cloudflare ainda pode ler o Git e publicar o Cliente.

## API Preview e Production

- Projeto Vercel: max-ai-api.
- A implantação Preview anterior em 00854173 ficou READY e o healthcheck confirmou Supabase Auth e PostgreSQL persistente alcançáveis.
- Foram feitas novas correções de autenticação, autorização Owner e identificação do motor de vídeo depois dessa implantação. É necessário aguardar e testar uma nova implantação Preview do HEAD atualizado.
- A única implantação Production consultada está em estado ERROR; não há produção operacional confirmada.
- A API ainda deve ser validada em Production antes de qualquer abertura comercial.

## Motores de IA

- Chat e programação: Qwen via MAX AI Local/Ollama no dispositivo do cliente, sem chave de API de IA em nuvem.
- Vídeo: Wan 2.1 T2V 1.3B via Diffusers.js/WebGPU no navegador, sem ComfyUI, Ollama, agente desktop ou Gemini. Download inicial aproximado de 6,7 GB, com consentimento. O vídeo é processado e exportado no aparelho.
- O teste de WebGPU não garante memória suficiente nem compatibilidade universal. Testes em Android, iOS/Safari, notebook e desktop físicos ainda são necessários.

## Plano e cobrança

- Plano único: R$ 180 por 30 dias, programação e vídeo incluídos.
- Teste gratuito: 5 horas, iniciado somente quando a primeira tarefa válida for concluída com sucesso.
- Sicoob: a conta recebedora pode ser cadastrada, mas API Pix Automático, credenciais, certificado/mTLS, webhook e homologação ainda não foram implementados.
- A API mantém criação de cobranças e aprovação de comprovantes bloqueadas até integração bancária confiável. Não cobrar clientes enquanto isso estiver pendente.

## Estado de lançamento

A MAX AI ainda não pode ser considerada pronta para lançamento comercial. Os bloqueadores são: repositório privado, deploy/variáveis de Production, API Production READY, homologação Sicoob, testes físicos de IA e validação legal/privacidade/suporte.
