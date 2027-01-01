# Roteiro de homologação — Tavunor AI

Atualizado em: 1º de janeiro de 2027.

Este roteiro é para a versão de produção. Não marque um teste como concluído com base apenas em compilação, deployment ou chamada pública de health.

## 1. Publicação e acesso

- [ ] Alterar o repositório GitHub max-ai para privado.
- [ ] Confirmar que Cloudflare Pages e GitHub Actions ainda conseguem acessar o repositório privado.
- [ ] Abrir o Aplicativo Cliente em janela anônima e em dispositivos desktop e mobile.
- [ ] Confirmar navegação, carregamento de assets, manifest PWA, instalação, atualização e links de download.
- [ ] Abrir o Painel do Proprietário com a conta autorizada.
- [ ] Testar o mesmo painel com uma conta comum e com sessão ausente; ambas devem ser negadas.
- [ ] Confirmar que nenhum bundle Owner aparece no instalador ou nos artefatos públicos do Cliente.

## 2. Cadastro e e-mail

- [ ] Configurar SMTP personalizado no Supabase Auth sem desativar a confirmação de e-mail.
- [ ] Criar duas contas de teste em endereços externos diferentes.
- [ ] Confirmar recebimento de e-mail, link correto HTTPS, confirmação, login e persistência de sessão.
- [ ] Testar reenvio e intervalo por e-mail sem bloquear outros clientes por quota global.
- [ ] Testar recuperação de senha e link de retorno.
- [ ] Verificar caixa de entrada, spam e logs do SMTP.
- [ ] Confirmar que segredos SMTP não aparecem no frontend, GitHub, resposta pública ou logs.
- [ ] Registrar as quotas reais do provedor escolhido e manter o Supabase dentro delas.

## 3. Isolamento, banco e API

- [ ] Com duas contas reais, confirmar que chat, memória, projetos, vídeos, pagamentos e integrações de uma conta não aparecem na outra.
- [ ] Testar sessão expirada, logout, usuário suspenso e privilégios.
- [ ] Confirmar que apenas a allowlist privada do backend concede papel Owner.
- [ ] Testar gravação e leitura pelo Supabase store bridge e negar chamadas sem token.
- [ ] Confirmar que não há segredos no Cliente ou no repositório.
- [ ] Medir a latência, quotas e erros de API; testar comportamento após esgotar as quotas gratuitas de inferência.

## 4. Chat, programação e exportação

- [ ] Testar chat em português, histórico, continuidade após recarregar e nova sessão.
- [ ] Testar uma criação de projeto web e uma criação de projeto SaaS.
- [ ] Confirmar prévia, download ZIP, código, instruções e persistência por conta.
- [ ] Testar erros de rede, timeout e quota gratuita esgotada sem fallback pago.

## 5. IMA Vídeos

- [ ] Autorizar uma conta IMA real de teste.
- [ ] Verificar que a lista de modelos contém somente preço explicitamente zero.
- [ ] Tentar um fluxo sem modelo grátis e confirmar bloqueio sem consumo de créditos.
- [ ] Gerar um clipe curto com o modelo de custo zero confirmado.
- [ ] Acompanhar status, histórico, Canvas, player e download.
- [ ] Confirmar que a conexão IMA de uma conta nunca pode ser usada por outra.
- [ ] Revisar termos/licença do IMA antes de prometer uso comercial.

## 6. Pagamento e planos

- [ ] Conferir os preços, duração, limites e oferta de cinco horas na configuração pública.
- [ ] Testar as franquias e expiração de plano no Cliente com contas sintéticas.
- [ ] Testar confirmação bancária manual e ativação idempotente usando transferência controlada.
- [ ] Manter checkout automático e renovação bloqueados até API/webhook/conciliação oficial homologados.
- [ ] Não liberar serviço pago só com comprovante de transferência ou captura de tela.

## 7. Windows e dispositivos

- [ ] Instalar o .exe em Windows limpo e confirmar WebView2.
- [ ] Confirmar que o instalador abre somente o Aplicativo Cliente e não inclui o painel Owner.
- [ ] Registrar o aviso SmartScreen esperado porque o instalador ainda não tem assinatura de código.
- [ ] Testar Chrome, Edge, Firefox e Safari/iOS para PWA e fluxos disponíveis.
- [ ] Testar recuperação após perda de rede e atualização da PWA.

## 8. Documentação e liberação

- [ ] Publicar Termos de Uso, Política de Privacidade/LGPD, suporte/contato, cancelamento/reembolso e uso justo.
- [ ] Confirmar titular/controlador dos dados, dados coletados, retenção, exclusão de conta, suboperadores e transferências internacionais.
- [ ] Registrar evidências de testes reais e falhas corrigidas.
- [ ] Liberar comercialmente somente quando hospedagem, Auth, privacidade, pagamentos e suporte estiverem adequados ao modelo de uso.

## Estado já observado

- API de produção respondeu HTTP 200 em /health e reportou Supabase Auth e PostgreSQL alcançáveis.
- /api/public-config respondeu HTTP 200 com a marca Tavunor AI e oferta de cinco horas.
- /api/owner/overview sem sessão respondeu HTTP 401.
- Workflows recentes do GitHub e deploys recentes do Cliente e Owner concluíram com sucesso.
- Esses testes automatizados não substituem os testes reais acima.
