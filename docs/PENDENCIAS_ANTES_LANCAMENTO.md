# Pendências obrigatórias antes de vender a max IA

Esta entrega organiza o código e prepara o fluxo de publicação. Ela não representa uma implantação de produção nem um serviço de geração de vídeo já contratado.

## O que precisa ser ligado

1. **Firebase real:** criar projeto, ativar Email/Senha e Google, criar Firestore, cadastrar variáveis web e credencial privada do backend e publicar as regras.
2. **Gemini real:** cadastrar `GEMINI_API_KEY` no segredo do servidor. O chat usa `gemini-3.5-flash-lite` por padrão e o construtor de software usa `gemini-3.8-flash` (ambos configuráveis); a chave não pode ir para o frontend ou para o GitHub.
3. **Vídeo real:** escolher o fornecedor, criar/adaptar o gateway para o contrato de `docs/VIDEO_PROVIDER.md`, testar qualidade, concorrência, falhas e custo. `VIDEO_PROVIDER_MODE=mock` é somente uma simulação por FFmpeg. `VIDEO_PROVIDER_MODE=http` só funciona quando o gateway compatível estiver implantado e configurado.
4. **Armazenamento em nuvem:** API e worker precisam acessar os mesmos arquivos MP4. O `compose.yaml` compartilha um volume persistente, adequado para um servidor/VM com disco persistente. Um ambiente com disco efêmero, inclusive uma implantação simples em Cloud Run, não está pronto para os MP4s até ser implementado um adaptador de Cloud Storage/S3.
5. **Pix e cobrança:** a versão atual cria uma cobrança de referência e exige envio de identificador/comprovante e aprovação manual do dono. Não há integração automática com banco, webhook Pix, antifraude ou renovação automática.
6. **Dono:** cadastrar o e-mail correto em `OWNER_EMAILS` e testar a conta de proprietário com autenticação Firebase. Nunca ativar `DEV_AUTH_ENABLED` em produção.
7. **Aplicativos:** os dois frontends são PWAs separados. A logo oficial enviada pelo proprietário já foi aplicada aos dois PWAs (login, navegação, favicon, ícones 192/512, maskable e Apple Touch). Para Google Play ou APK nativo, ainda falta o empacotamento Android/Capacitor, assinatura e cadastro da loja.
8. **Construtor de software:** a versão inicial gera starters/arquivos com assistência de Gemini e orientações; não cria modelos de IA. Revise cada arquivo gerado, execute testes, verifique dependências e faça revisão de segurança antes de publicar. SaaS exigem backend/banco/autenticação e regras de acesso reais; apps móveis nativos exigem empacotamento e assinatura fora do PWA.
9. **Documentos legais:** preparar e publicar política de privacidade, termos de uso, regras de uso justo, política de cancelamento/reembolso e canal de atendimento. O aceite visual na tela não substitui esses documentos.
10. **Operação:** configurar domínio HTTPS, monitoramento, logs, backup, limite de requisições, alertas de custo, recuperação de trabalhos interrompidos e política de retenção/exclusão dos vídeos.

## Limite técnico para vídeos muito longos

O app aceita um alvo de até 24 horas no plano pago e divide a tarefa em segmentos de 8 segundos por padrão. Isso só define a duração final que o orquestrador tenta montar; não garante geração instantânea, qualidade contínua ou disponibilidade do provedor.

Como referência, o Veo 3.1 documenta segmentos de 4, 6 ou 8 segundos. Um vídeo de 24 horas montado com segmentos de 8 segundos exige 10.800 segmentos. O worker deste repositório processa um projeto por vez e sequencialmente, então a duração de processamento, o custo e a capacidade precisam ser dimensionados antes de oferecer esse recurso comercialmente.

O aplicativo não adiciona uma quota artificial de tokens, mas isso não elimina as cotas do fornecedor, a janela de contexto, limites de taxa, moderação, disponibilidade ou cobrança por chamada/tempo.

## Marca e instalação

A marca oficial está em `branding/logo-max-ia-original.webp`; os ícones derivados estão em `apps/client/public/` e `apps/owner/public/`. Depois de publicar cada frontend em HTTPS, o Chrome permite instalar o PWA como aplicativo independente. Isso ainda não é um instalador `.exe`/APK nativo.

## Validação desta entrega

- A sintaxe TypeScript/TSX e os arquivos JSON/manifests foram verificados estaticamente.
- Foi feito um teste isolado de criação e concatenação de MP4 com FFmpeg.
- O build do Vite/TypeScript, a instalação das dependências, os testes automatizados completos, login Firebase real, Gemini real, gateway de vídeo real, Pix real e publicação em nuvem ainda não foram executados. O ambiente desta montagem não conseguiu acessar o registro npm para baixar as dependências. A sintaxe TypeScript/TSX foi verificada separadamente; os novos testes ZIP foram adicionados ao conjunto automatizado para execução no GitHub Actions.
