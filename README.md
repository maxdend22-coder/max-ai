# MAX AI — aplicativo de inteligência artificial

A MAX AI possui duas áreas com níveis de acesso diferentes:

- **Aplicativo Cliente (apps/client):** produto público, distribuído como PWA instalável por HTTPS.
- **Console do Proprietário (apps/owner):** ferramenta administrativa interna, protegida pelo Cloudflare Access (conta do proprietário) e pelo backend. Não é um produto, não deve ser incluído em ZIP/Release nem entregue a clientes. O acesso administrativo é decidido exclusivamente pelo backend, pela allowlist OWNER_EMAILS.

O repositório também contém server (API), apps/local-agent (companheiro opcional para Qwen/Ollama) e documentação. O repositório precisa permanecer **privado**. A página pública da MAX AI é somente o aplicativo Cliente.

## Funcionalidades do Cliente

- Chat e programação com Qwen executado no computador do cliente via MAX AI Local/Ollama, sem fallback silencioso para IA em nuvem.
- Fábrica de sites, SaaS e aplicativos web/PWA com edição, prévia e exportação ZIP, usando o motor local suportado.
- Estúdio de Vídeos com Wan 2.1 T2V 1.3B via Diffusers.js/WebGPU diretamente no navegador. O modelo (~6,7 GB) é baixado após consentimento e o MP4 é exportado no dispositivo.
- Voz, histórico persistente, idiomas/localização e memória sob controle do usuário.
- Plano MAX AI Completo: R$ 180 por 30 dias, incluindo programação e geração de vídeo. O teste gratuito de 5 horas começa apenas quando a primeira tarefa válida é concluída com sucesso.

## Geração de vídeo

O motor atual é Wan 2.1 no navegador com WebGPU. Não exige Gemini, chave de API de vídeo, ComfyUI ou Ollama. Exige navegador/driver com WebGPU, codificação MP4 compatível, espaço e memória suficientes. A verificação inicial não garante que todo dispositivo suportará o modelo. O fallback IMA é externo e só deve ser usado com consentimento explícito e aviso de privacidade.

Veja docs/LOCAL_AI_ENGINES.md.

## Desenvolvimento

Requisitos: Node.js 24 e npm.

Comandos:
- npm install
- cp .env.example .env
- npm run dev

Endereços locais de desenvolvimento:
- Cliente: http://localhost:5173
- Console interno (somente desenvolvimento local): http://localhost:5174
- API/health: http://localhost:8080/health

Testes e build:
- npm test
- npm run build
- npm run check:local-agent
- npm run test:local-agent

O build pode compilar o console interno para validação técnica, mas **somente o PWA Cliente pode ser empacotado, anexado a Releases ou distribuído publicamente**.

## Publicação

- Publique somente apps/client/dist em hospedagem HTTPS.
- Publique a API no Vercel ou serviço equivalente com banco persistente e segredos no backend.
- Nunca publique apps/owner/dist, seu PWA, seu bundle ou uma URL pública para ele.
- O hostname Pages do Owner fica atrás de Cloudflare Access e só deve autorizar a identidade Cloudflare do proprietário. Nunca remover essa proteção nem liberar o wildcard *.max-ai-owner.pages.dev para clientes.
- O repositório GitHub deve estar definido como **Private** antes de qualquer lançamento.
- Configure o ambiente Production do Cliente e da API separadamente; Preview pronto não significa Production pronto.

Consulte docs/DEPLOY.md e docs/PENDENCIAS_ANTES_LANCAMENTO.md.

## Segurança

- OWNER_EMAILS no backend é a única fonte de autorização do painel Owner, tanto com Supabase quanto com Firebase.
- Papel gravado no banco, metadados de usuário ou cadastro público não concedem privilégio de proprietário.
- DEV_AUTH_ENABLED=true é proibido em Production.
- Segredos bancários, certificados e chaves privadas ficam exclusivamente no cofre do backend.
- Não faça commit de .env, tokens ou credenciais.
