import {
  calcularPaginacaoMeta,
  CanalNotificacao,
  ModuloCodigo,
  type Id,
  type ListaNotificacoesDto,
  type ListarNotificacoesQuery,
  type PreferenciaNotificacaoDto,
  type SalvarPreferenciasEntrada,
} from '@master-intra/contratos';
import type { UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroNaoEncontrado, ErroValidacao } from '../../compartilhado/erros/index.js';
import { modulosObrigatorios, type RepositorioParametros } from '../../compartilhado/parametros/index.js';
import type { ContextoTransacao, Relogio, UnidadeTrabalho } from '../../compartilhado/ports/index.js';
import { canalAtivo } from './notificador.js';
import type { RepositorioNotificacoes } from './ports.js';

/** Notificações do próprio usuário (RF-NOT-01..06). */
export class ServicoNotificacoes {
  constructor(
    private readonly uow: UnidadeTrabalho,
    private readonly repo: RepositorioNotificacoes,
    private readonly parametros: RepositorioParametros,
    private readonly relogio: Relogio,
  ) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  listar(ator: UsuarioAutenticado, query: ListarNotificacoesQuery): Promise<ListaNotificacoesDto> {
    return this.executar(ator, async (ctx) => {
      const pagina = await this.repo.listar(ctx, ator.usuarioId, {
        modulo: query.modulo,
        naoLidas: query.nao_lidas,
        pagina: query.pagina,
        por_pagina: query.por_pagina,
      });
      const naoLidas = await this.repo.contarNaoLidas(ctx, ator.usuarioId, query.modulo);
      return { itens: pagina.itens, paginacao: calcularPaginacaoMeta(query, pagina.total), nao_lidas: naoLidas };
    });
  }

  marcarLida(ator: UsuarioAutenticado, id: Id): Promise<void> {
    return this.executar(ator, async (ctx) => {
      if (!(await this.repo.marcarLida(ctx, ator.usuarioId, id, this.relogio.agora()))) {
        throw new ErroNaoEncontrado('Notificação não encontrada.');
      }
    });
  }

  marcarTodas(ator: UsuarioAutenticado, modulo: ModuloCodigo | undefined): Promise<{ atualizadas: number }> {
    return this.executar(ator, async (ctx) => ({ atualizadas: await this.repo.marcarTodas(ctx, ator.usuarioId, modulo, this.relogio.agora()) }));
  }

  /** Matriz módulo × canal com o valor efetivo; obrigatórias não podem ser desligadas (RN-NOT-02). */
  listarPreferencias(ator: UsuarioAutenticado): Promise<PreferenciaNotificacaoDto[]> {
    return this.executar(ator, async (ctx) => {
      const obrigatorios = await modulosObrigatorios(this.parametros, ctx);
      const prefs = await this.repo.listarPreferencias(ctx, [ator.usuarioId]);
      const itens: PreferenciaNotificacaoDto[] = [];
      for (const modulo of Object.values(ModuloCodigo)) {
        for (const canal of Object.values(CanalNotificacao)) {
          const obrigatoria = obrigatorios.includes(modulo) && canal !== CanalNotificacao.RESUMO_DIARIO;
          itens.push({ modulo, canal, obrigatoria, ativo: canalAtivo(prefs, ator.usuarioId, modulo, canal, obrigatoria) });
        }
      }
      return itens;
    });
  }

  async salvarPreferencias(ator: UsuarioAutenticado, entrada: SalvarPreferenciasEntrada): Promise<PreferenciaNotificacaoDto[]> {
    await this.executar(ator, async (ctx) => {
      const obrigatorios = await modulosObrigatorios(this.parametros, ctx);
      const invalidas = entrada.preferencias.filter(
        (p) => !p.ativo && obrigatorios.includes(p.modulo) && p.canal !== CanalNotificacao.RESUMO_DIARIO,
      );
      if (invalidas.length > 0) {
        throw new ErroValidacao('Avisos obrigatórios não podem ser desativados.', {
          preferencias: invalidas.map((p) => `${p.modulo}/${p.canal}`),
        });
      }
      await this.repo.salvarPreferencias(ctx, ator.usuarioId, entrada.preferencias);
    });
    return this.listarPreferencias(ator);
  }
}
