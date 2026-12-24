import {
  AcaoPermissao,
  armazenamentoModuloSchema,
  avisosObrigatoriosSchema,
  configuracaoSegurancaSchema,
  exportarAuditoriaQuerySchema,
  feriadosSchema,
  identidadeVisualSchema,
  listarAuditoriaQuerySchema,
  logAuditoriaSchema,
  modelosMensagemSchema,
  ModuloCodigo,
  moduloMenuAdminSchema,
  respostaPaginadaSchema,
  salvarIdentidadeEntradaSchema,
  salvarMenuEntradaSchema,
  salvarServidorEmailEntradaSchema,
  servidorEmailSchema,
  slotImagemParamsSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroValidacao } from '../../compartilhado/erros/index.js';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoAdmin } from './servico.js';

export interface DependenciasRotasAdmin {
  servico: ServicoAdmin;
  guardas: Guardas;
  pepper: string;
}

/** /api/v1/admin — configuração da empresa e auditoria (ADM GERENCIAR no recurso GERAL). */
export function criarRotasAdmin(deps: DependenciasRotasAdmin): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const admin = guardas.exigirPermissao(ModuloCodigo.ADM, AcaoPermissao.GERENCIAR, 'GERAL');
    const tags = ['admin'];

    // Menu e módulos ativos
    app.get('/menu', { preHandler: admin, schema: { tags, response: { 200: z.array(moduloMenuAdminSchema) } } }, (req) => servico.menu(atorDa(req)));
    app.put('/menu', { preHandler: admin, schema: { tags, body: salvarMenuEntradaSchema, response: { 200: z.array(moduloMenuAdminSchema) } } }, (req) =>
      servico.salvarMenu(atorDa(req), req.body, metadadosDa(req, pepper)),
    );

    // Identidade visual
    app.get('/identidade', { preHandler: admin, schema: { tags, response: { 200: identidadeVisualSchema } } }, (req) => servico.identidade(atorDa(req)));
    app.put('/identidade', { preHandler: admin, schema: { tags, body: salvarIdentidadeEntradaSchema, response: { 200: identidadeVisualSchema } } }, (req) =>
      servico.salvarIdentidade(atorDa(req), req.body, metadadosDa(req, pepper)),
    );
    app.put(
      '/identidade/imagens/:slot',
      { preHandler: admin, schema: { tags, params: slotImagemParamsSchema, response: { 200: identidadeVisualSchema } } },
      async (req) => {
        const arquivo = await req.file();
        if (!arquivo) throw new ErroValidacao('Envie um arquivo no campo multipart.');
        const conteudo = await arquivo.toBuffer();
        return servico.enviarImagem(atorDa(req), req.params.slot, { nome: arquivo.filename, conteudo }, metadadosDa(req, pepper));
      },
    );
    app.get('/identidade/imagens/:slot', { preHandler: admin, schema: { tags, params: slotImagemParamsSchema } }, async (req, res) => {
      const imagem = await servico.lerImagem(atorDa(req), req.params.slot);
      return res
        .header('Content-Type', imagem.tipoMime)
        .header('X-Content-Type-Options', 'nosniff')
        .header('Cache-Control', 'private, no-store')
        .send(imagem.conteudo);
    });
    app.delete(
      '/identidade/imagens/:slot',
      { preHandler: admin, schema: { tags, params: slotImagemParamsSchema, response: { 200: identidadeVisualSchema } } },
      (req) => servico.removerImagem(atorDa(req), req.params.slot, metadadosDa(req, pepper)),
    );

    // Parâmetros simples (validados pelo schema do contrato)
    app.get('/seguranca', { preHandler: admin, schema: { tags, response: { 200: configuracaoSegurancaSchema } } }, (req) =>
      servico.seguranca.ler(atorDa(req)),
    );
    app.put('/seguranca', { preHandler: admin, schema: { tags, body: configuracaoSegurancaSchema, response: { 200: configuracaoSegurancaSchema } } }, (req) =>
      servico.seguranca.salvar(atorDa(req), req.body, metadadosDa(req, pepper)),
    );
    app.get('/modelos-mensagem', { preHandler: admin, schema: { tags, response: { 200: modelosMensagemSchema } } }, (req) =>
      servico.modelosMensagem.ler(atorDa(req)),
    );
    app.put('/modelos-mensagem', { preHandler: admin, schema: { tags, body: modelosMensagemSchema, response: { 200: modelosMensagemSchema } } }, (req) =>
      servico.modelosMensagem.salvar(atorDa(req), req.body, metadadosDa(req, pepper)),
    );
    app.get('/feriados', { preHandler: admin, schema: { tags, response: { 200: feriadosSchema } } }, (req) => servico.feriados.ler(atorDa(req)));
    app.put('/feriados', { preHandler: admin, schema: { tags, body: feriadosSchema, response: { 200: feriadosSchema } } }, (req) =>
      servico.feriados.salvar(atorDa(req), req.body, metadadosDa(req, pepper)),
    );
    app.get('/avisos-obrigatorios', { preHandler: admin, schema: { tags, response: { 200: avisosObrigatoriosSchema } } }, (req) =>
      servico.avisosObrigatorios.ler(atorDa(req)),
    );
    app.put(
      '/avisos-obrigatorios',
      { preHandler: admin, schema: { tags, body: avisosObrigatoriosSchema, response: { 200: avisosObrigatoriosSchema } } },
      (req) => servico.avisosObrigatorios.salvar(atorDa(req), req.body, metadadosDa(req, pepper)),
    );

    // Servidor de e-mail (senha somente escrita)
    app.get('/servidor-email', { preHandler: admin, schema: { tags, response: { 200: servidorEmailSchema.nullable() } } }, (req) =>
      servico.servidorEmail(atorDa(req)),
    );
    app.put(
      '/servidor-email',
      { preHandler: admin, schema: { tags, body: salvarServidorEmailEntradaSchema, response: { 200: servidorEmailSchema.nullable() } } },
      (req) => servico.salvarServidorEmail(atorDa(req), req.body, metadadosDa(req, pepper)),
    );

    // Armazenamento por módulo
    app.get('/armazenamento', { preHandler: admin, schema: { tags, response: { 200: z.array(armazenamentoModuloSchema) } } }, (req) =>
      servico.armazenamentoPorModulo(atorDa(req)),
    );

    // Auditoria (append-only; consulta e exportação)
    app.get(
      '/auditoria',
      { preHandler: admin, schema: { tags, querystring: listarAuditoriaQuerySchema, response: { 200: respostaPaginadaSchema(logAuditoriaSchema) } } },
      (req) => servico.listarAuditoria(atorDa(req), req.query),
    );
    app.get('/auditoria/exportar', { preHandler: admin, schema: { tags, querystring: exportarAuditoriaQuerySchema } }, async (req, res) => {
      const arquivo = await servico.exportarAuditoria(atorDa(req), req.query, metadadosDa(req, pepper));
      return res
        .header('Content-Type', arquivo.tipoMime)
        .header('Content-Disposition', `attachment; filename="auditoria.${arquivo.extensao}"`)
        .header('X-Content-Type-Options', 'nosniff')
        .header('Cache-Control', 'private, no-store')
        .send(arquivo.conteudo);
    });
  };
}
