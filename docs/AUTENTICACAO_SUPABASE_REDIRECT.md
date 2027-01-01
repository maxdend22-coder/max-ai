# Redirecionamentos do Supabase Auth — Tavunor AI

Atualizado em: 1º de janeiro de 2027.

## Como o Cliente usa os redirects

O Cliente chama Supabase Auth para cadastro, login e recuperação. Cadastro e reenvio usam emailRedirectTo com window.location.origin; recuperação de senha usa redirectTo com a mesma origem. Portanto, o domínio público do Cliente precisa estar na allowlist de Redirect URLs do Supabase Auth.

O Painel do Proprietário também usa Supabase Auth, mas seu hostname permanece atrás do Cloudflare Access e não deve ser listado como um redirect público genérico.

## Produção — configuração desejada

Projeto: max-ai-production  
Project ref: xjgsziffsjqmpyeedkax  
Cliente de produção: https://max-ai-cliente.pages.dev

No Supabase Dashboard, abra Authentication → URL Configuration.

Defina o Site URL para:

https://max-ai-cliente.pages.dev

Inclua em Redirect URLs:

- https://max-ai-cliente.pages.dev/**
- https://*.max-ai-cliente.pages.dev/** (somente se usar Preview Pages no mesmo projeto)
- http://localhost:5173/** (somente para desenvolvimento local; remova da configuração final se não for mais necessário)

A configuração acima é o destino esperado pelo código. A conexão Supabase disponível nesta sessão não permite ler ou alterar auth redirect URLs; portanto, ainda é necessário verificar esses valores diretamente no Dashboard ou obter o escopo Management API apropriado.

Não adicione max-ai-owner-panel.pages.dev como redirect público geral. O painel continua protegido pelo Cloudflare Access e pelo backend.

## Confirmação de e-mail

Manter confirmação de e-mail ativada. O fluxo exige que a pessoa confirme o endereço antes de concluir o primeiro login quando o Supabase não retorna uma sessão após signUp.

Não desativar confirmação para contornar a quota de e-mail. O SMTP padrão do Supabase ainda tem limite de envio global de dois e-mails por hora; até configurar SMTP próprio e testar uma conta externa, o cadastro de produção não está homologado.

## Template de confirmação

Em Authentication → Email Templates → Confirm signup, manter o link padrão do Supabase:

<a href="{{ .ConfirmationURL }}">Confirmar meu e-mail</a>

Não montar manualmente um link localhost nem inserir tokens em texto.

## Teste obrigatório

1. Abrir o Cliente em https://max-ai-cliente.pages.dev.
2. Criar uma conta com um e-mail externo de teste.
3. Confirmar recebimento e abrir o e-mail mais recente.
4. Confirmar que o navegador retorna para o domínio do Cliente, não para localhost ou para o painel Owner.
5. Entrar com o mesmo e-mail e senha.
6. Solicitar recuperação de senha e testar o link de volta.
7. Repetir com uma segunda conta e confirmar que uma conta não vê os dados da outra.

O backend só concede papel owner a e-mails definidos em OWNER_EMAILS. Metadados enviados pelo navegador, perfil salvo no banco ou cadastro público não promovem um cliente.

## Segurança

- Não compartilhar senha, link de confirmação, token de sessão, chave Supabase ou código temporário.
- Não adicionar o domínio Owner à lista pública de redirects.
- A configuração do Site URL/Redirect URLs e SMTP ainda não foi homologada para Production.
