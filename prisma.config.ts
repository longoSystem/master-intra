// Configuração do Prisma CLI para o monorepo: o schema fica em master-intra-api/prisma
// e as variáveis vêm do `.env` da raiz (DATABASE_URL em runtime; DATABASE_MIGRATION_URL
// via `directUrl` para migrations). Use `--config ../prisma.config.ts` dentro de master-intra-api.
import path from 'node:path';
import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

const raiz = import.meta.dirname;
config({ path: path.join(raiz, '.env'), quiet: true });

export default defineConfig({
  schema: path.join(raiz, 'master-intra-api', 'prisma', 'schema.prisma'),
  migrations: {
    path: path.join(raiz, 'master-intra-api', 'prisma', 'migrations'),
  },
});
