import { PrismaClient } from '@prisma/client';

/**
 * Cria o PrismaClient de runtime. A URL vem do ambiente validado (DATABASE_URL,
 * papel master_intra_app) e é injetada explicitamente pela composição (DI),
 * sem singleton global.
 */
export function criarClientePrisma(url: string): PrismaClient {
  return new PrismaClient({
    datasourceUrl: url,
    // RNF-OBS-01: erros vão ao logger estruturado via exceção; o log nativo e o formato completo
    // imprimiriam no stdout os argumentos da consulta (nome, e-mail…) sem redação.
    log: ['warn'],
    errorFormat: 'minimal',
    // Tarefas da fila rodam na transação do worker e incluem webhook, e-mail e importação em lote.
    transactionOptions: { timeout: 60_000 },
  });
}
