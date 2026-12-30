# Motores de IA na MAX AI

## Caminho principal de geração de vídeo

O Estúdio de Vídeos da MAX AI abre o gerador web **IMA Video** em uma nova aba. O usuário prepara o prompt na MAX AI, escolhe conscientemente copiá-lo e só então o cola no serviço externo. A MAX AI não envia prompts, imagens ou vídeos automaticamente para a IMA.

A página oficial da IMA anuncia seu gerador IMA Video como gratuito, sem cota diária e sem exigir conta, dispositivo ou rede específica. A mesma página avisa que trabalhos podem aguardar em fila em períodos de alta demanda. Essas são declarações do fornecedor, não uma garantia da MAX AI; disponibilidade, regras, qualidade e limites podem mudar ou variar por região.

- Gerador: https://www.imastudio.com/ai-video-generator
- Política de privacidade: https://www.imastudio.com/pt/protocol/privacy
- Termos: https://imastudio.com/terms-and-conditions

**Privacidade:** quando o cliente cola o prompt ou carrega arquivos na IMA, esses dados são processados fora da MAX AI. A política da IMA descreve o uso de fornecedores terceiros de infraestrutura e modelos de IA. A MAX AI não controla nem audita esses fornecedores e não promete segurança absoluta. A interface deve avisar o cliente antes de sair do produto e orientar a não enviar segredos, documentos ou dados pessoais/confidenciais de terceiros sem autorização e base legal.

**Limitação da integração:** a modalidade gratuita IMA Video é acessada diretamente no site. Não foi identificada uma API pública documentada que ofereça essa modalidade gratuita e ilimitada. O MCP oficial da IMA usa login OAuth e consome os créditos da conta IMA; não deve ser anunciado como geração gratuita sem limite ou como serviço incluído automaticamente no plano MAX AI.

## IA local opcional para chat e programação

O aplicativo complementar MAX AI Local pode executar Qwen via Ollama no computador do usuário. É um recurso opcional e separado do Estúdio de Vídeos. Ele pode exigir instalação, espaço em disco e memória; o desempenho depende do dispositivo. O cliente pode ignorar a IA local e ainda abrir o gerador web de vídeo.

## Legado Wan 2.2 / ComfyUI

O workflow Wan 2.2 + ComfyUI permanece apenas como código legado/experimental no agente local. **Não é requisito para o Estúdio de Vídeos da MAX AI**, não deve ser apresentado como caminho padrão e não deve bloquear o acesso ao gerador web.

Esse caminho legado não é universal: depende de instalação local, modelos grandes e GPU/VRAM compatíveis. Não anunciar compatibilidade com todos os computadores ou celulares, nem prometer geração local ilimitada em qualquer dispositivo.
