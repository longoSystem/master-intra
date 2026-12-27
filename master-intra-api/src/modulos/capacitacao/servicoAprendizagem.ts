import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  cursoSnapshotSchema,
  EscopoPermissao,
  ModuloCodigo,
  SituacaoMatricula,
  TipoItemCurriculo,
  TipoPendencia,
  type AulaDetalheDto,
  type AvaliacaoParaResponderDto,
  type CertificadoDto,
  type ExportarEquipeCapacitacaoQuery,
  type Id,
  type LinhaEquipeCapacitacaoDto,
  type ListarEquipeCapacitacaoQuery,
  type MatriculaResumoDto,
  type PaginacaoMeta,
  type PendenciaDto,
  type RegistrarProgressoEntrada,
  type RespostasAvaliacao,
  type ResultadoAvaliacaoDto,
  type VerificacaoCertificadoDto,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import { exportarPlanilha, type ArquivoExportado } from '../../compartilhado/exportacao/planilha.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { empresaDoTokenOpaco, gerarTokenOpaco } from '../../compartilhado/seguranca/tokenOpaco.js';
import { diaLocal } from '../../compartilhado/utilitarios/fuso.js';
import { lerImagem } from '../comum/conteudos.js';
import type { ArquivoParaDownload } from '../comum/servicoAnexos.js';
import type { ProvedorPendencias } from '../inicio/paginaInicial.js';
import type { LembretePrazo } from '../notificacoes/tarefas.js';
import { linkCurso, ServicoCapacitacaoBase, type AcessoCurso, type DependenciasCapacitacao } from './acesso.js';
import { gerarPdfCertificado } from './certificadoPdf.js';
import type { AulaRegistro, AvaliacaoRegistro, CertificadoRegistro, CursoRegistro, FiltroEquipe, LinhaEquipe, MatriculaRegistro } from './ports.js';
import { calcularNota, calcularProgresso, conteudoCompleto, cursoAnteriorPendente, iniciais, matriculaDto, matriculaIniciada, respostasValidas } from './regras.js';

const LIMITE_EXPORTACAO = 50_000;
const BYTES_CODIGO = 24;

/** Matrícula, progresso, avaliação, certificado e visão da equipe (RF-CAP-06..08, 11..14). */
export class ServicoAprendizagem extends ServicoCapacitacaoBase {
  constructor(d: DependenciasCapacitacao) {
    super(d, 'matriculas');
  }

  // ---------------------------------------------------------------- matrícula e progresso (RF-CAP-06)

  inscrever(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<MatriculaResumoDto> {
    return this.executar(ator, async (ctx) => this.dto(await this.garantirMatricula(ctx, ator, await this.acessarAberto(ctx, ator, id), meta)));
  }

  /** Inicia ou retoma; inscreve quem ainda não se inscreveu. */
  iniciar(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<MatriculaResumoDto> {
    return this.executar(ator, async (ctx) => {
      const { curso } = await this.acessarAberto(ctx, ator, id);
      const agora = this.d.relogio.agora();
      const atual = await this.d.matriculas.matriculaParaAlterar(ctx, curso.cursoId, ator.usuarioId);
      if (matriculaIniciada(atual)) {
        await this.d.matriculas.alterarMatricula(ctx, atual.id, { ultimoAcessoEm: agora });
        return this.dto(atual);
      }
      if (curso.inicioEm.getTime() > agora.getTime()) throw new ErroConflito('O curso ainda não começou.');
      await this.exigirAnteriores(ctx, ator, curso);
      const matricula = await this.garantirMatricula(ctx, ator, { curso }, meta);
      await this.d.matriculas.alterarMatricula(ctx, matricula.id, { situacao: SituacaoMatricula.EM_ANDAMENTO, iniciadoEm: agora, ultimoAcessoEm: agora });
      await this.auditar(ctx, meta, 'matricula.iniciar', matricula.id);
      return this.dto({ ...matricula, situacao: SituacaoMatricula.EM_ANDAMENTO, iniciadoEm: agora });
    });
  }

  aula(ator: UsuarioAutenticado, id: Id, aulaId: Id): Promise<AulaDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const { aula, matricula } = await this.acessarAula(ctx, ator, id, aulaId);
      const p = matricula && (await this.d.matriculas.progresso(ctx, matricula.id)).find((x) => x.aulaId === aulaId);
      return {
        id: aula.id,
        titulo: aula.titulo,
        tipo: aula.tipo,
        duracao_segundos: aula.duracaoSegundos,
        obrigatoria: aula.obrigatoria,
        concluida: Boolean(p?.concluidaEm),
        corpo_html: aula.corpoHtml,
        url: aula.url,
        arquivo: aula.arquivo && { id: aula.arquivo.id, nome: aula.arquivo.nome, tipo_mime: aula.arquivo.tipoMime, tamanho_bytes: aula.arquivo.tamanhoBytes },
        tempo_segundos: p?.tempoSegundos ?? 0,
      };
    });
  }

  arquivoAula(ator: UsuarioAutenticado, id: Id, aulaId: Id): Promise<ArquivoParaDownload> {
    return this.executar(ator, async (ctx) => {
      const { aula } = await this.acessarAula(ctx, ator, id, aulaId);
      return lerImagem(aula.arquivo && (await this.d.anexos.buscarAnexo(ctx, aula.arquivo.id)), this.d.armazenamento);
    });
  }

  registrarProgresso(ator: UsuarioAutenticado, id: Id, aulaId: Id, e: RegistrarProgressoEntrada): Promise<MatriculaResumoDto> {
    return this.executar(ator, async (ctx) => {
      const { curso } = await this.acessarAberto(ctx, ator, id);
      const matricula = await this.exigirIniciada(ctx, ator, curso);
      const grade = await this.d.cursos.grade(ctx, curso.cursoId);
      if (!grade.some((m) => m.aulas.some((a) => a.id === aulaId))) throw new ErroNaoEncontrado('Aula não encontrada.');
      const agora = this.d.relogio.agora();
      await this.d.matriculas.registrarProgresso(ctx, matricula.id, aulaId, e.tempo_segundos, e.concluida ? agora : null);
      // Rever aulas depois de concluir o curso não muda a situação.
      const progresso = matricula.situacao === SituacaoMatricula.CONCLUIDO ? matricula.progresso : calcularProgresso(grade, await this.d.matriculas.progresso(ctx, matricula.id));
      await this.d.matriculas.alterarMatricula(ctx, matricula.id, { progresso, ultimoAcessoEm: agora });
      return this.dto({ ...matricula, progresso });
    });
  }

  /** RN-CAP-01: exige 100% do conteúdo e, havendo avaliação, a aprovação. */
  concluir(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<MatriculaResumoDto> {
    return this.executar(ator, async (ctx) => {
      const { curso } = await this.acessarAberto(ctx, ator, id);
      const matricula = await this.exigirIniciada(ctx, ator, curso);
      if (matricula.situacao === SituacaoMatricula.CONCLUIDO) return this.dto(matricula);
      await this.exigirConteudoCompleto(ctx, curso, matricula);
      const avaliacao = await this.d.cursos.avaliacao(ctx, curso.cursoId);
      const aprovada = avaliacao && (await this.d.matriculas.tentativas(ctx, matricula.id)).find((t) => t.aprovado);
      if (avaliacao && !aprovada) throw new ErroConflito('É preciso ser aprovado na avaliação para concluir o curso.');
      return this.dto(await this.finalizar(ctx, ator, curso, matricula, aprovada?.nota ?? null, meta));
    });
  }

  // ---------------------------------------------------------------- avaliação (RF-CAP-11)

  avaliacao(ator: UsuarioAutenticado, id: Id): Promise<AvaliacaoParaResponderDto> {
    return this.executar(ator, async (ctx) => {
      const { curso, gestor } = await this.acessarCurso(ctx, ator, id);
      const avaliacao = await this.exigirAvaliacao(ctx, curso);
      if (!gestor) await this.exigirConteudoCompleto(ctx, curso, await this.exigirIniciada(ctx, ator, curso));
      return {
        titulo: avaliacao.titulo,
        nota_minima: avaliacao.notaMinima,
        questoes: avaliacao.questoes.map((q) => ({ id: q.id, enunciado: q.enunciado, tipo: q.tipo, peso: q.peso, opcoes: q.opcoes.map((o) => ({ id: o.id, texto: o.texto })) })),
      };
    });
  }

  responder(ator: UsuarioAutenticado, id: Id, respostas: RespostasAvaliacao, meta: MetadadosRequisicao): Promise<ResultadoAvaliacaoDto> {
    return this.executar(ator, async (ctx) => {
      const { curso } = await this.acessarAberto(ctx, ator, id);
      const avaliacao = await this.exigirAvaliacao(ctx, curso);
      const matricula = await this.exigirIniciada(ctx, ator, curso);
      const anteriores = await this.d.matriculas.tentativas(ctx, matricula.id);
      if (matricula.situacao === SituacaoMatricula.CONCLUIDO || anteriores.some((t) => t.aprovado)) throw new ErroConflito('Você já foi aprovado neste curso.');
      await this.exigirConteudoCompleto(ctx, curso, matricula);
      if (avaliacao.maxTentativas !== null && anteriores.length >= avaliacao.maxTentativas) throw new ErroConflito('Não há tentativas restantes.');
      if (!respostasValidas(avaliacao.questoes, respostas)) throw new ErroValidacao(undefined, { respostas: ['Há respostas que não pertencem à avaliação'] });

      const numero = Math.max(0, ...anteriores.map((t) => t.numero)) + 1;
      const nota = calcularNota(avaliacao.questoes, respostas);
      const aprovado = nota >= avaliacao.notaMinima;
      await this.d.matriculas.registrarTentativa(ctx, matricula.id, avaliacao.id, { numero, nota, aprovado, respostas, finalizadaEm: this.d.relogio.agora() });
      await this.auditar(ctx, meta, 'matricula.avaliacao', matricula.id);
      const restantes = avaliacao.maxTentativas === null ? null : Math.max(0, avaliacao.maxTentativas - anteriores.length - 1);
      let final = matricula;
      if (aprovado) final = await this.finalizar(ctx, ator, curso, matricula, nota, meta);
      else if (restantes === 0) {
        await this.d.matriculas.alterarMatricula(ctx, matricula.id, { situacao: SituacaoMatricula.REPROVADO });
        final = { ...matricula, situacao: SituacaoMatricula.REPROVADO };
      }
      return { numero, nota, aprovado, tentativas_restantes: restantes, matricula: this.dto(final) };
    });
  }

  // ---------------------------------------------------------------- certificados (RF-CAP-07/08)

  certificados(ator: UsuarioAutenticado): Promise<CertificadoDto[]> {
    return this.executar(ator, async (ctx) =>
      (await this.d.matriculas.certificadosDe(ctx, ator.usuarioId)).map((c) => ({
        id: c.id,
        curso: c.snapshot.titulo,
        carga_horaria_segundos: c.snapshot.carga_horaria_segundos,
        concluido_em: c.snapshot.concluido_em,
        emitido_em: c.emitidoEm.toISOString(),
        codigo_verificacao: c.codigo,
      })),
    );
  }

  /** Só do titular ou da gestão do módulo; os demais recebem 404. */
  async arquivoCertificado(ator: UsuarioAutenticado, id: Id): Promise<ArquivoParaDownload> {
    const certificado = await this.executar(ator, (ctx) => this.d.matriculas.certificado(ctx, id));
    if (!certificado || (certificado.usuarioId !== ator.usuarioId && !this.pode(ator, AcaoPermissao.GERENCIAR))) throw new ErroNaoEncontrado();
    return { nome: `certificado-${id}.pdf`, tipoMime: 'application/pdf', conteudo: await gerarPdfCertificado(certificado) };
  }

  /** Rota pública: a empresa vem do prefixo do código; devolve o mínimo e nunca o nome do titular. */
  async verificar(codigo: string): Promise<VerificacaoCertificadoDto> {
    const empresaId = empresaDoTokenOpaco(codigo);
    const c: CertificadoRegistro | null = empresaId === null ? null : await this.d.uow.executar(empresaId, (ctx) => this.d.matriculas.certificadoPorCodigo(ctx, codigo));
    if (!c) throw new ErroNaoEncontrado('Certificado não encontrado.');
    return {
      curso: c.snapshot.titulo,
      carga_horaria_segundos: c.snapshot.carga_horaria_segundos,
      concluido_em: c.snapshot.concluido_em,
      emitido_em: c.emitidoEm.toISOString(),
      titular_iniciais: iniciais(c.titular),
    };
  }

  // ---------------------------------------------------------------- equipe (RF-CAP-13)

  equipe(ator: UsuarioAutenticado, q: ListarEquipeCapacitacaoQuery): Promise<{ itens: LinhaEquipeCapacitacaoDto[]; paginacao: PaginacaoMeta }> {
    const filtro = this.filtroEquipe(ator, q);
    return this.executar(ator, async (ctx) => {
      const { itens, total } = await this.d.matriculas.equipe(ctx, filtro);
      return { itens: itens.map((l) => this.linhaEquipe(l)), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  exportarEquipe(ator: UsuarioAutenticado, q: ExportarEquipeCapacitacaoQuery, meta: MetadadosRequisicao): Promise<ArquivoExportado> {
    const filtro = this.filtroEquipe(ator, { ...q, pagina: 1, por_pagina: LIMITE_EXPORTACAO });
    return this.executar(ator, async (ctx) => {
      const { itens, total } = await this.d.matriculas.equipe(ctx, filtro);
      if (total > LIMITE_EXPORTACAO) throw new ErroConflito('Há registros demais para exportar: refine os filtros.');
      await this.auditar(ctx, meta, 'capacitacao.equipe.exportar', ator.usuarioId, 'usuarios');
      const col = (titulo: string, valor: (l: LinhaEquipeCapacitacaoDto) => string | number | boolean | null) => ({ titulo, valor });
      return exportarPlanilha(q.formato, 'Capacitacao', [
        col('colaborador', (l) => l.usuario.nome),
        col('curso', (l) => l.curso.nome),
        col('situacao', (l) => l.situacao),
        col('progresso', (l) => l.progresso),
        col('obrigatoria', (l) => l.obrigatoria),
        col('prazo_em', (l) => l.prazo_em),
        col('vencida', (l) => l.vencida),
        col('iniciado_em', (l) => l.iniciado_em),
        col('concluido_em', (l) => l.concluido_em),
      ], itens.map((l) => this.linhaEquipe(l)));
    });
  }

  // ---------------------------------------------------------------- prazos (RN-CAP-02, RF-INI-11)

  pendencias(ator: UsuarioAutenticado): Promise<PendenciaDto[]> {
    return this.executar(ator, async (ctx) =>
      (await this.d.matriculas.obrigatoriosEmAberto(ctx, { usuarioId: ator.usuarioId })).map((o) => ({
        tipo: TipoPendencia.CURSO,
        id: o.curso.id,
        titulo: `Curso obrigatório: ${o.curso.nome}`,
        prazo: o.prazoEm.toISOString(),
        link: linkCurso(o.curso.id),
      })),
    );
  }

  async lembretes(ctx: ContextoTransacao, agora: Date, limite: Date): Promise<LembretePrazo[]> {
    return (await this.d.matriculas.obrigatoriosEmAberto(ctx, { ate: limite })).flatMap((o): LembretePrazo[] => {
      const vencido = o.prazoEm.getTime() < agora.getTime();
      const chave = `curso:${o.curso.id}:${o.usuario.id}:${o.prazoEm.getTime()}:${vencido ? 'vencido' : 'a_vencer'}`;
      const base = { modulo: ModuloCodigo.CAP, tipo: vencido ? 'capacitacao.vencido' : 'capacitacao.a_vencer' };
      const colaborador = {
        ...base,
        titulo: `${vencido ? 'Curso obrigatório vencido' : 'Curso obrigatório perto do prazo'}: ${o.curso.nome}`,
        link: linkCurso(o.curso.id),
        destinatarios: [o.usuario.id],
        chave,
      };
      if (!vencido || o.superiorId === null) return [colaborador];
      return [colaborador, { ...base, titulo: `${o.usuario.nome} está com curso obrigatório vencido: ${o.curso.nome}`, link: '/capacitacao/equipe', destinatarios: [o.superiorId], chave: `${chave}:superior` }];
    });
  }

  // ---------------------------------------------------------------- internos

  private dto(m: MatriculaRegistro): MatriculaResumoDto {
    return matriculaDto(m, this.d.relogio.agora());
  }

  private async acessarAberto(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AcessoCurso> {
    const acesso = await this.acessarParticipacao(ctx, ator, id);
    if (!acesso.curso.publicado) throw new ErroConflito('O curso ainda não foi publicado.');
    return acesso;
  }

  private async garantirMatricula(ctx: ContextoTransacao, ator: UsuarioAutenticado, { curso }: Pick<AcessoCurso, 'curso'>, meta: MetadadosRequisicao): Promise<MatriculaRegistro> {
    const atual = await this.d.matriculas.matriculaParaAlterar(ctx, curso.cursoId, ator.usuarioId);
    if (atual && atual.situacao !== SituacaoMatricula.CANCELADO) return atual;
    if (atual) await this.d.matriculas.alterarMatricula(ctx, atual.id, { situacao: SituacaoMatricula.INSCRITO });
    const matricula = atual ? { ...atual, situacao: SituacaoMatricula.INSCRITO } : await this.d.matriculas.matricular(ctx, { cursoId: curso.cursoId, usuarioId: ator.usuarioId, obrigatoria: false, prazoEm: null });
    await this.auditar(ctx, meta, 'matricula.inscrever', matricula.id);
    return matricula;
  }

  private async exigirIniciada(ctx: ContextoTransacao, ator: UsuarioAutenticado, curso: CursoRegistro): Promise<MatriculaRegistro> {
    const matricula = await this.d.matriculas.matriculaParaAlterar(ctx, curso.cursoId, ator.usuarioId);
    if (!matriculaIniciada(matricula)) throw new ErroConflito('Inicie o curso antes de continuar.');
    return matricula;
  }

  private async exigirConteudoCompleto(ctx: ContextoTransacao, curso: CursoRegistro, matricula: MatriculaRegistro): Promise<void> {
    if (!conteudoCompleto(await this.d.cursos.grade(ctx, curso.cursoId), await this.d.matriculas.progresso(ctx, matricula.id))) throw new ErroConflito('Conclua 100% do conteúdo antes de continuar.');
  }

  private async exigirAvaliacao(ctx: ContextoTransacao, curso: CursoRegistro): Promise<AvaliacaoRegistro> {
    const avaliacao = await this.d.cursos.avaliacao(ctx, curso.cursoId);
    if (!avaliacao) throw new ErroNaoEncontrado('Este curso não tem avaliação.');
    return avaliacao;
  }

  /** O conteúdo das aulas só abre para quem iniciou o curso ou o administra. */
  private async acessarAula(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id, aulaId: Id): Promise<{ aula: AulaRegistro; matricula: MatriculaRegistro | null }> {
    const { curso, gestor } = await this.acessarCurso(ctx, ator, id);
    const matricula = await this.d.matriculas.matricula(ctx, curso.cursoId, ator.usuarioId);
    if (!gestor && !matriculaIniciada(matricula)) throw new ErroConflito('Inicie o curso antes de continuar.');
    const aula = (await this.d.cursos.grade(ctx, curso.cursoId)).flatMap((m) => m.aulas).find((a) => a.id === aulaId);
    if (!aula) throw new ErroNaoEncontrado('Aula não encontrada.');
    return { aula, matricula };
  }

  /** RF-CAP-10: em trilha sequencial, o curso anterior vem primeiro. */
  private async exigirAnteriores(ctx: ContextoTransacao, ator: UsuarioAutenticado, curso: CursoRegistro): Promise<void> {
    const trilhas = await this.d.trilhas.trilhasSequenciaisDo(ctx, curso.cursoId);
    if (trilhas.length === 0) return;
    const cursos = trilhas.flatMap((t) => t.cursos);
    const visiveis = new Set(await this.d.cursos.visiveis(ctx, await this.quemLe(ctx, ator, true), cursos.map((c) => c.id)));
    const concluidos = new Set((await this.d.matriculas.matriculasDe(ctx, ator.usuarioId, cursos.map((c) => c.cursoId))).filter((m) => m.situacao === SituacaoMatricula.CONCLUIDO).map((m) => m.cursoId));
    for (const t of trilhas) {
      const anterior = cursoAnteriorPendente(t, curso.cursoId, visiveis, concluidos);
      if (anterior !== null) throw new ErroConflito(`Conclua antes o curso "${anterior}" da trilha "${t.titulo}".`);
    }
  }

  /** Chamado só com conteúdo completo e avaliação aprovada: conclui, emite o certificado e atualiza o currículo. */
  private async finalizar(ctx: ContextoTransacao, ator: UsuarioAutenticado, curso: CursoRegistro, matricula: MatriculaRegistro, nota: number | null, meta: MetadadosRequisicao): Promise<MatriculaRegistro> {
    const agora = this.d.relogio.agora();
    const conclusao = { situacao: SituacaoMatricula.CONCLUIDO, progresso: 100, concluidoEm: agora };
    await this.d.matriculas.alterarMatricula(ctx, matricula.id, conclusao);
    await this.auditar(ctx, meta, 'matricula.concluir', matricula.id);
    if (curso.certificadoHabilitado) {
      const snapshot = cursoSnapshotSchema.parse({
        curso_id: curso.cursoId,
        titulo: curso.titulo,
        formato: curso.formato,
        area: curso.area.nome,
        instrutor: curso.instrutor?.nome ?? null,
        carga_horaria_segundos: curso.cargaHorariaSegundos,
        concluido_em: agora.toISOString(),
        nota,
        segunda_pagina: curso.certificadoSegundaPagina ? curso.certificadoDescricao : null,
      });
      const certificadoId = await this.d.matriculas.emitirCertificado(ctx, {
        matriculaId: matricula.id,
        usuarioId: ator.usuarioId,
        codigo: gerarTokenOpaco(ator.empresaId, BYTES_CODIGO),
        snapshot,
        emitidoEm: agora,
      });
      await this.auditar(ctx, meta, 'certificado.emitir', certificadoId, 'certificados');
    }
    await this.incluirNoCurriculo(ctx, ator.usuarioId, curso, agora);
    return { ...matricula, ...conclusao };
  }

  /** RF-CAP-14 */
  private async incluirNoCurriculo(ctx: ContextoTransacao, usuarioId: Id, curso: CursoRegistro, quando: Date): Promise<void> {
    const ordem = (await this.d.curriculo.curriculo(ctx, usuarioId)).length;
    await this.d.curriculo.criarItemCurriculo(ctx, usuarioId, ordem, {
      tipo: TipoItemCurriculo.CURSO_PALESTRA,
      nome: curso.titulo.slice(0, 150),
      data: diaLocal(quando),
      carga_horaria: curso.cargaHorariaSegundos === null ? null : Math.min(10_000, Math.max(1, Math.round(curso.cargaHorariaSegundos / 3600))),
    });
  }

  /** GERENCIAR vê todos; escopo EQUIPE, a cadeia de subordinados; os demais, 403. */
  private filtroEquipe(ator: UsuarioAutenticado, q: ListarEquipeCapacitacaoQuery): FiltroEquipe {
    const agora = this.d.relogio.agora();
    if (this.pode(ator, AcaoPermissao.GERENCIAR)) return { ...q, gestorId: null, agora };
    const lidera = ator.permissoes.some((p) => p.modulo === ModuloCodigo.CAP && p.acao === AcaoPermissao.VISUALIZAR && p.escopo === EscopoPermissao.EQUIPE);
    if (!lidera) throw new ErroProibido();
    return { ...q, gestorId: ator.usuarioId, agora };
  }

  private linhaEquipe(l: LinhaEquipe): LinhaEquipeCapacitacaoDto {
    return { ...this.dto(l.matricula), usuario: l.usuario, curso: l.curso };
  }
}

export function provedorPendenciasCapacitacao(servico: ServicoAprendizagem): ProvedorPendencias {
  return { modulo: ModuloCodigo.CAP, listar: (ator) => servico.pendencias(ator) };
}
