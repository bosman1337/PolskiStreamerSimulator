# syntax=docker/dockerfile:1
# Build context: source/   ->   docker build -f docker/api.Dockerfile source
# Base images use literal tags, not ARG: Dependabot only reads literal tags in FROM.

FROM node:22.23.5-alpine AS base
# No Git hooks inside the image (the `prepare` script runs Husky).
ENV HUSKY=0
RUN corepack enable
WORKDIR /repo

# Production dependencies only, installed in a fresh stage that has no node_modules
# from the build stage. Only the manifests are copied, so this layer is cached until
# a dependency changes. The workspace links (apps/api -> packages/shared) are kept.
# --ignore-scripts: the root `prepare` script runs Husky, which is a dev dependency.
FROM base AS prod-deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store     pnpm install --prod --frozen-lockfile --ignore-scripts --filter @pss/api...
# @prisma/client lists the Prisma CLI as a peer, so pnpm installs the CLI, Studio and
# the dev engines (~200 MB) even though only the generated client runs in production.
# `effect` (a dependency of @prisma/config, used only by the CLI) goes too: it is
# unused by the API and had a ReDoS advisory.
# Remove them; migrations run from the separate `migrate` stage instead.
# The step fails when a pattern no longer matches (Prisma renamed a package, so the
# image would silently grow back to ~708 MB), when something it should have removed
# is still there, or when the packages the API needs at runtime are gone.
RUN set -eu; cd node_modules/.pnpm;     for p in 'prisma@*' '@prisma+config@*' 'effectx@*' '@prisma+studio-core@*' '@prisma+dev@*' '@electric-sql+pglite@*'; do       ls -d $p >/dev/null 2>&1 || { echo "ERROR: nothing matches $p; update the Prisma clean-up step"; exit 1; };     done;     rm -rf prisma@* @prisma+config@* effect@* @prisma+studio-core@* @prisma+dev@* @electric-sql+pglite@*;     for p in 'prisma@*' '@prisma+config@*' 'effect@*' '@prisma+studio-core@*' '@prisma+dev@*' '@electric-sql+pglite@*'; do       ls -d $p >/dev/null 2>&1 && { echo "ERROR: $p is still installed"; exit 1; };     done;     for p in '@prisma+client@*' '@prisma+adapter-pg@*'; do       ls -d $p >/dev/null 2>&1 || { echo "ERROR: runtime package $p is missing"; exit 1; };     done

FROM base AS build
COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store     pnpm install --frozen-lockfile --filter @pss/api...
# shared must be built first: after a build its imports point to dist/.
RUN pnpm --filter @pss/shared build && pnpm --filter @pss/api build

# One-shot migration image: `docker build --target migrate`. It reuses the build
# stage, which has the Prisma CLI (a devDependency) and the migration files, so the
# runtime image stays free of the CLI and its engines. Runs `prisma migrate deploy`
# against DATABASE_URL, then exits. Compose runs it before the API starts; the deploy
# (OPS-18) can run the same image. Keep this stage above `runtime`, which must stay
# last because it is the default target.
FROM build AS migrate
WORKDIR /repo/apps/api
CMD ["pnpm", "migrate"]

FROM node:22.23.5-alpine AS runtime
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=prod-deps --chown=node:node /repo/node_modules ./node_modules
COPY --from=prod-deps --chown=node:node /repo/apps/api/node_modules ./apps/api/node_modules
COPY --from=build --chown=node:node /repo/packages/shared/package.json ./packages/shared/package.json
COPY --from=build --chown=node:node /repo/packages/shared/dist ./packages/shared/dist
COPY --from=build --chown=node:node /repo/apps/api/package.json ./apps/api/package.json
COPY --from=build --chown=node:node /repo/apps/api/dist ./apps/api/dist
WORKDIR /app/apps/api
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3   CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "dist/main.js"]
