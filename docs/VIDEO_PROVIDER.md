# Contrato do gateway de geração de vídeo

O adaptador `HttpVideoProvider` espera um gateway HTTP próprio ou um pequeno serviço intermediário que converta este contrato para o fornecedor real (Veo, outro provedor ou pipeline próprio). O adaptador não presume que uma API de vídeo específica use exatamente esses endpoints.

## Criar segmento

`POST {VIDEO_PROVIDER_URL}/jobs`

Cabeçalhos: `Authorization: Bearer {VIDEO_PROVIDER_API_KEY}`, `Content-Type: application/json`.

Corpo:

```json
{
  "prompt": "descrição do segmento visual",
  "duration_seconds": 8,
  "project_id": "uuid-do-projeto",
  "segment_index": 0
}
```

Resposta inicial:

```json
{ "id": "job-do-provedor", "status": "queued" }
```

Pode retornar `video_url` diretamente quando pronto.

## Consultar segmento

`GET {VIDEO_PROVIDER_URL}/jobs/{id}`

Resposta em processamento:

```json
{ "status": "processing" }
```

Resposta concluída:

```json
{ "status": "completed", "video_url": "https://.../segment.mp4" }
```

Resposta com erro:

```json
{ "status": "failed", "message": "motivo curto" }
```

O gateway deve devolver um MP4 acessível por HTTP/HTTPS. O worker baixa os segmentos e usa FFmpeg para reuni-los. Para vídeo longo, o gateway deve controlar limites, retry e rate limits; o worker atual processa um projeto por vez por processo.

## Modos

- `disabled`: salva projetos em `waiting_provider` sem fingir que foi gerado.
- `mock`: usa FFmpeg para criar clipes sintéticos pequenos e testar a fila; não usa IA generativa.
- `http`: usa o contrato acima e requer endpoint/chave.

## Referência para provedores como Veo 3.1

A documentação atual do Veo 3.1 informa durações por clipe de 4, 6 ou 8 segundos. O adaptador deste repositório ainda não chama Veo diretamente: ele usa o contrato HTTP genérico acima. Antes de conectar um fornecedor, confirme o modelo disponível, região, autenticação, formato de saída, duração permitida, custos e cotas. Referência oficial: https://docs.cloud.google.com/gemini/platform/models/veo/3-1-generate e https://docs.cloud.google.com/gemini/platform/models/video/generate-videos-from-text.
