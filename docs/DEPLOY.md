# Publicação segura da MAX AI

## Regra de distribuição

Apenas o **Aplicativo Cliente** é público. O Console do Proprietário é um sistema administrativo interno e privado.

- Não empacotar nem distribuir `apps/owner/dist` em ZIP, Release, instalador ou PWA público.
- O hostname do Owner existe atrás do Cloudflare Access, com política restrita ao proprietário.
- O repositório GitHub `max-ai` deve ser **Private**; a visibilidade ainda depende de ação do proprietário nas configurações do GitHub.
- Toda rota administrativa exige autenticação e `requireOwner`; apenas `OWNER_EMAILS` do backend concede papel Owner.

## Arquitetura e separação

| Componente | Desenvolvimento/Preview | Produção |
|---|---|---|
| Cliente | `max-ai-cliente.pages.dev` Preview | `max-ai-cliente.pages.dev` Production |
| API | Vercel Preview do branch `feature/local-ai-engines` | Vercel `max-ai-api-jarvis-a327.vercel.app` |
| Banco | Supabase `max-ai` (`jxdpeogdasoddurynvcz`) | Supabase `max-ai-production` (`xjgsziffsjqmpyeedkax`) |
| Owner | Cloudflare Pages Preview com Access | `max-ai-owner-panel.pages.dev` com Access |

Os dois Supabase estão na região `sa-east-1`. O projeto de Production foi criado vazio; não copiar dados de teste ou usuários sem uma migração explicitamente planejada.

## Cliente em Cloudflare Pages

Projeto: `max-ai-cliente`.

- Build: `npm ci && npm run build --workspace @max-ia/client`
- Output: `apps/client/dist`
- Node configurado no Pages.
- Variáveis em cada ambiente:
  - `VITE_API_BASE_URL`: API do mesmo ambiente.
  - `VITE_SUPABASE_URL`: URL do projeto Supabase do mesmo ambiente.
  - `VITE_SUPABASE_PUBLISHABLE_KEY`: chave publicável do mesmo projeto.
- Não incluir o Owner no output do Cliente.

A configuração de Production do Cliente ainda precisa receber as três variáveis acima e passar por novo build antes de atender clientes reais.

## API em Vercel

Projeto: `max-ai-api`, runtime Node 24, instalação `npm install --include=dev`.

Variáveis Production:
- `NODE_ENV=production`
- `AUTH_PROVIDER=supabase`
- `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` do projeto `max-ai-production`.
- `OWNER_EMAILS` com o e-mail do proprietário.
- `CLIENT_ORIGIN`, `OWNER_ORIGIN` e `CORS_ORIGINS` com as origens exatas de Production.
- `SUPABASE_STORE_BRIDGE_URL` e `SUPABASE_STORE_BRIDGE_TOKEN`: canal privado server-to-server para o armazenamento Postgres; o token é variável sensível do Vercel.
- `SICOOB_CONFIG_ENCRYPTION_KEY`: Secret independente de 32 bytes para os dados bancários do Owner.
- `FREE_TRIAL_HOURS=5`, `PAID_PLAN_DURATION_HOURS=720`, `DEV_AUTH_ENABLED=false`, `DEV_MOCK_AI=false`.

A API aceita a chave publicável Supabase para verificar sessões via Auth; a credencial service-role permanece exclusivamente na Edge Function `max-ai-store-bridge`, não no browser nem no repositório. A Edge Function autentica seu próprio Bearer token de alta entropia e permite apenas coleções e RPCs de armazenamento autorizadas. A leitura/gravação do banco é feita pelo backend; a chave service-role nunca vai para o Cliente ou Owner.

## Banco Supabase

Migrations aplicadas em Desenvolvimento e Production:
- tabela `public.max_ai_records`, RLS habilitado e sem políticas públicas (deny by default);
- RPCs de upsert, claim de vídeo, ativação de plano e consumo idempotente;
- allowlist das coleções usadas pelo runtime, incluindo `ownerIntegrations` e `videoLocalAttempts`.

As migrations do branch devem ser aplicadas na ordem registrada. O smoke test SQL da função de franquia foi executado em ambos os projetos com registro sintético limpo ao final.

## Planos e oferta

- Oferta de lançamento: 5 horas grátis, acesso completo, sem cartão/cobrança e sem limites de interação/vídeo/projeto durante a janela.
- O período começa após a primeira tarefa concluída, não no cadastro/login.
- Bronze R$ 39,90, Prata R$ 69,90, Ouro R$ 119,90, Diamante R$ 180; ciclo 30 dias.
- O backend verifica as franquias e aplica idempotência. Consulte `docs/PLANOS_E_OFERTA_DE_LANCAMENTO.md` para limites e regras.

## Sicoob

O formulário do Owner pede agência/cooperativa e número da conta; chave Pix opcional. Não pede CNPJ nem razão social. Dados ficam cifrados AES-256-GCM no backend.

Checkout Pix continua bloqueado até habilitação oficial, credenciais, certificado/mTLS, webhook/CNAB e conciliação homologados. Não mostrar os botões de pagamento como disponíveis antes disso.

## IA e vídeo

- Chat/programação: Qwen via Ollama no MAX AI Local de cada cliente, sem API de IA em nuvem.
- Vídeo: Wan 2.1 T2V 1.3B via WebGPU no navegador, MP4 no dispositivo.
- O modelo de vídeo pode exigir aproximadamente 6,7 GB de download, WebGPU, memória e codificação compatível. Testes físicos em dispositivos continuam pendentes.

## Antes de Production

1. Tornar o GitHub privado e confirmar integração GitHub/Cloudflare/CI.
2. Publicar uma implantação Production da API no HEAD revisado e validar health, Supabase Auth e leitura/gravação pelo bridge.
3. Configurar variáveis Vite de Production do Cliente e Owner e publicar novos builds depois da API READY.
4. Testar login/recuperação/cadastro e isolamento entre clientes em ambiente Production.
5. Confirmar login do Owner via Access em navegador real.
6. Testar Qwen/Windows e Wan/WebGPU/MP4 em dispositivos reais.
7. Concluir homologação Sicoob ou manter checkout bloqueado.
8. Publicar termos, privacidade, suporte e uso justo.

CI e Preview verdes não substituem os testes acima. Não considerar Production pronta até concluir todos os itens.
