# Segredos, conexão local e ativação segura

## Motores de inteligência artificial

A MAX AI usa modelos executados no computador do usuário. Não há chave de API de IA para cadastrar:

- Conversa e programação: Qwen via Ollama.
- Geração de vídeo: Wan 2.2 via ComfyUI.
- O pareamento entre PWA e aplicativo MAX AI Local usa código temporário e token local. O token não é uma chave de provedor em nuvem.

## Banco de dados e autenticação

Configure apenas no backend:

- `AUTH_PROVIDER`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_PUBLISHABLE_KEY` conforme o ambiente.
- Se usar Firebase legado: `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`.
- `OWNER_EMAILS` para a lista de proprietários autorizados.
- `CLIENT_ORIGIN`, `OWNER_ORIGIN`, `CORS_ORIGINS` para os endereços corretos.

Nunca use chaves privadas com prefixo `VITE_`; o frontend recebe somente credenciais públicas destinadas ao navegador.

## Conta Sicoob de recebimento

A seção Integrações do painel do proprietário permite salvar agência/cooperativa, conta, tipo da conta e chave Pix de recebimento. Esses dados identificam a conta destino, mas **não significam que a API esteja conectada**.

Antes de receber mensalidades automaticamente, o proprietário precisa confirmar com o Sicoob que a conta PJ é elegível e ativar/contratar o Pix Automático. A integração técnica ainda depende das credenciais e dos escopos liberados pelo banco, do certificado exigido para mTLS, do cadastro de notificações e da homologação.

Client Secret, certificado A1/PFX, chave privada e senha do certificado devem ficar somente em Secrets do backend. Nunca os envie no chat, não os salve no GitHub e não os coloque no frontend. Não solicite nem armazene senha do Internet Banking.

## Pagamentos

O plano comercial configurado é R$ 180 por 30 dias. A emissão de cobranças permanece bloqueada até que o Sicoob libere o produto, a integração passe por homologação e a conciliação confirme a liquidação. O cliente precisa autorizar a recorrência no banco dele. Nunca ative um plano com base em captura de tela ou comprovante manual.

## Vídeo

Não configurar gateway HTTP, API key, mock ou provedor externo. A geração de vídeo é local no computador do usuário. Veja `docs/LOCAL_AI_ENGINES.md` para instalar o MAX AI Local, Ollama, ComfyUI e Wan 2.2.
