# Planos e oferta de lançamento — Tavunor AI

## Oferta de lançamento gratuita

A oferta é uma avaliação de **5 horas**, sem cartão, cobrança ou dados de pagamento.

Durante o período:
- Chat, voz, programação e os modos de IA disponíveis dentro da Tavunor AI.
- Fábrica de sites, SaaS e aplicativos.
- Sem franquia de interações ou projetos ativos durante a janela de avaliação.
- O Estúdio pode preparar um prompt e abrir o gerador externo gratuito do Ima Studio. Esse serviço tem regras, elegibilidade e disponibilidade próprias e não é uma função nativa nem garantida pela Tavunor AI.

O relógio não começa em cadastro, login, abertura de tela ou consulta de status. Ele começa somente quando uma tarefa válida da plataforma é concluída pela primeira vez. Se uma tentativa falhar antes da conclusão, não deve iniciar/consumir o teste.

Não há cobrança automática ao final da oferta. Ao terminar as cinco horas, a pessoa escolhe um plano pago para continuar. O teste não cria assinatura financeira nem guarda método de pagamento.

## Assinaturas pagas — ciclo de 30 dias

| Plano | Preço | Interações por ciclo | Projetos de software ativos |
|---|---:|---:|---:|
| Bronze | R$ 39,90 | 300 | 1 |
| Prata | R$ 69,90 | 800 | 3 |
| Ouro | R$ 119,90 | 1.800 | 10 |
| Diamante | R$ 180,00 | 3.500 | Sem limite comercial fixo, sujeito a uso justo |

A opção de solicitação ao Ima Studio é externa e não consome uma franquia de vídeo da Tavunor. O site externo pode oferecer um modo gratuito, mas a elegibilidade e o custo de cada solicitação devem ser conferidos pelo próprio usuário no momento da geração. Se o gerador indicar créditos, preço ou assinatura, não prosseguir. Os planos da Tavunor não compram créditos nem cobrem cobranças desse terceiro.

## Regras de consumo

- Consultar status, abrir o app, fazer login e abrir painéis não consome franquia.
- Uma interação é contabilizada depois que a resposta de IA da Tavunor é concluída e salva.
- Um projeto só consome os recursos de projeto previstos no plano depois de ser criado/importado com sucesso.
- O backend verifica as franquias; não confiar apenas em contadores da interface.
- O armazenamento usa operação atômica e ledger com chave de idempotência. Reenvio/retry da mesma tarefa não pode consumir duas vezes.
- O limite de projetos ativos é verificado no backend antes da criação.
- Cada ativação paga inicia ou renova 720 horas (30 dias), reiniciando as franquias do ciclo.
- A solicitação externa de vídeo não é transmitida automaticamente: o usuário copia o prompt, abre o site do Ima Studio e decide o que envia.
- Vídeos gerados no Ima Studio permanecem no serviço externo até que o usuário os baixe. A Tavunor não recebe, hospeda, revisa, armazena ou garante esses arquivos.
- Não anunciar geração nativa, ilimitada ou garantida de vídeo pela Tavunor enquanto não houver um provedor de produção validado e financiado. O fluxo atual não usa API paga de vídeo.

## Implementação atual e ressalvas

O catálogo dos quatro planos, a oferta de lançamento, o uso por plano, o ledger idempotente e as ações manuais do Owner estão implementados no branch `feature/local-ai-engines`.

A mudança para o fluxo externo gratuito está sendo validada no branch `feat/free-ima-video-request`. Ela substitui a chamada da API de vídeo por preparação/cópia de prompt e abertura do gerador externo; não ativa créditos, chaves ou APIs pagas.

Builds anteriores validados:
- Cliente: sucesso.
- Console Owner: sucesso.
- Servidor: sucesso.
- Testes do servidor: 35 aprovados, 0 falhas.

O checkout Pix do Sicoob continua bloqueado com `SICOOB_PIX_NOT_READY` até contratação/homologação e conciliação bancária reais. A interface mantém os botões de assinatura desativados enquanto o método de pagamento não estiver disponível. Não anunciar que o cliente já pode pagar pela Tavunor AI até esse fluxo estar ativo e testado.

O painel Owner permite atribuir manualmente um dos planos após o proprietário confirmar a liquidação diretamente no Sicoob. Nunca ativar plano com base apenas em uma captura de tela enviada pelo pagador.
