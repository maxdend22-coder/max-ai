# Pendências obrigatórias antes do lançamento da MAX AI

A branch de Preview já contém os PWAs separados, API Node, Supabase Auth/PostgreSQL, agente local Qwen/Wan e uma integração Mercado Pago em preparação. Isso não é ainda uma autorização para vender nem para publicar em Produção.

## Bloqueios operacionais restantes

1. **Auth Preview:** adicionar os aliases de Cliente e Proprietário à allowlist de redirect URLs do Supabase; criar/confirmar a conta autorizada do Proprietário; testar cadastro e login em navegador real.
2. **Conta recebedora:** criar o aplicativo Mercado Pago Developers, ativar OAuth Authorization Code + PKCE, cadastrar callback e webhook, inserir Client ID/Client Secret/Webhook Secret no cofre Preview e conectar a conta recebedora pelo painel Proprietário. As variáveis públicas de callback/webhook e a chave criptográfica do Preview já estão preparadas.
3. **Pix real:** executar compra em ambiente de teste; validar QR Code/Copia e Cola, evento webhook assinado, consulta server-side, valor/conta/moeda, idempotência, pagamentos pendentes/recusados, reembolsos e estorno/contestações. Não mudar para credenciais live antes de aprovação.
4. **Instalador Windows:** instalar o artefato NSIS x64 em Windows limpo; verificar instalação, inicialização, pareamento, atualizações, encerramento e remoção.
5. **IA local:** testar Qwen/Ollama em máquina real; gerar resposta, criar projeto pela Fábrica e salvar/exportar. Testar Wan/ComfyUI em GPU compatível, VRAM, tempo, cancelamento, saída e recuperação de falha.
6. **Navegadores:** testar Private Network Access, CORS e permissões do agente local nos navegadores suportados.
7. **IA cloud:** `GEMINI_API_KEY` não está configurada no Preview. Só configurar se houver orçamento/consentimento e necessidade de oferecer Gemini cloud; Qwen local não depende dessa chave.
8. **Vídeo cloud:** `VIDEO_PROVIDER_MODE=disabled`. O caminho Wan local é separado; provedor cloud precisa gateway, armazenamento e limites de custo dimensionados.
9. **Política comercial:** confirmar plano R$ 180/30 dias, trial de 5h, limites razoáveis, custos reais por recurso e margem. Não prometer vídeo de 24h como instantâneo ou ilimitado.
10. **Legal e operação:** publicar termos, privacidade, cancelamento/reembolso, uso justo e suporte; revisar LGPD (incluindo tratamento de CPF no pagamento), retenção/exclusão, backups, logs, monitoramento, alertas e resposta a incidentes.
11. **Produção:** revisar variáveis, domínios HTTPS, redirect OAuth e webhook em produção separadamente. Executar checklist completo e só então autorizar PR/merge/deploy.

## Mercado Pago — o que já foi preparado no código

- OAuth Code + PKCE iniciado pelo Painel do Proprietário.
- Tokens OAuth armazenados criptografados no backend com AES-256-GCM.
- Pix com chave de idempotência, QR Code, Pix Copia e Cola e URL do ticket.
- Validação HMAC do webhook e verificação server-side do pagamento.
- Conferência de external reference, ID da cobrança, conta recebedora, valor e BRL antes de conceder o plano.
- Idempotência transacional no PostgreSQL com marcador único por pagamento; duas chamadas simultâneas para o mesmo pagamento resultaram em uma única ativação.
- Reembolso/chargeback do pagamento mais recente coloca a conta em estado expirado até revisão; estorno antigo não revoga renovação posterior.
- Painel permite trocar/reautorizar a conta recebedora.
- Estado da integração exibido na aba **Integrações**.

O fluxo permanece bloqueado até credenciais do aplicativo, webhook seguro e conta autorizada estarem configurados. As credenciais ainda precisam ser fornecidas pelo proprietário no painel seguro do provedor, nunca no chat.

## Motores locais

A compilação do agente e do instalador não substitui inferência física. Qwen requer Ollama/modelo disponível no computador. Wan requer ComfyUI, modelo e GPU compatíveis, e usa o disco/energia do cliente.

## Segurança e produção

- Não mesclar o PR enquanto os bloqueios acima estiverem pendentes.
- Não alterar `cloudflare-deploy` nem variáveis Production durante a homologação.
- O Pages Proprietário tem deploy de Produção desabilitado.
- Nenhuma cobrança live deve ser emitida durante testes.
