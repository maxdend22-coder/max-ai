# max IA — repositório principal

![Logo oficial max IA](branding/logo-max-ia-original.webp)

A logo enviada pelo proprietário já está integrada ao ícone instalável, favicon, tela de login e identidade visual dos PWAs Cliente e Proprietário.

Projeto reorganizado a partir do documento `max IA projeto todo.docx` enviado pelo proprietário. O repositório separa:

- `apps/client`: aplicativo/PWA dos clientes;
- `apps/owner`: aplicativo/PWA do proprietário;
- `server`: API, autenticação, cobrança, regras de plano, worker de vídeo e construtor de software;
- `docs`: arquitetura, publicação e limitações conhecidas.

## Regras comerciais configuradas

| Regra | Padrão |
|---|---:|
| Teste grátis inicial | 5 horas a partir do primeiro login |
| Vídeo máximo durante o teste | 1 hora por projeto |
| Plano Video Pro | R$ 100 |
| Duração da assinatura paga | 720 horas (30 dias exatos) |
| Vídeo máximo no plano pago | 24 horas por projeto |
| Tokens | Sem contador artificial próprio; sujeito às cotas, limites e preços do provedor |
| Após expirar plano pago | Volta a um novo período de teste de 5 horas, conforme a regra pedida |

A mensagem original mencionou teste de 3 e de 5 horas. Foi escolhido 5 horas porque foi a última duração indicada e ela está configurável em `.env` (`FREE_TRIAL_HOURS`). O teste também permite experimentar o construtor de software.

## Importante sobre a geração de vídeo

O material original continha uma tela de projeto/roteiro, mas não um motor completo de geração, renderização e entrega de MP4. Este repositório acrescenta uma API de projetos, fila/worker e integração por adaptador. Para gerar vídeos reais, é obrigatório conectar um provedor de geração de vídeo compatível com o contrato descrito em `docs/VIDEO_PROVIDER.md`, além de configurar armazenamento persistente. O modo `mock` produz somente um vídeo sintético de teste com FFmpeg (até 120 segundos por projeto, por padrão); não é vídeo gerado por IA. O armazenamento local em JSON permite que a API e o worker de demonstração compartilhem a fila, mas não substitui o Firestore em produção.

Vídeos de até 24 horas são uma meta máxima de produto, não uma promessa de execução instantânea ou sem custo. Um projeto dessa duração pode exigir milhares de segmentos, grande espaço de armazenamento, muitas chamadas pagas ao provedor e processamento prolongado. O backend divide o trabalho em segmentos e o worker processa a fila.

## Construtor de software

A área **Criar sites e apps** permite escolher entre site, SaaS e aplicativo web/PWA, descrever o objetivo, público e funcionalidades, selecionar uma stack, gerar arquivos iniciais e receber roteiro de implementação, execução e publicação. O cliente pode visualizar os arquivos e exportar o projeto em ZIP; o painel do proprietário mostra os projetos criados.

O módulo não cria modelos de IA, agentes/modelos treinados ou sistemas equivalentes. Ele usa o provedor de texto configurado no backend para auxiliar na escrita do código. Sem `GEMINI_API_KEY`, o modo local de demonstração cria um starter estático de exemplo e o identifica como demonstração. Projetos SaaS reais ainda precisam de backend, banco de dados, autenticação, permissões e pagamentos implementados e testados. Aplicativos são entregues como PWA/web starter; APK nativo e publicação em lojas exigem empacotamento e assinatura separados.

## Material original preservado

A pasta `docs/original/` guarda o documento Word original enviado e a extração textual usada como referência na reorganização. Os trechos originais não eram um projeto executável completo; foram preservados para consulta e rastreabilidade.

## Requisitos

- Node.js 20 ou superior;
- npm 10 ou superior;
- FFmpeg instalado no servidor para montagem de vídeo;
- Projeto Firebase com Authentication e Firestore para produção;
- Chave de IA de texto (padrão `gemini-3.5-flash-lite`; construtor de software usa `gemini-3.8-flash` por padrão) e credenciais do provedor de vídeo para geração real.

## Teste local sem ficar digitando comandos

No Windows, extraia o repositório e dê dois cliques em `INICIAR_TESTE.bat`. Ele instala dependências na primeira execução e abre a API, o worker de vídeo, o app Cliente e o painel do Proprietário em janelas separadas. Isso é apenas para desenvolvimento/teste local; não mantém o produto online quando o computador é desligado.

O modo de demonstração permite entrar sem Firebase quando `DEV_AUTH_ENABLED=true` e `DEV_MOCK_AI=true`. O modo demo não deve ser usado em produção.

## Comandos para desenvolvedor

```bash
npm install
cp .env.example .env
npm run dev
```

Endereços locais:

- Cliente: http://localhost:5173
- Proprietário: http://localhost:5174
- API/saúde: http://localhost:8080/health

Build de produção:

```bash
npm run build
```

## Instalação como aplicativo

Veja o passo a passo em [`docs/COMO_INSTALAR_COMO_APLICATIVO.md`](docs/COMO_INSTALAR_COMO_APLICATIVO.md).

## Publicação

O GitHub guarda o código e pode gerar artefatos, mas não mantém a API/worker executando 24 horas por dia. Consulte `docs/DEPLOY.md` e `docs/PENDENCIAS_ANTES_LANCAMENTO.md`. A publicação contínua exige um serviço de nuvem para API e outro processo/worker persistente; a versão atual requer volume persistente compartilhado para os vídeos. O frontend PWA precisa ser servido por HTTPS para permitir instalação no Chrome/Android.

## Segurança

- Não coloque chaves privadas no frontend, no GitHub ou em arquivos commitados.
- O painel do proprietário é protegido no backend por e-mail permitido (`OWNER_EMAILS`) e/ou custom claim do Firebase.
- `DEV_AUTH_ENABLED` deve ser `false` em produção.
- O Firestore deve usar as regras de `firebase/firestore.rules` e o backend usa Firebase Admin.
- O Pix do pacote é um fluxo manual de referência/comprovante e aprovação pelo proprietário. Ainda não é uma integração automática com banco ou PSP.

## Marca e instalação como aplicativo

A identidade visual oficial está em `branding/logo-max-ia-original.webp` e foi aplicada aos dois aplicativos. Cada PWA tem ícones PNG em 192×192 e 512×512, versão maskable, favicon e ícone Apple Touch. O cliente e o painel do proprietário capturam o convite de instalação do navegador quando disponível.

Para aparecer como aplicativo no Windows ou Android, cada frontend precisa primeiro estar publicado em um endereço HTTPS. Depois, abra o endereço no Chrome e selecione **Instalar max IA**. O arquivo ZIP continua sendo o pacote de código-fonte; ele não é, sozinho, um instalador `.exe` ou APK. O painel e a área do cliente são instalados separadamente e dependem da API em nuvem.

## Estado desta entrega

Antes de vender, consulte [`docs/PENDENCIAS_ANTES_LANCAMENTO.md`](docs/PENDENCIAS_ANTES_LANCAMENTO.md). Ele lista as integrações, políticas e validações ainda necessárias.


O projeto é um ponto de partida organizado para build e publicação; esta entrega ainda não está publicada nem teve o build completo executado neste ambiente. Não foram fornecidos projeto Firebase, chaves Gemini, provedor de vídeo, conta de nuvem, domínio ou credenciais de pagamento; por isso esses serviços não podem ser testados com contas reais nesta entrega. Os testes automatizados cobrem regras de plano e duração; a execução completa deles depende de instalar as dependências do npm.


### Variáveis do build publicado

Antes de gerar os PWAs para produção, configure no GitHub em Settings > Secrets and variables > Actions > Variables: `VITE_API_BASE_URL`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID` e `VITE_FIREBASE_APP_ID`. O workflow usa essas variáveis na compilação. Sem `VITE_API_BASE_URL`, o app compilado aponta intencionalmente para um endereço `.invalid` em vez de tentar acessar o localhost de cada cliente.
