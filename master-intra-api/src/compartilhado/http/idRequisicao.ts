import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { FastifyInstance } from 'fastify';

export const CABECALHO_ID_REQUISICAO = 'x-request-id';
const FORMATO_ACEITO = /^[A-Za-z0-9-]{8,64}$/;

/** Reaproveita o `x-request-id` recebido (se seguro) ou gera um UUID (RNF-OBS-03). */
export function gerarIdRequisicao(req: IncomingMessage): string {
  const recebido = req.headers[CABECALHO_ID_REQUISICAO];
  if (typeof recebido === 'string' && FORMATO_ACEITO.test(recebido)) return recebido;
  return randomUUID();
}

export function registrarCabecalhoIdRequisicao(app: FastifyInstance): void {
  app.addHook('onRequest', async (requisicao, resposta) => {
    resposta.header(CABECALHO_ID_REQUISICAO, requisicao.id);
  });
}
