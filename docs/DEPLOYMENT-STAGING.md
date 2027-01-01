# MAX AI — ambiente de staging

Atualizado em: 30/12/2026

A branch feature/local-ai-engines é a branch de Preview/homologação. A publicação de Production continua bloqueada até concluir API, variáveis, segurança, pagamentos e testes físicos.

## Componentes de Preview

- Aplicativo Cliente Cloudflare Pages: https://feature-local-ai-engines.max-ai-cliente.pages.dev
- API Vercel Preview: alias max-ai-api-git-feature-local-ai-engines-jarvis-a327.vercel.app
- Console do Proprietário: projeto Pages desconectado, sem deployments publicados. Não adicionar origem pública nem publicar o bundle Owner.

## Configuração da API Preview

- NODE_ENV configurado para ambiente de Preview.
- AUTH_PROVIDER=supabase.
- Supabase Auth e PostgreSQL persistente devem responder no /health.
- OWNER_EMAILS permanece no backend, nunca no frontend.
- CORS deve incluir somente a origem pública do Cliente. Endpoints /api/owner/* exigem autenticação e papel owner.
- DEV_AUTH_ENABLED e DEV_MOCK_AI devem permanecer false no Preview hospedado.

## Produto e motores

- Plano MAX AI Completo: R$ 180 / 720 horas.
- Teste gratuito: 5 horas, iniciado somente após tarefa válida concluída.
- Chat/programação: Qwen via MAX AI Local/Ollama no computador do cliente.
- Vídeo: Wan 2.1 T2V via Diffusers.js/WebGPU no navegador.
- Não há Gemini, chave de API de IA, ComfyUI nem processamento de vídeo em nuvem no caminho atual.

## Antes de Production

- API Production com deployment READY e autenticação/banco validados.
- Cliente Production com VITE_API_BASE_URL, VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY configuradas no build.
- Repositório GitHub privado e integração Cloudflare Cliente verificada após a mudança.
- Homologação Sicoob e credenciais oficiais, ou manutenção do bloqueio de novas cobranças.
- Testes reais de Qwen e Wan 2.1 em hardware físico.
- Termos, privacidade e suporte publicados.
- Nenhum artifact, Release, site ou rota pública inclui o Console Owner.
