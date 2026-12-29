# Análise do documento de origem

O ZIP original continha apenas `max IA projeto todo.docx`, com trechos de código concatenados; não havia uma pasta de projeto executável. Os trechos demonstravam React/TypeScript, Express, Firebase, Gemini, autenticação, chat, tela de projeto audiovisual, planos e painel administrativo.

## Inconsistências corrigidas ou isoladas

1. A regra antiga `freeRequestLimit: 25` não correspondia ao requisito mais recente de teste por tempo. A regra atual usa 5 horas por padrão, sem franquia artificial de tokens/requisições.
2. O período comercial de 720 horas foi mantido, agora aplicado no servidor a partir da aprovação do pagamento.
3. O material permitia ao front-end indicar o papel do usuário em alguns pontos e não provava a autorização real do proprietário. A nova API confere token Firebase e allowlist `OWNER_EMAILS`; apenas o modo local aceita cabeçalhos demo.
4. O painel antigo salvava a chave Gemini por uma rota de secrets que não estava demonstrada/implementada. Nesta versão, chaves ficam nas variáveis privadas do backend.
5. A tela de vídeo original iniciava em 60 segundos, mas não oferecia um motor comprovado de geração e montagem final. A nova API cria projetos e inclui uma fila/worker, FFmpeg e adaptadores; a geração de IA real ainda depende de configurar um gateway/provedor de vídeo.
6. A tela antiga mostrava até quatro cenas e apenas prévia de narração por SpeechSynthesis. Isso não foi tratado como vídeo final.
7. As rotas de cobrança, memória e administração ausentes foram criadas com validação e autorização no backend.
8. A versão cliente e a versão proprietário foram separadas em dois aplicativos PWA independentes.
9. O modelo `gemini-2.5-flash` do documento original foi substituído por `gemini-3.5-flash-lite`, recomendado pela documentação oficial do Google como substituto do modelo 2.5 Flash descontinuado em 1º de dezembro de 2026.
10. O download do MP4 foi alterado para uma rota autenticada que verifica a propriedade do projeto; o diretório de vídeos não é mais exposto por um endereço público estático.

## O que ainda depende de configuração externa

- Projeto Firebase real, autenticação e Firestore.
- Chave Gemini para respostas reais.
- Provedor/gateway de vídeo e chave correspondente.
- Chave Pix, banco e processo de conciliação; a aprovação continua manual nesta versão.
- Hospedagem HTTPS persistente para API, worker, frontends e arquivos de vídeo.
- Conta GitHub do proprietário e configurações de deploy.
