# Próximo marco e critérios de lançamento da MAX AI

## Decisões confirmadas sobre pagamentos

- O Sicoob é exclusivamente o banco/conta recebedora do proprietário, porque é a conta bancária que ele possui atualmente.
- Sicoob não é requisito para os clientes, não deve ser apresentado como banco obrigatório e não deve aparecer como dependência no cadastro/assinatura do Cliente.
- Cada cliente deve poder pagar usando o banco ou meio de pagamento que utiliza em seu país. A MAX AI deve selecionar e apresentar os métodos locais disponíveis conforme país/moeda e o provedor de pagamentos integrado.
- A expressão "qualquer banco do planeta" é o objetivo de compatibilidade, mas não se deve prometer cobertura literalmente universal antes de contratar, integrar e testar provedores e redes locais. Nem todo banco oferece conexão direta com qualquer recebedor.
- Para o Brasil, Pix pode ser uma opção quando disponível. A conta Sicoob do proprietário pode ser usada como destino de recebimento apenas nos fluxos em que o provedor/rede escolhido aceite essa liquidação.
- Para outros países, será necessário integrar métodos/provedores locais ou um gateway internacional com suporte real ao país, moeda e forma de pagamento do cliente e com liquidação compatível com a conta do proprietário. Essa solução ainda precisa ser escolhida e homologada.
- Os dados da conta Sicoob e suas credenciais permanecem somente no Console privado do Proprietário/backend. Nunca devem ser enviados ao app Cliente ou exigidos do cliente.

## Sequência obrigatória dos próximos marcos

### Marco 1 — Colocar a API de Produção funcionando no novo banco

**É o próximo trabalho, antes de publicar o Cliente.**

Já concluído:
- [x] Criar o projeto Supabase separado `max-ai-production` na região `sa-east-1`.
- [x] Aplicar as migrations e funções de armazenamento/uso ao banco novo.
- [x] Criar a Edge Function privada `max-ai-store-bridge`, mantendo a service-role no ambiente da função.
- [x] Preparar no Vercel Production a URL/chave publicável do Supabase novo, URL/token privado do bridge e as demais variáveis de ambiente necessárias.

Ainda pendente:
- [ ] Corrigir o deployment Production da API, que no último estado verificado estava em `ERROR`. Diagnóstico do log: o Vercel executou `npm install` e depois `tsc -p tsconfig.json`, mas retornou `sh: tsc: command not found` (código 127); revisar a configuração do comando de instalação para incluir dependências de desenvolvimento (`npm install --include=dev`) antes de tentar novo deploy.
- [ ] Implantar o código revisado na API Production e confirmar estado `READY`.
- [ ] Validar `/health` no domínio Production e confirmar Supabase Auth e armazenamento Postgres persistente no projeto `max-ai-production`.
- [ ] Fazer testes autenticados reais de cadastro/login, leitura/gravação/exclusão pelo bridge, isolamento entre contas, permissões Owner e rejeição de token inválido.
- [ ] Confirmar que nenhuma service-role ou credencial privada aparece no Cliente, Owner, bundle público ou repositório.

**Critério para avançar:** API Production READY, conectada ao banco novo, com autenticação e persistência validadas.

### Marco 2 — Publicar o Aplicativo Cliente

Só iniciar depois da aprovação do Marco 1:
- [ ] Conferir as variáveis Production do Cloudflare Pages Cliente apontando para a API e o Supabase Production.
- [ ] Gerar e publicar o build final do Aplicativo Cliente.
- [ ] Validar cadastro, confirmação de e-mail, login, recuperação de conta, sessão, consumo de franquias e acesso aos recursos permitidos.
- [ ] Conferir que o Cliente não contém o Console do Proprietário nem dados bancários/segredos administrativos.

O Console do Proprietário continua separado e privado, protegido por Cloudflare Access e pelas verificações de autorização do backend. Não deve ser publicado para clientes nem incluído no instalador/PWA público.

### Marco 3 — Publicar/validar o Console do Proprietário em ambiente privado

- [ ] Implantar o Owner com a API Production e o Supabase Production.
- [ ] Confirmar login em navegador real somente com a conta autorizada.
- [ ] Testar rotas administrativas, painel, configuração de recebimentos e atribuição manual de plano.
- [ ] Confirmar bloqueio de qualquer outra conta, inclusive por URL direta.

### Marco 4 — Pagamentos para clientes no Brasil e no exterior

- [ ] Manter Sicoob como configuração privada do recebimento do proprietário, não como banco obrigatório do pagador.
- [ ] Selecionar gateway(s) que aceitem os países e moedas de lançamento e os métodos bancários/locais dos clientes.
- [ ] Verificar que a liquidação chega a uma conta do proprietário suportada pelo provedor; a conta Sicoob só será usada quando o provedor confirmar essa compatibilidade.
- [ ] Implementar webhooks/retornos verificados no servidor, conciliação idempotente, reembolso/cancelamento e tratamento de falhas.
- [ ] Testar pagamentos reais controlados por país, moeda e método antes de ativar checkout.
- [ ] Exibir ao cliente apenas métodos disponíveis para sua localização, sem exigir conta Sicoob.

Até essa homologação, não anunciar pagamento automático global como disponível. A oferta grátis de 5 horas não exige pagamento e não deve iniciar cobrança automática após expirar.

## Situação da oferta e dos planos

- A oferta gratuita de 5 horas e os quatro planos estão cadastrados na implementação e documentados.
- O temporizador da oferta foi implementado para começar somente após a primeira tarefa concluída; o cadastro/login/consulta de status não deve consumir tempo.
- Isso não significa que a oferta já esteja lançada ao público. A liberação depende da publicação e validação dos marcos acima.
- O checkout permanece bloqueado enquanto os meios de pagamento reais não forem integrados e homologados.
- Portanto, não anunciar ainda a MAX AI como lançamento público final nem prometer que a contratação paga está funcionando.

## Outros bloqueadores de lançamento

- [ ] Tornar o repositório GitHub `max-ai` privado e confirmar as integrações de deploy após a mudança.
- [ ] Validar o aplicativo Cliente em navegadores e no empacotamento Windows como cliente online; nenhum modelo, agente local, Ollama, chave de API ou download de IA pode ser exigido do usuário.
- [ ] Habilitar créditos pré-pagos e forma de pagamento da conta Cloudflare AI Gateway; depois homologar a geração real de Vidu Q3 Turbo (2 s / 540p), latência, armazenamento do vídeo e consumo idempotente.
- [ ] Concluir revisão de segurança, dependências e artifacts históricos do Owner.
- [ ] Publicar termos de uso, privacidade, suporte, cancelamento/reembolso e política de uso justo.
- [ ] Confirmar a identidade visual e a apresentação comercial finais nos builds publicados.

## Arquitetura obrigatória de IA hospedada na nuvem

- Chat geral e programação chamam modelos hospedados via Cloudflare Workers AI a partir de um Worker privado; o backend Vercel autentica a chamada servidor-a-servidor.
- O Cliente não recebe tokens de provedores, não conecta chaves próprias, não baixa modelos e não instala Ollama, ComfyUI ou agente auxiliar.
- O aplicativo Windows, quando empacotado, será apenas uma interface de acesso à plataforma online MAX AI. Não executará modelos de IA localmente.
- A geração de vídeo usa Vidu Q3 Turbo via AI Gateway hospedado; atualmente o saldo do Gateway está zerado e a geração retorna indisponibilidade de cobrança até o Proprietário configurar créditos e forma de pagamento.
- Sicoob é somente a instituição bancária do Proprietário. Seus dados e ações ficam exclusivamente no Painel do Proprietário; não é método obrigatório nem checkout para clientes.

## Regra de liberação

Não considerar a MAX AI pronta para lançamento público apenas porque o catálogo de planos está no código, um build compila ou um Preview funciona. A liberação exige API Production validada no novo banco, Aplicativo Cliente publicado e testado, Owner privado, testes reais de IA/dispositivos e pagamentos apresentados de forma verdadeira conforme os métodos efetivamente homologados.
