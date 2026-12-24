import type { ErroResposta } from '@master-intra/contratos';
import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import {
  ErroConflito,
  ErroDominio,
  ErroLimiteTaxa,
  ErroNaoAutenticado,
  ErroNaoEncontrado,
  ErroProibido,
  ErroServicoIndisponivel,
  ErroValidacao,
  type DetalhesErro,
} from '../erros/index.js';

/** Único ponto de tradução erro de domínio → status HTTP. */
export function statusHttpPara(erro: ErroDominio): number {
  if (erro instanceof ErroValidacao) return 400;
  if (erro instanceof ErroNaoAutenticado) return 401;
  if (erro instanceof ErroProibido) return 403;
  if (erro instanceof ErroNaoEncontrado) return 404;
  if (erro instanceof ErroConflito) return 409;
  if (erro instanceof ErroLimiteTaxa) return 429;
  if (erro instanceof ErroServicoIndisponivel) return 503;
  return 500;
}

function corpoErro(erro: ErroDominio, idRequisicao: string): ErroResposta {
  const corpo: ErroResposta = { codigo: erro.codigo, mensagem: erro.message, id_requisicao: idRequisicao };
  if (erro.detalhes) corpo.detalhes = erro.detalhes;
  return corpo;
}

/** Converte erros de infraestrutura/Fastify em erros de domínio com mensagens sem termos técnicos (RNF-USA-05). */
function normalizar(erro: FastifyError): ErroDominio {
  if (erro instanceof ErroDominio) return erro;

  if (hasZodFastifySchemaValidationErrors(erro)) {
    const detalhes: DetalhesErro = {};
    for (const item of erro.validation) {
      const campo = item.instancePath.replace(/^\//, '').replace(/\//g, '.') || '_';
      (detalhes[campo] ??= []).push(item.message ?? 'Valor inválido');
    }
    return new ErroValidacao(undefined, detalhes);
  }

  switch (erro.statusCode) {
    case 400:
    case 413:
    case 415:
      return new ErroValidacao();
    case 401:
      return new ErroNaoAutenticado();
    case 403:
      return new ErroProibido();
    case 404:
      return new ErroNaoEncontrado();
    case 429:
      return new ErroLimiteTaxa();
    case 503:
      return new ErroServicoIndisponivel();
    default:
      return new ErroInterno();
  }
}

class ErroInterno extends ErroDominio {
  readonly codigo = 'ERRO_INTERNO';
  constructor() {
    super('Não foi possível concluir a operação. Tente novamente em instantes.');
  }
}

export function registrarTratadorErros(app: FastifyInstance): void {
  app.setErrorHandler((erro: FastifyError, requisicao: FastifyRequest, resposta: FastifyReply) => {
    const dominio = normalizar(erro);
    const status = statusHttpPara(dominio);
    if (status >= 500) {
      requisicao.log.error({ err: erro }, 'Erro não tratado');
    } else {
      requisicao.log.info({ codigo: dominio.codigo }, 'Requisição recusada');
    }
    return resposta.status(status).send(corpoErro(dominio, requisicao.id));
  });

  app.setNotFoundHandler((requisicao: FastifyRequest, resposta: FastifyReply) => {
    return resposta.status(404).send(corpoErro(new ErroNaoEncontrado('Recurso não encontrado.'), requisicao.id));
  });
}
