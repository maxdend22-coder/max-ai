# Corrigir redirecionamento da confirmação de e-mail — MAX AI

Atualizado em: 2026-12-30

## Diagnóstico

O cadastro Supabase do Cliente e do Proprietário já passa `emailRedirectTo: window.location.origin` para `supabase.auth.signUp`. O cliente Supabase também usa `detectSessionInUrl: true`.

Se o e-mail leva o navegador a `http://localhost`, o Supabase não aceitou o `redirectTo` enviado ou a URL de fallback **Site URL** ainda está configurada para localhost. Isso é uma configuração do Supabase Auth, não uma permissão do Gmail.

## Configuração do projeto Preview

Projeto Supabase: `max-ai`  
Project ref: `jxdpeogdasoddurynvcz`

No Dashboard Supabase, abra **Authentication → URL Configuration** e configure:

**Site URL** (para homologação Preview):
`https://feature-local-ai-engines.max-ai-cliente.pages.dev`

**Redirect URLs adicionais** (adicionar ambas, como URLs exatas):
- `https://feature-local-ai-engines.max-ai-cliente.pages.dev`
- `https://feature-local-ai-engines.max-ai-owner.pages.dev`

Para desenvolvimento local, opcionalmente adicionar:
- `http://localhost:5173/**`
- `http://localhost:5174/**`

Não deixe localhost como **Site URL** do ambiente hospedado. Quando houver domínio de Produção definitivo, trocar o Site URL pelo endereço canônico de Produção e adicionar os dois endereços HTTPS de Produção à allowlist. Manter os domínios Preview apenas enquanto forem necessários para homologação.

## Template do e-mail

Em **Authentication → Email Templates → Confirm signup**, o link de confirmação deve preferir:

```html
<a href="{{ .ConfirmationURL }}">Confirmar meu e-mail</a>
```

Se o template construir manualmente uma rota de retorno do app, usar `{{ .RedirectTo }}` como destino, não `{{ .SiteURL }}` (por exemplo, `{{ .RedirectTo }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`). Um template que usa `{{ .SiteURL }}` diretamente pode ignorar o destino específico informado no cadastro.

Não desativar a confirmação de e-mail para contornar o problema.

## Depois de salvar

1. Abrir novamente o MAX AI Cliente ou o MAX AI Proprietário no domínio Preview correto.
2. Informar o endereço de e-mail usado no cadastro.
3. Clicar em **Reenviar confirmação por e-mail** e abrir somente o link mais recente.
4. Confirmar que o navegador retorna ao domínio `pages.dev`, nunca a localhost.
5. Entrar com o mesmo e-mail e senha. O primeiro acesso OWNER ainda depende da verificação de `OWNER_EMAILS` no backend.

Links antigos que já foram enviados podem continuar contendo localhost. Reenviar a confirmação depois da correção gera um link novo.

## Segurança

- Não pedir nem compartilhar senha do Gmail, senha MAX AI, token de confirmação, chave Supabase ou token de sessão no chat.
- Não liberar o papel OWNER de forma pública; o servidor continua validando o e-mail autorizado.
- Esta configuração é apenas de Preview e não altera Production.
