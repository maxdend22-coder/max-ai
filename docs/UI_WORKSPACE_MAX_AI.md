# MAX AI Client — Organização visual do workspace

Atualizado em: 2026-12-30
Branch: `feature/local-ai-engines`
Commit de UI: `8345a605a08453413d61a0c704ff293502b5bee0`

## Direção visual

- Preservar o logo oficial `logo-max-ia.webp`, o nome e a identidade MAX AI.
- Preservar a paleta azul-marinho, azul-petróleo e ciano; não introduzir cor principal de outra marca.
- Usar padrões familiares de produtos de IA: navegação principal à esquerda, histórico de conversas dentro da barra lateral, área de conversa central e compositor fixo na base.
- Não copiar marca, textos, ícones proprietários, ilustrações, assets, layout pixel a pixel ou componentes de terceiros.

## Alterações do Cliente

- Barra lateral agrupada por “Conversar e criar”, “Biblioteca” e “Sua conta”.
- Histórico de conversas e ação Nova conversa transferidos para a barra lateral principal, junto da navegação.
- Removida a segunda coluna de histórico que estreitava a área de conversa.
- Área de conversa central ampliada e limitada a uma largura confortável de leitura.
- Refinados cabeçalho, cartões, estados vazios, chips de ação e campo de mensagem.
- Ajustados estados de foco/hover, acessibilidade básica dos grupos de navegação e layout para telas menores.
- O painel Proprietário, autenticação, memória, vídeo, fábrica de projetos, IA local e regras de negócio não foram redesenhados nesta etapa.

## Verificações necessárias

- TypeScript/Vite build do Cliente.
- Cloudflare Pages Preview do Cliente.
- Teste de navegação: Assistente, Vídeos, Fábrica, Memória, Planos e IA local.
- Teste de nova conversa, abrir conversa salva, excluir conversa, enviar mensagem, microfone e layout mobile.

Este trabalho é apenas visual e estrutural. Não habilita provedor de IA cloud, geração de vídeo cloud ou pagamentos que estejam bloqueados por homologação.
