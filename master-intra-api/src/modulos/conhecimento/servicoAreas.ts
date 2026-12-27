import { AcaoPermissao, type AreaConhecimentoDto, type Id, type ModuloCodigo, type SalvarAreaConhecimentoEntrada } from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido } from '../../compartilhado/erros/index.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type { ContextoTransacao, RegistradorAuditoria, Relogio, UnidadeTrabalho } from '../../compartilhado/ports/index.js';
import type { RepositorioAreas } from './ports.js';

export interface DependenciasAreas {
  uow: UnidadeTrabalho;
  verificador: VerificadorModulo;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
  repo: RepositorioAreas;
}

/** Áreas de conhecimento: o mesmo cadastro serve a BAS e CAP; muda só o módulo que autoriza. */
export class ServicoAreas {
  constructor(
    private readonly d: DependenciasAreas,
    private readonly modulo: ModuloCodigo,
  ) {}

  listar(ator: UsuarioAutenticado): Promise<AreaConhecimentoDto[]> {
    return this.d.uow.executar(ator.empresaId, (ctx) => this.d.repo.listarAreas(ctx), { usuarioId: ator.usuarioId });
  }

  salvar(ator: UsuarioAutenticado, id: Id | null, e: SalvarAreaConhecimentoEntrada, meta: MetadadosRequisicao): Promise<AreaConhecimentoDto> {
    return this.gerir(ator, async (ctx) => {
      if (id !== null && !(await this.d.repo.existeArea(ctx, id))) throw new ErroNaoEncontrado();
      const salvo = await this.d.repo.salvarArea(ctx, id, e);
      if (salvo === null) throw new ErroConflito('Já existe uma área com este nome.');
      await this.auditar(ctx, meta, id === null ? 'area_conhecimento.criar' : 'area_conhecimento.editar', salvo);
      return { id: salvo, nome: e.nome, icone: e.icone, ordem: e.ordem };
    });
  }

  excluir(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.gerir(ator, async (ctx) => {
      if (!(await this.d.repo.existeArea(ctx, id))) throw new ErroNaoEncontrado();
      await this.d.repo.excluirArea(ctx, id, this.d.relogio.agora());
      await this.auditar(ctx, meta, 'area_conhecimento.excluir', id);
    });
  }

  private async gerir<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    if (!this.d.verificador.podeNoModulo(ator, this.modulo, AcaoPermissao.GERENCIAR)) throw new ErroProibido();
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, id: Id): Promise<void> {
    return this.d.auditoria.registrar(ctx, { acao, entidade: 'areas_conhecimento', entidadeId: id, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
  }
}
