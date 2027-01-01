# Planos e oferta de lançamento — Tavunor AI

## Oferta de lançamento gratuita

A oferta é uma avaliação de **5 horas**, sem cartão, cobrança ou dados de pagamento.

Durante o período:
- Chat, voz, programação e os modos de IA disponíveis dentro da Tavunor AI.
- Fábrica de sites, SaaS e aplicativos.
- Sem franquia de interações ou projetos ativos durante a janela de avaliação.
- O cliente pode conectar a própria conta do IMA Studio pelo fluxo OAuth da Tavunor AI. A plataforma consulta os modelos disponíveis nessa conta e só permite solicitar um modelo cujo retorno informe explicitamente custo igual a zero créditos. Modelos pagos, com preço desconhecido ou sem confirmação explícita de gratuidade são bloqueados. A disponibilidade depende do IMA e da conta do cliente.

O relógio não começa em cadastro, login, abertura de tela ou consulta de status. Ele começa somente quando uma tarefa válida da plataforma é concluída pela primeira vez. Se uma tentativa falhar antes da conclusão, não deve iniciar/consumir o teste.

Não há cobrança automática ao final da oferta. Ao terminar as cinco horas, a pessoa escolhe um plano pago para continuar. O teste não cria assinatura financeira nem guarda método de pagamento.

## Assinaturas pagas — ciclo de 30 dias

| Plano | Preço | Interações por ciclo | Projetos de software ativos |
|---|---:|---:|---:|
| Bronze | R$ 39,90 | 300 | 1 |
| Prata | R$ 69,90 | 800 | 3 |
| Ouro | R$ 119,90 | 1.800 | 10 |
| Diamante | R$ 180,00 | 3.500 | Sem limite comercial fixo, sujeito a uso justo |

A integração de vídeo usa a conta IMA autorizada pelo próprio cliente. Ela não consome uma franquia de vídeo ou créditos comprados pela Tavunor: o backend consulta os modelos autorizados e só oferece os que retornam custo explicitamente igual a zero créditos. Não iniciar uma geração se o custo estiver ausente, incerto ou acima de zero. A conta, eventuais condições comerciais e a disponibilidade do serviço continuam sob responsabilidade do IMA e do titular da conta autorizada.

## Regras de consumo

- Consultar status, abrir o app, fazer login e abrir painéis não consome franquia.
- Uma interação é contabilizada depois que a resposta de IA da Tavunor é concluída e salva.
- Um projeto só consome os recursos de projeto previstos no plano depois de ser criado/importado com sucesso.
- O backend verifica as franquias; não confiar apenas em contadores da interface.
- O armazenamento usa operação atômica e ledger com chave de idempotência. Reenvio/retry da mesma tarefa não pode consumir duas vezes.
- O limite de projetos ativos é verificado no backend antes da criação.
- Cada ativação paga inicia ou renova 720 horas (30 dias), reiniciando as franquias do ciclo.
- A solicitação de geração é enviada ao IMA pelo backend usando o vínculo OAuth da conta do cliente; não pedir ao cliente para compartilhar senha ou token da IMA.
- A Tavunor registra os metadados e o estado da tarefa e exibe os endereços de mídia que o IMA retornar. A disponibilidade, retenção e condições de uso do arquivo continuam sujeitas ao IMA.
- Nunca anunciar vídeo garantido ou disponibilidade contínua. A geração depende de a conta IMA estar conectada e apresentar ao menos um modelo de vídeo com custo explicitamente igual a zero.
- A integração de código está implementada, mas precisa de homologação real de OAuth e geração com uma conta IMA de cliente antes de ser anunciada como validada em produção.

## Implementação atual e ressalvas

O catálogo dos quatro planos, a oferta de lançamento, o uso por plano, o ledger idempotente e as ações manuais do Owner estão implementados no branch `feature/local-ai-engines`.

A integração OAuth por cliente está implementada no branch `feature/local-ai-engines`: cada cliente autoriza sua própria conta IMA, e o backend bloqueia modelos cujo custo não seja explicitamente zero. A validação real da autorização, da geração e do retorno/retomada do vídeo ainda depende de uma conta IMA autorizada para teste.

Builds anteriores validados:
- Cliente: sucesso.
- Console Owner: sucesso.
- Servidor: sucesso.
- Testes do servidor: 35 aprovados, 0 falhas.

O checkout Pix do Sicoob continua bloqueado com `SICOOB_PIX_NOT_READY` até contratação/homologação e conciliação bancária reais. A interface mantém os botões de assinatura desativados enquanto o método de pagamento não estiver disponível. Não anunciar que o cliente já pode pagar pela Tavunor AI até esse fluxo estar ativo e testado.

O painel Owner permite atribuir manualmente um dos planos após o proprietário confirmar a liquidação diretamente no Sicoob. Nunca ativar plano com base apenas em uma captura de tela enviada pelo pagador.
