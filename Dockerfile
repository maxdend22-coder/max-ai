FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json ./
COPY apps/client/package.json apps/client/package.json
COPY apps/owner/package.json apps/owner/package.json
COPY server/package.json server/package.json
RUN npm install
COPY . .
RUN npm run build --workspace @max-ia/server
WORKDIR /app/server
EXPOSE 8080
CMD ["npm", "run", "start"]
