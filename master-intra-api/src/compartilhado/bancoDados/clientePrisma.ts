import { PrismaClient } from '@prisma/client';

/**
 * Cria o PrismaClient de runtime. A URL vem do ambiente validado (DATABASE_URL,
 * papel master_intra_app) e é injetada explicitamente pela composição (DI),
 * sem singleton global.
 */
export function criarClientePrisma(url: string): PrismaClient {
  return new PrismaClient({
    datasourceUrl: url,
    log: ['warn', 'error'],
  });
}
