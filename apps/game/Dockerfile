FROM node:24-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
COPY packages/ packages/
COPY apps/ apps/
COPY assets/ assets/
RUN npm ci
RUN npm run build --workspace=@poe/shared && npm run build --workspace=@poe/physics && npm run build --workspace=@poe/game-engine && npm run build --workspace=@poe/multiplayer && npm run build --workspace=@poe/game && npm run build --workspace=@poe/admin

FROM nginx:alpine
COPY --from=builder /app/apps/game/dist /usr/share/nginx/html
COPY --from=builder /app/apps/admin/dist /usr/share/nginx/html/admin
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
