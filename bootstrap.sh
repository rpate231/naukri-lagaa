#!/usr/bin/env bash
# One-time workspace bootstrap. Run from the naukri-lagaa folder:  bash bootstrap.sh
# Uses the official Nx generators so all tool config is written by the tools themselves.
set -euo pipefail

node -e 'const v=+process.versions.node.split(".")[0]; if(v<20){console.error("Node 20+ required, found "+process.versions.node);process.exit(1)}'

echo "==> [1/6] Installing Nx + plugins (resolved together at latest)"
# Prisma pinned to ^6: v7 moves datasource.url out of schema.prisma into
# prisma.config.ts + a driver-adapter constructor arg, which this schema
# doesn't use yet. Revisit the pin when the schema is migrated to v7.
npm install --save-dev nx@latest @nx/angular@latest @nx/nest@latest @nx/js@latest prisma@^6
npm install @prisma/client@^6 zod nestjs-zod

echo "==> [2/6] Generating Angular app: apps/web (Jest unit, Playwright e2e)"
npx nx g @nx/angular:application apps/web --name=web --style=scss --routing --unitTestRunner=jest --e2eTestRunner=playwright --no-interactive

echo "==> [3/6] Generating NestJS app: apps/api (dev proxy wired from web)"
npx nx g @nx/nest:application apps/api --name=api --frontendProject=web --unitTestRunner=jest --no-interactive

echo "==> [4/6] Generating shared lib: libs/shared (zod contracts live here)"
npx nx g @nx/js:library libs/shared --name=shared --unitTestRunner=jest --no-interactive

echo "==> [5/6] Prisma: env + client + initial migration (creates dev.db)"
if [ ! -f .env ]; then cp .env.example .env; fi
npx prisma migrate dev --name init

echo "==> [6/6] Verifying: build + lint + test"
npx nx run-many -t build lint test --projects=web,api,shared

echo ""
echo "Bootstrap complete."
echo "  API:  npm run api    → http://localhost:3000/api"
echo "  Web:  npm start      → http://localhost:4200"
