# Recebimentos Pix — MAX AI + Sicoob

## Decisão de arquitetura

A MAX AI usará **a conta Sicoob do proprietário como conta recebedora** por meio da API Pix do próprio Sicoob. O Mercado Pago não será utilizado.

O cliente poderá autorizar e pagar pelo aplicativo do banco ou instituição participante do Pix que utiliza. O banco do pagador não precisa ser Sicoob. O valor liquidado é destinado à conta recebedora Sicoob cadastrada para a MAX AI.

O objetivo comercial é uma mensalidade recorrente via Pix Automático, com autorização prévia do pagador no banco dele. Caso o Sicoob não habilite Pix Automático para a conta do proprietário, não ativar cobrança recorrente sem alternativa oficialmente aprovada.

## Fluxo esperado do cliente

1. O cliente escolhe MAX AI Completo por R$ 180 a cada 30 dias.
2. A plataforma cria uma solicitação de autorização de recorrência no Pix Automático, vinculada ao recebedor Sicoob.
3. O cliente autoriza a recorrência no banco ou instituição que usa para pagar; só então as cobranças mensais podem ocorrer conforme o consentimento.
4. A liquidação é recebida na conta Sicoob do proprietário; o backend recebe os eventos e concilia cada cobrança.
5. Antes de ativar/renovar o plano, o backend confere consentimento, identificador, valor em BRL, estado de liquidação e recebedor.
6. O processamento é idempotente: notificações repetidas não podem renovar o plano mais de uma vez.

O navegador, o comprovante enviado pelo cliente e a simples exibição do QR Code nunca são prova suficiente de pagamento.

## Requisitos do Sicoob

Portal oficial: https://developers.sicoob.com.br/portal/

Antes da implementação e homologação, o proprietário precisa confirmar com sua cooperativa/gerente e no Portal Developers:

- Que a conta Sicoob do recebedor está habilitada para integração pela API Pix.
- Cadastro de um aplicativo com a API/escopo **Pix Recebimentos** e aprovação/autorização do aplicativo no canal bancário do Sicoob.
- Credenciais de aplicação entregues pelo Sicoob para homologação e, depois, para produção.
- Certificado digital exigido pelo Sicoob para mTLS (por exemplo, certificado A1/e-CNPJ quando aplicável), chave privada e eventual senha do certificado.
- Chave Pix da conta recebedora que será vinculada às cobranças.
- URLs oficiais de token e API para cada ambiente, escopos liberados, regras de expiração e limites.
- URL de webhook/callback aceita pelo banco e requisitos de autenticação mútua também para as notificações recebidas.

Pix Automático é um produto de adesão e deve ser habilitado pelo Sicoob para a conta PJ elegível. A adesão em canal empresarial é necessária além das credenciais técnicas; não basta preencher agência e conta no painel. A autenticação da API pode envolver credenciais da aplicação e certificado/mTLS, conforme a documentação vinculada ao produto. A configuração final deve seguir exatamente os dados e o manual fornecidos ao aplicativo do proprietário; não presumir endpoints, escopos ou formatos de certificado.

## Segurança e armazenamento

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

## Estado atual do projeto

O painel de proprietário permite registrar a agência, conta e chave Pix de recebimento. **Salvar esses dados não conecta a API do banco. A habilitação do Pix Automático, as credenciais, certificado, notificações e homologação ainda são etapas obrigatórias antes de cobrar clientes.** Até isso estar pronto, a criação de cobranças permanece bloqueada; nenhum pagamento deve ser aprovado manualmente como substituto de uma confirmação bancária.

O código legado Mercado Pago não deve ser reativado nem receber credenciais. O próximo passo técnico é implementar o cliente Sicoob após obter o contrato de API/credenciais/certificado oficiais da conta do proprietário.
