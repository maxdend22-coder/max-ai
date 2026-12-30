# MAX AI — idioma automático e workspace

Atualizado em: 30/12/2026  
Branch: feature/local-ai-engines

## Workspace

A tela de conversa foi reorganizada para uma experiência de assistente mais direta:
- barra lateral com nova conversa, busca e histórico;
- navegação agrupada para Assistente, Estúdio de vídeos, Fábrica de projetos, Memória, Planos e IA local;
- cabeçalho MAX AI com alternância para Qwen local quando pareado;
- área central maior, sugestões de ações e caixa de mensagem;
- menu de atalhos para vídeo, software, memória e IA local;
- seletor de idioma no login e dentro do Cliente.

A implementação usa padrões comuns de navegação e conversa; não replica logotipo, assets, código ou textos proprietários de outra empresa. O logo e a paleta da MAX AI foram preservados.

## Idioma

Arquivo principal: apps/client/src/i18n.ts.

O idioma inicial é detectado com as preferências declaradas pelo navegador/dispositivo (navigator.languages, navigator.language e locale do Intl). Isso não consulta GPS, Google Location, IP ou localização precisa e não solicita permissões de geolocalização.

O idioma pode ser fixado manualmente no seletor; a preferência fica guardada localmente nesse navegador. Em um dispositivo novo, a opção automática usa o idioma configurado nele. Idiomas sem tradução própria ainda podem cair para inglês; traduções adicionais podem ser acrescentadas ao dicionário.

## Privacidade

- Não há coleta de GPS nem chamada à API de localização do Google.
- Nenhuma senha, token de autenticação ou conteúdo de conversa é enviado a serviço de tradução.
- A preferência de idioma é local ao navegador; a localização geográfica não é armazenada.

## Limite de escopo

A navegação principal, autenticação e a experiência inicial de chat possuem traduções. Conteúdos gerados pelo usuário e descrições de serviços externos não são traduzidos automaticamente. Algumas telas ainda contêm textos estáticos em português e podem precisar de nova rodada de internacionalização.

## Idioma das respostas do assistente

O Cliente envia a preferência de idioma selecionada no chat. O Qwen local recebe essa orientação no system prompt. Os prompts de conversa permanecem preservados e a pessoa pode pedir explicitamente outra língua numa mensagem.

A MAX AI não usa Gemini nem outro provedor de IA em nuvem no caminho de chat/programação definido. O modo Qwen local exige o agente e o modelo instalados e pareados no computador. O Estúdio de Vídeos é independente e usa Wan 2.1/WebGPU no navegador.
