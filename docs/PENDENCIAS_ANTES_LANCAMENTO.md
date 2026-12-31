# Pendências antes do lançamento público

O único produto destinado ao público é o **Aplicativo Cliente**. O Console do Proprietário é interno, privado e não pode aparecer em URL pública, artefato, Release ou instalador.

## Segurança do proprietário — bloqueador obrigatório

- [x] Cloudflare Zero Trust/Access configurado para `max-ai-owner-panel.pages.dev` e subdomínios de Preview.
- [x] Política Allow restrita ao e-mail autorizado do proprietário; sessão de 4 horas.
- [x] Backend verifica `OWNER_EMAILS`; perfil persistido, metadata e claims antigos não podem conceder papel Owner.
- [x] Rotas administrativas exigem `requireAuth` e `requireOwner`.
- [x] Workflow público empacota apenas o Cliente; bundle Owner não é incluído no PWA/Release público.
- [ ] Tornar o repositório GitHub `max-ai` privado em Settings → Danger Zone → Change repository visibility → Make private. A conexão GitHub usada aqui não tem operação de mudança de visibilidade.
- [ ] Depois de privatizar o repo, confirmar que Cloudflare Pages e CI mantêm permissão de leitura/deploy para o Cliente.
- [ ] Auditar e restringir artifacts históricos do Owner criados antes da mudança de workflow.
- [ ] Confirmar o login do Owner em navegador real usando a conta autorizada e testar as rotas autenticadas.

## Ambientes e dados — Production separado

- [x] Criado o Supabase `max-ai-production`, projeto `xjgsziffsjqmpyeedkax`, região `sa-east-1`, separado do Supabase de Desenvolvimento `max-ai` (`jxdpeogdasoddurynvcz`).
- [x] Nenhum usuário, assinatura ou dado de teste foi copiado para Production.
- [x] Migrado o esquema `max_ai_records`, RLS deny-by-default, RPCs de armazenamento, ativação de plano e consumo idempotente para Desenvolvimento e Production.
- [x] Restrição de coleções atualizada para incluir `ownerIntegrations` e `videoLocalAttempts`.
- [x] Edge Function `max-ai-store-bridge` implantada no projeto Production com autenticação Bearer própria, allowlist de recursos/RPCs e acesso service-role exclusivamente no servidor da função.
- [x] Vercel Production recebeu URL do bridge, token sensível, URL/chave publicável Supabase, `AUTH_PROVIDER=supabase`, `OWNER_EMAILS`, origens, chave AES-256-GCM do Sicoob, trial de 5h e flags de dev desligadas.
- [ ] Fazer deployment da API usando este código revisado e variáveis Production; confirmar `/health` com Supabase Auth e armazenamento PostgreSQL persistente.
- [ ] Confirmar via teste autenticado que a API Production cria/lê/remove registros usando o bridge e que sem token o bridge retorna 401.
- [ ] Configurar as variáveis de build Production do Cloudflare Pages Cliente: `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`; hoje o projeto Cliente Production ainda só tem `NODE_VERSION`.
- [ ] Atualizar as variáveis Vite do Owner Production para a API e o Supabase Production (não deixar a interface Owner apontando para Preview/Desenvolvimento).
- [ ] Fazer novos builds/deploys Pages somente depois da API Production estar READY e das variáveis terem sido conferidas.
- [ ] Validar cadastro, confirmação de e-mail, login, recuperação de conta, suspensão, papéis, expiração de plano e isolamento entre usuários em Production.

## Oferta de lançamento e planos

- [x] Oferta de lançamento gratuita de 5 horas com acesso completo aos recursos da própria plataforma; sem cartão/cobrança e sem limites de interação ou projetos durante a janela. O gerador externo gratuito tem regras próprias e não é controlado pelo timer.
- [x] Timer não começa ao criar conta, entrar ou consultar o status; começa após a primeira tarefa concluída.
- [x] Bronze R$ 39,90/30 dias: 300 interações, 5 vídeos, 1 projeto ativo.
- [x] Prata R$ 69,90/30 dias: 800 interações, 15 vídeos, 3 projetos ativos.
- [x] Ouro R$ 119,90/30 dias: 1.800 interações, 35 vídeos, 10 projetos ativos.
- [x] Diamante R$ 180/30 dias: 3.500 interações, 60 vídeos e projetos de software sem limite comercial fixo, sujeito a uso justo.
- [x] Quotas verificadas no backend, com ledger/idempotência para retries.
- [x] Painel Owner permite atribuição manual dos quatro planos após confirmação bancária.
- [ ] Concluir testes de ponta a ponta da franquia no fluxo Cliente real e confirmar contadores visíveis/renovação.
- [ ] Definir política final de uso justo e deixar explícito que a opção externa de vídeo depende da elegibilidade e das regras do Ima Studio.

## Inteligência artificial local

- A conversa e a Fábrica usam Qwen via Ollama no MAX AI Local, sem provedor de IA em nuvem e sem fallback silencioso.
- [ ] Testar pareamento, instalação do Qwen, conversa, criação de software, persistência por usuário, desconexão e computador offline.
- [ ] Testar permissões locais, encerramento e remoção do companheiro, incluindo Windows físico limpo.
- [ ] Validar exportação ZIP e prévia dos projetos gerados.

## Geração de vídeo — solicitação externa gratuita

- [x] Removida a dependência de API de vídeo paga da experiência do Cliente; não configurar `FAL_KEY` nem créditos de geração da Cloudflare para esse fluxo.
- [x] Estúdio prepara o prompt, permite copiá-lo e abre o gerador externo do Ima Studio em outra aba.
- [x] Não enviar prompts, imagens ou vídeos automaticamente. O usuário decide o que copiar/colar/enviar no site externo.
- [x] Avisar explicitamente para selecionar somente a opção gratuita e confirmar custo de zero créditos antes de gerar.
- [x] Deixar claro que a geração, a fila, o download e a disponibilidade são controlados pelo Ima Studio; o vídeo não é importado automaticamente para a Tavunor.
- [ ] Fazer teste manual real no Brasil: abrir o Ima Video, confirmar que o pedido escolhido mostra custo zero, gerar um clipe curto e baixar o MP4.
- [ ] Revisar os termos/licença do fornecedor antes de orientar uso comercial ou de conteúdo de terceiros. Não prometer direitos comerciais que a página/termos não confirmem.
- [ ] Confirmar que o usuário consegue identificar e evitar modelos, resoluções ou ferramentas pagas no site externo.
- O serviço externo pode mudar regras, elegibilidade ou fila a qualquer momento. A Tavunor não garante geração gratuita, ilimitada ou disponibilidade contínua e não reembolsa créditos externos.
- Não contabilizar vídeos externos na franquia da Tavunor: não há integração técnica para verificar custo, conclusão ou consumo no Ima Studio.

## Sicoob e mensalidades

- [x] Formulário bancário exclusivo do Owner: agência/cooperativa e número da conta; chave Pix opcional; sem CNPJ e sem razão social.
- [x] Dados bancários cifrados no backend com AES-256-GCM; app Cliente não recebe agência, conta ou chave Pix.
- [ ] Confirmar elegibilidade da conta e habilitação do Pix Automático/API junto à cooperativa Sicoob.
- [ ] Escolher o canal oficial liberado (API Pix Recebimentos ou CNAB 750) e obter contratos, credenciais, certificado/mTLS e escopos necessários.
- [ ] Implementar integração real de cobrança, confirmação de liquidação, webhook/importação CNAB e conciliação idempotente.
- [ ] Homologar cobrança controlada no ambiente de teste antes de ativar checkout.
- Até a homologação, o backend mantém `SICOOB_PIX_NOT_READY` e os botões de assinatura permanecem indisponíveis. Não ativar plano com base apenas em captura de tela do pagador.

## Documentos e lançamento

- [ ] Concluir termos de uso, política de privacidade, suporte, reembolso/cancelamento e política de uso justo.
- [ ] Revisar preços, franquias, validade e apresentação comercial dos planos.
- [ ] Fazer auditoria de segurança e dependências final.
- [ ] Não mesclar o PR Draft nem publicar em Production até que os bloqueadores acima sejam verificados.

## Critério de liberação

A MAX AI só pode ser considerada pronta para lançamento quando os bloqueadores acima forem verificados com evidência. CI verde e Preview publicado são necessários, mas não substituem homologação bancária, testes de hardware e verificação de segurança em Production.
