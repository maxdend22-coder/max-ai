# Ativação segura das integrações — MAX AI

## Onde inserir as chaves

As chaves privadas não devem ser digitadas no aplicativo público, no chat, no GitHub, nem em arquivos .env versionados. Elas devem ser cadastradas como **Secrets / variáveis secretas do ambiente de produção do backend**.

O projeto atual é um monorepo:
- `apps/client`: frontend cliente (Cloudflare Pages).
- `apps/owner`: painel administrativo (frontend separado).
- `server`: API Express/Node e worker de vídeo.

O Cloudflare Pages configurado como `max-ai-cliente` publica somente `apps/client/dist`. Ele não hospeda automaticamente a API Express nem o worker FFmpeg. Portanto, não cadastrar GEMINI_API_KEY como variável do Pages para tentar habilitar a IA: o código que consome essa chave roda no backend.

## Segredos e configurações esperadas pelo backend

| Nome | Finalidade |
|---|---|
| GEMINI_API_KEY | Chave privada do Google Gemini; usada somente no backend |
| FIREBASE_PROJECT_ID | Projeto Firebase Admin |
| FIREBASE_CLIENT_EMAIL | Conta de serviço Firebase Admin |
| FIREBASE_PRIVATE_KEY | Chave privada Firebase Admin |
| OWNER_EMAILS | E-mail autorizado do proprietário |
| VIDEO_PROVIDER_MODE | `http`, `mock` ou `disabled` |
| VIDEO_PROVIDER_URL | Endpoint do provedor real de vídeo |
| VIDEO_PROVIDER_API_KEY | Segredo do provedor de vídeo |
| CLIENT_ORIGIN | Origem HTTPS do cliente |
| OWNER_ORIGIN | Origem HTTPS do painel proprietário |
| CORS_ORIGINS | Origens HTTPS adicionais autorizadas |

Variáveis públicas Firebase do cliente (`VITE_FIREBASE_*`) não são segredos de servidor, mas devem corresponder ao mesmo projeto Firebase.

## Segurança obrigatória

- Nunca enviar chaves pelo ChatGPT, GitHub Issues, commits, logs ou capturas de tela.
- Não criar campo de API key no frontend estático: isso exporia o segredo ao navegador.
- O backend deve receber as chaves por secret manager/variáveis secretas do host e nunca devolvê-las em respostas.
- Desativar `DEV_AUTH_ENABLED` e `DEV_MOCK_AI` em produção.
- Configurar autenticação Firebase e manter a promoção do proprietário restrita ao e-mail autorizado.
- Não considerar IA ou vídeo ativos até uma chamada real de saúde/teste no backend.

## Estado atual

Ainda não existe implantação verificada do backend. O Pages atual é apenas frontend e os eventos de deploy estão sendo ignorados pelo filtro de caminhos (`path_config`). A API Express usa recursos Node e o worker de vídeo usa FFmpeg/armazenamento local, então precisa de runtime compatível antes de configurar as chaves de produção.

## Próxima fase técnica

1. Corrigir e validar o gatilho/build do Pages.
2. Escolher runtime compatível com Express/Node e processo de vídeo.
3. Configurar armazenamento persistente e Firebase Admin.
4. Cadastrar segredos diretamente no painel seguro do runtime.
5. Configurar URL da API e CORS no frontend.
6. Executar testes reais de autenticação, IA e vídeo.
