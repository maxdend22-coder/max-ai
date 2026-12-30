# Pendências antes do lançamento público

O único produto destinado ao público é o **Aplicativo Cliente**. O Console do Proprietário é interno, privado e não pode aparecer em URL pública, artefato, Release ou instalador.

## Segurança do proprietário — bloqueador obrigatório

- [ ] Tornar o repositório GitHub max-ai privado. A conexão GitHub usada nesta sessão não oferece a operação de mudança de visibilidade; o proprietário precisa alterar em https://github.com/maxdend22-coder/max-ai/settings (Danger Zone → Change repository visibility → Make private).
- [x] Desconectar o projeto Cloudflare Pages max-ai-owner do Git.
- [x] Remover implantações Preview concluídas do projeto Owner.
- [x] Manter publicação Production do projeto Owner desativada.
- [x] Retirar a criação de ZIP/Release do Owner do workflow principal.
- [x] Remover a origem Owner do teste público de CORS.
- [x] Tornar o backend a fonte de autoridade do papel Owner; papéis antigos no banco não concedem acesso.
- [ ] Após tornar o repositório privado, confirmar que a conexão Cloudflare do Cliente ainda consegue ler o Git e publicar Preview/Production.
- [ ] Remover ou restringir artefatos históricos do Owner que tenham sido criados antes desta alteração; ao tornar o repositório privado, confirmar que os artifacts antigos não podem ser acessados publicamente.
- [ ] Definir um endereço de administração privado (VPN/Cloudflare Access ou mecanismo equivalente) antes de voltar a disponibilizar o painel. Não reutilizar o hostname público antigo.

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
- [ ] Confirmar conta Sicoob PJ elegível e contratação do Pix Automático.
- [ ] Obter credenciais e certificado oficiais de homologação, Client ID/segredos, chave Pix, endpoints e escopos.
- [ ] Implementar o canal oficial habilitado pelo Sicoob, autenticação mTLS e webhook seguro.
- [ ] Homologar autorização, cobrança, liquidação, cancelamento, vencimento, evento repetido e conciliação idempotente.
- [ ] Depois de homologar, configurar secrets de Production e validar uma cobrança real controlada.
- Até lá, a criação de cobranças permanece bloqueada e nenhum cliente deve ser anunciado como assinante pago. Não usar comprovante manual como substituto da confirmação bancária.

## Produção, autenticação e qualidade

- [ ] Obter deployment Production READY da API (o registro atual de Production está em ERROR).
- [ ] Configurar Supabase Auth e armazenamento persistente no ambiente Production.
- [ ] Configurar VITE_API_BASE_URL, VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY no build Production do Cliente; hoje as variáveis Production do Pages não estão configuradas.
- [ ] Validar CORS somente do domínio Cliente, redirects de autenticação e recuperação de conta.
- [ ] Testar cadastro público como cliente, primeiro login, suspensão, expiração de trial, plano pago e separação de dados.
- [ ] Executar suíte completa, smoke tests, auditoria de dependências e testes de segurança.
- [ ] Validar termos, política de privacidade, suporte, cobrança e política de uso justo.

## Critério de liberação

A MAX AI só pode ser considerada pronta para lançamento quando os bloqueadores acima forem verificados com evidência. CI verde e Preview publicado são necessários, mas não substituem homologação bancária, testes de hardware e verificação de segurança em Production.
