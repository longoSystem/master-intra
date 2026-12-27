import { Prisma } from '@prisma/client';
import { cursoSnapshotSchema, GrupoCurso, SituacaoMatricula, TipoConteudo, VisibilidadeCurso, type FormatoCurso, type Id, type ReferenciaDto, type RespostasAvaliacao, type CursoSnapshot } from '@master-intra/contratos';
import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import { filtroSqlVisibilidadeConteudo } from '../../compartilhado/visibilidade/filtroSqlVisibilidade.js';
import { condicoesPublicavel, contemSql, incluirConteudo, naOrdem, paginarIds, resumoDe } from '../comum/sqlPublicavel.js';
import type {
  AlteracaoMatricula,
  AvaliacaoRegistro,
  CabecalhoAvaliacao,
  CertificadoRegistro,
  CursoRegistro,
  DadosAula,
  DadosCurso,
  DadosModuloCurso,
  DadosObrigatoriedade,
  DadosQuestao,
  DadosTrilha,
  FiltroCursos,
  FiltroEquipe,
  LeitorCursos,
  LinhaEquipe,
  MatriculaRegistro,
  ModuloCursoRegistro,
  Obrigatoriedade,
  ObrigatorioEmAberto,
  ProgressoAulaRegistro,
  RepositorioCursos,
  RepositorioMatriculas,
  RepositorioTrilhas,
  TentativaRegistro,
  TrilhaRegistro,
} from './ports.js';

const tx = obterClienteTransacao;
const referencia = { select: { id: true, nome: true } } as const;
const emOrdem = [{ ordem: 'asc' }, { id: 'asc' }] satisfies Prisma.CursoAulaOrderByWithRelationInput[];
const DE_CURSOS = Prisma.sql`FROM cursos k JOIN conteudos c ON c.empresa_id = k.empresa_id AND c.id = k.conteudo_id`;

const incluirCurso = { ...incluirConteudo, area: referencia, instrutor: referencia } satisfies Prisma.CursoInclude;
const incluirTrilha = {
  area: referencia,
  trilha_cursos: { where: { curso: { conteudo: { excluido_em: null } } }, orderBy: { ordem: 'asc' }, select: { curso: { select: { id: true, conteudo: { select: { id: true, titulo: true } } } } } },
} satisfies Prisma.TrilhaInclude;
const incluirTitular = { usuario: { select: { nome: true } } } satisfies Prisma.CertificadoInclude;
/** Curso no ar: matrícula de curso despublicado, arquivado ou excluído não gera cobrança. */
const noAr = { status: 'PUBLICADO', excluido_em: null, arquivado_em: null } satisfies Prisma.ConteudoWhereInput;

const colunasCurso = (d: DadosCurso) => ({
  visibilidade_curso: d.visibilidade,
  area_id: d.areaId,
  instrutor_id: d.instrutorId,
  inicio_em: d.inicioEm,
  carga_horaria_segundos: d.cargaHorariaSegundos,
  local: d.local,
  endereco: d.endereco,
  link: d.link,
  certificado_habilitado: d.certificadoHabilitado,
  certificado_segunda_pagina: d.certificadoSegundaPagina,
  certificado_descricao: d.certificadoDescricao,
});
const colunasAula = (a: DadosAula, ordem: number) => ({
  titulo: a.titulo,
  tipo: a.tipo,
  corpo_html: a.corpoHtml,
  url: a.url,
  anexo_id: a.anexoId,
  duracao_segundos: a.duracaoSegundos,
  obrigatoria: a.obrigatoria,
  ordem,
});

const curso = (k: Prisma.CursoGetPayload<{ include: typeof incluirCurso }>): CursoRegistro => ({
  ...resumoDe(k.conteudo),
  cursoId: k.id,
  formato: k.formato,
  visibilidade: k.visibilidade_curso,
  area: k.area,
  instrutor: k.instrutor,
  inicioEm: k.inicio_em,
  cargaHorariaSegundos: k.carga_horaria_segundos,
  local: k.local,
  endereco: k.endereco,
  link: k.link,
  certificadoHabilitado: k.certificado_habilitado,
  certificadoSegundaPagina: k.certificado_segunda_pagina,
  certificadoDescricao: k.certificado_descricao,
  publicado: k.conteudo.status === 'PUBLICADO',
});
const matricula = (m: Prisma.MatriculaGetPayload<object>): MatriculaRegistro => ({
  id: m.id,
  cursoId: m.curso_id,
  usuarioId: m.usuario_id,
  situacao: m.situacao,
  progresso: m.progresso,
  obrigatoria: m.obrigatoria,
  prazoEm: m.prazo_em,
  iniciadoEm: m.iniciado_em,
  concluidoEm: m.concluido_em,
});
const certificado = (c: Prisma.CertificadoGetPayload<{ include: typeof incluirTitular }>): CertificadoRegistro => ({
  id: c.id,
  usuarioId: c.usuario_id,
  titular: c.usuario.nome,
  codigo: c.codigo_verificacao,
  snapshot: cursoSnapshotSchema.parse(c.curso_snapshot),
  emitidoEm: c.emitido_em,
});
const trilha = (t: Prisma.TrilhaGetPayload<{ include: typeof incluirTrilha }>): TrilhaRegistro => ({
  id: t.id,
  titulo: t.titulo,
  descricao: t.descricao,
  area: t.area,
  sequencial: t.sequencial,
  ativa: t.ativa,
  cursos: t.trilha_cursos.map(({ curso: k }) => ({ id: k.conteudo.id, cursoId: k.id, nome: k.conteudo.titulo })),
});

/** Visibilidade do conteúdo ou convite nominal (RF-CAP-05). */
function condicoesLeitor({ leitor, usuarioId, agora }: LeitorCursos): Prisma.Sql[] {
  const conds = condicoesPublicavel(TipoConteudo.CURSO, null, agora);
  if (leitor)
    conds.push(
      Prisma.sql`c.status = 'PUBLICADO' AND c.arquivado_em IS NULL AND c.publicado_em <= ${agora}`,
      Prisma.sql`(${filtroSqlVisibilidadeConteudo(leitor, 'c')} OR (k.visibilidade_curso::text = ${VisibilidadeCurso.CONVIDADOS} AND EXISTS (SELECT 1 FROM curso_convidados cc WHERE cc.empresa_id = k.empresa_id AND cc.curso_id = k.id AND cc.usuario_id = ${usuarioId})))`,
    );
  return conds;
}

function condicoesGrupo(grupo: GrupoCurso, usuarioId: Id): Prisma.Sql {
  if (grupo === GrupoCurso.RAPIDOS) return Prisma.sql`k.formato::text = 'RAPIDO'`;
  const condicao = {
    [GrupoCurso.PENDENTES]: Prisma.sql`m.situacao::text = ${SituacaoMatricula.INSCRITO}`,
    [GrupoCurso.INICIADOS]: Prisma.sql`m.situacao::text = ${SituacaoMatricula.EM_ANDAMENTO}`,
    [GrupoCurso.OBRIGATORIOS]: Prisma.sql`m.obrigatoria`,
    [GrupoCurso.CONCLUIDOS]: Prisma.sql`m.situacao::text = ${SituacaoMatricula.CONCLUIDO}`,
  }[grupo];
  return Prisma.sql`EXISTS (SELECT 1 FROM matriculas m WHERE m.empresa_id = k.empresa_id AND m.curso_id = k.id AND m.usuario_id = ${usuarioId} AND ${condicao})`;
}

export class RepositorioCapacitacaoPrisma implements RepositorioCursos, RepositorioMatriculas, RepositorioTrilhas {
  // ---------------------------------------------------------------- cursos

  async criar(ctx: ContextoTransacao, conteudoId: Id, formato: FormatoCurso, dados: DadosCurso): Promise<Id> {
    return (await tx(ctx).curso.create({ data: { empresa_id: ctx.empresaId, conteudo_id: conteudoId, formato, ...colunasCurso(dados) }, select: { id: true } })).id;
  }

  async atualizar(ctx: ContextoTransacao, cursoId: Id, dados: DadosCurso): Promise<void> {
    await tx(ctx).curso.update({ where: { id: cursoId }, data: colunasCurso(dados) });
  }

  async buscar(ctx: ContextoTransacao, conteudoId: Id): Promise<CursoRegistro | null> {
    return (await this.cursos(ctx, [conteudoId]))[0] ?? null;
  }

  async listar(ctx: ContextoTransacao, f: FiltroCursos): Promise<PaginaRegistros<CursoRegistro>> {
    const conds = condicoesLeitor(f);
    if (f.grupo) conds.push(condicoesGrupo(f.grupo, f.usuarioId));
    if (f.area_id !== undefined) conds.push(Prisma.sql`k.area_id = ${f.area_id}`);
    if (f.formato) conds.push(Prisma.sql`k.formato::text = ${f.formato}`);
    if (f.busca) conds.push(contemSql(Prisma.sql`c.titulo`, f.busca));
    const { itens, total } = await paginarIds(ctx, Prisma.sql`c.id`, Prisma.sql`${DE_CURSOS} WHERE ${Prisma.join(conds, ' AND ')}`, Prisma.sql`k.inicio_em DESC, c.id DESC`, f);
    return { itens: naOrdem(itens, await this.cursos(ctx, itens)), total };
  }

  async visiveis(ctx: ContextoTransacao, leitor: LeitorCursos, ids: readonly Id[]): Promise<Id[]> {
    if (ids.length === 0) return [];
    const conds = [...condicoesLeitor(leitor), Prisma.sql`c.id IN (${Prisma.join([...ids])})`];
    return (await tx(ctx).$queryRaw<{ id: number }[]>`SELECT c.id ${DE_CURSOS} WHERE ${Prisma.join(conds, ' AND ')}`).map((l) => l.id);
  }

  async convidados(ctx: ContextoTransacao, cursoId: Id): Promise<ReferenciaDto[]> {
    return (await tx(ctx).cursoConvidado.findMany({ where: { curso_id: cursoId }, orderBy: { id: 'asc' }, select: { usuario: referencia } })).map((l) => l.usuario);
  }

  async gravarConvidados(ctx: ContextoTransacao, cursoId: Id, usuariosIds: readonly Id[]): Promise<void> {
    await tx(ctx).cursoConvidado.deleteMany({ where: { curso_id: cursoId } });
    await tx(ctx).cursoConvidado.createMany({ data: usuariosIds.map((u) => ({ empresa_id: ctx.empresaId, curso_id: cursoId, usuario_id: u })) });
  }

  private async cursos(ctx: ContextoTransacao, conteudosIds: readonly Id[]): Promise<CursoRegistro[]> {
    if (conteudosIds.length === 0) return [];
    return (await tx(ctx).curso.findMany({ where: { conteudo_id: { in: [...conteudosIds] }, conteudo: { excluido_em: null } }, include: incluirCurso })).map(curso);
  }

  // ---------------------------------------------------------------- grade e avaliação

  async grade(ctx: ContextoTransacao, cursoId: Id): Promise<ModuloCursoRegistro[]> {
    const linhas = await tx(ctx).cursoModulo.findMany({
      where: { curso_id: cursoId },
      orderBy: emOrdem,
      include: { curso_aulas: { orderBy: emOrdem, include: { anexo: { select: { id: true, nome_original: true, mime_real: true, tamanho_bytes: true } } } } },
    });
    return linhas.map((m) => ({
      id: m.id,
      titulo: m.titulo,
      descricao: m.descricao,
      aulas: m.curso_aulas.map((a) => ({
        id: a.id,
        titulo: a.titulo,
        tipo: a.tipo,
        corpoHtml: a.corpo_html,
        url: a.url,
        duracaoSegundos: a.duracao_segundos,
        obrigatoria: a.obrigatoria,
        arquivo: a.anexo && { id: a.anexo.id, nome: a.anexo.nome_original, tipoMime: a.anexo.mime_real, tamanhoBytes: a.anexo.tamanho_bytes },
      })),
    }));
  }

  async gravarGrade(ctx: ContextoTransacao, cursoId: Id, modulos: readonly DadosModuloCurso[]): Promise<void> {
    const aulasMantidas = modulos.flatMap((m) => m.aulas.flatMap((a) => a.id ?? []));
    const modulosMantidos: Id[] = [];
    for (const [ordem, m] of modulos.entries()) {
      const dados = { titulo: m.titulo, descricao: m.descricao, ordem };
      const moduloId =
        m.id ?? (await tx(ctx).cursoModulo.create({ data: { empresa_id: ctx.empresaId, curso_id: cursoId, ...dados }, select: { id: true } })).id;
      if (m.id !== undefined) await tx(ctx).cursoModulo.update({ where: { id: moduloId }, data: dados });
      modulosMantidos.push(moduloId);
      for (const [posicao, a] of m.aulas.entries()) {
        if (a.id !== undefined) await tx(ctx).cursoAula.update({ where: { id: a.id }, data: { modulo_id: moduloId, ...colunasAula(a, posicao) } });
        else aulasMantidas.push((await tx(ctx).cursoAula.create({ data: { empresa_id: ctx.empresaId, modulo_id: moduloId, ...colunasAula(a, posicao) }, select: { id: true } })).id);
      }
    }
    // As aulas já mudaram de módulo: o CASCADE só alcança as que saíram.
    await tx(ctx).cursoAula.deleteMany({ where: { modulo: { curso_id: cursoId }, id: { notIn: aulasMantidas } } });
    await tx(ctx).cursoModulo.deleteMany({ where: { curso_id: cursoId, id: { notIn: modulosMantidos } } });
  }

  async aulasComProgresso(ctx: ContextoTransacao, cursoId: Id): Promise<Id[]> {
    return (await tx(ctx).cursoAula.findMany({ where: { modulo: { curso_id: cursoId }, progresso_aulas: { some: {} } }, select: { id: true } })).map((a) => a.id);
  }

  async avaliacao(ctx: ContextoTransacao, cursoId: Id): Promise<AvaliacaoRegistro | null> {
    const a = await tx(ctx).avaliacao.findFirst({
      where: { curso_id: cursoId },
      include: { questoes: { orderBy: emOrdem, include: { questao_opcoes: { orderBy: emOrdem } } }, _count: { select: { tentativas_avaliacao: true } } },
    });
    return (
      a && {
        id: a.id,
        titulo: a.titulo,
        notaMinima: a.nota_minima.toNumber(),
        maxTentativas: a.max_tentativas,
        totalTentativas: a._count.tentativas_avaliacao,
        questoes: a.questoes.map((q) => ({ id: q.id, enunciado: q.enunciado, tipo: q.tipo, peso: q.peso, opcoes: q.questao_opcoes.map((o) => ({ id: o.id, texto: o.texto, correta: o.correta })) })),
      }
    );
  }

  async gravarAvaliacao(ctx: ContextoTransacao, cursoId: Id, c: CabecalhoAvaliacao, questoes: readonly DadosQuestao[] | null): Promise<void> {
    const dados = { titulo: c.titulo, nota_minima: c.notaMinima, max_tentativas: c.maxTentativas };
    const { id } = await tx(ctx).avaliacao.upsert({
      where: { empresa_id_curso_id: { empresa_id: ctx.empresaId, curso_id: cursoId } },
      create: { empresa_id: ctx.empresaId, curso_id: cursoId, ...dados },
      update: dados,
      select: { id: true },
    });
    if (questoes === null) return;
    await tx(ctx).questao.deleteMany({ where: { avaliacao_id: id } });
    for (const [ordem, q] of questoes.entries()) {
      const questao = await tx(ctx).questao.create({ data: { empresa_id: ctx.empresaId, avaliacao_id: id, enunciado: q.enunciado, tipo: q.tipo, peso: q.peso, ordem }, select: { id: true } });
      await tx(ctx).questaoOpcao.createMany({ data: q.opcoes.map((o, i) => ({ empresa_id: ctx.empresaId, questao_id: questao.id, texto: o.texto, correta: o.correta, ordem: i })) });
    }
  }

  async excluirAvaliacao(ctx: ContextoTransacao, cursoId: Id): Promise<void> {
    await tx(ctx).avaliacao.deleteMany({ where: { curso_id: cursoId } });
  }

  // ---------------------------------------------------------------- obrigatoriedade

  async obrigatoriedades(ctx: ContextoTransacao, cursoId: Id): Promise<Obrigatoriedade[]> {
    const linhas = await tx(ctx).cursoObrigatorio.findMany({ where: { curso_id: cursoId }, orderBy: { id: 'asc' }, select: { prazo_dias: true, cargo: referencia, departamento: referencia } });
    return linhas.map((l) => ({ cargo: l.cargo, departamento: l.departamento, prazoDias: l.prazo_dias }));
  }

  async gravarObrigatoriedades(ctx: ContextoTransacao, cursoId: Id, regras: readonly DadosObrigatoriedade[]): Promise<void> {
    await tx(ctx).cursoObrigatorio.deleteMany({ where: { curso_id: cursoId } });
    await tx(ctx).cursoObrigatorio.createMany({ data: regras.map((r) => ({ empresa_id: ctx.empresaId, curso_id: cursoId, cargo_id: r.cargoId, departamento_id: r.departamentoId, prazo_dias: r.prazoDias })) });
  }

  async alvosExistem(ctx: ContextoTransacao, cargosIds: readonly Id[], departamentosIds: readonly Id[]): Promise<boolean> {
    const cargos = new Set(cargosIds);
    const departamentos = new Set(departamentosIds);
    return (
      (await tx(ctx).cargo.count({ where: { id: { in: [...cargos] }, excluido_em: null } })) === cargos.size &&
      (await tx(ctx).departamento.count({ where: { id: { in: [...departamentos] }, excluido_em: null } })) === departamentos.size
    );
  }

  async cursosObrigatorios(ctx: ContextoTransacao): Promise<Id[]> {
    return (await tx(ctx).curso.findMany({ where: { cursos_obrigatorios: { some: {} }, conteudo: noAr }, orderBy: { id: 'asc' }, select: { conteudo_id: true } })).map((k) => k.conteudo_id);
  }

  // ---------------------------------------------------------------- matrículas

  async matricula(ctx: ContextoTransacao, cursoId: Id, usuarioId: Id): Promise<MatriculaRegistro | null> {
    const m = await tx(ctx).matricula.findFirst({ where: { curso_id: cursoId, usuario_id: usuarioId } });
    return m && matricula(m);
  }

  async matriculaParaAlterar(ctx: ContextoTransacao, cursoId: Id, usuarioId: Id): Promise<MatriculaRegistro | null> {
    await tx(ctx).$queryRaw`SELECT id FROM matriculas WHERE curso_id = ${cursoId} AND usuario_id = ${usuarioId} FOR UPDATE`;
    return this.matricula(ctx, cursoId, usuarioId);
  }

  async matriculasDe(ctx: ContextoTransacao, usuarioId: Id, cursosIds: readonly Id[]): Promise<MatriculaRegistro[]> {
    return (await tx(ctx).matricula.findMany({ where: { usuario_id: usuarioId, curso_id: { in: [...cursosIds] } } })).map(matricula);
  }

  async matriculasDoCurso(ctx: ContextoTransacao, cursoId: Id): Promise<MatriculaRegistro[]> {
    return (await tx(ctx).matricula.findMany({ where: { curso_id: cursoId }, orderBy: { id: 'asc' } })).map(matricula);
  }

  async matricular(ctx: ContextoTransacao, d: { cursoId: Id; usuarioId: Id; obrigatoria: boolean; prazoEm: Date | null }): Promise<MatriculaRegistro> {
    return matricula(await tx(ctx).matricula.create({ data: { empresa_id: ctx.empresaId, curso_id: d.cursoId, usuario_id: d.usuarioId, obrigatoria: d.obrigatoria, prazo_em: d.prazoEm } }));
  }

  async alterarMatricula(ctx: ContextoTransacao, id: Id, d: AlteracaoMatricula): Promise<void> {
    await tx(ctx).matricula.update({
      where: { id },
      data: {
        ...(d.situacao === undefined ? {} : { situacao: d.situacao }),
        ...(d.progresso === undefined ? {} : { progresso: d.progresso }),
        ...(d.obrigatoria === undefined ? {} : { obrigatoria: d.obrigatoria }),
        ...(d.prazoEm === undefined ? {} : { prazo_em: d.prazoEm }),
        ...(d.iniciadoEm === undefined ? {} : { iniciado_em: d.iniciadoEm }),
        ...(d.concluidoEm === undefined ? {} : { concluido_em: d.concluidoEm }),
        ...(d.ultimoAcessoEm === undefined ? {} : { ultimo_acesso_em: d.ultimoAcessoEm }),
      },
    });
  }

  async progresso(ctx: ContextoTransacao, matriculaId: Id): Promise<ProgressoAulaRegistro[]> {
    return (await tx(ctx).progressoAula.findMany({ where: { matricula_id: matriculaId } })).map((p) => ({ aulaId: p.aula_id, tempoSegundos: p.tempo_segundos, concluidaEm: p.concluida_em }));
  }

  async registrarProgresso(ctx: ContextoTransacao, matriculaId: Id, aulaId: Id, tempoSegundos: number, concluidaEm: Date | null): Promise<void> {
    await tx(ctx).$executeRaw`
      INSERT INTO progresso_aulas (empresa_id, matricula_id, aula_id, tempo_segundos, concluida_em, atualizado_em)
      VALUES (${ctx.empresaId}, ${matriculaId}, ${aulaId}, ${tempoSegundos}, ${concluidaEm}, now())
      ON CONFLICT (empresa_id, matricula_id, aula_id) DO UPDATE
      SET tempo_segundos = progresso_aulas.tempo_segundos + EXCLUDED.tempo_segundos, concluida_em = COALESCE(progresso_aulas.concluida_em, EXCLUDED.concluida_em), atualizado_em = now()`;
    await tx(ctx).matricula.update({ where: { id: matriculaId }, data: { tempo_total_segundos: { increment: tempoSegundos } } });
  }

  async tentativas(ctx: ContextoTransacao, matriculaId: Id): Promise<TentativaRegistro[]> {
    const linhas = await tx(ctx).tentativaAvaliacao.findMany({ where: { matricula_id: matriculaId }, orderBy: { numero: 'asc' }, select: { numero: true, nota: true, aprovado: true } });
    return linhas.map((t) => ({ numero: t.numero, nota: t.nota?.toNumber() ?? 0, aprovado: t.aprovado === true }));
  }

  async registrarTentativa(ctx: ContextoTransacao, matriculaId: Id, avaliacaoId: Id, d: TentativaRegistro & { respostas: RespostasAvaliacao; finalizadaEm: Date }): Promise<void> {
    await tx(ctx).tentativaAvaliacao.create({
      data: { empresa_id: ctx.empresaId, matricula_id: matriculaId, avaliacao_id: avaliacaoId, numero: d.numero, respostas: d.respostas, nota: d.nota, aprovado: d.aprovado, iniciada_em: d.finalizadaEm, finalizada_em: d.finalizadaEm },
    });
  }

  // ---------------------------------------------------------------- certificados

  async emitirCertificado(ctx: ContextoTransacao, d: { matriculaId: Id; usuarioId: Id; codigo: string; snapshot: CursoSnapshot; emitidoEm: Date }): Promise<Id> {
    const { id } = await tx(ctx).certificado.create({
      data: { empresa_id: ctx.empresaId, matricula_id: d.matriculaId, usuario_id: d.usuarioId, codigo_verificacao: d.codigo, curso_snapshot: d.snapshot, emitido_em: d.emitidoEm },
      select: { id: true },
    });
    return id;
  }

  async certificadoDaMatricula(ctx: ContextoTransacao, matriculaId: Id): Promise<Id | null> {
    return (await tx(ctx).certificado.findFirst({ where: { matricula_id: matriculaId }, select: { id: true } }))?.id ?? null;
  }

  async certificado(ctx: ContextoTransacao, id: Id): Promise<CertificadoRegistro | null> {
    const c = await tx(ctx).certificado.findUnique({ where: { id }, include: incluirTitular });
    return c && certificado(c);
  }

  async certificadoPorCodigo(ctx: ContextoTransacao, codigo: string): Promise<CertificadoRegistro | null> {
    const c = await tx(ctx).certificado.findUnique({ where: { codigo_verificacao: codigo }, include: incluirTitular });
    return c && certificado(c);
  }

  async certificadosDe(ctx: ContextoTransacao, usuarioId: Id): Promise<CertificadoRegistro[]> {
    return (await tx(ctx).certificado.findMany({ where: { usuario_id: usuarioId }, orderBy: [{ emitido_em: 'desc' }, { id: 'desc' }], include: incluirTitular })).map(certificado);
  }

  // ---------------------------------------------------------------- equipe e prazos

  async equipe(ctx: ContextoTransacao, f: FiltroEquipe): Promise<PaginaRegistros<LinhaEquipe>> {
    const conds = [Prisma.sql`c.excluido_em IS NULL AND u.anonimizado_em IS NULL AND u.situacao::text = 'ATIVO'`];
    if (f.gestorId !== null)
      conds.push(Prisma.sql`u.id IN (
        WITH RECURSIVE equipe AS (
          SELECT id, 1 AS nivel FROM usuarios WHERE superior_id = ${f.gestorId}
          UNION
          SELECT s.id, e.nivel + 1 FROM usuarios s JOIN equipe e ON s.superior_id = e.id WHERE e.nivel < 50
        ) SELECT id FROM equipe WHERE id <> ${f.gestorId})`);
    if (f.curso_id !== undefined) conds.push(Prisma.sql`c.id = ${f.curso_id}`);
    if (f.usuario_id !== undefined) conds.push(Prisma.sql`u.id = ${f.usuario_id}`);
    if (f.situacao) conds.push(Prisma.sql`m.situacao::text = ${f.situacao}`);
    if (f.vencidos) conds.push(Prisma.sql`m.prazo_em < ${f.agora} AND m.situacao::text NOT IN ('CONCLUIDO', 'CANCELADO')`);
    const de = Prisma.sql`FROM matriculas m
      JOIN usuarios u ON u.empresa_id = m.empresa_id AND u.id = m.usuario_id
      JOIN cursos k ON k.empresa_id = m.empresa_id AND k.id = m.curso_id
      JOIN conteudos c ON c.empresa_id = k.empresa_id AND c.id = k.conteudo_id
      WHERE ${Prisma.join(conds, ' AND ')}`;
    const { itens: ids, total } = await paginarIds(ctx, Prisma.sql`m.id`, de, Prisma.sql`u.nome ASC, c.titulo ASC, m.id ASC`, f);
    const linhas = await tx(ctx).matricula.findMany({ where: { id: { in: ids } }, include: { usuario: referencia, curso: { select: { conteudo: { select: { id: true, titulo: true } } } } } });
    const registros = linhas.map((m) => ({ id: m.id, matricula: matricula(m), usuario: m.usuario, curso: { id: m.curso.conteudo.id, nome: m.curso.conteudo.titulo } }));
    return { itens: naOrdem(ids, registros).map(({ matricula: m, usuario, curso: k }) => ({ matricula: m, usuario, curso: k })), total };
  }

  async obrigatoriosEmAberto(ctx: ContextoTransacao, f: { usuarioId?: Id; ate?: Date }): Promise<ObrigatorioEmAberto[]> {
    const linhas = await tx(ctx).matricula.findMany({
      where: {
        obrigatoria: true,
        situacao: { notIn: [SituacaoMatricula.CONCLUIDO, SituacaoMatricula.CANCELADO] },
        prazo_em: { not: null, ...(f.ate ? { lte: f.ate } : {}) },
        usuario: { situacao: 'ATIVO', anonimizado_em: null },
        curso: { conteudo: noAr },
        ...(f.usuarioId === undefined ? {} : { usuario_id: f.usuarioId }),
      },
      orderBy: [{ prazo_em: 'asc' }, { id: 'asc' }],
      select: { prazo_em: true, usuario: { select: { id: true, nome: true, superior_id: true } }, curso: { select: { conteudo: { select: { id: true, titulo: true } } } } },
    });
    return linhas.flatMap(({ prazo_em, usuario: u, curso: { conteudo: c } }) =>
      prazo_em === null ? [] : [{ curso: { id: c.id, nome: c.titulo }, usuario: { id: u.id, nome: u.nome }, superiorId: u.superior_id, prazoEm: prazo_em }],
    );
  }

  // ---------------------------------------------------------------- trilhas

  async trilhas(ctx: ContextoTransacao, somenteAtivas: boolean): Promise<TrilhaRegistro[]> {
    return (await tx(ctx).trilha.findMany({ where: { excluido_em: null, ...(somenteAtivas ? { ativa: true } : {}) }, orderBy: [{ titulo: 'asc' }, { id: 'asc' }], include: incluirTrilha })).map(trilha);
  }

  async trilha(ctx: ContextoTransacao, id: Id): Promise<TrilhaRegistro | null> {
    const t = await tx(ctx).trilha.findFirst({ where: { id, excluido_em: null }, include: incluirTrilha });
    return t && trilha(t);
  }

  async trilhasSequenciaisDo(ctx: ContextoTransacao, cursoId: Id): Promise<TrilhaRegistro[]> {
    return (await tx(ctx).trilha.findMany({ where: { excluido_em: null, ativa: true, sequencial: true, trilha_cursos: { some: { curso_id: cursoId } } }, orderBy: { id: 'asc' }, include: incluirTrilha })).map(trilha);
  }

  async criarTrilha(ctx: ContextoTransacao, criadoPorId: Id, d: DadosTrilha): Promise<Id> {
    const { id } = await tx(ctx).trilha.create({
      data: { empresa_id: ctx.empresaId, criado_por_id: criadoPorId, titulo: d.titulo, descricao: d.descricao, area_id: d.areaId, sequencial: d.sequencial, ativa: d.ativa },
      select: { id: true },
    });
    await this.gravarCursosDaTrilha(ctx, id, d.cursosIds);
    return id;
  }

  async atualizarTrilha(ctx: ContextoTransacao, id: Id, d: DadosTrilha): Promise<void> {
    await tx(ctx).trilha.update({ where: { id }, data: { titulo: d.titulo, descricao: d.descricao, area_id: d.areaId, sequencial: d.sequencial, ativa: d.ativa } });
    await this.gravarCursosDaTrilha(ctx, id, d.cursosIds);
  }

  async excluirTrilha(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    await tx(ctx).trilha.update({ where: { id }, data: { excluido_em: quando } });
  }

  private async gravarCursosDaTrilha(ctx: ContextoTransacao, trilhaId: Id, cursosIds: readonly Id[]): Promise<void> {
    await tx(ctx).trilhaCurso.deleteMany({ where: { trilha_id: trilhaId } });
    await tx(ctx).trilhaCurso.createMany({ data: cursosIds.map((k, ordem) => ({ empresa_id: ctx.empresaId, trilha_id: trilhaId, curso_id: k, ordem })) });
  }
}
