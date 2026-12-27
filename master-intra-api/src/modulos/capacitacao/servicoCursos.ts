import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  FormatoCurso,
  GrupoCurso,
  SituacaoMatricula,
  TipoAulaCurso,
  Visibilidade,
  VisibilidadeCurso,
  type CursoDetalheDto,
  type CursoResumoDto,
  type Id,
  type ListarCursosQuery,
  type PaginacaoMeta,
  type PainelCapacitacaoDto,
  type RegraVisibilidade,
  type SalvarAvaliacaoEntrada,
  type SalvarCursoEntrada,
  type SalvarGradeCursoEntrada,
  type SalvarObrigatoriedadesEntrada,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { sanitizarHtml } from '../../compartilhado/seguranca/sanitizarHtml.js';
import { DIA_MS } from '../../compartilhado/utilitarios/fuso.js';
import { destinatariosVisiveis, type PerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import { exigirAnexos, exigirUrlVideo, vincularAnexos } from '../comum/anexosConteudo.js';
import { lerImagem, type ConteudoRegistro } from '../comum/conteudos.js';
import type { ArquivoParaDownload } from '../comum/servicoAnexos.js';
import { dadosPublicados } from '../comum/servicoPublicavel.js';
import { cursoDto, linkCurso, ServicoCapacitacaoBase, TIPO_CURSO, type AcessoCurso, type DependenciasCapacitacao } from './acesso.js';
import type { CursoRegistro, DadosAula, DadosCurso, FiltroCursos, MatriculaRegistro, Obrigatoriedade } from './ports.js';
import { calcularProgresso, mesmasQuestoes } from './regras.js';

const TOTAL_PAINEL = 6;
const SEM_PUBLICO: RegraVisibilidade = { visibilidade: Visibilidade.PRIVADO, criterios: [] };

/** Cadastro, consulta e obrigatoriedade dos cursos (RF-CAP-01..05, 09, 12). */
export class ServicoCursos extends ServicoCapacitacaoBase {
  constructor(d: DependenciasCapacitacao) {
    super(d, 'cursos');
  }

  // ---------------------------------------------------------------- consulta

  /** Sempre na visão de quem estuda, mesmo para o gestor. */
  painel(ator: UsuarioAutenticado): Promise<PainelCapacitacaoDto> {
    return this.executar(ator, async (ctx) => {
      const quem = await this.quemLe(ctx, ator, true);
      const grupos: PainelCapacitacaoDto['grupos'] = [];
      for (const grupo of Object.values(GrupoCurso)) {
        const { itens, total } = await this.pagina(ctx, { ...quem, grupo, pagina: 1, por_pagina: TOTAL_PAINEL });
        grupos.push({ grupo, total, itens });
      }
      return { grupos };
    });
  }

  listar(ator: UsuarioAutenticado, q: ListarCursosQuery): Promise<{ itens: CursoResumoDto[]; paginacao: PaginacaoMeta }> {
    return this.executar(ator, async (ctx) => {
      const { itens, total } = await this.pagina(ctx, { ...q, ...(await this.quemLe(ctx, ator)) });
      return { itens, paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  detalhar(ator: UsuarioAutenticado, id: Id): Promise<CursoDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const acesso = await this.acessarCurso(ctx, ator, id);
      if (acesso.curso.publicado) await this.d.anexos.registrarVisualizacao(ctx, id, ator.usuarioId, this.d.relogio.agora());
      return this.detalhe(ctx, ator, acesso);
    });
  }

  capa(ator: UsuarioAutenticado, id: Id): Promise<ArquivoParaDownload> {
    return this.executar(ator, async (ctx) => {
      const { conteudo } = await this.acessarCurso(ctx, ator, id);
      return lerImagem(conteudo.imagemChave === null ? null : await this.d.conteudos.anexoPorChave(ctx, conteudo.imagemChave), this.d.armazenamento);
    });
  }

  // ---------------------------------------------------------------- gestão

  /** Nasce em rascunho; `publicar` abre as inscrições. */
  criar(ator: UsuarioAutenticado, e: SalvarCursoEntrada, meta: MetadadosRequisicao): Promise<CursoDetalheDto> {
    return this.gerir(ator, async (ctx) => {
      const dados = await this.preparar(ctx, e);
      const imagemChave = await this.chaveCapa(ctx, ator, e.capa_anexo_id);
      const id = await this.d.conteudos.criar(ctx, TIPO_CURSO, ator.usuarioId, {
        ...dadosPublicados({ titulo: e.nome, corpoHtml: this.html(e.descricao_html), publicadoEm: this.d.relogio.agora(), imagemChave, regra: this.regraDe(e) }),
        status: 'RASCUNHO',
        publicadoEm: null,
      });
      await this.vincularCapa(ctx, ator, e.capa_anexo_id, TIPO_CURSO, id);
      const cursoId = await this.d.cursos.criar(ctx, id, e.formato, dados);
      await this.d.cursos.gravarConvidados(ctx, cursoId, e.convidados_ids);
      await this.auditar(ctx, meta, 'curso.criar', id);
      return this.detalhe(ctx, ator, await this.acessarCurso(ctx, ator, id));
    });
  }

  /** Certificados já emitidos não mudam: valem pelo snapshot (RN-CAP-03). */
  editar(ator: UsuarioAutenticado, id: Id, e: SalvarCursoEntrada, meta: MetadadosRequisicao): Promise<CursoDetalheDto> {
    return this.gerir(ator, async (ctx) => {
      const { conteudo, curso } = await this.acessarCurso(ctx, ator, id);
      if (curso.formato !== e.formato) throw new ErroValidacao(undefined, { formato: ['O formato do curso não pode mudar'] });
      const dados = await this.preparar(ctx, e);
      const antes = new Set((await this.d.cursos.convidados(ctx, curso.cursoId)).map((u) => u.id));
      await this.d.conteudos.atualizar(ctx, id, {
        ...this.dadosAtuais(conteudo),
        titulo: e.nome,
        corpoHtml: this.html(e.descricao_html),
        regra: this.regraDe(e),
        ...(e.capa_anexo_id === undefined ? {} : { imagemChave: (await this.chaveCapa(ctx, ator, e.capa_anexo_id)) ?? null }),
      });
      await this.vincularCapa(ctx, ator, e.capa_anexo_id, TIPO_CURSO, id);
      await this.d.cursos.atualizar(ctx, curso.cursoId, dados);
      await this.d.cursos.gravarConvidados(ctx, curso.cursoId, e.convidados_ids);
      await this.auditar(ctx, meta, 'curso.editar', id);
      if (curso.publicado) {
        await this.notificarPessoas(ctx, ator.usuarioId, e.convidados_ids.filter((u) => !antes.has(u)), 'capacitacao.convite', `Convite para o curso: ${e.nome}`, linkCurso(id));
        await this.sincronizarObrigatorios(ctx, id);
      }
      return this.detalhe(ctx, ator, await this.acessarCurso(ctx, ator, id));
    });
  }

  publicar(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<CursoDetalheDto> {
    return this.gerir(ator, async (ctx) => {
      const { conteudo, curso } = await this.acessarCurso(ctx, ator, id);
      if (curso.publicado) throw new ErroConflito('O curso já está publicado.');
      if (curso.formato === FormatoCurso.COMPLETO && (await this.d.cursos.grade(ctx, curso.cursoId)).every((m) => m.aulas.length === 0))
        throw new ErroConflito('Cadastre ao menos uma aula antes de publicar o curso completo.');
      await this.d.conteudos.atualizar(ctx, id, { ...this.dadosAtuais(conteudo), status: 'PUBLICADO', publicadoEm: this.d.relogio.agora() });
      await this.auditar(ctx, meta, 'curso.publicar', id);
      if (curso.visibilidade === VisibilidadeCurso.CONVIDADOS) {
        const convidados = (await this.d.cursos.convidados(ctx, curso.cursoId)).map((u) => u.id);
        await this.notificarPessoas(ctx, conteudo.autorId, convidados, 'capacitacao.convite', `Convite para o curso: ${curso.titulo}`, linkCurso(id));
      } else await this.notificarPublico(ctx, conteudo.autorId, 'capacitacao.curso', `Novo curso: ${curso.titulo}`, linkCurso(id), conteudo.regra);
      await this.sincronizarObrigatorios(ctx, id);
      return this.detalhe(ctx, ator, await this.acessarCurso(ctx, ator, id));
    });
  }

  /** Exclusão lógica: certificados emitidos continuam válidos. */
  excluir(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.gerir(ator, async (ctx) => {
      await this.acessarCurso(ctx, ator, id);
      await this.d.conteudos.excluir(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'curso.excluir', id);
    });
  }

  salvarGrade(ator: UsuarioAutenticado, id: Id, e: SalvarGradeCursoEntrada, meta: MetadadosRequisicao): Promise<CursoDetalheDto> {
    return this.gerir(ator, async (ctx) => {
      const { curso } = await this.acessarCurso(ctx, ator, id);
      const atual = await this.d.cursos.grade(ctx, curso.cursoId);
      const aulasAtuais = atual.flatMap((m) => m.aulas);
      const novas = e.modulos.flatMap((m) => m.aulas);
      const conhecidos = (ids: (Id | undefined)[], existentes: { id: Id }[]): boolean => ids.every((i) => i === undefined || existentes.some((x) => x.id === i));
      if (!conhecidos(e.modulos.map((m) => m.id), atual) || !conhecidos(novas.map((a) => a.id), aulasAtuais))
        throw new ErroValidacao(undefined, { modulos: ['Há módulos ou aulas que não pertencem ao curso'] });
      if (curso.publicado && curso.formato === FormatoCurso.COMPLETO && novas.length === 0) throw new ErroConflito('O curso completo publicado precisa de ao menos uma aula.');
      const mantidas = new Set(novas.map((a) => a.id));
      if ((await this.d.cursos.aulasComProgresso(ctx, curso.cursoId)).some((a) => !mantidas.has(a))) throw new ErroConflito('Há aulas com progresso registrado que não podem ser removidas.');

      const anexosIds = [...new Set(novas.flatMap((a) => a.anexo_id ?? []))];
      const anexos = await exigirAnexos(this.d.anexos, ctx, ator, anexosIds, { tipo: TIPO_CURSO, conteudoId: id, campo: 'anexo_id' });
      await this.d.cursos.gravarGrade(ctx, curso.cursoId, e.modulos.map((m) => ({ id: m.id, titulo: m.titulo, descricao: m.descricao ?? null, aulas: m.aulas.map((a) => this.aula(a)) })));
      await vincularAnexos(this.d.conteudos, ctx, ator, anexos, TIPO_CURSO, id);
      for (const arquivoId of new Set(aulasAtuais.flatMap((a) => a.arquivo?.id ?? [])))
        if (!anexosIds.includes(arquivoId)) await this.d.anexos.excluirAnexo(ctx, arquivoId, this.d.relogio.agora());
      await this.recalcularProgresso(ctx, curso.cursoId);
      await this.auditar(ctx, meta, 'curso.grade', id);
      return this.detalhe(ctx, ator, await this.acessarCurso(ctx, ator, id));
    });
  }

  salvarAvaliacao(ator: UsuarioAutenticado, id: Id, e: SalvarAvaliacaoEntrada, meta: MetadadosRequisicao): Promise<CursoDetalheDto> {
    return this.gerir(ator, async (ctx) => {
      const acesso = await this.acessarCurso(ctx, ator, id);
      const atual = await this.d.cursos.avaliacao(ctx, acesso.curso.cursoId);
      const iguais = atual !== null && mesmasQuestoes(atual.questoes, e.questoes);
      if (atual && atual.totalTentativas > 0 && !iguais) throw new ErroConflito('A avaliação já tem tentativas: as questões não podem mudar.');
      await this.d.cursos.gravarAvaliacao(ctx, acesso.curso.cursoId, { titulo: e.titulo, notaMinima: e.nota_minima, maxTentativas: e.max_tentativas }, iguais ? null : e.questoes);
      await this.auditar(ctx, meta, 'curso.avaliacao', id);
      return this.detalhe(ctx, ator, acesso);
    });
  }

  excluirAvaliacao(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.gerir(ator, async (ctx) => {
      const { curso } = await this.acessarCurso(ctx, ator, id);
      const atual = await this.d.cursos.avaliacao(ctx, curso.cursoId);
      if (!atual) throw new ErroNaoEncontrado();
      if (atual.totalTentativas > 0) throw new ErroConflito('A avaliação já tem tentativas e não pode ser removida.');
      await this.d.cursos.excluirAvaliacao(ctx, curso.cursoId);
      await this.auditar(ctx, meta, 'curso.avaliacao.excluir', id);
    });
  }

  // ---------------------------------------------------------------- obrigatórios (RF-CAP-12)

  salvarObrigatoriedades(ator: UsuarioAutenticado, id: Id, e: SalvarObrigatoriedadesEntrada, meta: MetadadosRequisicao): Promise<CursoDetalheDto> {
    return this.gerir(ator, async (ctx) => {
      const acesso = await this.acessarCurso(ctx, ator, id);
      const regras = e.regras.map((r) => ({ cargoId: r.cargo_id ?? null, departamentoId: r.departamento_id ?? null, prazoDias: r.prazo_dias }));
      if (!(await this.d.cursos.alvosExistem(ctx, regras.flatMap((r) => r.cargoId ?? []), regras.flatMap((r) => r.departamentoId ?? []))))
        throw new ErroValidacao(undefined, { regras: ['Há cargos ou departamentos inválidos'] });
      await this.d.cursos.gravarObrigatoriedades(ctx, acesso.curso.cursoId, regras);
      await this.auditar(ctx, meta, 'curso.obrigatoriedades', id);
      if (acesso.curso.publicado) await this.sincronizarObrigatorios(ctx, id);
      return this.detalhe(ctx, ator, acesso);
    });
  }

  /** Job diário: admissões e mudanças de cargo ou departamento. */
  async sincronizarTodos(ctx: ContextoTransacao): Promise<void> {
    for (const id of await this.d.cursos.cursosObrigatorios(ctx)) await this.sincronizarObrigatorios(ctx, id);
  }

  /** Matricula quem casa com as regras e enxerga o curso; quem deixou de casar perde só a obrigatoriedade. */
  private async sincronizarObrigatorios(ctx: ContextoTransacao, id: Id): Promise<void> {
    const conteudo = await this.d.conteudos.buscar(ctx, TIPO_CURSO, id);
    const curso = conteudo && (await this.d.cursos.buscar(ctx, id));
    if (!conteudo || !curso) return;
    const agora = this.d.relogio.agora();
    const regras = await this.d.cursos.obrigatoriedades(ctx, curso.cursoId);
    const atuais = new Map((await this.d.matriculas.matriculasDoCurso(ctx, curso.cursoId)).map((m) => [m.usuarioId, m]));
    const prazos = regras.length === 0 ? new Map<Id, number>() : await this.obrigados(ctx, conteudo, curso, regras);

    const avisar: Id[] = [];
    for (const [usuarioId, dias] of prazos) {
      const m = atuais.get(usuarioId);
      if (m && (m.obrigatoria || m.situacao === SituacaoMatricula.CONCLUIDO)) continue;
      const prazoEm = new Date(agora.getTime() + dias * DIA_MS);
      if (!m) await this.d.matriculas.matricular(ctx, { cursoId: curso.cursoId, usuarioId, obrigatoria: true, prazoEm });
      else await this.d.matriculas.alterarMatricula(ctx, m.id, { obrigatoria: true, prazoEm, ...(m.situacao === SituacaoMatricula.CANCELADO ? { situacao: SituacaoMatricula.INSCRITO } : {}) });
      avisar.push(usuarioId);
    }
    for (const m of atuais.values())
      if (m.obrigatoria && m.situacao !== SituacaoMatricula.CONCLUIDO && !prazos.has(m.usuarioId)) await this.d.matriculas.alterarMatricula(ctx, m.id, { obrigatoria: false, prazoEm: null });
    await this.notificarPessoas(ctx, null, avisar, 'capacitacao.obrigatorio', `Curso obrigatório: ${curso.titulo}`, linkCurso(id));
  }

  /** Pessoa → menor prazo, em dias, entre as regras que a alcançam. */
  private async obrigados(ctx: ContextoTransacao, conteudo: ConteudoRegistro, curso: CursoRegistro, regras: readonly Obrigatoriedade[]): Promise<Map<Id, number>> {
    const perfis = await this.d.perfis.perfis(ctx);
    const publico = new Set(
      curso.visibilidade === VisibilidadeCurso.CONVIDADOS ? (await this.d.cursos.convidados(ctx, curso.cursoId)).map((u) => u.id) : destinatariosVisiveis(this.d.visibilidade, conteudo.regra, perfis),
    );
    const casa = (r: Obrigatoriedade, p: PerfilVisibilidade): boolean => (r.cargo ? r.cargo.id === p.cargoId : r.departamento?.id === p.departamentoId);
    const prazos = new Map<Id, number>();
    for (const p of perfis) {
      const dias = publico.has(p.usuarioId) ? regras.filter((r) => casa(r, p)).map((r) => r.prazoDias) : [];
      if (dias.length > 0) prazos.set(p.usuarioId, Math.min(...dias));
    }
    return prazos;
  }

  // ---------------------------------------------------------------- internos

  private async gerir<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    this.exigirAcao(ator, AcaoPermissao.GERENCIAR);
    return this.executar(ator, op);
  }

  private async pagina(ctx: ContextoTransacao, f: FiltroCursos): Promise<{ itens: CursoResumoDto[]; total: number }> {
    const { itens, total } = await this.d.cursos.listar(ctx, f);
    const matriculas = new Map((await this.d.matriculas.matriculasDe(ctx, f.usuarioId, itens.map((c) => c.cursoId))).map((m) => [m.cursoId, m]));
    return { itens: itens.map((c) => cursoDto(c, matriculas.get(c.cursoId) ?? null, f.agora)), total };
  }

  private html(valor: string | null | undefined): string | null {
    return valor ? sanitizarHtml(valor) || null : null;
  }

  private regraDe(e: SalvarCursoEntrada): RegraVisibilidade {
    if (e.visibilidade === VisibilidadeCurso.PUBLICA) return { visibilidade: Visibilidade.PUBLICO, criterios: [] };
    return e.visibilidade === VisibilidadeCurso.PRIVADA && e.regra ? e.regra : SEM_PUBLICO;
  }

  private dadosAtuais(c: ConteudoRegistro) {
    return { titulo: c.titulo, resumo: c.resumo, corpoHtml: c.corpoHtml, categoriaId: c.categoriaId, status: c.status, publicadoEm: c.publicadoEm, expiraEm: c.expiraEm, destaque: c.destaque, regra: c.regra };
  }

  private async preparar(ctx: ContextoTransacao, e: SalvarCursoEntrada): Promise<DadosCurso> {
    if (!(await this.d.areas.existeArea(ctx, e.area_id))) throw new ErroValidacao(undefined, { area_id: ['Área inválida'] });
    const instrutorId = e.instrutor_id ?? null;
    if (instrutorId !== null && (await this.d.perfis.perfis(ctx, [instrutorId])).length === 0) throw new ErroValidacao(undefined, { instrutor_id: ['Pessoa inválida ou inativa'] });
    if (e.convidados_ids.length > 0 && (await this.d.perfis.perfis(ctx, e.convidados_ids)).length !== e.convidados_ids.length)
      throw new ErroValidacao(undefined, { convidados_ids: ['Há pessoas inválidas ou inativas'] });
    return {
      visibilidade: e.visibilidade,
      areaId: e.area_id,
      instrutorId,
      inicioEm: new Date(e.inicio_em),
      cargaHorariaSegundos: e.carga_horaria_segundos ?? null,
      local: e.local,
      endereco: e.endereco ?? null,
      link: e.link ?? null,
      certificadoHabilitado: e.certificado_habilitado,
      certificadoSegundaPagina: e.certificado_segunda_pagina,
      certificadoDescricao: e.certificado_descricao ?? null,
    };
  }

  private aula(a: SalvarGradeCursoEntrada['modulos'][number]['aulas'][number]): DadosAula {
    const corpoHtml = this.html(a.corpo_html);
    if (a.tipo === TipoAulaCurso.TEXTO && corpoHtml === null) throw new ErroValidacao(undefined, { corpo_html: ['Escreva o texto da aula'] });
    const url = a.url ? (a.tipo === TipoAulaCurso.VIDEO ? exigirUrlVideo(a.url, []) : a.url) : null;
    return { id: a.id, titulo: a.titulo, tipo: a.tipo, corpoHtml, url, anexoId: a.anexo_id ?? null, duracaoSegundos: a.duracao_segundos ?? null, obrigatoria: a.obrigatoria };
  }

  /** A grade mudou: quem está cursando passa a ser medido pela nova. */
  private async recalcularProgresso(ctx: ContextoTransacao, cursoId: Id): Promise<void> {
    const grade = await this.d.cursos.grade(ctx, cursoId);
    for (const m of await this.d.matriculas.matriculasDoCurso(ctx, cursoId)) {
      if (m.situacao !== SituacaoMatricula.EM_ANDAMENTO) continue;
      const progresso = calcularProgresso(grade, await this.d.matriculas.progresso(ctx, m.id));
      if (progresso !== m.progresso) await this.d.matriculas.alterarMatricula(ctx, m.id, { progresso });
    }
  }

  private async detalhe(ctx: ContextoTransacao, ator: UsuarioAutenticado, { conteudo, curso, gestor }: AcessoCurso): Promise<CursoDetalheDto> {
    const matricula: MatriculaRegistro | null = await this.d.matriculas.matricula(ctx, curso.cursoId, ator.usuarioId);
    const grade = await this.d.cursos.grade(ctx, curso.cursoId);
    const avaliacao = await this.d.cursos.avaliacao(ctx, curso.cursoId);
    const concluidas = new Set(matricula === null ? [] : (await this.d.matriculas.progresso(ctx, matricula.id)).filter((p) => p.concluidaEm !== null).map((p) => p.aulaId));
    const tentativas = matricula === null || avaliacao === null ? [] : await this.d.matriculas.tentativas(ctx, matricula.id);
    return {
      ...cursoDto(curso, matricula, this.d.relogio.agora()),
      descricao_html: conteudo.corpoHtml,
      endereco: curso.endereco,
      link: curso.link,
      visibilidade: curso.visibilidade,
      certificado_habilitado: curso.certificadoHabilitado,
      modulos: grade.map((m) => ({
        id: m.id,
        titulo: m.titulo,
        descricao: m.descricao,
        aulas: m.aulas.map((a) => ({ id: a.id, titulo: a.titulo, tipo: a.tipo, duracao_segundos: a.duracaoSegundos, obrigatoria: a.obrigatoria, concluida: concluidas.has(a.id) })),
      })),
      proxima_aula_id: grade.flatMap((m) => m.aulas).find((a) => !concluidas.has(a.id))?.id ?? null,
      avaliacao: avaliacao && {
        titulo: avaliacao.titulo,
        nota_minima: avaliacao.notaMinima,
        max_tentativas: avaliacao.maxTentativas,
        tentativas_usadas: tentativas.length,
        melhor_nota: tentativas.length === 0 ? null : Math.max(...tentativas.map((t) => t.nota)),
        aprovado: tentativas.some((t) => t.aprovado),
      },
      certificado_id: matricula && (await this.d.matriculas.certificadoDaMatricula(ctx, matricula.id)),
      pode_gerenciar: gestor,
      gestao: gestor
        ? {
            regra: conteudo.regra,
            convidados: await this.d.cursos.convidados(ctx, curso.cursoId),
            certificado_segunda_pagina: curso.certificadoSegundaPagina,
            certificado_descricao: curso.certificadoDescricao,
            obrigatoriedades: (await this.d.cursos.obrigatoriedades(ctx, curso.cursoId)).map((o) => ({ cargo: o.cargo, departamento: o.departamento, prazo_dias: o.prazoDias })),
          }
        : null,
    };
  }
}
