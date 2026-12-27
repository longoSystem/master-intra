import { AcaoPermissao, SituacaoMatricula, type Id, type SalvarTrilhaEntrada, type TrilhaDto } from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroNaoEncontrado, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { ServicoCapacitacaoBase, type DependenciasCapacitacao } from './acesso.js';
import type { DadosTrilha, TrilhaRegistro } from './ports.js';

/** Trilhas de cursos (RF-CAP-10). */
export class ServicoTrilhas extends ServicoCapacitacaoBase {
  constructor(d: DependenciasCapacitacao) {
    super(d, 'trilhas');
  }

  listar(ator: UsuarioAutenticado): Promise<TrilhaDto[]> {
    return this.executar(ator, async (ctx) => this.dtos(ctx, ator, await this.d.trilhas.trilhas(ctx, !this.pode(ator, AcaoPermissao.GERENCIAR))));
  }

  detalhar(ator: UsuarioAutenticado, id: Id): Promise<TrilhaDto> {
    return this.executar(ator, (ctx) => this.exigir(ctx, ator, id));
  }

  salvar(ator: UsuarioAutenticado, id: Id | null, e: SalvarTrilhaEntrada, meta: MetadadosRequisicao): Promise<TrilhaDto> {
    this.exigirAcao(ator, AcaoPermissao.GERENCIAR);
    return this.executar(ator, async (ctx) => {
      if (id !== null) await this.exigir(ctx, ator, id);
      const areaId = e.area_id ?? null;
      if (areaId !== null && !(await this.d.areas.existeArea(ctx, areaId))) throw new ErroValidacao(undefined, { area_id: ['Área inválida'] });
      const cursosIds: Id[] = [];
      for (const c of e.cursos_ids) {
        const curso = await this.d.cursos.buscar(ctx, c);
        if (!curso) throw new ErroValidacao(undefined, { cursos_ids: ['Há cursos inválidos'] });
        cursosIds.push(curso.cursoId);
      }
      const dados: DadosTrilha = { titulo: e.titulo, descricao: e.descricao ?? null, areaId, sequencial: e.sequencial, ativa: e.ativa, cursosIds };
      const salva = id ?? (await this.d.trilhas.criarTrilha(ctx, ator.usuarioId, dados));
      if (id !== null) await this.d.trilhas.atualizarTrilha(ctx, id, dados);
      await this.auditar(ctx, meta, id === null ? 'trilha.criar' : 'trilha.editar', salva);
      return this.exigir(ctx, ator, salva);
    });
  }

  excluir(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    this.exigirAcao(ator, AcaoPermissao.GERENCIAR);
    return this.executar(ator, async (ctx) => {
      await this.exigir(ctx, ator, id);
      await this.d.trilhas.excluirTrilha(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'trilha.excluir', id);
    });
  }

  private async exigir(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<TrilhaDto> {
    const trilha = await this.d.trilhas.trilha(ctx, id);
    const [dto] = trilha && (trilha.ativa || this.pode(ator, AcaoPermissao.GERENCIAR)) ? await this.dtos(ctx, ator, [trilha]) : [];
    if (!dto) throw new ErroNaoEncontrado();
    return dto;
  }

  /** Só cursos visíveis; trilha sem nenhum curso visível não aparece para o leitor comum. */
  private async dtos(ctx: ContextoTransacao, ator: UsuarioAutenticado, trilhas: readonly TrilhaRegistro[]): Promise<TrilhaDto[]> {
    const quem = await this.quemLe(ctx, ator);
    const cursos = trilhas.flatMap((t) => t.cursos);
    const visiveis = new Set(await this.d.cursos.visiveis(ctx, quem, cursos.map((c) => c.id)));
    const concluidos = new Set((await this.d.matriculas.matriculasDe(ctx, ator.usuarioId, cursos.map((c) => c.cursoId))).filter((m) => m.situacao === SituacaoMatricula.CONCLUIDO).map((m) => m.cursoId));
    return trilhas.flatMap((t) => {
      let liberado = true;
      const itens = t.cursos
        .filter((c) => visiveis.has(c.id))
        .map((c) => {
          const concluido = concluidos.has(c.cursoId);
          const item = { id: c.id, nome: c.nome, concluido, liberado: liberado || concluido };
          if (t.sequencial && !concluido) liberado = false;
          return item;
        });
      if (itens.length === 0 && quem.leitor !== null) return [];
      const progresso = itens.length === 0 ? 0 : Math.floor((itens.filter((c) => c.concluido).length * 100) / itens.length);
      return [{ id: t.id, titulo: t.titulo, descricao: t.descricao, area: t.area, sequencial: t.sequencial, ativa: t.ativa, cursos: itens, progresso }];
    });
  }
}
