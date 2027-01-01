# Pendências antes do lançamento público — Tavunor AI

**Fotografia de estado: 1º de janeiro de 2027.** Este checklist separa publicação técnica, testes reais e requisitos comerciais. Não marque uma etapa como concluída somente porque o build passou.

O único produto público é o **Aplicativo Cliente**. O Console do Proprietário é privado e exclusivo do dono. O repositório contém o código da API e do painel Owner; por isso, também precisa ser privado.

## 1. Estado técnico verificado nesta auditoria

- [x] Cliente publicado em Cloudflare Pages: `max-ai-cliente.pages.dev`.
- [x] Console do Proprietário publicado separadamente em `max-ai-owner-panel.pages.dev`.
- [x] Últimos deploys do Cliente e do Console concluídos com sucesso no commit `8a51030b8525eff6365b5625f11b001bbe043687`.
- [x] API de produção publicada na Vercel no deployment `dpl_4AWhrLQYtk2MyfqMWqW6mqEjjW16`, estado `READY`, baseada no commit `8810775dbbeb95f79d5923d8ae002cc526727e16`. A diferença entre esse commit e o commit dos Pages é somente a descrição pública do Estúdio no Cliente.
- [x] Requisição real a `/health` respondeu HTTP 200; Supabase PostgreSQL foi declarado configurado e alcançável; Supabase Auth configurado; chat e programação habilitados.
- [x] Requisição real a `/api/public-config` respondeu HTTP 200 e apresentou a marca Tavunor AI, os planos atuais e a oferta de cinco horas.
- [x] Requisição sem sessão a `/api/owner/overview` respondeu HTTP 401 (`AUTH_REQUIRED`).
- [x] Workflow de validação/build no commit `8a51030...` concluído com sucesso (`53161323996`).
- [x] Workflow de smoke test da API de produção concluído com sucesso (`53161323961`), incluindo leitura PostgreSQL, CORS e rotas protegidas.
- [x] Configuração do projeto Cloudflare Access atual protege `max-ai-owner-panel.pages.dev` e subdomínios; a política verificada permite somente o e-mail principal do proprietário e a sessão é de quatro horas.
- [x] Dados bancários Sicoob do proprietário estão presentes no registro criptografado do backend. A checagem confirmou apenas a existência da configuração, sem revelar os dados bancários.
- [x] Nenhuma integração IMA foi autorizada ainda; a consulta encontrou zero conexões IMA e apenas uma conta de autenticação no Supabase Production.
- [x] O recurso de geração nativa paga da plataforma permanece desligado. A configuração pública indica `external-free-ima`; isso não significa vídeo grátis garantido nem que o provedor externo seja ilimitado.

## 2. Bloqueadores para lançamento comercial

### Código e privacidade

- [ ] **Tornar o repositório GitHub `max-ai` privado.** Na última verificação, a visibilidade ainda era `public`. O Cloudflare Access protege o painel no navegador, mas não esconde o código-fonte de um repositório público.
- [ ] Depois de tornar o repositório privado, confirmar que a integração GitHub do Cloudflare Pages, os workflows e os deploys continuam autorizados.
- [ ] Revisar e restringir artefatos históricos que possam conter o bundle do Owner, anteriores à regra de empacotar somente o Cliente.
- [ ] Fazer login real no Painel do Proprietário em navegador e testar leitura/escrita de rotas administrativas com a conta autorizada.
- [ ] Revisar os dois aplicativos Cloudflare Access encontrados. O aplicativo atual é `Tavunor AI — Painel Privado`; há também um aplicativo legado `MAX AI Owner — Privado`. Não apagar o legado sem confirmar antes que não seja usado.

### Hospedagem da API

- [ ] A API atual usa uma conta Vercel no plano Hobby. A política da Vercel reserva esse plano a uso pessoal e não comercial; ele não é adequado para o lançamento comercial pretendido.
- [ ] Avaliar e homologar uma hospedagem permitida para uso comercial **sem contratar recursos**. O caminho em avaliação é adaptar a API Express para Cloudflare Workers Free, em ambiente separado, com compatibilidade Node e smoke tests. Não substituir a API atual antes de validar todas as rotas.
- [ ] Considerar as cotas do plano gratuito de qualquer provedor. Não existe promessa de computação gratuita, ilimitada e sem cotas. A cota diária, CPU por requisição, persistência e estabilidade precisam ser compatíveis com o uso real.
- [ ] Não migrar a API para Render Free como se fosse produção comercial: o serviço gratuito dorme após inatividade e possui limitações que não são adequadas para o cadastro e a API crítica.
- [ ] Até concluir uma hospedagem comercial adequada, não anunciar a plataforma como pronta para operação comercial de assinaturas.

### Cadastro, confirmação e recuperação de e-mail

- [ ] A autenticação do Cliente usa Supabase Auth (`signUp`, login, reenvio de confirmação e recuperação de senha).
- [ ] O projeto Supabase Production está no plano Free e **não tem SMTP personalizado configurado**. O SMTP interno do Supabase limita o envio a dois e-mails por hora para o projeto inteiro e restringe o envio a endereços autorizados da equipe.
- [ ] Escolher e configurar uma solução SMTP de custo zero que permita enviar confirmação e recuperação a clientes reais. A alternativa investigada é testar Gmail pessoal via `smtp.gmail.com` com senha de aplicativo; o Gmail pessoal tem limite próprio de até 500 mensagens por dia, não é ilimitado e o uso com Supabase precisa ser homologado.
- [ ] Não colocar senha de aplicativo Google, senha de conta, token ou credencial SMTP no GitHub, frontend, mensagens de chat ou variáveis públicas.
- [ ] Depois de configurar o SMTP personalizado, ajustar `rate_limit_email_sent` e `smtp_max_frequency` no Supabase de acordo com a quota real do provedor. Não definir limites que excedam a capacidade do Gmail.
- [ ] Manter confirmação de e-mail ativada. Não contornar o bloqueio desativando confirmação, pois isso permite cadastro usando endereço que o cliente não controla.
- [ ] Testar entrega real de confirmação, reenvio, login após confirmação, recuperação de senha e e-mails de troca de endereço. Verificar caixa de entrada, spam e link de retorno HTTPS.
- [ ] A conexão Supabase disponível nesta sessão permite banco, tabelas e funções, mas não oferece a operação de escrita de configurações SMTP/Auth. Não afirmar que SMTP ou rate limits foram alterados até haver acesso autorizado à configuração Auth.

### Segurança do Supabase

- [x] Supabase Production separado do projeto de desenvolvimento `jxdpeogdasoddurynvcz`.
- [x] API de produção usa armazenamento PostgreSQL persistente por Edge Function bridge protegida, com token privado no backend.
- [x] `public.max_ai_records` tem RLS ativado e não possui políticas públicas; isso mantém a tabela fechada ao Cliente e é intencional porque o backend acessa via bridge privilegiada.
- [ ] A proteção contra senhas vazadas do Supabase Auth está desativada. O Security Advisor sinalizou isso; o recurso nativo exige plano pago. Como a decisão atual é não gastar, registrar a limitação e não simular que foi ativado.
- [ ] Fazer auditoria de dependências, sessões, origens permitidas, políticas RLS, isolamento entre clientes e logs antes de abrir cadastros públicos.
- [ ] Confirmar backup e continuidade. O plano Free não oferece as mesmas garantias de backup e disponibilidade de plano comercial.

### IA e chat

- [x] A API está conectada ao Worker Cloudflare `max-ai-inference`; as variáveis de endpoint e token estão configuradas como variáveis privadas da API.
- [x] O healthcheck indica chat e programação habilitados.
- [ ] Fazer teste funcional autenticado, com conta de cliente real, para chat, programação, criação de projeto, persistência, reabertura de conversa e isolamento entre dois usuários.
- [ ] Medir quotas e limites gratuitos reais de inferência. Não anunciar uso infinito nem custos zero garantidos sem verificar o consumo e os limites do provedor.
- [ ] Testar a exportação ZIP e a prévia dos projetos gerados.

### Geração de vídeo com IMA

- [x] O Estúdio do Cliente possui integração oficial com IMA via MCP e OAuth individual por cliente.
- [x] Os tokens OAuth de cada cliente são criptografados no backend com AES-256-GCM e vinculados ao UID; não devem ser compartilhados entre clientes.
- [x] O backend só oferece modelos que a conta IMA informa explicitamente como custo zero; se nenhum modelo for explicitamente gratuito, a Tavunor bloqueia a geração.
- [x] O código consulta o status de geração e tenta recuperar o arquivo finalizado pelo Canvas do próprio cliente.
- [ ] Autorizar uma conta IMA real e testar conexão, listagem de modelos, envio, progresso, histórico, reprodução e download.
- [ ] Repetir o teste com um modelo explicitamente zero crédito; não iniciar nem testar modelo pago.
- [ ] Revisar licença e termos do IMA antes de prometer direitos de uso comercial.
- [ ] Deixar claro que cotas, fila, disponibilidade e eventuais créditos externos pertencem à conta IMA do próprio cliente, não são garantidos pela Tavunor.
- [ ] Não misturar geração externa IMA com as quotas internas de vídeo da Tavunor: a integração não fornece confirmação autoritativa do consumo ou cobrança externa.

### Pagamentos e planos

- [x] Registro de recebimento bancário Sicoob do proprietário existe e está criptografado no backend.
- [x] O backend cria instruções de transferência bancária manual e não ativa assinatura automaticamente por captura de tela.
- [ ] Testar o fluxo real: criar instrução, transferir valor em ambiente controlado, confirmar crédito no extrato e ativar plano uma única vez.
- [ ] Implementar e homologar confirmação automatizada (API oficial/webhook ou conciliação confiável) antes de vender renovação automática.
- [ ] Até a homologação automatizada, deixar claro que a confirmação é manual e feita pelo proprietário; não anunciar checkout automático.
- [ ] Fazer revisão final de preços, franquias, validade, cancelamento e política de uso justo.

### Documentos e testes legais

- [ ] Publicar Termos de Uso, Política de Privacidade/LGPD, Política de Cookies quando aplicável, suporte/contato, cancelamento/reembolso e política de uso justo.
- [ ] Confirmar responsável pelo tratamento, dados coletados, retenção, exclusão de conta, suboperadores, uso do IMA e transferências internacionais.
- [ ] Testar cadastro, login, recuperação de senha, suspensão, papéis, expiração de plano, cobrança/renovação, exclusão de dados e isolamento entre clientes.
- [ ] Fazer testes em navegadores e dispositivos reais, incluindo PWA instalável e fluxo de atualização.

## 3. Planos publicados atualmente

O endpoint público de produção retornou:
- Oferta de lançamento: cinco horas, sem cartão, iniciada após a primeira tarefa concluída.
- Bronze: R$ 39,90 por 30 dias.
- Prata: R$ 69,90 por 30 dias.
- Ouro: R$ 119,90 por 30 dias.
- Diamante: R$ 180 por 30 dias.

Os limites e recursos devem ser conferidos de novo antes da abertura comercial. O healthcheck e o catálogo público confirmam configuração, não comprovam compra ou entrega de serviço em todos os fluxos.

## 4. Critério de liberação

**Não liberar lançamento comercial** enquanto estiverem pendentes: repositório privado, hospedagem compatível com uso comercial, SMTP de produção e testes reais de Auth, teste real da integração IMA, homologação de pagamentos e documentos legais. Build verde, API `READY` e Pages publicados são necessários, mas não substituem esses testes.
