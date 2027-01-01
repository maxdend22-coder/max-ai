# Status atual da MAX AI — 30/12/2026

## Regra de produto e privacidade

- **Público:** somente o aplicativo Cliente.
- **Privado:** Console do Proprietário, de uso exclusivo do dono da MAX AI.
- O Console Owner não pode ser publicado em URL pública, incluído em ZIP/Release ou entregue a clientes.
- O repositório GitHub ainda precisa ser tornado **Private** pelo proprietário nas configurações do GitHub. A conexão disponível nesta sessão não possui operação administrativa para alterar a visibilidade.

## Segurança e acesso do Console Owner

- O Console Owner permanece no código-fonte, mas não é empacotado em ZIP/Release nem distribuído aos clientes.
- O workflow do GitHub empacota somente o PWA Cliente.
- O servidor Express não serve apps/owner/dist em Production.
- O projeto Pages max-ai-owner permanece como host de Preview, mas foi colocado atrás do Cloudflare Access. A organização Zero Trust MAX AI foi criada, com login pela identidade Cloudflare e política que permite somente a conta/e-mail do proprietário.
- A aplicação Access protege max-ai-owner.pages.dev e os subdomínios *.max-ai-owner.pages.dev, incluindo nomes de deployment e Preview; a sessão expira em 4 horas.
- O backend continua exigindo autenticação e requireOwner. A allowlist OWNER_EMAILS é a única fonte do papel owner em Supabase e Firebase; perfil antigo, metadados ou cadastro público não elevam privilégio.
- Foi adicionado teste para impedir que um perfil Owner persistido ignore a allowlist ou uma suspensão.
- O repositório GitHub ainda está público e precisa ser alterado para Private pelo proprietário. O conector disponível não oferece a operação de mudança de visibilidade.
- Os artefatos históricos de Owner criados antes da mudança de CI precisam ser verificados depois de tornar o repositório privado.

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
- Sicoob: o painel Owner tem campos protegidos para agência/cooperativa, conta, chave Pix e tipo da chave. Esses dados não aparecem no Cliente.
- O Sicoob oferece Pix Automático pelo Internet Banking PJ, sem API: o proprietário pode criar contratos e gerar QR Code/Pix Copia e Cola diretamente no banco. O cliente autoriza no app bancário, e o proprietário acompanha a liquidação no Internet Banking. A MAX AI ainda não importa contratos nem recebe eventos bancários automaticamente.
- A API/checkout interno permanece bloqueado até haver um fluxo de conciliação confiável. Para o caminho manual do Internet Banking, o proprietário deve conferir a liquidação antes de ativar/renovar o plano no painel.

## Estado de lançamento

A MAX AI ainda não pode ser considerada pronta para lançamento comercial. Os bloqueadores são: repositório privado, deploy/variáveis de Production, API Production READY, homologação Sicoob, testes físicos de IA e validação legal/privacidade/suporte.
