import {
  AcaoPermissao,
  dadosInstitucionaisSchema,
  idSchema,
  listarPaginasInstitucionaisQuerySchema,
  ModuloCodigo,
  paginaInstitucionalSchema,
  respostaPaginadaSchema,
  salvarDadosInstitucionaisEntradaSchema,
  salvarPaginaInstitucionalEntradaSchema,
  unidadeInstitucionalSchema,
  visaoInstitucionalSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { contentDispositionSeguro } from '../../compartilhado/arquivos/validarArquivo.js';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ArquivoParaDownload } from '../comum/servicoAnexos.js';
import type { ServicoInstitucional } from './servico.js';

export interface DependenciasRotasInstitucional {
  servico: ServicoInstitucional;
  guardas: Guardas;
  pepper: string;
}

const paramId = z.object({ id: idSchema });
const paramImagem = z.object({ qual: z.enum(['capa', 'logotipo']) });

/** /api/v1/institucional — leitura com INS VISUALIZAR; edição com INS GERENCIAR. */
export function criarRotasInstitucional(deps: DependenciasRotasInstitucional): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const ver = guardas.exigirPermissao(ModuloCodigo.INS, AcaoPermissao.VISUALIZAR);
    const gerenciar = guardas.exigirPermissao(ModuloCodigo.INS, AcaoPermissao.GERENCIAR);
    const tags = ['institucional'];
    const imagem = (arquivo: ArquivoParaDownload) => ({
      'Content-Type': arquivo.tipoMime,
      'Content-Disposition': contentDispositionSeguro(arquivo.nome),
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=300',
    });

    app.get('/', { preHandler: ver, schema: { tags, response: { 200: visaoInstitucionalSchema } } }, (req) => servico.visao(atorDa(req)));
    app.get('/dados', { preHandler: ver, schema: { tags, response: { 200: dadosInstitucionaisSchema } } }, (req) => servico.dados(atorDa(req)));
    app.put('/dados', { preHandler: gerenciar, schema: { tags, body: salvarDadosInstitucionaisEntradaSchema, response: { 200: dadosInstitucionaisSchema } } }, (req) =>
      servico.salvarDados(atorDa(req), req.body, metadadosDa(req, pepper)),
    );
    app.get('/dados/imagens/:qual', { preHandler: ver, schema: { tags, params: paramImagem } }, async (req, res) => {
      const arquivo = await servico.imagemEmpresa(atorDa(req), req.params.qual);
      return res.headers(imagem(arquivo)).send(arquivo.conteudo);
    });
    app.get('/unidades', { preHandler: ver, schema: { tags, response: { 200: z.array(unidadeInstitucionalSchema) } } }, (req) => servico.unidades(atorDa(req)));
    app.get(
      '/paginas',
      { preHandler: ver, schema: { tags, querystring: listarPaginasInstitucionaisQuerySchema, response: { 200: respostaPaginadaSchema(paginaInstitucionalSchema) } } },
      (req) => servico.paginas(atorDa(req), req.query),
    );
    app.post('/paginas', { preHandler: gerenciar, schema: { tags, body: salvarPaginaInstitucionalEntradaSchema, response: { 201: paginaInstitucionalSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criarPagina(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/paginas/:id', { preHandler: ver, schema: { tags, params: paramId, response: { 200: paginaInstitucionalSchema } } }, (req) =>
      servico.detalharPagina(atorDa(req), req.params.id),
    );
    app.put(
      '/paginas/:id',
      { preHandler: gerenciar, schema: { tags, params: paramId, body: salvarPaginaInstitucionalEntradaSchema, response: { 200: paginaInstitucionalSchema } } },
      (req) => servico.atualizarPagina(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/paginas/:id', { preHandler: gerenciar, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.excluirPagina(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.get('/paginas/:id/imagem', { preHandler: ver, schema: { tags, params: paramId } }, async (req, res) => {
      const arquivo = await servico.imagemPagina(atorDa(req), req.params.id);
      return res.headers(imagem(arquivo)).send(arquivo.conteudo);
    });
  };
}
