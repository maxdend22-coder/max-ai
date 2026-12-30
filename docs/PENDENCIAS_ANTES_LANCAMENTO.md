# Pendências antes do lançamento público

O único produto destinado ao público é o **Aplicativo Cliente**. O Console do Proprietário é interno, privado e não pode aparecer em URL pública, artefato, Release ou instalador.

## Segurança do proprietário — bloqueador obrigatório

- [ ] Tornar o repositório GitHub max-ai privado. A conexão GitHub usada nesta sessão não oferece a operação de mudança de visibilidade; o proprietário precisa alterar em https://github.com/maxdend22-coder/max-ai/settings (Danger Zone → Change repository visibility → Make private).
- [x] Configurar Cloudflare Zero Trust/Access para proteger max-ai-owner.pages.dev e *.max-ai-owner.pages.dev.
- [x] Criar identidade Cloudflare e política Allow restrita ao e-mail/conta do proprietário; sessão de 4 horas.
- [x] Retirar a criação de ZIP/Release do Owner do workflow principal.
- [x] Proteger o backend: allowlist OWNER_EMAILS em Supabase/Firebase, requireOwner nas rotas administrativas e bloqueio de bundle Owner em Production.
- [x] Fazer o smoke test de CORS também validar a origem Owner protegida por Access, necessária para o painel chamar a API.
- [ ] Tornar o repositório GitHub max-ai privado. O proprietário precisa alterar em https://github.com/maxdend22-coder/max-ai/settings (Danger Zone → Change repository visibility → Make private).
- [ ] Depois de tornar o repositório privado, confirmar que Cloudflare Pages Cliente e o fluxo de build ainda conseguem acessar o Git.
- [ ] Auditar e restringir artifacts históricos do Owner criados antes da mudança do workflow.
- [ ] Revalidar login no Owner via Cloudflare Access com a conta do proprietário em navegador real.

## Inteligência artificial local

- O chat e a Fábrica devem usar Qwen via Ollama no MAX AI Local, sem provedor de IA em nuvem e sem fallback silencioso.
- [ ] Testar pareamento, instalação do Qwen, conversa, criação de software, persistência por usuário, desconexão e computador offline.
- [ ] Testar permissões locais, encerramento e remoção do companheiro, incluindo Windows físico limpo.
- [ ] Validar exportação ZIP e prévia dos projetos gerados.

## Geração de vídeo local (WebGPU)

- O Estúdio usa Diffusers.js no navegador e Wan 2.1 T2V 1.3B (Apache 2.0), inferência local por WebGPU. Não exige ComfyUI, Ollama, agente desktop nem chave de API de IA.
- O download inicial é de aproximadamente 6,7 GB e exige consentimento. O processamento e MP4 ficam no dispositivo.
- [ ] Testar consentimento, espaço, cache, cancelamento, retomada e novo download.
- [ ] Testar WebGPU e WebCodecs/H.264 em Android, iOS/Safari compatível, Chrome/Edge, notebooks e desktops físicos.
- [ ] Medir tempo, memória, falhas GPU, estabilidade, bateria/aquecimento e exportação MP4.
- [ ] Confirmar que dispositivos incompatíveis recebem explicação e só abrem IMA Video mediante ação explícita e aviso de privacidade.
- O teste inicial de disponibilidade não garante que a memória do aparelho seja suficiente. Não prometer funcionamento em todo celular/PC.

## Sicoob e mensalidades

- O plano comercial desejado é MAX AI Completo por R$ 180/30 dias, incluindo programação e geração de vídeo.
- [ ] Confirmar conta Sicoob PJ elegível e contratação/adesão ao Pix Automático no Internet Banking Empresarial.
- [ ] Para o início manual: criar um contrato no Internet Banking Sicoob para cada cliente, gerar QR Code/Pix Copia e Cola e enviar ao cliente para consentimento.
- [ ] Conferir a liquidação diretamente no Internet Banking e só então ativar/renovar 30 dias no painel Owner.
- [ ] Para automatizar a MAX AI: escolher API Pix Recebimentos ou CNAB 750 conforme o canal liberado ao cooperado; obter os layouts/contratos oficiais correspondentes.
- [ ] Implementar conciliação idempotente, assinatura/segurança de eventos e atualização de plano apenas após liquidação confirmada.
- [ ] Depois de homologar, configurar secrets de Production e validar cobrança controlada.
- Até o checkout automático da MAX AI estar integrado, não mostrar como disponível no Cliente e não declarar cobrança automática ativa.

## Produção, autenticação e qualidade

- [ ] Obter deployment Production READY da API (o registro atual de Production está em ERROR).
- [ ] Configurar Supabase Auth e armazenamento persistente no ambiente Production.
- [ ] Configurar VITE_API_BASE_URL, VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY no build Production do Cliente; hoje as variáveis Production do Pages não estão configuradas.
- [ ] Validar CORS do Cliente e do Owner protegido por Access, redirects de autenticação e recuperação de conta.
- [ ] Testar cadastro público como cliente, primeiro login, suspensão, expiração de trial, plano pago e separação de dados.
- [ ] Executar suíte completa, smoke tests, auditoria de dependências e testes de segurança.
- [ ] Validar termos, política de privacidade, suporte, cobrança e política de uso justo.

## Critério de liberação

A MAX AI só pode ser considerada pronta para lançamento quando os bloqueadores acima forem verificados com evidência. CI verde e Preview publicado são necessários, mas não substituem homologação bancária, testes de hardware e verificação de segurança em Production.
