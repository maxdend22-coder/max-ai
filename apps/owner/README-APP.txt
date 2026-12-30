MAX AI — Console privado do Proprietário

Esta interface é exclusivamente administrativa e não faz parte do produto público MAX AI Cliente.

NUNCA publicar apps/owner/dist em Cloudflare Pages público, Vercel público, Replit público, domínio pages.dev, pasta /owner de API pública, GitHub Release ou artefato de distribuição. Nunca entregar o bundle a clientes.

O projeto Cloudflare max-ai-owner deve permanecer desconectado do Git e sem implantações. Em Production, o servidor MAX AI não serve a pasta Owner. O código fica somente no repositório privado e em ambiente administrativo privado aprovado pelo proprietário.

O backend concede o papel owner exclusivamente a endereços definidos pelo proprietário em OWNER_EMAILS; cadastro público e dados de perfil não podem conceder essa permissão.
