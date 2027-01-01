# Recebimentos Pix — MAX AI + Sicoob

## Decisão de arquitetura

A MAX AI usará **a conta Sicoob do proprietário como conta recebedora** por meio da integração autorizada do próprio Sicoob, sem intermediador de pagamentos de terceiros.

O cliente poderá autorizar e pagar pelo aplicativo do banco ou instituição participante do Pix que utiliza. O banco do pagador não precisa ser Sicoob. O valor liquidado é destinado à conta recebedora Sicoob cadastrada para a MAX AI.

O objetivo comercial é oferecer quatro níveis pagos de 30 dias via Pix Automático, com autorização prévia do pagador no banco dele. A oferta de lançamento gratuita de 5 horas não gera cobrança nem exige cartão. Consulte os limites e as regras em `docs/PLANOS_E_OFERTA_DE_LANCAMENTO.md`. Caso o Sicoob não habilite Pix Automático para a conta do proprietário, não ativar cobrança recorrente sem alternativa oficialmente aprovada.

## Fluxo esperado do cliente

1. O cliente escolhe um dos quatro planos MAX AI (Bronze R$ 39,90, Prata R$ 69,90, Ouro R$ 119,90 ou Diamante R$ 180) por 30 dias.
2. A plataforma cria uma solicitação de autorização de recorrência no Pix Automático, vinculada ao recebedor Sicoob.
3. O cliente autoriza a recorrência no banco ou instituição que usa para pagar; só então as cobranças mensais podem ocorrer conforme o consentimento.
4. A liquidação é recebida na conta Sicoob do proprietário; o backend recebe os eventos e concilia cada cobrança.
5. Antes de ativar/renovar o plano, o backend confere consentimento, identificador, valor em BRL, estado de liquidação e recebedor.
6. O processamento é idempotente: notificações repetidas não podem renovar o plano mais de uma vez.

O navegador, o comprovante enviado pelo cliente e a simples exibição do QR Code nunca são prova suficiente de pagamento.

## Requisitos do Sicoob

Portal oficial: https://developers.sicoob.com.br/portal/

Antes da implementação e homologação, o proprietário precisa confirmar com sua cooperativa/gerente e no Portal Developers. O painel Owner oferece um atalho para o portal e um texto pronto de solicitação, mas não solicita nem recebe credenciais em nome do proprietário:

- Que a conta Sicoob do recebedor está habilitada para integração pela API Pix.
- Cadastro de um aplicativo com a API/escopo **Pix Recebimentos** e aprovação/autorização do aplicativo no canal bancário do Sicoob.
- Credenciais de aplicação entregues pelo Sicoob para homologação e, depois, para produção.
- Certificado digital exigido pelo Sicoob para mTLS (por exemplo, certificado A1/e-CNPJ quando aplicável), chave privada e eventual senha do certificado.
- Chave Pix da conta recebedora que será vinculada às cobranças.
- URLs oficiais de token e API para cada ambiente, escopos liberados, regras de expiração e limites.
- URL de webhook/callback aceita pelo banco e requisitos de autenticação mútua também para as notificações recebidas.

Pix Automático é um produto de adesão e deve ser habilitado pelo Sicoob para a conta PJ elegível. A adesão em canal empresarial é necessária além das credenciais técnicas; não basta preencher agência e conta no painel. A autenticação da API pode envolver credenciais da aplicação e certificado/mTLS, conforme a documentação vinculada ao produto. A configuração final deve seguir exatamente os dados e o manual fornecidos ao aplicativo do proprietário; não presumir endpoints, escopos ou formatos de certificado.

## Segurança e armazenamento

- Os dados de recebimento cadastrados pelo Owner (agência/cooperativa, número de conta e, quando informada, chave Pix) são criptografados no backend com **AES-256-GCM** antes de serem persistidos. O formulário da MAX AI não solicita razão social nem CNPJ. Se o Sicoob exigir documentos ou dados adicionais para habilitar algum produto, o proprietário os tratará diretamente com a cooperativa, fora do painel. O registro no banco contém apenas um envelope com versão, IV, tag de autenticação e texto cifrado.
- A descriptografia acontece apenas nas rotas `/owner/receiving-account-config`, protegidas simultaneamente por `requireAuth` e `requireOwner`, e a resposta usa `Cache-Control: private, no-store`.
- A API pública e o app Cliente não recebem os dados bancários do proprietário. O endpoint de leitura exige papel Owner validado pelo servidor e não é exposto pelo Cliente.
- A chave `SICOOB_CONFIG_ENCRYPTION_KEY` deve ser uma chave aleatória de 32 bytes, armazenada como **Secret** no ambiente Vercel do backend (Preview e Production); nunca usar prefixo `VITE_`, nunca commitar, nunca colocar no painel Owner ou no app Cliente. Perder ou substituir essa chave sem migração torna os dados cifrados irrecuperáveis.
- O backend bloqueia gravação e descriptografia se a chave estiver ausente ou inválida. Dados bancários antigos em texto puro são migrados para o envelope cifrado durante a primeira leitura autenticada do Owner; a substituição é feita sem merge. Cadastros criptografados antigos também são regravados sem razão social, CNPJ ou sinalizador de elegibilidade empresarial legado.
- Client Secret, certificado, chave privada e senha do certificado serão configurados somente como Secrets do backend.
- Não enviar esses dados pelo ChatGPT, navegador, formulário público ou commit Git.
- Não armazenar certificado/chave em `apps/client`, `apps/owner` nem em variáveis `VITE_*`.
- O backend deve usar TLS mútuo nas chamadas exigidas pela API e proteger o material criptográfico em repouso.
- O webhook deve validar a origem conforme o mecanismo exigido pelo Sicoob (incluindo mTLS quando exigido) e, em seguida, consultar/conciliar a cobrança diretamente no banco.
- Se o runtime serverless não conseguir validar o certificado cliente do webhook de forma suportada, usar uma camada de entrada segura que valide mTLS antes de encaminhar o evento à API. Não aceitar webhook público sem essa validação.

## Ambientes e homologação

1. Obter credenciais e certificado de homologação no Sicoob.
2. Configurar secrets somente no ambiente Preview.
3. Registrar o callback/webhook solicitado pelo Sicoob e validar autenticação mútua.
4. Criar cobrança sandbox e conferir QR Code, Pix Copia e Cola, expiração e valor.
5. Pagar usando uma conta de teste de outra instituição, quando o Sicoob disponibilizar esse cenário.
6. Verificar notificação e conciliação server-side; testar evento inválido, repetido, atrasado, cobrança não paga, valor divergente e chave recebedora divergente.
7. Confirmar que uma cobrança aprovada ativa 720 horas apenas uma vez; expiradas/recusadas não ativam.
8. Só depois de todos os testes, provisionar credenciais live e configurar o ambiente de Produção separadamente.

## Caminho de entrada sem API: Internet Banking PJ

O Sicoob documenta um caminho oficial para começar a receber Pix Automático sem integrar uma API: o proprietário cria e administra os contratos diretamente pelo Internet Banking Empresarial. O guia oficial indica o menu **Pix → Pix Automático**, onde o recebedor contrata a modalidade, cria um contrato, gera QR Code/Pix Copia e Cola e acompanha autorizações e cobranças. O cliente autoriza a recorrência no aplicativo do próprio banco. Consulte o [guia oficial do Pix Automático no Internet Banking (PDF)](https://www.sicoob.com.br/documents/20128/263767294/Guia%2Bdo%2BPix%2BAutom%C3%A1tico.pdf/a3495011-e838-8d29-9503-34ca58384c47?download=true&t=1756901551161&version=1.0).

Fluxo operacional inicial:
1. O proprietário informa no painel Owner somente a cooperativa/agência e o número da conta; a chave Pix é opcional. Não há campo de CNPJ ou razão social.
2. O proprietário contrata Pix Automático no Internet Banking PJ do Sicoob.
3. No Internet Banking, cria um contrato de cobrança para o cliente, com o valor e a periodicidade acordados.
4. Envia ao cliente o QR Code ou código Copia e Cola criado pelo próprio Sicoob.
5. O cliente autoriza a recorrência no app do seu banco.
6. O proprietário acompanha a liquidação no Internet Banking Sicoob e só então ativa/renova os 30 dias do cliente no painel Owner.

**Limite desta etapa:** o painel MAX AI ainda não importa contratos, envia QR Code específico por cliente nem recebe notificações bancárias automáticas. A conferência e a ativação permanecem manuais. O botão de ativar 30 dias no painel deve ser usado somente depois de conferir a liquidação no Sicoob. Não marcar uma simples captura de tela do pagador como confirmação.

## Estado atual do projeto

O painel Owner concentra o cadastro do recebimento em uma única tela. **A tela e a API existem somente para o Proprietário; o app Cliente não recebe, consulta nem exibe os dados da conta recebedora.** O formulário solicita apenas: (1) agência/cooperativa Sicoob; (2) número da conta corrente; (3) chave Pix opcional e seu tipo. Não solicita CNPJ, razão social nem confirmação de conta PJ. Se o banco exigir documentação ou identificação adicional para habilitar a API ou o Pix Automático, essa etapa será tratada diretamente com o Sicoob. A tela separa três etapas: (1) cadastrar a conta; (2) consultar/solicitar ao Sicoob a habilitação do canal disponível; (3) instalar a configuração técnica autorizada nos Secrets do backend e validar a conexão. Os dados ficam criptografados com AES-256-GCM. Salvar ou marcar que a solicitação foi enviada **não conecta a API, não cria contrato e não confirma pagamento**. A UI só poderá exibir conexão validada depois de existir uma implementação real de autenticação/teste e conciliação no backend.

O app Cliente permanece sem emissão de cobrança integrada até existir um fluxo seguro que vincule cada contrato à conta do cliente e permita conciliação. Portanto, ainda não se deve anunciar o checkout automático dentro da MAX AI como ativo.

## Próxima etapa de automação

Depois de o Sicoob liberar e o proprietário escolher o canal:
- **API Pix Recebimentos:** implementar credenciais oficiais, certificado/mTLS e webhook, conforme documentação específica habilitada para a conta; ou
- **Arquivos CNAB 750:** implementar exportação/importação e conciliação com os layouts que o Sicoob disponibilizar para o cooperado.

Em qualquer canal, validar autorização, contrato, valor, recebedor, estado de liquidação, reenvio e idempotência antes de ativar plano automaticamente.
