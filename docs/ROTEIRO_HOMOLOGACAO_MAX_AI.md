# Roteiro de homologação — MAX AI

Este roteiro é obrigatório antes de promover a versão de teste para produção.

## Etapa 1 — publicação do frontend
- Confirmar que o Cloudflare Pages executou o clone, build e deploy.
- Confirmar que o endereço HTTPS responde.
- Abrir a aplicação em janela anônima e em dispositivo móvel.
- Verificar carregamento de fontes, imagens, navegação e rotas.

## Etapa 2 — autenticação e proprietário
- Criar conta de teste.
- Confirmar login, logout e persistência de sessão.
- Confirmar que usuário público não recebe privilégios administrativos.
- Confirmar que somente o mecanismo de bootstrap autorizado promove o proprietário.

## Etapa 3 — integrações
- Configurar segredos exclusivamente no backend.
- Testar endpoint de saúde da API.
- Testar uma chamada real ao provedor de IA.
- Testar histórico e persistência.
- Testar upload/geração de vídeo apenas quando o worker e o provedor estiverem configurados.

## Etapa 4 — aprovação
- Registrar bugs e corrigir antes da promoção.
- O usuário deve testar a versão publicada e aprovar explicitamente.
- Não mesclar para main nem declarar lançamento final sem aprovação.

## Limite conhecido
Cloudflare Pages publica apenas o frontend estático. A API Express, autenticação administrativa, banco e processamento de vídeo precisam estar implantados e conectados separadamente antes dos testes integrados.
