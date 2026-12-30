# Geração de vídeo local na MAX AI

## Caminho principal: Diffusers.js + Wan 2.1 no navegador

O Estúdio de Vídeos executa o modelo no próprio aparelho do cliente, dentro do navegador, usando WebGPU. A integração usa a biblioteca open-source `@huggingface/diffusers`, fixada em `0.0.1-preview.1`, e o modelo `Wan-AI/Wan2.1-T2V-1.3B-Diffusers`.

- Inferência no aparelho: GPU do celular/notebook/computador compatível.
- Modelo: Wan 2.1 T2V 1.3B, licença Apache 2.0.
- Download inicial informado pela documentação da Diffusers.js: aproximadamente 6,7 GB.
- O cliente confirma o download; os pesos podem ficar no cache do navegador para visitas futuras, mas o navegador pode removê-los.
- Perfil atual da MAX AI: 480×832, 16 fps, 30 passos, orientação 5; clipes de aproximadamente 2, 3 ou 5 segundos, conforme o perfil escolhido.
- Não usa ComfyUI, Ollama, agente desktop, servidor de inferência ou chave de API de IA para gerar.
- A biblioteca usa WebGPU e WebCodecs para executar o modelo e exportar o resultado em MP4.

A MAX AI **não usa o CausVid LoRA** do exemplo de quatro passos: a licença desse adaptador é não comercial, incompatível com o produto pago. O modelo-base Wan 2.1 é Apache 2.0 e roda sem esse acelerador, com mais passos e maior tempo de processamento.

## Compatibilidade: não prometer universalidade

Geração de vídeo local exige:
- navegador em HTTPS;
- GPU e navegador com WebGPU ativo;
- codificador H.264/WebCodecs compatível para exportar MP4;
- espaço de armazenamento no navegador para baixar e manter temporariamente vários GB;
- memória suficiente no sistema/GPU para a inferência.

A tela testa WebGPU, o adaptador e a capacidade de codificar MP4; usa `WanPipeline.checkAvailability` antes de baixar o modelo. Isso é uma verificação inicial, não uma garantia: os navegadores não informam de maneira confiável toda a VRAM disponível e a biblioteca avisa que modelos maiores podem precisar de GPU de ponta. A geração ainda pode falhar por memória, driver, limites do navegador, interrupção ou aquecimento do aparelho.

A biblioteca usa `device_map: "cpu"` e offload por componente para reduzir o pico de memória da GPU. Isso **não** transforma o modelo em uma solução de CPU-only: a execução continua precisando de WebGPU.

O perfil inicial de duração é sugerido usando sinais aproximados de memória/CPU do navegador; o usuário pode escolher 2, 3 ou 5 segundos. Mais frames aumentam o trabalho e o tempo. O desempenho varia muito entre aparelhos. Não anunciar que funciona em todos os celulares/computadores ou que será rápido em qualquer hardware.

## Privacidade e rede

- O prompt, os quadros gerados e o MP4 são processados no navegador e não são enviados à API da MAX AI.
- A API da MAX AI recebe somente as requisições de autorização de acesso ao plano e confirmação de uma tarefa concluída; o corpo dessas requisições contém o identificador da tentativa, não o prompt nem o vídeo.
- Na primeira execução, o navegador baixa os pesos públicos do modelo no Hugging Face. O provedor recebe as requisições de download e metadados normais de rede, mas a MAX AI não envia o prompt para esse download.
- O vídeo final é criado como Blob local e baixado diretamente no aparelho. Não é sincronizado nem armazenado nos servidores da MAX AI.
- A confirmação do plano exige conexão com a API da MAX AI. A geração não é contabilizada quando o modelo falha/cancela; o período de teste começa após uma geração confirmada com sucesso.
- Não prometer “100% de segurança”. A inferência é local, mas o navegador, os arquivos do modelo, o sistema e a conexão de conta continuam sendo partes da superfície de segurança.

## Fallback opcional para aparelhos incompatíveis

Se o navegador não tiver WebGPU ou codificação MP4 compatível, o Estúdio informa que a geração local não está disponível e oferece o link do IMA Video como opção externa. O envio de prompts/imagens/vídeos para esse site é uma decisão explícita do cliente e passa a seguir a política do terceiro; a MAX AI não controla a fila, a disponibilidade ou o tratamento desses dados.

- Gerador externo: https://www.imastudio.com/ai-video-generator
- Política de privacidade da IMA: https://www.imastudio.com/pt/protocol/privacy
- Termos da IMA: https://imastudio.com/terms-and-conditions

## Qwen local opcional para conversa e programação

O aplicativo complementar MAX AI Local continua disponível para executar Qwen via Ollama e ajudar em conversa e programação. Isso é separado da geração de vídeo; não é necessário instalar o agente para usar o Estúdio de Vídeos.

## Legado Wan 2.2 / ComfyUI

O antigo workflow Wan 2.2 + ComfyUI permanece apenas no código legado/experimental do agente local. Não é usado pelo Estúdio de Vídeos e não é requisito para clientes.
