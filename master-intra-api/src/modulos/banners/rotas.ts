import {
  AcaoPermissao,
  bannerSchema,
  bannersLoginQuerySchema,
  idSchema,
  listarBannersQuerySchema,
  ModuloCodigo,
  respostaPaginadaSchema,
  salvarBannerEntradaSchema,
} from '@master-intra/contratos';
import type { FastifyReply } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { contentDispositionSeguro } from '../../compartilhado/arquivos/validarArquivo.js';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ArquivoParaDownload } from '../comum/servicoAnexos.js';
import type { ServicoBanners } from './servico.js';

export interface DependenciasRotasBanners {
  servico: ServicoBanners;
  guardas: Guardas;
  pepper: string;
}

const paramId = z.object({ id: idSchema });

function enviarImagem(res: FastifyReply, arquivo: ArquivoParaDownload, cache: string) {
  return res
    .header('Content-Type', arquivo.tipoMime)
    .header('Content-Disposition', contentDispositionSeguro(arquivo.nome))
    .header('X-Content-Type-Options', 'nosniff')
    .header('Cache-Control', cache)
    .send(arquivo.conteudo);
}

/** /api/v1/banners — carrossel (CAN VISUALIZAR) e gestão (CAN GERENCIAR). */
export function criarRotasBanners(deps: DependenciasRotasBanners): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const ver = guardas.exigirPermissao(ModuloCodigo.CAN, AcaoPermissao.VISUALIZAR);
    const gerenciar = guardas.exigirPermissao(ModuloCodigo.CAN, AcaoPermissao.GERENCIAR);
    const tags = ['banners'];
    const pagina = respostaPaginadaSchema(bannerSchema);

    app.get('/', { preHandler: ver, schema: { tags, querystring: listarBannersQuerySchema, response: { 200: pagina } } }, (req) => servico.vigentes(atorDa(req), req.query));
    app.get('/gestao', { preHandler: gerenciar, schema: { tags, querystring: listarBannersQuerySchema, response: { 200: pagina } } }, (req) =>
      servico.gestao(atorDa(req), req.query),
    );
    app.post('/', { preHandler: gerenciar, schema: { tags, body: salvarBannerEntradaSchema, response: { 201: bannerSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criar(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/:id', { preHandler: ver, schema: { tags, params: paramId, response: { 200: bannerSchema } } }, (req) => servico.detalhar(atorDa(req), req.params.id));
    app.put('/:id', { preHandler: gerenciar, schema: { tags, params: paramId, body: salvarBannerEntradaSchema, response: { 200: bannerSchema } } }, (req) =>
      servico.atualizar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/:id', { preHandler: gerenciar, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.excluir(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.get('/:id/imagem', { preHandler: ver, schema: { tags, params: paramId } }, async (req, res) =>
      enviarImagem(res, await servico.imagem(atorDa(req), req.params.id), 'private, max-age=300'),
    );
  };
}

/** /api/v1/publico/banners — banners da tela de login (sem sessão, RF-CAN-01). */
export function criarRotasBannersPublicos(deps: { servico: ServicoBanners }): FastifyPluginAsyncZod {
  return async (app) => {
    const tags = ['publico'];
    const limite = { rateLimit: { max: 60, timeWindow: '1 minute' } };
    app.get('/', { config: limite, schema: { tags, querystring: bannersLoginQuerySchema, response: { 200: z.array(bannerSchema) } } }, (req) =>
      deps.servico.login(req.query.empresa),
    );
    app.get('/:id/imagem', { config: limite, schema: { tags, params: paramId, querystring: bannersLoginQuerySchema } }, async (req, res) =>
      enviarImagem(res, await deps.servico.imagemLogin(req.query.empresa, req.params.id), 'public, max-age=300'),
    );
  };
}
