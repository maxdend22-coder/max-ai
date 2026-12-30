# Configurar redirecionamento do Supabase Auth — MAX AI Cliente

Atualizado em: 30/12/2026

## Escopo

Este guia trata somente do login e confirmação de e-mail do **Aplicativo Cliente público**. O Console do Proprietário não possui domínio público e não deve ser adicionado como redirect público. Seu acesso futuro deverá usar ambiente administrativo privado, protegido por identidade e allowlist do backend.

## Configuração Preview

Projeto Supabase: max-ai  
Project ref: jxdpeogdasoddurynvcz

No Dashboard Supabase, abra Authentication → URL Configuration.

**Site URL** (homologação do Cliente):
https://feature-local-ai-engines.max-ai-cliente.pages.dev

**Redirect URLs permitidos**:
- https://feature-local-ai-engines.max-ai-cliente.pages.dev
- http://localhost:5173/** (somente desenvolvimento local, opcional)

Não adicionar a antiga origem max-ai-owner.pages.dev. Quando houver domínio de Produção definitivo, substituir o Site URL pelo domínio Cliente de Production e adicionar o domínio Preview apenas durante homologação.

## Template de confirmação

Em Authentication → Email Templates → Confirm signup, usar o link fornecido pelo Supabase:

<a href="{{ .ConfirmationURL }}">Confirmar meu e-mail</a>

Não construir manualmente um link localhost nem trocar confirmação de e-mail por desativação da segurança.

## Teste

1. Abrir o Cliente Preview em HTTPS.
2. Criar uma conta de teste.
3. Abrir o e-mail mais recente de confirmação.
4. Confirmar que o navegador retorna ao domínio do Cliente, nunca a localhost.
5. Entrar com o mesmo e-mail e senha.
6. Confirmar que a conta recebe papel client.

O backend só concede owner a e-mails definidos em OWNER_EMAILS. Metadados enviados pelo navegador, perfil salvo no banco ou cadastro público não promovem um cliente.

## Segurança

- Não compartilhar senha, link de confirmação, token de sessão, chave Supabase ou código temporário.
- Não adicionar o domínio Owner à lista pública de redirects.
- Esta configuração Preview não altera Production.
