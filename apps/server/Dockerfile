FROM node:24-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/ packages/
COPY apps/ apps/
RUN npm ci
RUN npm run build --workspace=@poe/shared && npm run build --workspace=@poe/physics && npm run build --workspace=@poe/multiplayer && npm run build --workspace=@poe/server
RUN npm prune --omit=dev

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/node_modules node_modules/
COPY --from=builder /app/packages packages/
COPY --from=builder /app/apps/server apps/server/
COPY database/ database/
EXPOSE 3001
CMD ["node", "apps/server/dist/index.js"]
