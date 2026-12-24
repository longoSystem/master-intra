import { saudeRespostaSchema, type SaudeResposta } from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

export const VERSAO_SAUDE = '0.1.0';

/** GET /api/v1/saude — verificação de disponibilidade (sem acesso ao banco). */
export const rotasSaude: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/saude',
    {
      schema: {
        tags: ['comum'],
        summary: 'Verifica se a API está disponível',
        response: { 200: saudeRespostaSchema },
      },
    },
    async (): Promise<SaudeResposta> => ({
      status: 'ok',
      versao: VERSAO_SAUDE,
      data_hora: new Date().toISOString(),
    }),
  );
};
