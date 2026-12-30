# Pendências obrigatórias antes do lançamento da MAX AI

A branch de Preview já contém os PWAs separados, API Node, Supabase Auth/PostgreSQL e agente local Qwen/Wan. O recebimento será por Pix direto na conta Sicoob do proprietário; a integração Sicoob ainda precisa de implementação e homologação. Isso não é ainda uma autorização para vender nem para publicar em Produção.

## Bloqueios operacionais restantes

1. **Auth Preview:** adicionar os aliases de Cliente e Proprietário à allowlist de redirect URLs do Supabase; criar/confirmar a conta autorizada do Proprietário; testar cadastro e login em navegador real.
2. **Conta recebedora Sicoob:** confirmar habilitação da conta para API Pix Recebimentos com a cooperativa; criar/autorizar o aplicativo no Portal Developers; obter credenciais e certificado para mTLS; definir a chave Pix recebedora; confirmar URLs oficiais de API/token e webhook. Inserir todo material sensível somente em Secrets do backend Preview.
3. **Pix Sicoob:** implementar emissão de cobrança dinâmica, QR Code/Copia e Cola, consulta e webhook protegido por mTLS conforme o contrato oficial; testar pagador de outro banco, valor/chave/txid, idempotência, expiração, notificações repetidas/atrasadas e conciliação server-side. Não usar credenciais live antes da homologação.
4. **Instalador Windows:** instalar o artefato NSIS x64 em Windows limpo; verificar instalação, inicialização, pareamento, atualizações, encerramento e remoção.
5. **IA local:** testar Qwen/Ollama em máquina real; gerar resposta, criar projeto pela Fábrica e salvar/exportar. Testar Wan/ComfyUI em GPU compatível, VRAM, tempo, cancelamento, saída e recuperação de falha.
6. **Navegadores:** testar Private Network Access, CORS e permissões do agente local nos navegadores suportados.
7. **IA cloud:** `GEMINI_API_KEY` não está configurada no Preview. Só configurar se houver orçamento/consentimento e necessidade de oferecer Gemini cloud; Qwen local não depende dessa chave.
8. **Vídeo cloud:** `VIDEO_PROVIDER_MODE=disabled`. O caminho Wan local é separado; provedor cloud precisa gateway, armazenamento e limites de custo dimensionados.
9. **Política comercial:** confirmar plano R$ 180/30 dias, trial de 5h, limites razoáveis, custos reais por recurso e margem. Não prometer vídeo de 24h como instantâneo ou ilimitado.
10. **Legal e operação:** publicar termos, privacidade, cancelamento/reembolso, uso justo e suporte; revisar LGPD (incluindo tratamento de CPF no pagamento), retenção/exclusão, backups, logs, monitoramento, alertas e resposta a incidentes.
11. **Produção:** revisar variáveis, domínios HTTPS, redirect OAuth e webhook em produção separadamente. Executar checklist completo e só então autorizar PR/merge/deploy.

## Sicoob — integração escolhida

- O recebedor será a conta Sicoob do proprietário.
- Os clientes poderão pagar por qualquer instituição participante do Pix, usando QR Code dinâmico ou Pix Copia e Cola.
- O fluxo desejado é Pix Cobrança via API Pix Recebimentos, com conciliação no backend e liberação idempotente do plano após confirmação bancária.
- A implementação da API, autenticação mTLS, webhook seguro e testes de ponta a ponta ainda estão pendentes.
- Não cadastrar credenciais Mercado Pago. O documento antigo foi marcado como aposentado.
- Enquanto a integração Sicoob não estiver implementada e homologada, a criação de cobranças fica bloqueada.

Veja `docs/PAGAMENTOS_SICOOB.md` para a arquitetura e os requisitos que precisam ser confirmados com o Sicoob.

## Motores locais

A compilação do agente e do instalador não substitui inferência física. Qwen requer Ollama/modelo disponível no computador. Wan requer ComfyUI, modelo e GPU compatíveis, e usa o disco/energia do cliente.

## Segurança e produção

- Não mesclar o PR enquanto os bloqueios acima estiverem pendentes.
- Não alterar `cloudflare-deploy` nem variáveis Production durante a homologação.
- O Pages Proprietário tem deploy de Produção desabilitado.
- Nenhuma cobrança live deve ser emitida durante testes.
