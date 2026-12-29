# MAX AI staging deployment

The `vercel-preview` branch is reserved for backend and frontend integration tests.

- Backend preview: `https://max-ai-api-git-vercel-preview-jarvis-a327.vercel.app`
- Cloudflare Pages preview alias: `https://vercel-preview.max-ai-cliente.pages.dev`
- Cloudflare Pages preview build variable: `VITE_API_BASE_URL` points to the backend preview.
- Backend CORS includes the production Pages origin and the staging preview origin.
- The preview backend runs with `NODE_ENV=development`, `DEV_AUTH_ENABLED=false`, and `DEV_MOCK_AI=false`.
- Preview storage is ephemeral and must not be used for customer data.
- Production remains blocked until the real Firebase Admin service-account values, Firebase client configuration, and Gemini API key are configured as secrets/environment variables.

Never put service-account private keys or provider API keys in source control.
