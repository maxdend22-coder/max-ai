# Planos e oferta de lançamento — MAX AI

## Oferta de lançamento gratuita

A oferta é uma avaliação de **5 horas com acesso completo**, sem cartão, cobrança ou dados de pagamento.

Durante o período:
- Chat, voz, programação e os modos de IA disponíveis no produto.
- Fábrica de sites, SaaS e aplicativos.
- Geração de vídeo local no navegador, respeitando compatibilidade WebGPU/MP4 do dispositivo.
- Franquia ilimitada de interações, vídeos e projetos ativos durante a janela de teste.
- A oferta é concedida uma vez por conta elegível.

O relógio não começa em cadastro, login, abertura de tela ou consulta de status. Ele começa somente quando uma tarefa válida é concluída pela primeira vez. Se uma tentativa falhar antes da conclusão, não deve iniciar/consumir o teste.

Não há cobrança automática ao final da oferta. Ao terminar as cinco horas, a pessoa escolhe um plano pago para continuar. O teste não cria assinatura financeira nem guarda método de pagamento.

## Assinaturas pagas — ciclo de 30 dias

| Plano | Preço | Interações por ciclo | Vídeos por ciclo | Projetos de software ativos |
|---|---:|---:|---:|---:|
| Bronze | R$ 39,90 | 300 | 5 | 1 |
| Prata | R$ 69,90 | 800 | 15 | 3 |
| Ouro | R$ 119,90 | 1.800 | 35 | 10 |
| Diamante | R$ 180,00 | 3.500 | 60 | Sem limite comercial fixo, sujeito a uso justo |

Todos os quatro planos mantêm acesso aos modos principais da MAX AI (chat, programação e vídeo local). Os níveis diferem pelas franquias e pelo número de projetos ativos, evitando deixar o plano de entrada sem acesso útil à IA.

## Regras de consumo

- Consultar status, abrir o app, fazer login e abrir painéis não consome franquia.
- Uma interação é contabilizada depois que a resposta de IA local é concluída e salva.
- Uma geração de vídeo só é contabilizada depois que o arquivo MP4 local termina e a conclusão é confirmada no backend.
- Um projeto só consome interação depois de ser criado/importado com sucesso.
- O backend verifica as franquias; não confiar apenas em contadores da interface.
- O armazenamento usa operação atômica e ledger com chave de idempotência. Reenvio/retry da mesma tarefa não pode consumir duas vezes.
- O limite de projetos ativos é verificado no backend antes da criação.
- Cada ativação paga inicia ou renova 720 horas (30 dias), reiniciando as franquias do ciclo.
- O Diamante usa 3.500 interações e 60 vídeos por ciclo; “sem limite” aplica-se somente a projetos de software ativos e ainda respeita uso justo e limites técnicos do dispositivo.

## Implementação atual e ressalvas

O catálogo dos quatro planos, a oferta de lançamento, o uso por plano, o ledger idempotente e as ações manuais do Owner estão implementados no branch `feature/local-ai-engines`.

Builds validados:
- Cliente: sucesso.
- Console Owner: sucesso.
- Servidor: sucesso.
- Testes do servidor: 35 aprovados, 0 falhas.

O checkout Pix do Sicoob continua bloqueado com `SICOOB_PIX_NOT_READY` até contratação/homologação e conciliação bancária reais. A interface mostra os preços e mantém os botões de assinatura desativados enquanto o método de pagamento não estiver disponível. Não anunciar que o cliente já pode pagar pela MAX AI até esse fluxo estar ativo e testado.

O painel Owner permite atribuir manualmente um dos planos após o proprietário confirmar a liquidação diretamente no Sicoob. Nunca ativar plano com base apenas em uma captura de tela enviada pelo pagador.
