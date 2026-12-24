import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import Fastify, { type FastifyInstance } from 'fastify';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import type { Ambiente } from './config/ambiente.js';
import { comporServicosPrisma, type ServicosAplicacao } from './composicao.js';
import { configurarCors } from './compartilhado/http/configurarCors.js';
import { gerarIdRequisicao, registrarCabecalhoIdRequisicao } from './compartilhado/http/idRequisicao.js';
import { registrarTratadorErros } from './compartilhado/http/tratadorErros.js';
import { opcoesLogger } from './compartilhado/utilitarios/logger.js';
import { registrarModulos } from './modulos/index.js';

export const PREFIXO_API = '/api/v1';
export const VERSAO_API = '0.1.0';

export interface OpcoesAplicacao {
  ambiente: Ambiente;
  /** Desativa logs (útil em testes). */
  silenciarLogs?: boolean;
  /** Serviços compostos (testes injetam repositórios em memória); padrão: composição Prisma. */
  servicos?: ServicosAplicacao;
}

export async function construirAplicacao({ ambiente, silenciarLogs = false, servicos }: OpcoesAplicacao): Promise<FastifyInstance> {
  const app = Fastify({
    logger: silenciarLogs ? false : opcoesLogger(ambiente.NODE_ENV),
    genReqId: gerarIdRequisicao,
    trustProxy: ambiente.TRUST_PROXY,
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  registrarCabecalhoIdRequisicao(app);
  registrarTratadorErros(app);

  // RNF-SEG-01: cabeçalhos de segurança + HSTS.
  await app.register(helmet, {
    hsts: { maxAge: 31_536_000, includeSubDomains: true, preload: false },
  });
  await configurarCors(app, ambiente.CORS_ALLOWED_ORIGINS);
  await app.register(rateLimit, { global: true, max: 300, timeWindow: '1 minute' });
  await app.register(cookie);
  await app.register(jwt, {
    secret: ambiente.JWT_ACCESS_SECRET,
    sign: { expiresIn: ambiente.JWT_ACCESS_EXPIRES_IN },
  });
  await app.register(multipart, {
    limits: { fileSize: ambiente.UPLOAD_MAX_MB * 1024 * 1024, files: 10 },
  });

  // RNF-MAN-05: documentação OpenAPI.
  await app.register(swagger, {
    openapi: {
      info: { title: 'MasterIntra API', version: VERSAO_API },
      servers: ambiente.API_PUBLIC_URL ? [{ url: ambiente.API_PUBLIC_URL }] : [],
    },
    transform: jsonSchemaTransform,
  });
  await app.register(swaggerUi, { routePrefix: `${PREFIXO_API}/docs`, staticCSP: true });

  // Contexto do ator: preenchido apenas pelos guards a partir do token validado.
  app.decorateRequest('usuarioAutenticado', null);
  const servicosAplicacao = servicos ?? comporServicosPrisma(ambiente, app.log);
  const { encerrar, worker } = servicosAplicacao;
  if (worker) app.addHook('onReady', async () => worker.iniciar());
  if (worker || encerrar) {
    app.addHook('onClose', async () => {
      await worker?.parar();
      await encerrar?.();
    });
  }

  // RNF-INT-02: todas as rotas sob /api/v1, sem extensão.
  await app.register(registrarModulos, { prefix: PREFIXO_API, servicos: servicosAplicacao });

  return app;
}
