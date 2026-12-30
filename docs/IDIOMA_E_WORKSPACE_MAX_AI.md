# MAX AI — idioma automático e workspace

Atualizado em: 2026-12-30  
Branch: `feature/local-ai-engines`

## Workspace

A tela de conversa foi reorganizada para uma experiência de assistente mais direta:
- barra lateral com nova conversa, busca e histórico;
- navegação agrupada para Assistente, Estúdio de vídeos, Fábrica de projetos, Memória, Planos e IA local;
- cabeçalho próprio do MAX AI com alternância para Qwen local quando pareado;
- área central maior, sugestões de ações e caixa de mensagem arredondada;
- menu “+” com atalhos funcionais para vídeo, software, memória e IA local;
- seletor de idioma no login e dentro do aplicativo.

A implementação usa padrões comuns de navegação e conversa encontrados em produtos de IA; não replica logotipo, assets, código, textos proprietários nem elementos pixel a pixel de outra empresa. O logo e a paleta azul-marinho/ciano da MAX AI foram preservados.

## Idioma

Arquivo: `apps/client/src/i18n.ts`

O idioma inicial é detectado com as preferências declaradas pelo navegador/dispositivo (`navigator.languages`, `navigator.language` e o locale do Intl). Isso não consulta GPS, Google Location, IP ou localização precisa, e não solicita permissões de geolocalização.

Idiomas incluídos:
- Português (Brasil)
- English (United States)
- Español
- Français
- Deutsch
- Italiano
- 日本語
- 한국어
- 简体中文 e 繁體中文
- Русский
- العربية

A opção “Automático (dispositivo)” usa a preferência atual do navegador. O seletor também permite fixar manualmente um idioma; a escolha fica guardada em `localStorage` nesse navegador. Em um dispositivo novo, a opção automática detecta o idioma configurado nele.

Idiomas sem tradução própria ainda caem para inglês; traduções adicionais podem ser acrescentadas ao dicionário sem alterar os fluxos de autenticação ou de negócio.

## Privacidade

- Não há coleta de GPS nem chamada à API de localização do Google.
- Nenhuma senha, token de autenticação ou conteúdo de conversa é enviado a um serviço de tradução.
- A preferência de idioma é local ao navegador; a localização geográfica não é armazenada.

## Limite de escopo

A navegação principal, autenticação e a experiência inicial de chat possuem traduções. Conteúdos gerados pelo usuário e descrições retornadas por serviços externos não são traduzidos automaticamente. Algumas telas de produto ainda contêm textos estáticos em português e precisam de uma rodada adicional de internacionalização completa.

## Idioma das respostas do assistente

O Cliente envia a preferência de idioma selecionada no chat. O backend valida o locale contra a lista suportada antes de criar a instrução de idioma do provedor Gemini; entradas desconhecidas usam pt-BR. O Qwen local recebe a mesma orientação no system prompt. Os prompts de conversa existentes continuam preservados e a pessoa pode pedir explicitamente outra língua numa mensagem.

No ambiente Preview inspecionado em 2026-12-30, a API retornou `aiConfigured=false`. Assim, a regra de idioma está implementada, mas respostas reais via nuvem não ficam disponíveis até o proprietário configurar a credencial do provedor no backend. O modo IA local exige o agente e o modelo instalados e pareados neste computador. O modo de vídeo em nuvem também segue desativado.
