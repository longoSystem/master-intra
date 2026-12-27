import {
  AcaoPermissao,
  arquivoSchema,
  buscarArquivosQuerySchema,
  conteudoPastaQuerySchema,
  conteudoPastaSchema,
  criarLinkDownloadEntradaSchema,
  criarPastaEntradaSchema,
  definirPermissoesEntradaSchema,
  downloadArquivoSchema,
  editarArquivoEntradaSchema,
  editarPastaEntradaSchema,
  envioArquivoSchema,
  idSchema,
  itemLixeiraSchema,
  linkDownloadSchema,
  ModuloCodigo,
  paginacaoEntradaSchema,
  pastaSchema,
  permissoesItemSchema,
  respostaPaginadaSchema,
  versaoArquivoSchema,
  versaoQuerySchema,
} from '@master-intra/contratos';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { contentDispositionSeguro } from '../../compartilhado/arquivos/validarArquivo.js';
import { ErroValidacao } from '../../compartilhado/erros/index.js';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import { enviarArquivo } from '../comum/enviarArquivo.js';
import type { ArquivoParaDownload } from '../comum/servicoAnexos.js';
import { lerIntervalo } from './regras.js';
import type { ArquivoRecebido, ServicoArquivos } from './servico.js';

const tags = ['arquivos'];
const paramId = z.object({ id: idSchema });
const paramVersao = z.object({ id: idSchema, numero: z.coerce.number().int().positive() });

async function* recebidos(req: FastifyRequest): AsyncGenerator<ArquivoRecebido> {
  // Sem o corte automático, um arquivo grande demais é recusado sozinho.
  for await (const parte of req.files({ throwFileSizeLimit: false })) {
    const conteudo = await parte.toBuffer();
    yield { nome: parte.filename, conteudo: parte.file.truncated ? null : conteudo };
  }
}

const baixar = (res: FastifyReply, a: ArquivoParaDownload): FastifyReply =>
  res
    .header('Content-Type', a.tipoMime)
    .header('Content-Disposition', contentDispositionSeguro(a.nome))
    .header('X-Content-Type-Options', 'nosniff')
    .header('Cache-Control', 'private, no-store')
    .send(a.conteudo);

/** RF-ARQ-04: aceita `Range` para o vídeo avançar sem baixar tudo. */
function exibir(req: FastifyRequest, res: FastifyReply, a: ArquivoParaDownload): FastifyReply {
  const total = a.conteudo.length;
  const intervalo = lerIntervalo(req.headers.range, total);
  void res.header('Accept-Ranges', 'bytes');
  if (intervalo === null) return enviarArquivo(res, a);
  if (intervalo === 'INVALIDO') return res.status(416).header('Content-Range', `bytes */${total}`).send();
  void res.status(206).header('Content-Range', `bytes ${intervalo.inicio}-${intervalo.fim}/${total}`);
  return enviarArquivo(res, { ...a, conteudo: a.conteudo.subarray(intervalo.inicio, intervalo.fim + 1) });
}

/** Toda rota exige ARQ/VISUALIZAR (ou CRIAR); o nível em cada pasta e arquivo é verificado no serviço. */
export function criarRotasArquivos(deps: { servico: ServicoArquivos; guardas: Guardas; pepper: string }): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const preHandler = guardas.exigirPermissao(ModuloCodigo.ARQ, AcaoPermissao.VISUALIZAR);
    const criar = guardas.exigirPermissao(ModuloCodigo.ARQ, AcaoPermissao.CRIAR);

    app.get('/', { preHandler, schema: { tags, querystring: buscarArquivosQuerySchema, response: { 200: respostaPaginadaSchema(arquivoSchema) } } }, (req) => servico.buscar(atorDa(req), req.query));
    app.get('/conteudo', { preHandler, schema: { tags, querystring: conteudoPastaQuerySchema, response: { 200: conteudoPastaSchema } } }, (req) =>
      servico.conteudo(atorDa(req), req.query.pasta_id ?? null),
    );

    app.post('/pastas', { preHandler: criar, schema: { tags, body: criarPastaEntradaSchema, response: { 201: pastaSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criarPasta(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.put('/pastas/:id', { preHandler, schema: { tags, params: paramId, body: editarPastaEntradaSchema, response: { 200: pastaSchema } } }, (req) =>
      servico.editarPasta(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/pastas/:id', { preHandler, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.excluirPasta(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.get('/pastas/:id/permissoes', { preHandler, schema: { tags, params: paramId, response: { 200: permissoesItemSchema } } }, (req) => servico.permissoesPasta(atorDa(req), req.params.id));
    app.put('/pastas/:id/permissoes', { preHandler, schema: { tags, params: paramId, body: definirPermissoesEntradaSchema, response: { 200: permissoesItemSchema } } }, (req) =>
      servico.definirPermissoesPasta(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post('/pastas/:id/arquivos', { preHandler: criar, schema: { tags, params: paramId, response: { 201: z.array(envioArquivoSchema) } } }, async (req, res) => {
      if (!req.isMultipart()) throw new ErroValidacao('Envie os arquivos em multipart/form-data.');
      return res.status(201).send(await servico.enviar(atorDa(req), req.params.id, recebidos(req), metadadosDa(req, pepper)));
    });

    app.get('/lixeira', { preHandler, schema: { tags, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(itemLixeiraSchema) } } }, (req) =>
      servico.lixeira(atorDa(req), req.query),
    );
    app.post('/lixeira/:id/restaurar', { preHandler, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.restaurar(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.get('/links/:token', { preHandler, schema: { tags, params: z.object({ token: z.string().max(200) }) } }, async (req, res) =>
      baixar(res, await servico.baixarPorLink(atorDa(req), req.params.token)),
    );

    app.get('/:id', { preHandler, schema: { tags, params: paramId, response: { 200: arquivoSchema } } }, (req) => servico.detalhar(atorDa(req), req.params.id));
    app.put('/:id', { preHandler, schema: { tags, params: paramId, body: editarArquivoEntradaSchema, response: { 200: arquivoSchema } } }, (req) =>
      servico.editar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/:id', { preHandler, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.excluir(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.get('/:id/permissoes', { preHandler, schema: { tags, params: paramId, response: { 200: permissoesItemSchema } } }, (req) => servico.permissoesArquivo(atorDa(req), req.params.id));
    app.put('/:id/permissoes', { preHandler, schema: { tags, params: paramId, body: definirPermissoesEntradaSchema, response: { 200: permissoesItemSchema } } }, (req) =>
      servico.definirPermissoesArquivo(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.get('/:id/versoes', { preHandler, schema: { tags, params: paramId, response: { 200: z.array(versaoArquivoSchema) } } }, (req) => servico.versoes(atorDa(req), req.params.id));
    app.post('/:id/versoes/:numero/restaurar', { preHandler, schema: { tags, params: paramVersao, response: { 200: arquivoSchema } } }, (req) =>
      servico.restaurarVersao(atorDa(req), req.params.id, req.params.numero, metadadosDa(req, pepper)),
    );
    app.get('/:id/pre-visualizacao', { preHandler, schema: { tags, params: paramId, querystring: versaoQuerySchema } }, async (req, res) =>
      exibir(req, res, await servico.preVisualizar(atorDa(req), req.params.id, req.query.versao)),
    );
    app.get('/:id/download', { preHandler, schema: { tags, params: paramId, querystring: versaoQuerySchema } }, async (req, res) =>
      baixar(res, await servico.baixar(atorDa(req), req.params.id, req.query.versao)),
    );
    app.get('/:id/downloads', { preHandler, schema: { tags, params: paramId, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(downloadArquivoSchema) } } }, (req) =>
      servico.downloads(atorDa(req), req.params.id, req.query),
    );
    app.post('/:id/links', { preHandler, schema: { tags, params: paramId, body: criarLinkDownloadEntradaSchema, response: { 201: linkDownloadSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criarLink(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper))),
    );
  };
}
