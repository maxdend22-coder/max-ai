# Publicação segura — Tavunor AI

Atualizado em: 1º de janeiro de 2027.

## Separação e segurança

- O único produto público é o **Aplicativo Cliente** (apps/client).
- O **Console do Proprietário** (apps/owner) é privado e exclusivo do dono. Não distribuir seu bundle em PWA, ZIP, Release ou instalador.
- O hostname de produção do painel é max-ai-owner-panel.pages.dev, protegido pelo Cloudflare Access e por autenticação/autorização no backend.
- A política Access verificada autoriza somente o e-mail principal do proprietário; a sessão expira em quatro horas.
- O endpoint /api/owner/overview, testado sem sessão, retorna 401 AUTH_REQUIRED.
- O repositório maxdend22-coder/max-ai ainda está público. Ele contém código da API e do painel, portanto a visibilidade precisa ser alterada para Private nas configurações do GitHub pelo proprietário. A conexão atual não fornece permissão administrativa para essa alteração.
- Depois de privatizar o repositório, testar novamente a integração GitHub do Cloudflare Pages e os workflows antes de qualquer novo deploy.
- O instalador Windows é construído a partir de apps/windows-desktop, que carrega somente a URL do Cliente. O workflow copia somente o .exe para apps/client/public/downloads; o pacote não inclui o painel do proprietário. O binário atual não possui assinatura de código e pode gerar aviso SmartScreen.

## Ambientes em produção verificados

| Componente | Projeto / endereço | Situação verificada |
|---|---|---|
| Cliente | Cloudflare Pages max-ai-cliente — https://max-ai-cliente.pages.dev | Deploy de produção concluído |
| Painel do Proprietário | Cloudflare Pages max-ai-owner-panel — https://max-ai-owner-panel.pages.dev | Deploy de produção concluído, Access ativo |
| API | Vercel max-ai-api — https://max-ai-api-jarvis-a327.vercel.app | Deployment READY; plano Hobby |
| Banco | Supabase max-ai-production, ref xjgsziffsjqmpyeedkax, região sa-east-1 | ACTIVE_HEALTHY; PostgreSQL alcançável |
| Inferência | Cloudflare Worker max-ai-inference | Chat/programação habilitados; quota gratuita finita |
| Vídeo | IMA Studio via MCP e OAuth do cliente | Implementado; primeira conta real ainda não autorizada |

Os projetos Pages usam a branch feature/local-ai-engines como branch de produção. A configuração atual de ambos tem as variáveis Vite VITE_API_BASE_URL, VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY. O Cliente foi implantado com essas variáveis; não confundir builds anteriores e registros antigos de implantação com o estado atual.

Não existe domínio próprio .com ou .com.br configurado. Os endereços públicos atuais são subdomínios pages.dev e vercel.app.

## API, armazenamento e segredos

A API Express roda atualmente em Node.js 24 na Vercel. O healthcheck de produção respondeu HTTP 200 e confirmou:
- Supabase Auth configurado;
- armazenamento PostgreSQL persistente configurado e alcançável;
- chat e programação habilitados;
- geração nativa de vídeo desativada.

O armazenamento persistente usa a Edge Function privada max-ai-store-bridge no Supabase. O backend chama a função com um Bearer token sensível; a chave privilegiada do banco permanece no servidor da função, nunca no browser. O backend também mantém segredos separados para dados bancários Sicoob e integrações OAuth dos clientes, todos somente no ambiente do servidor.

O projeto Vercel está no plano Hobby, cuja política não autoriza o uso comercial pretendido. Não mover a API para outra hospedagem gratuita sem validar runtime, CPU, armazenamento, segredos, CORS, callbacks OAuth e testes integrados. Uma adaptação para Cloudflare Workers Free é uma opção técnica a avaliar, não uma migração pronta.

## Cadastro e e-mail

A autenticação usa Supabase Auth. Cadastro, login e recuperação de senha utilizam o Supabase; o código não envia e-mails diretamente.

O projeto ainda não tem SMTP personalizado configurado. O serviço padrão Supabase limita o envio a dois e-mails por hora para todo o projeto e restringe destinatários à equipe. O SMTP personalizado não está configurado.

A alternativa sem mensalidade em avaliação é Gmail pessoal via SMTP, mas:
- requer verificação em duas etapas e senha de aplicativo;
- o Gmail pessoal tem quota máxima própria (até 500 mensagens/dia);
- não é ilimitado e não é uma garantia de entrega em massa;
- a senha de aplicativo deve ser inserida somente no campo protegido do Supabase, nunca em chat, GitHub ou frontend.

A conexão Supabase atual não tem o escopo auth_config_write para alterar configuração SMTP/Auth via Management API. Não desligar a confirmação de e-mail para contornar o limite. Não declarar cadastro de produção homologado até testar recebimento e recuperação com endereços externos reais.

## Banco e segurança

- Production é separado do projeto de desenvolvimento.
- A tabela public.max_ai_records usa RLS ativado e nenhuma política pública, em modelo deny-by-default; o backend acessa pelo bridge autorizado.
- A consulta do Security Advisor sinaliza proteção contra senhas vazadas desativada. O recurso nativo exige plano pago; como o requisito é custo zero, registrar a limitação em vez de contratar ou simular ativação.
- Fazer testes com duas contas reais para confirmar isolamento de dados, sessões, projetos, vídeos, cobranças e privilégios.
- Confirmar backup/recuperação e disponibilidade compatíveis com o plano gratuito antes de abrir cadastros públicos.

## IA e vídeo

- Chat e programação usam Cloudflare Workers AI por meio do Worker privado max-ai-inference. A quota gratuita é finita; ao esgotá-la, a operação deve falhar sem fallback automático para serviço pago.
- Não habilitar geração nativa paga da Cloudflare.
- O Estúdio de Vídeos usa IMA Studio via MCP e OAuth individual por cliente. Cada cliente conecta a própria conta; os tokens são criptografados e separados por UID.
- O backend só permite modelos que o IMA informe explicitamente como custo zero. Sem modelo de preço zero, bloqueia o pedido.
- O status e a recuperação de mídia do Canvas foram implementados, mas ainda faltam autorização de uma conta real, geração, reprodução e download de teste.
- Não prometer geração gratuita, ilimitada, disponibilidade ou direitos comerciais que o fornecedor externo não confirme.

## Planos, recebimento e vendas

A configuração pública atual apresenta:
- Oferta de lançamento gratuita de cinco horas, sem cartão, iniciada após a primeira tarefa concluída;
- Bronze R$ 39,90/30 dias;
- Prata R$ 69,90/30 dias;
- Ouro R$ 119,90/30 dias;
- Diamante R$ 180/30 dias.

A configuração bancária do proprietário para recebimento Sicoob existe e está criptografada no backend. O fluxo de pagamento continua manual: o proprietário confere o crédito no extrato e ativa o plano. Não há checkout global com confirmação automática nem webhook/integração bancária homologada. Nenhum registro de pagamento foi encontrado no banco de produção na última auditoria.

Não ativar vendas ou renovação automática como se o fluxo estivesse homologado. Testar o pagamento manual em ambiente controlado antes de anunciar disponibilidade comercial.

## Bloqueios de lançamento

1. Tornar o repositório GitHub privado.
2. Definir hospedagem adequada ao uso comercial, respeitando a exigência de custo zero e validando limites reais.
3. Configurar SMTP/Auth, sem desativar confirmação de e-mail, e testar cadastro/reenvio/recuperação.
4. Testar o painel do proprietário no navegador com a conta autorizada.
5. Autorizar uma conta IMA real e testar modelo comprovadamente zero crédito, andamento, histórico e download.
6. Testar chat, programação, persistência, exportação ZIP e isolamento entre duas contas.
7. Homologar recebimento bancário manual e manter checkout automático bloqueado até integração oficial.
8. Publicar Termos de Uso, Política de Privacidade/LGPD, suporte, cancelamento/reembolso e política de uso justo.
9. Testar PWA, instalador Windows, navegadores e dispositivos reais.

Builds e deploys verdes comprovam a publicação de artefatos; não substituem os testes de autenticação, e-mail, vídeo, pagamentos, segurança e hardware. **Não declarar lançamento comercial pronto enquanto os bloqueios acima permanecerem.**
