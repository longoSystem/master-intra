import {
  AcaoPermissao,
  areaConhecimentoSchema,
  aulaDetalheSchema,
  avaliacaoParaResponderSchema,
  certificadoSchema,
  codigoCertificadoSchema,
  cursoDetalheSchema,
  cursoResumoSchema,
  exportarEquipeCapacitacaoQuerySchema,
  idSchema,
  linhaEquipeCapacitacaoSchema,
  listarCursosQuerySchema,
  listarEquipeCapacitacaoQuerySchema,
  matriculaResumoSchema,
  ModuloCodigo,
  painelCapacitacaoSchema,
  pendenciaSchema,
  registrarProgressoEntradaSchema,
  responderAvaliacaoEntradaSchema,
  respostaPaginadaSchema,
  resultadoAvaliacaoSchema,
  salvarAreaConhecimentoEntradaSchema,
  salvarAvaliacaoEntradaSchema,
  salvarCursoEntradaSchema,
  salvarGradeCursoEntradaSchema,
  salvarObrigatoriedadesEntradaSchema,
  salvarTrilhaEntradaSchema,
  trilhaSchema,
  verificacaoCertificadoSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import { enviarArquivo } from '../comum/enviarArquivo.js';
import type { ServicoAreas } from '../conhecimento/servicoAreas.js';
import type { ServicoAprendizagem } from './servicoAprendizagem.js';
import type { ServicoCursos } from './servicoCursos.js';
import type { ServicoTrilhas } from './servicoTrilhas.js';

const tags = ['capacitacao'];
const paramId = z.object({ id: idSchema });
const paramAula = z.object({ id: idSchema, aula_id: idSchema });

export interface DependenciasRotasCapacitacao {
  cursos: ServicoCursos;
  aprendizagem: ServicoAprendizagem;
  trilhas: ServicoTrilhas;
  areas: ServicoAreas;
  guardas: Guardas;
  pepper: string;
}

export function criarRotasCapacitacao(deps: DependenciasRotasCapacitacao): FastifyPluginAsyncZod {
  return async (app) => {
    const { cursos, aprendizagem, trilhas, areas, guardas, pepper } = deps;
    // Quem estuda precisa só de VISUALIZAR; o público do curso é conferido no serviço.
    const preHandler = guardas.exigirPermissao(ModuloCodigo.CAP, AcaoPermissao.VISUALIZAR);
    const gerenciar = guardas.exigirPermissao(ModuloCodigo.CAP, AcaoPermissao.GERENCIAR);
    const detalhe = { 200: cursoDetalheSchema };
    const matricula = { 200: matriculaResumoSchema };

    app.get('/painel', { preHandler, schema: { tags, response: { 200: painelCapacitacaoSchema } } }, (req) => cursos.painel(atorDa(req)));
    app.get('/pendencias', { preHandler, schema: { tags, response: { 200: z.array(pendenciaSchema) } } }, (req) => aprendizagem.pendencias(atorDa(req)));

    // ------------------------------------------------------------- áreas
    app.get('/areas', { preHandler, schema: { tags, response: { 200: z.array(areaConhecimentoSchema) } } }, (req) => areas.listar(atorDa(req)));
    app.post('/areas', { preHandler: gerenciar, schema: { tags, body: salvarAreaConhecimentoEntradaSchema, response: { 201: areaConhecimentoSchema } } }, async (req, res) =>
      res.status(201).send(await areas.salvar(atorDa(req), null, req.body, metadadosDa(req, pepper))),
    );
    app.put('/areas/:id', { preHandler: gerenciar, schema: { tags, params: paramId, body: salvarAreaConhecimentoEntradaSchema, response: { 200: areaConhecimentoSchema } } }, (req) =>
      areas.salvar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/areas/:id', { preHandler: gerenciar, schema: { tags, params: paramId } }, async (req, res) => {
      await areas.excluir(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });

    // ------------------------------------------------------------- cursos: consulta e gestão
    app.get('/cursos', { preHandler, schema: { tags, querystring: listarCursosQuerySchema, response: { 200: respostaPaginadaSchema(cursoResumoSchema) } } }, (req) => cursos.listar(atorDa(req), req.query));
    app.post('/cursos', { preHandler: gerenciar, schema: { tags, body: salvarCursoEntradaSchema, response: { 201: cursoDetalheSchema } } }, async (req, res) =>
      res.status(201).send(await cursos.criar(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/cursos/:id', { preHandler, schema: { tags, params: paramId, response: detalhe } }, (req) => cursos.detalhar(atorDa(req), req.params.id));
    app.put('/cursos/:id', { preHandler: gerenciar, schema: { tags, params: paramId, body: salvarCursoEntradaSchema, response: detalhe } }, (req) =>
      cursos.editar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/cursos/:id', { preHandler: gerenciar, schema: { tags, params: paramId } }, async (req, res) => {
      await cursos.excluir(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.get('/cursos/:id/capa', { preHandler, schema: { tags, params: paramId } }, async (req, res) => enviarArquivo(res, await cursos.capa(atorDa(req), req.params.id)));
    app.put('/cursos/:id/grade', { preHandler: gerenciar, schema: { tags, params: paramId, body: salvarGradeCursoEntradaSchema, response: detalhe } }, (req) =>
      cursos.salvarGrade(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.put('/cursos/:id/avaliacao', { preHandler: gerenciar, schema: { tags, params: paramId, body: salvarAvaliacaoEntradaSchema, response: detalhe } }, (req) =>
      cursos.salvarAvaliacao(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/cursos/:id/avaliacao', { preHandler: gerenciar, schema: { tags, params: paramId } }, async (req, res) => {
      await cursos.excluirAvaliacao(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.put('/cursos/:id/obrigatoriedades', { preHandler: gerenciar, schema: { tags, params: paramId, body: salvarObrigatoriedadesEntradaSchema, response: detalhe } }, (req) =>
      cursos.salvarObrigatoriedades(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post('/cursos/:id/publicar', { preHandler: gerenciar, schema: { tags, params: paramId, response: detalhe } }, (req) => cursos.publicar(atorDa(req), req.params.id, metadadosDa(req, pepper)));

    // ------------------------------------------------------------- aprendizagem
    app.post('/cursos/:id/inscrever', { preHandler, schema: { tags, params: paramId, response: matricula } }, (req) => aprendizagem.inscrever(atorDa(req), req.params.id, metadadosDa(req, pepper)));
    app.post('/cursos/:id/iniciar', { preHandler, schema: { tags, params: paramId, response: matricula } }, (req) => aprendizagem.iniciar(atorDa(req), req.params.id, metadadosDa(req, pepper)));
    app.post('/cursos/:id/concluir', { preHandler, schema: { tags, params: paramId, response: matricula } }, (req) => aprendizagem.concluir(atorDa(req), req.params.id, metadadosDa(req, pepper)));
    app.get('/cursos/:id/aulas/:aula_id', { preHandler, schema: { tags, params: paramAula, response: { 200: aulaDetalheSchema } } }, (req) => aprendizagem.aula(atorDa(req), req.params.id, req.params.aula_id));
    app.get('/cursos/:id/aulas/:aula_id/arquivo', { preHandler, schema: { tags, params: paramAula } }, async (req, res) =>
      enviarArquivo(res, await aprendizagem.arquivoAula(atorDa(req), req.params.id, req.params.aula_id)),
    );
    app.post('/cursos/:id/aulas/:aula_id/progresso', { preHandler, schema: { tags, params: paramAula, body: registrarProgressoEntradaSchema, response: matricula } }, (req) =>
      aprendizagem.registrarProgresso(atorDa(req), req.params.id, req.params.aula_id, req.body),
    );
    app.get('/cursos/:id/avaliacao', { preHandler, schema: { tags, params: paramId, response: { 200: avaliacaoParaResponderSchema } } }, (req) => aprendizagem.avaliacao(atorDa(req), req.params.id));
    app.post('/cursos/:id/avaliacao/tentativas', { preHandler, schema: { tags, params: paramId, body: responderAvaliacaoEntradaSchema, response: { 200: resultadoAvaliacaoSchema } } }, (req) =>
      aprendizagem.responder(atorDa(req), req.params.id, req.body.respostas, metadadosDa(req, pepper)),
    );
    app.get('/certificados', { preHandler, schema: { tags, response: { 200: z.array(certificadoSchema) } } }, (req) => aprendizagem.certificados(atorDa(req)));
    app.get('/certificados/:id/arquivo', { preHandler, schema: { tags, params: paramId } }, async (req, res) =>
      enviarArquivo(res, await aprendizagem.arquivoCertificado(atorDa(req), req.params.id)),
    );

    // ------------------------------------------------------------- trilhas
    app.get('/trilhas', { preHandler, schema: { tags, response: { 200: z.array(trilhaSchema) } } }, (req) => trilhas.listar(atorDa(req)));
    app.post('/trilhas', { preHandler: gerenciar, schema: { tags, body: salvarTrilhaEntradaSchema, response: { 201: trilhaSchema } } }, async (req, res) =>
      res.status(201).send(await trilhas.salvar(atorDa(req), null, req.body, metadadosDa(req, pepper))),
    );
    app.get('/trilhas/:id', { preHandler, schema: { tags, params: paramId, response: { 200: trilhaSchema } } }, (req) => trilhas.detalhar(atorDa(req), req.params.id));
    app.put('/trilhas/:id', { preHandler: gerenciar, schema: { tags, params: paramId, body: salvarTrilhaEntradaSchema, response: { 200: trilhaSchema } } }, (req) =>
      trilhas.salvar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/trilhas/:id', { preHandler: gerenciar, schema: { tags, params: paramId } }, async (req, res) => {
      await trilhas.excluir(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });

    // ------------------------------------------------------------- equipe (escopo decidido no serviço)
    app.get('/equipe', { preHandler, schema: { tags, querystring: listarEquipeCapacitacaoQuerySchema, response: { 200: respostaPaginadaSchema(linhaEquipeCapacitacaoSchema) } } }, (req) =>
      aprendizagem.equipe(atorDa(req), req.query),
    );
    app.get('/equipe/exportar', { preHandler, schema: { tags, querystring: exportarEquipeCapacitacaoQuerySchema } }, async (req, res) => {
      const arquivo = await aprendizagem.exportarEquipe(atorDa(req), req.query, metadadosDa(req, pepper));
      return res
        .header('Content-Type', arquivo.tipoMime)
        .header('Content-Disposition', `attachment; filename="capacitacao-equipe.${arquivo.extensao}"`)
        .header('X-Content-Type-Options', 'nosniff')
        .header('Cache-Control', 'private, no-store')
        .send(arquivo.conteudo);
    });
  };
}

/** /api/v1/publico/certificados — verificação sem sessão (RF-CAP-08). */
export function criarRotasCertificadosPublicos(deps: { aprendizagem: ServicoAprendizagem }): FastifyPluginAsyncZod {
  return async (app) => {
    app.get(
      '/:codigo',
      { config: { rateLimit: { max: 30, timeWindow: '1 minute' } }, schema: { tags: ['publico'], params: codigoCertificadoSchema, response: { 200: verificacaoCertificadoSchema } } },
      (req) => deps.aprendizagem.verificar(req.params.codigo),
    );
  };
}
