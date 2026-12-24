import cors from '@fastify/cors';
import type { FastifyInstance } from 'fastify';

/** Converte `CORS_ALLOWED_ORIGINS` (lista separada por vírgulas) em allowlist explícita. */
export function origensPermitidas(valor: string): string[] {
  return valor
    .split(',')
    .map((o) => o.trim())
    .filter((o) => o.length > 0);
}

export async function configurarCors(app: FastifyInstance, corsAllowedOrigins: string): Promise<void> {
  const origens = origensPermitidas(corsAllowedOrigins);
  await app.register(cors, {
    origin: origens.length > 0 ? origens : false,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    exposedHeaders: ['x-request-id'],
  });
}
