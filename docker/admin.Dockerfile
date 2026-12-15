# syntax=docker/dockerfile:1
# Build context: source/   ->   docker build -f docker/admin.Dockerfile source
# Base images use literal tags, not ARG: Dependabot only reads literal tags in FROM.

FROM node:22.23.5-alpine AS build
# No Git hooks inside the image (the `prepare` script runs Husky).
ENV HUSKY=0
RUN corepack enable
WORKDIR /repo
COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store     pnpm install --frozen-lockfile --filter @pss/admin...
# Vite reads @pss/shared from its TypeScript source, so shared is not built first.
RUN pnpm --filter @pss/admin build

FROM nginxinc/nginx-unprivileged:1.31.7-alpine AS runtime
# Single-page app: unknown paths fall back to index.html. /api is routed by the
# reverse proxy, not here.
COPY <<'NGINX' /etc/nginx/conf.d/default.conf
server {
    listen 8080;
    root /usr/share/nginx/html;
    index index.html;
    location / {
        try_files $uri $uri/ /index.html;
    }
}
NGINX
COPY --from=build /repo/apps/admin/dist /usr/share/nginx/html
EXPOSE 8080
